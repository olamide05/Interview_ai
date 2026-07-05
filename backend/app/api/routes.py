import uuid

from fastapi import APIRouter, Depends, HTTPException, WebSocket
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_database_info, get_db
from app.schemas import (
    CompanyResponse,
    InterviewCreate,
    InterviewResponse,
    InterviewDetail,
    InterviewUpdate,
    TimelineEventCreate,
    TimelineEventResponse,
    RecruiterReportResponse,
    AIQuestionRequest,
    AIQuestionResponse,
    CodeAnalysisRequest,
    CodeAnalysisResponse,
    CodeExecutionRequest,
    CodeExecutionResponse,
    VoiceRequest,
    DashboardStats,
)
from app.services import (
    InterviewService,
    TimelineService,
    AIService,
    EvaluationService,
    VoiceService,
)
from app.websocket.handler import WebSocketHandler, manager
from app.services.execution_service import ExecutionService

router = APIRouter()
ws_handler = WebSocketHandler()


@router.get("/health")
async def health():
    db_info = get_database_info()
    return {
        "status": "healthy",
        "service": "intervue-ai",
        "database": db_info["dialect"],
    }


# --- Companies ---
@router.get("/companies", response_model=list[CompanyResponse])
async def list_companies(db: AsyncSession = Depends(get_db)):
    svc = InterviewService(db)
    await svc.seed_companies()
    return await svc.list_companies()


@router.get("/companies/{company_id}", response_model=CompanyResponse)
async def get_company(company_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    svc = InterviewService(db)
    company = await svc.get_company(company_id)
    if not company:
        raise HTTPException(404, "Company not found")
    return company


# --- Interviews ---
@router.post("/interviews", response_model=InterviewResponse, status_code=201)
async def create_interview(data: InterviewCreate, db: AsyncSession = Depends(get_db)):
    svc = InterviewService(db)
    return await svc.create_interview(data)


@router.get("/interviews", response_model=list[InterviewResponse])
async def list_interviews(
    status: str | None = None,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
):
    svc = InterviewService(db)
    from app.models import InterviewStatus
    try:
        st = InterviewStatus(status) if status else None
    except ValueError:
        allowed = ", ".join(item.value for item in InterviewStatus)
        raise HTTPException(400, f"Invalid status. Expected one of: {allowed}") from None
    return await svc.list_interviews(status=st, limit=limit)


@router.get("/interviews/{interview_id}", response_model=InterviewDetail)
async def get_interview(interview_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    svc = InterviewService(db)
    interview = await svc.get_interview(interview_id)
    if not interview:
        raise HTTPException(404, "Interview not found")
    return interview


@router.patch("/interviews/{interview_id}", response_model=InterviewResponse)
async def update_interview(
    interview_id: uuid.UUID,
    data: InterviewUpdate,
    db: AsyncSession = Depends(get_db),
):
    svc = InterviewService(db)
    interview = await svc.update_interview(interview_id, data)
    if not interview:
        raise HTTPException(404, "Interview not found")
    return interview


@router.post("/interviews/{interview_id}/start", response_model=InterviewResponse)
async def start_interview(interview_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    svc = InterviewService(db)
    interview = await svc.start_interview(interview_id)
    if not interview:
        raise HTTPException(404, "Interview not found")
    return interview


@router.post("/interviews/{interview_id}/complete", response_model=InterviewResponse)
async def complete_interview(interview_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    svc = InterviewService(db)
    eval_svc = EvaluationService(db)
    interview = await svc.complete_interview(interview_id)
    if not interview:
        raise HTTPException(404, "Interview not found")
    report = await eval_svc.generate_report(interview_id)
    if report:
        interview.hire_score = report.hire_score
    return interview


# --- Timeline ---
@router.get("/interviews/{interview_id}/timeline", response_model=list[TimelineEventResponse])
async def get_timeline(interview_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    svc = TimelineService(db)
    return await svc.get_timeline(interview_id)


@router.post("/interviews/{interview_id}/timeline", response_model=TimelineEventResponse, status_code=201)
async def add_timeline_event(
    interview_id: uuid.UUID,
    data: TimelineEventCreate,
    db: AsyncSession = Depends(get_db),
):
    svc = TimelineService(db)
    return await svc.add_event(interview_id, data)


@router.get("/interviews/{interview_id}/replay")
async def get_replay(interview_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    svc = TimelineService(db)
    return await svc.build_replay_data(interview_id)


@router.get("/interviews/{interview_id}/thinking-patterns")
async def get_thinking_patterns(interview_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    svc = TimelineService(db)
    return await svc.compute_thinking_patterns(interview_id)


# --- Reports ---
@router.get("/interviews/{interview_id}/report", response_model=RecruiterReportResponse)
async def get_report(interview_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    svc = EvaluationService(db)
    report = await svc.get_report(interview_id)
    if not report:
        raise HTTPException(404, "Report not found")
    return report


@router.post("/interviews/{interview_id}/report/generate", response_model=RecruiterReportResponse)
async def generate_report(interview_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    svc = EvaluationService(db)
    report = await svc.generate_report(interview_id, force=True)
    if not report:
        raise HTTPException(404, "Interview not found")
    return report


@router.get("/interviews/{interview_id}/hire-score")
async def get_hire_score(interview_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    svc = EvaluationService(db)
    report = await svc.get_report(interview_id)
    if not report:
        raise HTTPException(404, "Report not found")
    return svc.compute_hire_score_breakdown(report)


# --- AI ---
@router.post("/ai/question", response_model=AIQuestionResponse)
async def generate_question(data: AIQuestionRequest, db: AsyncSession = Depends(get_db)):
    ai = AIService()
    interview_svc = InterviewService(db)
    interview = await interview_svc.get_interview(data.interview_id)
    if not interview:
        raise HTTPException(404, "Interview not found")
    company_name = interview.company.name if interview.company else "Tech"
    result = await ai.generate_interview_question(
        role=interview.role,
        difficulty=interview.difficulty,
        company_name=company_name,
        context=data.context,
    )
    return AIQuestionResponse(
        question=result.get("question", ""),
        follow_up_hints=result.get("follow_up_hints", []),
    )


@router.post("/ai/analyze-code", response_model=CodeAnalysisResponse)
async def analyze_code(data: CodeAnalysisRequest):
    ai = AIService()
    result = await ai.analyze_code_edit(
        code=data.code,
        language=data.language,
        compile_error=data.compile_error,
        compile_output=data.compile_output,
    )
    return CodeAnalysisResponse(**result)


@router.post("/ai/execute", response_model=CodeExecutionResponse)
async def execute_code(data: CodeExecutionRequest):
    executor = ExecutionService()
    result = await executor.execute(data.code, data.language, data.stdin, data.test_cases)
    return CodeExecutionResponse(**result)


@router.post("/ai/voice")
async def synthesize_voice(data: VoiceRequest):
    voice = VoiceService()
    audio_b64 = await voice.synthesize_base64(data.text)
    if not audio_b64:
        return {"audio": None, "message": "Voice synthesis unavailable"}
    return {"audio": audio_b64, "format": "audio/mpeg"}


# --- Dashboard ---
@router.get("/dashboard/stats", response_model=DashboardStats)
async def dashboard_stats(db: AsyncSession = Depends(get_db)):
    svc = InterviewService(db)
    stats = await svc.get_dashboard_stats()
    return DashboardStats(**stats)


# --- WebSocket ---
@router.websocket("/ws/interview/{interview_id}")
async def websocket_interview(websocket: WebSocket, interview_id: str):
    await ws_handler.handle(websocket, interview_id)
