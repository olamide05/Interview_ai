import uuid
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import TimelineEvent, EventType, Interview
from app.schemas import TimelineEventCreate


class TimelineService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def add_event(
        self, interview_id: uuid.UUID, data: TimelineEventCreate
    ) -> TimelineEvent:
        event = TimelineEvent(
            interview_id=interview_id,
            event_type=data.event_type,
            payload=data.payload,
            code_snapshot=data.code_snapshot,
            elapsed_seconds=data.elapsed_seconds,
            timestamp=datetime.utcnow(),
        )
        self.db.add(event)
        await self.db.flush()
        await self.db.refresh(event)
        return event

    async def get_timeline(self, interview_id: uuid.UUID) -> list[TimelineEvent]:
        result = await self.db.execute(
            select(TimelineEvent)
            .where(TimelineEvent.interview_id == interview_id)
            .order_by(TimelineEvent.timestamp)
        )
        return list(result.scalars().all())

    async def get_events_by_type(
        self, interview_id: uuid.UUID, event_type: EventType
    ) -> list[TimelineEvent]:
        result = await self.db.execute(
            select(TimelineEvent)
            .where(
                TimelineEvent.interview_id == interview_id,
                TimelineEvent.event_type == event_type,
            )
            .order_by(TimelineEvent.timestamp)
        )
        return list(result.scalars().all())

    async def update_event_analysis(
        self, event_id: uuid.UUID, analysis: str
    ) -> TimelineEvent | None:
        result = await self.db.execute(
            select(TimelineEvent).where(TimelineEvent.id == event_id)
        )
        event = result.scalar_one_or_none()
        if event:
            event.ai_analysis = analysis
            await self.db.flush()
        return event

    async def build_replay_data(self, interview_id: uuid.UUID) -> dict:
        events = await self.get_timeline(interview_id)
        code_snapshots = []
        for event in events:
            if event.code_snapshot:
                code_snapshots.append({
                    "timestamp": event.timestamp.isoformat(),
                    "elapsed_seconds": event.elapsed_seconds,
                    "event_type": event.event_type.value,
                    "code": event.code_snapshot,
                    "analysis": event.ai_analysis,
                })
        return {
            "interview_id": str(interview_id),
            "total_events": len(events),
            "events": [
                {
                    "id": str(e.id),
                    "event_type": e.event_type.value,
                    "timestamp": e.timestamp.isoformat(),
                    "elapsed_seconds": e.elapsed_seconds,
                    "payload": e.payload,
                    "code_snapshot": e.code_snapshot,
                    "ai_analysis": e.ai_analysis,
                }
                for e in events
            ],
            "code_evolution": code_snapshots,
        }

    async def compute_thinking_patterns(self, interview_id: uuid.UUID) -> dict:
        events = await self.get_timeline(interview_id)
        code_edits = [e for e in events if e.event_type == EventType.CODE_EDIT]
        compile_errors = [e for e in events if e.event_type == EventType.COMPILE_ERROR]
        pauses = [e for e in events if e.event_type == EventType.THINKING_PAUSE]

        edit_intervals = []
        for i in range(1, len(code_edits)):
            delta = (code_edits[i].timestamp - code_edits[i - 1].timestamp).total_seconds()
            edit_intervals.append(delta)

        avg_edit_interval = (
            sum(edit_intervals) / len(edit_intervals) if edit_intervals else 0
        )

        return {
            "total_code_edits": len(code_edits),
            "total_compile_errors": len(compile_errors),
            "total_thinking_pauses": len(pauses),
            "average_edit_interval_seconds": round(avg_edit_interval, 1),
            "error_recovery_rate": (
                1 - (len(compile_errors) / max(len(code_edits), 1))
            ),
            "edit_velocity": len(code_edits) / max(
                (events[-1].elapsed_seconds if events else 1) / 60, 1
            ),
        }
