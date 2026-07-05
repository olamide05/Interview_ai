import uuid
from datetime import datetime
from enum import Enum as PyEnum

from sqlalchemy import (
    String, Text, Integer, Float, DateTime, ForeignKey, JSON, Enum, Uuid
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class InterviewStatus(str, PyEnum):
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class EventType(str, PyEnum):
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


class Company(Base):
    __tablename__ = "companies"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    slug: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    logo_url: Mapped[str | None] = mapped_column(String(512))
    description: Mapped[str | None] = mapped_column(Text)
    tech_stack: Mapped[list | None] = mapped_column(JSON, default=list)
    interview_style: Mapped[str | None] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    interviews: Mapped[list["Interview"]] = relationship(back_populates="company")


class Interview(Base):
    __tablename__ = "interviews"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    company_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("companies.id"))
    candidate_name: Mapped[str] = mapped_column(String(255), nullable=False)
    candidate_email: Mapped[str | None] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(255), nullable=False)
    difficulty: Mapped[str] = mapped_column(String(50), default="medium")
    status: Mapped[InterviewStatus] = mapped_column(
        Enum(InterviewStatus, native_enum=False), default=InterviewStatus.SCHEDULED
    )
    problem_title: Mapped[str | None] = mapped_column(String(255))
    problem_description: Mapped[str | None] = mapped_column(Text)
    starter_code: Mapped[str | None] = mapped_column(Text)
    test_cases: Mapped[list | None] = mapped_column(JSON, default=list)
    language: Mapped[str] = mapped_column(String(50), default="python")
    hire_score: Mapped[float | None] = mapped_column(Float)
    started_at: Mapped[datetime | None] = mapped_column(DateTime)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    company: Mapped["Company"] = relationship(back_populates="interviews")
    timeline_events: Mapped[list["TimelineEvent"]] = relationship(
        back_populates="interview", order_by="TimelineEvent.timestamp"
    )
    report: Mapped["RecruiterReport | None"] = relationship(back_populates="interview", uselist=False)


class TimelineEvent(Base):
    __tablename__ = "timeline_events"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    interview_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("interviews.id"))
    event_type: Mapped[EventType] = mapped_column(
        Enum(EventType, native_enum=False), nullable=False
    )
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    elapsed_seconds: Mapped[int] = mapped_column(Integer, default=0)
    payload: Mapped[dict | None] = mapped_column(JSON, default=dict)
    code_snapshot: Mapped[str | None] = mapped_column(Text)
    ai_analysis: Mapped[str | None] = mapped_column(Text)

    interview: Mapped["Interview"] = relationship(back_populates="timeline_events")


class RecruiterReport(Base):
    __tablename__ = "recruiter_reports"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    interview_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("interviews.id"), unique=True
    )
    hire_score: Mapped[float] = mapped_column(Float, default=0.0)
    recommendation: Mapped[str] = mapped_column(String(50), default="pending")
    summary: Mapped[str | None] = mapped_column(Text)
    strengths: Mapped[list | None] = mapped_column(JSON, default=list)
    weaknesses: Mapped[list | None] = mapped_column(JSON, default=list)
    thinking_process: Mapped[str | None] = mapped_column(Text)
    code_quality_score: Mapped[float | None] = mapped_column(Float)
    problem_solving_score: Mapped[float | None] = mapped_column(Float)
    communication_score: Mapped[float | None] = mapped_column(Float)
    debug_ability_score: Mapped[float | None] = mapped_column(Float)
    timeline_highlights: Mapped[list | None] = mapped_column(JSON, default=list)
    raw_evaluation: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    interview: Mapped["Interview"] = relationship(back_populates="report")
