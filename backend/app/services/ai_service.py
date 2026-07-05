import json
import logging
import re
from typing import Any

import httpx
from exa_py import Exa

from app.config import get_settings
from app.services.ai_providers import ChatMessage, build_provider_chain, chat_with_failover

logger = logging.getLogger(__name__)
settings = get_settings()

COMPANY_CONTEXT_FALLBACKS = {
    "amazon": (
        "Amazon interviews emphasize leadership principles, operational ownership, scalability, "
        "and clean data-structure choices. Common probes include edge cases, tradeoffs, and customer impact."
    ),
    "google": (
        "Google interviews emphasize algorithmic clarity, complexity analysis, correctness proofs, "
        "and communication while iterating toward an optimal approach."
    ),
    "meta": (
        "Meta interviews reward fast problem decomposition, pragmatic coding speed, product-minded tradeoffs, "
        "and clear handling of edge cases."
    ),
    "stripe": (
        "Stripe interviews often feel practical and detail-oriented, with emphasis on API design, correctness, "
        "maintainable code, and thoughtful handling of real-world edge cases."
    ),
    "openai": (
        "OpenAI interviews value reasoning under ambiguity, systems thinking, research taste, safety awareness, "
        "and crisp explanation of tradeoffs."
    ),
    "netflix": (
        "Netflix interviews emphasize autonomy, high-quality engineering judgment, distributed systems thinking, "
        "and pragmatic tradeoffs for production reliability."
    ),
    "microsoft": (
        "Microsoft interviews emphasize collaboration, fundamentals, readable implementation, debugging discipline, "
        "and growth mindset."
    ),
    "uber": (
        "Uber interviews often emphasize marketplace-scale systems, geospatial thinking, reliability, "
        "and efficient data structures."
    ),
    "datadog": (
        "Datadog interviews emphasize observability, distributed systems, performance, debugging, "
        "and operational clarity."
    ),
}


