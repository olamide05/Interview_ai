from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, Field


class InterviewStatus(str, Enum):
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class EventType(str, Enum):
    CODE_EDIT = "code_edit"
    COMPILE_ERROR = "compile_error"
    COMPILE_SUCCESS = "compile_success"
    AI_QUESTION = "ai_question"
    CANDIDATE_RESPONSE = "candidate_response"
    HINT_REQUEST = "hint_request"
    THINKING_PAUSE = "thinking_pause"
    RUN_CODE = "run_code"
    SESSION_START = "session_start"
    SESSION_END = "session_end"


# Company schemas
class CompanyBase(BaseModel):
    name: str
    slug: str
    logo_url: str | None = None
    description: str | None = None
    tech_stack: list[str] = []
    interview_style: str | None = None


class CompanyCreate(CompanyBase):
    pass


class CompanyResponse(CompanyBase):
    id: UUID
    created_at: datetime

    model_config = {"from_attributes": True}


# Interview schemas
class InterviewCreate(BaseModel):
    company_id: UUID
    candidate_name: str
    candidate_email: str | None = None
    role: str
    difficulty: str = "medium"
    language: str = "python"


class InterviewUpdate(BaseModel):
    status: InterviewStatus | None = None
    hire_score: float | None = None


class InterviewResponse(BaseModel):
    id: UUID
    company_id: UUID
    candidate_name: str
    candidate_email: str | None
    role: str
    difficulty: str
    status: InterviewStatus
    problem_title: str | None
    problem_description: str | None
    starter_code: str | None
    test_cases: list[dict] | None = None
    language: str
    hire_score: float | None
    started_at: datetime | None
    completed_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}


class InterviewDetail(InterviewResponse):
    company: CompanyResponse | None = None


# Timeline schemas
class TimelineEventCreate(BaseModel):
    event_type: EventType
    payload: dict = Field(default_factory=dict)
    code_snapshot: str | None = None
    elapsed_seconds: int = 0


class TimelineEventResponse(BaseModel):
    id: UUID
    interview_id: UUID
    event_type: EventType
    timestamp: datetime
    elapsed_seconds: int
    payload: dict | None
    code_snapshot: str | None
    ai_analysis: str | None

    model_config = {"from_attributes": True}


# Report schemas
class RecruiterReportResponse(BaseModel):
    id: UUID
    interview_id: UUID
    hire_score: float
    recommendation: str
    summary: str | None
    strengths: list[str]
    weaknesses: list[str]
    thinking_process: str | None
    code_quality_score: float | None
    problem_solving_score: float | None
    communication_score: float | None
    debug_ability_score: float | None
    timeline_highlights: list[dict]
    raw_evaluation: dict | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


# AI schemas
class AIQuestionRequest(BaseModel):
    interview_id: UUID
    context: str | None = None


class AIQuestionResponse(BaseModel):
    question: str
    follow_up_hints: list[str] = []


class CodeAnalysisRequest(BaseModel):
    interview_id: UUID
    code: str
    language: str = "python"
    compile_output: str | None = None
    compile_error: bool = False


class CodeAnalysisResponse(BaseModel):
    analysis: str
    suggestions: list[str] = []
    thinking_detected: str | None = None


class CodeExecutionRequest(BaseModel):
    code: str
    language: str = "python"
    stdin: str = ""
    test_cases: list[dict] | None = None


class CodeExecutionResponse(BaseModel):
    stdout: str
    stderr: str
    exit_code: int
    execution_time_ms: int
    memory_mb: float
    provider: str
    command: str
    status: str
    test_results: list[dict] | None = None
    provider_error: str | None = None


class VoiceRequest(BaseModel):
    text: str


class DashboardStats(BaseModel):
    total_interviews: int
    active_interviews: int
    completed_interviews: int
    average_hire_score: float
    recent_interviews: list[InterviewResponse]
