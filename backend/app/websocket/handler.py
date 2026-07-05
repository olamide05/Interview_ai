import json
import logging
import uuid
from datetime import datetime
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session_factory
from app.models import EventType
from app.schemas import TimelineEventCreate
from app.services.ai_service import AIService
from app.services.interview_service import InterviewService
from app.services.timeline_service import TimelineService

logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self):
        self.active: dict[str, list[WebSocket]] = {}

    async def connect(self, interview_id: str, websocket: WebSocket):
        await websocket.accept()
        if interview_id not in self.active:
            self.active[interview_id] = []
        self.active[interview_id].append(websocket)

    def disconnect(self, interview_id: str, websocket: WebSocket):
        if interview_id in self.active:
            self.active[interview_id] = [
                ws for ws in self.active[interview_id] if ws != websocket
            ]
            if not self.active[interview_id]:
                del self.active[interview_id]

    async def broadcast(self, interview_id: str, message: dict):
        if interview_id not in self.active:
            return
        dead = []
        for ws in self.active[interview_id]:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(interview_id, ws)


manager = ConnectionManager()


class WebSocketHandler:
    def __init__(self):
        self.ai = AIService()
        self.last_ai_analysis_at: dict[str, int] = {}

    def _session_factory(self):
        return get_session_factory()

    def _heuristic_code_observation(
        self,
        code: str,
        previous_code: str | None,
        compile_error: bool,
    ) -> dict[str, Any]:
        lowered = code.lower()
        previous = previous_code or ""
        line_delta = len(code.splitlines()) - len(previous.splitlines())

        if compile_error:
            analysis = "Candidate is in a syntax-repair loop; compile feedback is now the strongest debugging signal."
            pattern = "Debugging syntax feedback"
        elif any(token in lowered for token in ("dict", "{}", "map", "cache")):
            analysis = "Hash-based state appears in the solution, suggesting the candidate is reducing repeated lookup work."
            pattern = "Optimization via lookup structure"
        elif "assert" in lowered or "test" in lowered or "edge" in lowered:
            analysis = "Candidate is adding validation signal rather than relying only on manual inspection."
            pattern = "Edge-case validation"
        elif "class " in lowered or lowered.count("def ") > 1 or line_delta >= 3:
            analysis = "Implementation structure is improving through decomposition into named responsibilities."
            pattern = "Structured decomposition"
        elif "for " in lowered:
            analysis = "Candidate is building an initial iterative baseline; optimization opportunities may still remain."
            pattern = "Initial iterative approach"
        else:
            analysis = "Candidate appears to be planning or making a small incremental edit."
            pattern = "Incremental refinement"

        return {
            "analysis": analysis,
            "suggestions": [],
            "thinking_detected": pattern,
            "source": "heuristic",
        }

    async def handle(self, websocket: WebSocket, interview_id: str):
        await manager.connect(interview_id, websocket)
        session_start = datetime.utcnow()
        last_code: str | None = None

        try:
            await manager.broadcast(interview_id, {
                "type": "connected",
                "interview_id": interview_id,
                "timestamp": session_start.isoformat(),
            })

            session_factory = self._session_factory()
            async with session_factory() as db:
                interview_svc = InterviewService(db)
                timeline_svc = TimelineService(db)

                iid = uuid.UUID(interview_id)
                interview = await interview_svc.get_interview(iid)
                if interview and interview.starter_code:
                    last_code = interview.starter_code

                await timeline_svc.add_event(iid, TimelineEventCreate(
                    event_type=EventType.SESSION_START,
                    payload={"message": "Interview session started"},
                    elapsed_seconds=0,
                ))
                await db.commit()

            while True:
                data = await websocket.receive_json()
                response = await self._process_message(
                    interview_id, data, session_start, last_code
                )
                if "code_snapshot" in response.get("payload", {}):
                    last_code = response["payload"]["code_snapshot"]
                elif data.get("type") == "code_edit":
                    last_code = data.get("code", last_code)

                await manager.broadcast(interview_id, response)

        except WebSocketDisconnect:
            logger.info("WebSocket disconnected: %s", interview_id)
        except Exception as e:
            logger.error("WebSocket error: %s", e)
            try:
                await websocket.send_json({"type": "error", "message": str(e)})
            except Exception:
                pass
        finally:
            manager.disconnect(interview_id, websocket)
            try:
                iid = uuid.UUID(interview_id)
            except ValueError:
                return
            try:
                session_factory = self._session_factory()
            except RuntimeError:
                logger.error("Skipping WebSocket session_end write because database is unavailable")
                return
            async with session_factory() as db:
                timeline_svc = TimelineService(db)
                elapsed = int((datetime.utcnow() - session_start).total_seconds())
                await timeline_svc.add_event(iid, TimelineEventCreate(
                    event_type=EventType.SESSION_END,
                    payload={"message": "Interview session ended"},
                    elapsed_seconds=elapsed,
                ))
                await db.commit()

    async def _process_message(
        self,
        interview_id: str,
        data: dict[str, Any],
        session_start: datetime,
        last_code: str | None,
    ) -> dict[str, Any]:
        msg_type = data.get("type", "unknown")
        elapsed = int((datetime.utcnow() - session_start).total_seconds())
        iid = uuid.UUID(interview_id)

        session_factory = self._session_factory()
        async with session_factory() as db:
            timeline_svc = TimelineService(db)
            interview_svc = InterviewService(db)

            if msg_type == "code_edit":
                code = data.get("code", "")
                language = data.get("language", "python")

                compile_result = await self.ai.detect_compile_errors(code, language)
                event_type = (
                    EventType.COMPILE_ERROR if compile_result["has_errors"]
                    else EventType.CODE_EDIT
                )

                should_use_ai = (
                    compile_result["has_errors"]
                    or elapsed - self.last_ai_analysis_at.get(interview_id, -999) >= 8
                    or abs(len(code) - len(last_code or "")) > 120
                )
                if should_use_ai:
                    analysis = await self.ai.analyze_code_edit(
                        code=code,
                        language=language,
                        previous_code=last_code,
                        compile_error=compile_result["has_errors"],
                        compile_output=str(compile_result.get("errors", [])),
                    )
                    analysis["source"] = analysis.get("source", "provider")
                    self.last_ai_analysis_at[interview_id] = elapsed
                else:
                    analysis = self._heuristic_code_observation(
                        code=code,
                        previous_code=last_code,
                        compile_error=compile_result["has_errors"],
                    )

                event = await timeline_svc.add_event(iid, TimelineEventCreate(
                    event_type=event_type,
                    payload={
                        "language": language,
                        "compile_errors": compile_result.get("errors", []),
                        "analysis": analysis,
                    },
                    code_snapshot=code,
                    elapsed_seconds=elapsed,
                ))
                event.ai_analysis = analysis.get("analysis")
                await db.commit()

                return {
                    "type": "code_analysis",
                    "event_id": str(event.id),
                    "elapsed_seconds": elapsed,
                    "compile_errors": compile_result,
                    "analysis": analysis,
                    "payload": {"code_snapshot": code},
                }

            elif msg_type == "run_code":
                code = data.get("code", "")
                language = data.get("language", "python")
                compile_result = await self.ai.detect_compile_errors(code, language)

                event = await timeline_svc.add_event(iid, TimelineEventCreate(
                    event_type=(
                        EventType.COMPILE_ERROR if compile_result["has_errors"]
                        else EventType.COMPILE_SUCCESS
                    ),
                    payload={"output": data.get("output", ""), "compile_result": compile_result},
                    code_snapshot=code,
                    elapsed_seconds=elapsed,
                ))
                await db.commit()

                return {
                    "type": "run_result",
                    "event_id": str(event.id),
                    "elapsed_seconds": elapsed,
                    "compile_errors": compile_result,
                    "success": not compile_result["has_errors"],
                }

            elif msg_type == "ai_question":
                interview = await interview_svc.get_interview(iid)
                company_name = interview.company.name if interview and interview.company else "Tech"
                question = await self.ai.generate_interview_question(
                    role=interview.role if interview else "Software Engineer",
                    difficulty=interview.difficulty if interview else "medium",
                    company_name=company_name,
                    context=data.get("context"),
                )

                event = await timeline_svc.add_event(iid, TimelineEventCreate(
                    event_type=EventType.AI_QUESTION,
                    payload=question,
                    elapsed_seconds=elapsed,
                ))
                await db.commit()

                return {
                    "type": "ai_question",
                    "event_id": str(event.id),
                    "elapsed_seconds": elapsed,
                    "question": question.get("question"),
                    "hints": question.get("follow_up_hints", []),
                }

            elif msg_type == "candidate_response":
                event = await timeline_svc.add_event(iid, TimelineEventCreate(
                    event_type=EventType.CANDIDATE_RESPONSE,
                    payload={"text": data.get("text", "")},
                    elapsed_seconds=elapsed,
                ))
                await db.commit()

                return {
                    "type": "response_recorded",
                    "event_id": str(event.id),
                    "elapsed_seconds": elapsed,
                }

            elif msg_type == "thinking_pause":
                event = await timeline_svc.add_event(iid, TimelineEventCreate(
                    event_type=EventType.THINKING_PAUSE,
                    payload={"duration_seconds": data.get("duration", 0)},
                    elapsed_seconds=elapsed,
                ))
                await db.commit()

                return {
                    "type": "thinking_pause",
                    "event_id": str(event.id),
                    "elapsed_seconds": elapsed,
                }

            else:
                return {"type": "ack", "message_type": msg_type, "elapsed_seconds": elapsed}
