import uuid
import logging
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EventType, RecruiterReport
from app.services.ai_service import AIService
from app.services.timeline_service import TimelineService
from app.services.interview_service import InterviewService

logger = logging.getLogger(__name__)


class EvaluationService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.ai = AIService()
        self.timeline = TimelineService(db)
        self.interviews = InterviewService(db)

    async def generate_report(
        self, interview_id: uuid.UUID, force: bool = False
    ) -> RecruiterReport | None:
        interview = await self.interviews.get_interview(interview_id)
        if not interview:
            return None

        existing = interview.report
        if existing and not force:
            return existing

        events = await self.timeline.get_timeline(interview_id)
        thinking_patterns = await self.timeline.compute_thinking_patterns(interview_id)

        timeline_summary = self._build_timeline_summary(events)
        final_code = self._get_final_code(events)
        evidence = self._build_evaluation_context(events, final_code, thinking_patterns)
        local_report = self._build_staff_engineer_report(evidence, interview)

        try:
            report_data = await self.ai.generate_recruiter_report(
                candidate_name=interview.candidate_name,
                role=interview.role,
                timeline_summary=timeline_summary,
                thinking_patterns=thinking_patterns,
                final_code=final_code,
                evaluation_context=evidence,
            )
        except Exception as exc:
            logger.exception(
                "AI recruiter report generation failed; using deterministic local report: %s",
                exc,
            )
            report_data = local_report
        report_data = {**local_report, **{k: v for k, v in report_data.items() if v is not None}}

        report = existing or RecruiterReport(interview_id=interview_id)
        report.hire_score = report_data.get("hire_score", 0)
        report.recommendation = report_data.get("recommendation", "pending")
        report.summary = report_data.get("summary")
        report.strengths = report_data.get("strengths", [])
        report.weaknesses = report_data.get("weaknesses", [])
        report.thinking_process = report_data.get("thinking_process")
        report.code_quality_score = report_data.get("code_quality_score")
        report.problem_solving_score = report_data.get("problem_solving_score")
        report.communication_score = report_data.get("communication_score")
        report.debug_ability_score = report_data.get("debug_ability_score")
        report.timeline_highlights = report_data.get("timeline_highlights", [])
        report.raw_evaluation = report_data
        if not existing:
            self.db.add(report)

        interview.hire_score = report.hire_score
        await self.db.flush()
        await self.db.refresh(report)
        return report

    async def get_report(self, interview_id: uuid.UUID) -> RecruiterReport | None:
        interview = await self.interviews.get_interview(interview_id)
        if interview and interview.report:
            return interview.report
        return await self.generate_report(interview_id)

    def _build_timeline_summary(self, events) -> str:
        lines = []
        for e in events:
            line = f"[{e.elapsed_seconds}s] {e.event_type.value}"
            if e.ai_analysis:
                line += f" — {e.ai_analysis[:100]}"
            lines.append(line)
        return "\n".join(lines) if lines else "No timeline events recorded."

    def _get_final_code(self, events) -> str | None:
        code_events = [e for e in events if e.code_snapshot]
        return code_events[-1].code_snapshot if code_events else None

    def _format_time(self, seconds: int | float | None) -> str:
        seconds = int(seconds or 0)
        return f"{seconds // 60:02d}:{seconds % 60:02d}"

    def _code_traits(self, code: str | None) -> dict[str, bool | int]:
        code = code or ""
        lowered = code.lower()
        lines = [line for line in code.splitlines() if line.strip()]
        return {
            "line_count": len(lines),
            "uses_hash_map": any(token in lowered for token in ["dict", "{}", "map", "cache", "hash"]),
            "uses_class": "class " in lowered,
            "uses_helpers": lowered.count("def ") > 1,
            "has_tests": any(token in lowered for token in ["assert", "test", "edge", "pytest"]),
            "has_nested_iteration": "for " in lowered and lowered.count("for ") > 1,
            "handles_none_or_empty": any(token in lowered for token in ["if not", "none", "len("]),
        }

    def _build_evaluation_context(
        self,
        events,
        final_code: str | None,
        thinking_patterns: dict[str, Any],
    ) -> dict[str, Any]:
        code_events = [e for e in events if e.code_snapshot]
        compile_errors = [e for e in events if e.event_type == EventType.COMPILE_ERROR]
        responses = [e for e in events if e.event_type == EventType.CANDIDATE_RESPONSE]
        questions = [e for e in events if e.event_type == EventType.AI_QUESTION]
        pauses = [e for e in events if e.event_type == EventType.THINKING_PAUSE]
        first_code = code_events[0].code_snapshot if code_events else ""
        final_traits = self._code_traits(final_code)
        first_traits = self._code_traits(first_code)

        thinking_timeline = []
        if events:
            thinking_timeline.append({
                "timestamp": self._format_time(events[0].elapsed_seconds),
                "observation": "Candidate entered the session and began orienting around the prompt before producing signal.",
                "signal": "session_start",
            })

        hash_introduced = None
        helpers_introduced = None
        tests_introduced = None
        nested_seen = None
        previous_traits = self._code_traits("")

        for event in code_events:
            traits = self._code_traits(event.code_snapshot)
            if traits["has_nested_iteration"] and not nested_seen:
                nested_seen = event
                thinking_timeline.append({
                    "timestamp": self._format_time(event.elapsed_seconds),
                    "observation": "Candidate explored an iterative approach with repeated traversal, which carries a potential O(n^2) risk depending on input shape.",
                    "signal": "algorithm_shape",
                })
            if traits["uses_hash_map"] and not previous_traits["uses_hash_map"] and not hash_introduced:
                hash_introduced = event
                thinking_timeline.append({
                    "timestamp": self._format_time(event.elapsed_seconds),
                    "observation": "Candidate introduced hash-based state, reducing repeated lookup pressure and improving the expected complexity profile.",
                    "signal": "optimization",
                })
            if (traits["uses_class"] or traits["uses_helpers"]) and not helpers_introduced:
                helpers_introduced = event
                thinking_timeline.append({
                    "timestamp": self._format_time(event.elapsed_seconds),
                    "observation": "Candidate began decomposing the solution into named responsibilities rather than keeping all logic inline.",
                    "signal": "structure",
                })
            if traits["has_tests"] and not tests_introduced:
                tests_introduced = event
                thinking_timeline.append({
                    "timestamp": self._format_time(event.elapsed_seconds),
                    "observation": "Candidate added explicit validation signal, suggesting they were checking behavior rather than relying on visual inspection.",
                    "signal": "validation",
                })
            previous_traits = traits

        for error in compile_errors[:3]:
            thinking_timeline.append({
                "timestamp": self._format_time(error.elapsed_seconds),
                "observation": "Compile feedback surfaced an implementation issue; recovery speed is a useful debugging signal.",
                "signal": "compile_error",
            })

        for pause in pauses[:2]:
            thinking_timeline.append({
                "timestamp": self._format_time(pause.elapsed_seconds),
                "observation": "Candidate paused long enough to suggest planning or reassessment rather than continuous mechanical typing.",
                "signal": "pause",
            })

        thinking_timeline = sorted(thinking_timeline, key=lambda item: item["timestamp"])[:8]
        if not thinking_timeline:
            thinking_timeline = [{
                "timestamp": "00:00",
                "observation": "Not enough timeline signal was captured to reconstruct detailed reasoning; evaluation relies primarily on final code shape.",
                "signal": "limited_signal",
            }]

        edge_cases_missed = []
        if not final_traits["has_tests"]:
            edge_cases_missed.extend(["No explicit test cases were recorded", "Boundary inputs were not validated in the timeline"])
        if not final_traits["handles_none_or_empty"]:
            edge_cases_missed.append("Empty or missing input handling was not made explicit")
        if "capacity" in (final_code or "").lower() and "capacity == 0" not in (final_code or "").lower():
            edge_cases_missed.append("Zero-capacity cache behavior was not explicitly handled")
        if not edge_cases_missed:
            edge_cases_missed.append("No major edge-case gap is obvious from the captured code, but validation coverage remains limited")

        return {
            "thinking_patterns": thinking_patterns,
            "event_counts": {
                "total_events": len(events),
                "code_edits": len(code_events),
                "compile_errors": len(compile_errors),
                "candidate_responses": len(responses),
                "ai_questions": len(questions),
                "pauses": len(pauses),
            },
            "first_code_traits": first_traits,
            "final_code_traits": final_traits,
            "thinking_timeline": thinking_timeline,
            "edge_cases_missed": edge_cases_missed,
            "signals": {
                "hash_map_introduced_at": self._format_time(hash_introduced.elapsed_seconds) if hash_introduced else None,
                "structure_introduced_at": self._format_time(helpers_introduced.elapsed_seconds) if helpers_introduced else None,
                "tests_introduced_at": self._format_time(tests_introduced.elapsed_seconds) if tests_introduced else None,
                "nested_iteration_seen_at": self._format_time(nested_seen.elapsed_seconds) if nested_seen else None,
            },
        }

    def _build_staff_engineer_report(self, evidence: dict[str, Any], interview) -> dict[str, Any]:
        counts = evidence["event_counts"]
        traits = evidence["final_code_traits"]
        signals = evidence["signals"]
        role = interview.role
        problem = interview.problem_title or "the coding problem"

        problem_solving = 68
        problem_solving += 10 if traits["uses_hash_map"] else 0
        problem_solving += 6 if traits["uses_class"] or traits["uses_helpers"] else 0
        problem_solving += 6 if counts["code_edits"] >= 4 else 0
        problem_solving -= min(12, counts["compile_errors"] * 3)

        code_quality = 66
        code_quality += 8 if traits["uses_helpers"] else 0
        code_quality += 7 if traits["uses_class"] else 0
        code_quality += 5 if traits["handles_none_or_empty"] else 0
        code_quality -= min(10, counts["compile_errors"] * 2)

        communication = 58 + min(24, counts["candidate_responses"] * 8) + min(8, counts["ai_questions"] * 2)
        debugging = 62 + (12 if counts["compile_errors"] == 0 and counts["code_edits"] else 0)
        if counts["compile_errors"]:
            debugging += max(0, 14 - counts["compile_errors"] * 3)

        testing_bonus = 6 if traits["has_tests"] else -6
        hire_score = round(
            min(
                96,
                max(
                    35,
                    problem_solving * 0.36
                    + code_quality * 0.26
                    + communication * 0.18
                    + debugging * 0.20
                    + testing_bonus,
                ),
            ),
            1,
        )

        recommendation = (
            "strong_hire" if hire_score >= 90 else
            "hire" if hire_score >= 74 else
            "no_hire" if hire_score >= 55 else
            "strong_no_hire"
        )

        if signals["hash_map_introduced_at"]:
            algorithm_evolution = (
                f"At {signals['hash_map_introduced_at']}, the candidate introduced hash-based state, "
                "which is the clearest algorithmic inflection point in the session. "
                "That move indicates they recognized repeated lookup pressure and adjusted the solution toward constant-time access."
            )
        elif traits["has_nested_iteration"]:
            algorithm_evolution = (
                "The captured code still shows repeated iteration as a central strategy. "
                "The candidate may have had a workable baseline, but the timeline does not show a clear optimization step away from higher-order traversal."
            )
        else:
            algorithm_evolution = (
                "The algorithm evolved through structural refinement more than a dramatic complexity shift. "
                "The candidate focused on organizing state and control flow, with limited evidence of explicit asymptotic discussion."
            )

        validation_sentence = (
            "They performed explicit validation during the session." if traits["has_tests"]
            else "No explicit edge-case validation was captured, which lowers confidence in production readiness."
        )

        reasoning_summary = (
            f"The candidate approached {problem} like a practical {role}: they moved from prompt orientation into implementation, "
            f"then refined the shape of the code as new constraints became clear. {algorithm_evolution} "
            f"{validation_sentence}"
        )

        communication_analysis = (
            "Communication was structured enough to follow the decision path, with candidate responses captured during the interview."
            if counts["candidate_responses"]
            else "Communication signal is thin. The code evolution is readable, but the candidate did not provide enough verbal reasoning to fully separate intent from implementation accident."
        )

        confidence_analysis = (
            "Confidence increased over the session as the implementation accumulated structure and fewer syntax issues appeared."
            if counts["compile_errors"] <= 1
            else "Confidence was mixed: the candidate kept making progress, but repeated compile feedback suggests moments of implementation uncertainty."
        )

        strengths = [
            "Reasoning can be traced from code evolution rather than inferred only from the final answer",
            "Implementation structure improved during the session",
        ]
        if traits["uses_hash_map"]:
            strengths.append("Recognized lookup/state management as the core optimization lever")
        if counts["compile_errors"] <= 1:
            strengths.append("Maintained implementation control with limited syntax churn")
        if counts["candidate_responses"]:
            strengths.append("Provided enough communication signal for interviewer follow-up")

        weaknesses = []
        if not traits["has_tests"]:
            weaknesses.append("Did not explicitly validate edge cases in the captured timeline")
        if not signals["hash_map_introduced_at"] and traits["has_nested_iteration"]:
            weaknesses.append("No clear optimization away from repeated traversal was observed")
        if counts["candidate_responses"] == 0:
            weaknesses.append("Limited verbal explanation makes intent harder to evaluate")
        if not weaknesses:
            weaknesses.append("Could make complexity and edge-case tradeoffs more explicit before final submission")

        timeline_highlights = [
            {
                "timestamp": item["timestamp"],
                "event": item["signal"].replace("_", " ").title(),
                "significance": item["observation"],
            }
            for item in evidence["thinking_timeline"]
        ]
        interview_dna = {
            "Problem Solver": round(min(96, max(35, problem_solving)), 1),
            "Communicator": round(min(96, max(35, communication)), 1),
            "Optimizer": round(88 if traits["uses_hash_map"] else 58, 1),
            "Debugger": round(min(96, max(35, debugging)), 1),
            "Systems Thinker": round(84 if traits["uses_class"] or traits["uses_helpers"] else 62, 1),
            "Leadership": round(78 if counts["candidate_responses"] else 55, 1),
        }

        return {
            "hire_score": hire_score,
            "hire_probability": hire_score,
            "recommendation": recommendation,
            "summary": reasoning_summary,
            "reasoning_summary": reasoning_summary,
            "thinking_process": reasoning_summary,
            "thinking_timeline": evidence["thinking_timeline"],
            "problem_solving_analysis": (
                f"Problem solving scored {round(problem_solving)}. The strongest evidence is the transition from editing activity into "
                f"{'hash-based state management' if traits['uses_hash_map'] else 'a coherent baseline implementation'}, plus the way the candidate responded to feedback."
            ),
            "communication_analysis": communication_analysis,
            "algorithm_evolution": algorithm_evolution,
            "confidence_analysis": confidence_analysis,
            "final_recommendation": recommendation.replace("_", " ").title(),
            "edge_cases_missed": evidence["edge_cases_missed"],
            "interview_dna": interview_dna,
            "code_review": (
                "Code structure is moving in a maintainable direction with clear state ownership."
                if traits["uses_class"] or traits["uses_helpers"]
                else "Code review signal is limited; the solution would benefit from clearer decomposition and named responsibilities."
            ),
            "architecture_review": (
                "The candidate showed early systems instincts by separating state and behavior."
                if traits["uses_class"]
                else "Architecture signal is modest for this problem; most evidence comes from algorithmic choices rather than system boundaries."
            ),
            "complexity_analysis": (
                "Expected complexity improved toward O(1) key operations once hash-based state appeared."
                if traits["uses_hash_map"]
                else "The session did not capture a definitive complexity optimization; interviewer should probe asymptotic tradeoffs."
            ),
            "strengths": strengths,
            "weaknesses": weaknesses,
            "code_quality_score": round(min(96, max(35, code_quality)), 1),
            "problem_solving_score": round(min(96, max(35, problem_solving)), 1),
            "communication_score": round(min(96, max(35, communication)), 1),
            "debug_ability_score": round(min(96, max(35, debugging)), 1),
            "timeline_highlights": timeline_highlights,
        }

    def compute_hire_score_breakdown(self, report: RecruiterReport) -> dict:
        scores = {
            "code_quality": report.code_quality_score or 0,
            "problem_solving": report.problem_solving_score or 0,
            "communication": report.communication_score or 0,
            "debug_ability": report.debug_ability_score or 0,
        }
        weights = {
            "code_quality": 0.25,
            "problem_solving": 0.35,
            "communication": 0.20,
            "debug_ability": 0.20,
        }
        weighted = sum(scores[k] * weights[k] for k in scores)
        return {
            "scores": scores,
            "weights": weights,
            "weighted_total": round(weighted, 1),
            "recommendation": report.recommendation,
        }