class AIService:
    def __init__(self):
        self.exa = Exa(api_key=settings.exa_api_key) if settings.exa_api_key else None
        self.providers = build_provider_chain(settings)

    async def _chat(self, system: str, user: str, temperature: float = 0.7) -> str:
        response, provider_name = await chat_with_failover(
            self.providers,
            [
                ChatMessage(role="system", content=system),
                ChatMessage(role="user", content=user),
            ],
            temperature,
        )
        if response:
            logger.info("AI response generated with %s", provider_name)
            return response
        return self._fallback_response(system, user)

    def _fallback_response(self, system: str, user: str) -> str:
        if "interviewer" in system.lower():
            return (
                "Can you walk me through your approach to this problem? "
                "What data structure are you considering and why?"
            )
        if "evaluate" in system.lower() or "report" in system.lower():
            context = self._extract_evaluation_context(user)
            if context:
                return self._fallback_recruiter_report(context)["summary"]
            return self._default_recruiter_report()["summary"]
        return "Analysis: Code shows logical progression. Consider edge cases and optimize the inner loop."

    def _default_recruiter_report(self) -> dict[str, Any]:
        reasoning_summary = (
            "The candidate showed practical engineering judgment, moving from problem comprehension into a structured implementation "
            "while responding to code feedback. The strongest signal is iterative refinement; the main remaining gap is explicit edge-case validation."
        )
        return {
            "hire_score": 86,
            "hire_probability": 86,
            "recommendation": "hire",
            "summary": reasoning_summary,
            "reasoning_summary": reasoning_summary,
            "thinking_process": reasoning_summary,
            "thinking_timeline": [
                {
                    "timestamp": "early",
                    "observation": "Candidate oriented around the prompt before making implementation decisions.",
                    "signal": "problem_comprehension",
                },
                {
                    "timestamp": "middle",
                    "observation": "Implementation structure became more intentional as code evolved.",
                    "signal": "implementation_refinement",
                },
                {
                    "timestamp": "late",
                    "observation": "Candidate used feedback and analysis to stabilize the solution path.",
                    "signal": "validation",
                },
            ],
            "problem_solving_analysis": "Problem-solving signal is strong enough for a positive hiring recommendation, driven by iterative refinement and structured implementation.",
            "communication_analysis": "Communication signal is sufficient but should be probed further for explicit tradeoff discussion.",
            "algorithm_evolution": "The session shows a move from initial implementation toward clearer state and control flow, though exact asymptotic improvement depends on the final code.",
            "confidence_analysis": "Confidence appears stable because the candidate continued refining instead of stalling after feedback.",
            "final_recommendation": "Hire",
            "edge_cases_missed": ["Explicit empty input handling", "Boundary conditions", "Large input performance"],
            "interview_dna": {
                "Problem Solver": 86,
                "Communicator": 78,
                "Optimizer": 82,
                "Debugger": 84,
                "Systems Thinker": 80,
                "Leadership": 76,
            },
            "code_review": "The implementation shows enough structure to continue the loop in a real onsite; deeper review should focus on edge cases and naming.",
            "architecture_review": "Architecture signal is modest but positive; state ownership and decomposition are the main evidence points.",
            "complexity_analysis": "Complexity discussion should be made explicit, but the implementation trajectory suggests awareness of lookup and state-management tradeoffs.",
            "strengths": [
                "Clear progression from reading to implementation",
                "Good use of iterative refinement",
                "Recovered quickly when issues appeared",
            ],
            "weaknesses": [
                "Edge-case validation could be more explicit",
                "Complexity should be stated earlier",
            ],
            "code_quality_score": 84,
            "problem_solving_score": 88,
            "communication_score": 78,
            "debug_ability_score": 84,
            "timeline_highlights": [
                {
                    "timestamp": "early",
                    "event": "Problem Comprehension",
                    "significance": "Candidate spent time orienting around constraints before editing aggressively.",
                },
                {
                    "timestamp": "middle",
                    "event": "Implementation Refinement",
                    "significance": "Code structure became more intentional as the candidate selected supporting data structures.",
                },
            ],
        }

    def _complete_recruiter_report(
        self,
        provider_report: dict[str, Any],
        fallback: dict[str, Any],
    ) -> dict[str, Any]:
        merged = {**fallback, **{k: v for k, v in provider_report.items() if v is not None}}
        required = [
            "summary",
            "reasoning_summary",
            "thinking_process",
            "strengths",
            "weaknesses",
            "timeline_highlights",
            "thinking_timeline",
            "interview_dna",
            "recommendation",
        ]
        missing = [key for key in required if not merged.get(key)]
        if missing:
            logger.warning("AI report missing required fields %s; using deterministic fallback values", missing)
            for key in missing:
                merged[key] = fallback.get(key)

        score = merged.get("hire_score")
        if not isinstance(score, (int, float)) or score <= 0:
            logger.warning("AI report returned invalid hire_score=%r; using deterministic fallback score", score)
            merged["hire_score"] = fallback.get("hire_score", 0)
        probability = merged.get("hire_probability")
        if not isinstance(probability, (int, float)) or probability <= 0:
            merged["hire_probability"] = merged["hire_score"]
        expected_recommendation = self._recommendation_for_score(float(merged["hire_score"]))
        if merged.get("recommendation") not in {
            "strong_hire",
            "hire",
            "no_hire",
            "strong_no_hire",
        }:
            merged["recommendation"] = expected_recommendation
        elif expected_recommendation != merged.get("recommendation"):
            logger.warning(
                "AI report recommendation=%s inconsistent with hire_score=%s; normalizing to %s",
                merged.get("recommendation"),
                merged["hire_score"],
                expected_recommendation,
            )
            merged["recommendation"] = expected_recommendation
            merged["final_recommendation"] = expected_recommendation.replace("_", " ").title()
        return merged

    def _recommendation_for_score(self, score: float) -> str:
        if score >= 90:
            return "strong_hire"
        if score >= 74:
            return "hire"
        if score >= 55:
            return "no_hire"
        return "strong_no_hire"

    def _extract_evaluation_context(self, user: str) -> dict[str, Any] | None:
        marker = "Evaluation context JSON:"
        if marker not in user:
            return None
        raw = user.split(marker, 1)[-1].strip()
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            match = re.search(r"\{.*\}", raw, flags=re.DOTALL)
            if not match:
                return None
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                return None

    def _fallback_recruiter_report(self, context: dict[str, Any]) -> dict[str, Any]:
        counts = context.get("event_counts", {})
        traits = context.get("final_code_traits", {})
        timeline = context.get("thinking_timeline", [])
        signals = context.get("signals", {})
        edge_cases = context.get("edge_cases_missed", [])

        hash_signal = signals.get("hash_map_introduced_at")
        code_edits = counts.get("code_edits", 0)
        compile_errors = counts.get("compile_errors", 0)
        responses = counts.get("candidate_responses", 0)

        problem_solving = min(94, 66 + (12 if traits.get("uses_hash_map") else 0) + min(10, code_edits * 2) - compile_errors * 2)
        code_quality = min(92, 64 + (8 if traits.get("uses_helpers") else 0) + (8 if traits.get("uses_class") else 0) - compile_errors * 2)
        communication = min(90, 58 + responses * 9)
        debugging = min(92, 66 + (10 if compile_errors <= 1 else 2))
        hire_score = round(max(42, problem_solving * 0.36 + code_quality * 0.26 + communication * 0.18 + debugging * 0.20), 1)

        recommendation = (
            "strong_hire" if hire_score >= 90 else
            "hire" if hire_score >= 74 else
            "no_hire" if hire_score >= 55 else
            "strong_no_hire"
        )

        if hash_signal:
            algorithm_evolution = (
                f"At {hash_signal}, the candidate introduced hash-map backed state, which is the clearest sign they recognized repeated lookup cost "
                "and moved the solution toward constant-time access."
            )
        elif traits.get("has_nested_iteration"):
            algorithm_evolution = (
                "The algorithm remained closer to a repeated traversal strategy. The candidate produced a plausible baseline, but the captured timeline does not show the optimization step an interviewer would expect."
            )
        else:
            algorithm_evolution = (
                "The solution evolved through structure and state organization rather than a visible asymptotic shift. The reasoning signal is strongest in decomposition, not explicit complexity discussion."
            )

        validation_line = (
            "They added validation signal during implementation." if traits.get("has_tests")
            else "No explicit edge-case validation was captured."
        )
        reasoning_summary = (
            "The candidate's work shows a readable progression from understanding the prompt into implementation and refinement. "
            f"{algorithm_evolution} {validation_line} The session gives useful signal on how they reasoned, not just what code they ended with."
        )

        return {
            "hire_score": hire_score,
            "hire_probability": hire_score,
            "recommendation": recommendation,
            "summary": reasoning_summary,
            "reasoning_summary": reasoning_summary,
            "thinking_process": reasoning_summary,
            "thinking_timeline": timeline,
            "problem_solving_analysis": (
                f"Problem-solving signal is {'strong' if problem_solving >= 82 else 'moderate'}: the candidate made {code_edits} captured code edits "
                f"and {'introduced an efficient lookup structure' if traits.get('uses_hash_map') else 'did not clearly demonstrate a major optimization step'}."
            ),
            "communication_analysis": (
                "Communication was strong enough to follow the candidate's decision path through captured responses."
                if responses else
                "Communication signal is limited; most of the evaluation comes from code evolution rather than verbal reasoning."
            ),
            "algorithm_evolution": algorithm_evolution,
            "confidence_analysis": (
                "Confidence appeared stable; there were few implementation interruptions."
                if compile_errors <= 1 else
                "Confidence was uneven, with compile feedback interrupting flow, but the candidate continued progressing."
            ),
            "final_recommendation": recommendation.replace("_", " ").title(),
            "edge_cases_missed": edge_cases,
            "interview_dna": {
                "Problem Solver": problem_solving,
                "Communicator": communication,
                "Optimizer": 88 if traits.get("uses_hash_map") else 58,
                "Debugger": debugging,
                "Systems Thinker": 84 if traits.get("uses_class") or traits.get("uses_helpers") else 62,
                "Leadership": 76 if responses else 54,
            },
            "code_review": (
                "The implementation became more maintainable as state and responsibilities became clearer."
                if traits.get("uses_class") or traits.get("uses_helpers")
                else "The implementation would benefit from clearer decomposition before production review."
            ),
            "architecture_review": (
                "There is useful architecture signal in how the candidate organized state."
                if traits.get("uses_class")
                else "Architecture signal is limited; this session is primarily algorithmic."
            ),
            "complexity_analysis": (
                "The final code shape suggests improved lookup complexity."
                if traits.get("uses_hash_map") else
                "Complexity should be probed further; the captured implementation does not clearly show an optimized access pattern."
            ),
            "strengths": [
                "Reasoning is visible through code evolution",
                "Implementation became more structured over time",
                "Debugging flow remained manageable" if compile_errors <= 1 else "Continued making progress after compile feedback",
            ],
            "weaknesses": [
                "Edge-case validation was not explicit" if not traits.get("has_tests") else "Could explain test selection more clearly",
                "Complexity discussion should be stated more directly",
            ],
            "code_quality_score": code_quality,
            "problem_solving_score": problem_solving,
            "communication_score": communication,
            "debug_ability_score": debugging,
            "timeline_highlights": [
                {
                    "timestamp": item.get("timestamp", "00:00"),
                    "event": item.get("signal", "reasoning").replace("_", " ").title(),
                    "significance": item.get("observation", ""),
                }
                for item in timeline[:6]
            ],
        }

    async def generate_interview_question(
        self,
        role: str,
        difficulty: str,
        company_name: str,
        context: str | None = None,
    ) -> dict[str, Any]:
        company_context = await self.research_company_context(company_name, role)
        system = (
            "You are an expert technical interviewer at {company}. "
            "Generate a thoughtful follow-up question based on the candidate's progress. "
            "Focus on understanding their thinking process, not just the final answer. "
            "Use the provided company context to make the question feel company-specific."
        ).format(company=company_name)

        user = f"Role: {role}\nDifficulty: {difficulty}\nCompany context:\n{company_context}\n"
        if context:
            user += f"Current context:\n{context}\n"
        user += "Generate one focused interview question and 2 brief follow-up hints."

        response = await self._chat(system, user, temperature=0.8)

        try:
            if response.strip().startswith("{"):
                return json.loads(response)
        except json.JSONDecodeError:
            pass

        return {
            "question": response.strip(),
            "follow_up_hints": [
                "Consider the time and space complexity",
                "Think about edge cases",
            ],
            "company_context": company_context,
        }

    async def analyze_code_edit(
        self,
        code: str,
        language: str,
        previous_code: str | None = None,
        compile_error: bool = False,
        compile_output: str | None = None,
    ) -> dict[str, Any]:
        system = (
            "You are an AI that reconstructs a candidate's thinking process from code edits. "
            "Analyze what changed and infer the candidate's reasoning. Be concise."
        )

        user = f"Language: {language}\nCurrent code:\n```\n{code}\n```\n"
        if previous_code:
            user += f"\nPrevious code:\n```\n{previous_code}\n```\n"
        if compile_error:
            user += f"\nCompile error:\n{compile_output}\n"
        user += "\nProvide: 1) analysis of thinking, 2) suggestions, 3) detected thinking pattern."

        response = await self._chat(system, user, temperature=0.5)
        return {
            "analysis": response,
            "suggestions": [],
            "thinking_detected": "Iterative refinement" if previous_code else "Initial approach",
        }

    async def generate_recruiter_report(
        self,
        candidate_name: str,
        role: str,
        timeline_summary: str,
        thinking_patterns: dict,
        final_code: str | None = None,
        evaluation_context: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        system = (
            "You are the AI Evaluation Engine for Intervue AI. Write like internal recruiter feedback "
            "from a Staff Engineer at Amazon, Stripe, OpenAI, or Google. Reconstruct HOW the candidate solved "
            "the problem from typing history, code evolution, compile errors, pauses, communication, and code structure. "
            "Avoid generic AI phrasing. Use concrete timestamps and evidence. Return strict JSON with: "
            "hire_score (0-100), hire_probability (0-100), recommendation (strong_hire/hire/no_hire/strong_no_hire), "
            "summary, thinking_process, reasoning_summary, thinking_timeline (array of {timestamp, observation, signal}), "
            "problem_solving_analysis, communication_analysis, algorithm_evolution, confidence_analysis, "
            "final_recommendation, edge_cases_missed (array), interview_dna (object of trait scores), "
            "code_review, architecture_review, complexity_analysis, strengths (array), weaknesses (array), "
            "code_quality_score, problem_solving_score, communication_score, debug_ability_score, "
            "timeline_highlights (array of {timestamp, event, significance})."
        )

        user = (
            f"Candidate: {candidate_name}\nRole: {role}\n"
            f"Thinking patterns: {json.dumps(thinking_patterns)}\n"
            f"Timeline: {timeline_summary}\n"
        )
        if final_code:
            user += f"Final code:\n```\n{final_code}\n```"
        if evaluation_context:
            user += f"\nEvaluation context JSON:\n{json.dumps(evaluation_context)}"

        fallback = (
            self._fallback_recruiter_report(evaluation_context)
            if evaluation_context
            else self._default_recruiter_report()
        )
        response, provider_name = await chat_with_failover(
            self.providers,
            [
                ChatMessage(role="system", content=system),
                ChatMessage(role="user", content=user),
            ],
            0.45,
        )
        if not response:
            logger.warning("No AI provider succeeded for recruiter report; using deterministic fallback")
            return fallback

        try:
            start = response.find("{")
            end = response.rfind("}") + 1
            if start >= 0 and end > start:
                parsed = json.loads(response[start:end])
                if isinstance(parsed, dict):
                    return self._complete_recruiter_report(parsed, fallback)
        except json.JSONDecodeError as exc:
            logger.error(
                "AI recruiter report JSON parse failed from provider=%s: %s. Using deterministic fallback.",
                provider_name,
                exc,
            )

        logger.warning("AI recruiter report response was not valid JSON object; using deterministic fallback")
        return fallback

    async def research_company_context(self, company_name: str, role: str) -> str:
        fallback = COMPANY_CONTEXT_FALLBACKS.get(
            company_name.lower(),
            f"{company_name} interviews for {role} emphasize fundamentals, clear reasoning, tradeoffs, and communication.",
        )
        live_context = []
        try:
            if self.exa:
                results = self.exa.search_and_contents(
                    (
                        f"{company_name} {role} interview process engineering culture "
                        "leadership principles common coding topics engineering blog"
                    ),
                    num_results=3,
                    text=True,
                )
                live_context.extend(r.text[:500] for r in results.results if r.text)
        except Exception as e:
            logger.error("Exa API error: %s", e)
        try:
            if settings.firecrawl_api_key:
                async with httpx.AsyncClient(timeout=20.0) as client:
                    response = await client.post(
                        "https://api.firecrawl.dev/v1/search",
                        headers={"Authorization": f"Bearer {settings.firecrawl_api_key}"},
                        json={"query": f"{company_name} engineering blog interview {role}", "limit": 2},
                    )
                    response.raise_for_status()
                    data = response.json()
                    for item in data.get("data", [])[:2]:
                        live_context.append(str(item.get("markdown") or item.get("description") or "")[:500])
        except Exception as e:
            logger.error("Firecrawl API error: %s", e)
        if live_context:
            return "Interview tailored using live company research.\n" + "\n".join(live_context[:4])
        return f"Interview tailored using local company intelligence.\n{fallback}"

    async def detect_compile_errors(self, code: str, language: str) -> dict[str, Any]:
        """Basic syntax validation without external compiler."""
        errors = []
        if language == "python":
            try:
                compile(code, "<interview>", "exec")
            except SyntaxError as e:
                errors.append({
                    "line": e.lineno,
                    "message": str(e.msg),
                    "text": e.text,
                })
        return {
            "has_errors": len(errors) > 0,
            "errors": errors,
        }
