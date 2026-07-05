# Intervue AI

**The AI Interview Operating System**

Instead of grading only the final solution, Intervue AI reconstructs the candidate's thinking process from live code edits, compile errors, pauses, and interview responses.

![Intervue AI](https://img.shields.io/badge/Intervue-AI-indigo?style=for-the-badge)
![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-green?style=flat-square)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-blue?style=flat-square)

## Features

- **Company Picker** — Interview styled for OpenAI, Google, Meta, Stripe, Netflix
- **Voice Interviewer** — AI-driven questions with ElevenLabs text-to-speech
- **Live Coding** — Monaco editor with real-time WebSocket sync
- **Code Edit Tracking** — Every keystroke captured on the timeline
- **Compile Error Detection** — Python syntax validation with inline feedback
- **Thinking Process Reconstruction** — OpenAI analyzes edit patterns and reasoning
- **Recruiter Reports** — Hire score, strengths, weaknesses, timeline highlights
- **Replay Timeline** — Scrub through the full interview session
- **Live Dashboard** — Pipeline metrics and active interview monitoring

## Architecture

```
┌─────────────────┐     WebSocket      ┌──────────────────┐
│  Next.js Frontend│◄──────────────────►│  FastAPI Backend │
│  (Port 3000)    │     REST API       │  (Port 8000)     │
└─────────────────┘                    └────────┬─────────┘
                                                │
                                    ┌───────────┼───────────┐
                                    │           │           │
                              PostgreSQL    OpenAI     ElevenLabs
                              (Port 5432)              Exa
```

### Backend Services

| Service | Description |
|---------|-------------|
| `InterviewService` | CRUD, company seeding, dashboard stats |
| `TimelineService` | Event tracking, replay data, thinking patterns |
| `EvaluationService` | Recruiter report generation, hire score breakdown |
| `AIService` | OpenAI questions, code analysis, compile detection |
| `VoiceService` | ElevenLabs TTS for voice interviewer |
| `WebSocketHandler` | Real-time code sync, live analysis broadcast |

### Pages

| Route | Description |
|-------|-------------|
| `/` | Landing page |
| `/dashboard` | Live pipeline overview |
| `/interview` | Live coding interview session |
| `/replay` | Timeline replay with code evolution |
| `/reports` | AI-generated recruiter reports |
| `/settings` | API key and preference configuration |

## Quick Start

### Prerequisites

- Docker & Docker Compose
- Node.js 20+ (for local frontend dev)
- Python 3.12+ (for local backend dev)

### 1. Clone and configure

```bash
cp .env.example .env
# Edit .env with your API keys (OpenAI, ElevenLabs, Exa)
```

### 2. Run with Docker

```bash
docker compose up --build
```

- Frontend: http://localhost:3000
- Backend API: http://localhost:8000
- API Docs: http://localhost:8000/docs

### 3. Local development (without Docker)

**Backend:**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Start PostgreSQL locally or use Docker for DB only:
docker compose up db -d

export DATABASE_URL=postgresql+asyncpg://intervue:intervue_secret@localhost:5432/intervue_ai
uvicorn app.main:app --reload --port 8000
```

**Frontend:**

```bash
cd frontend
npm install
npm run dev
```

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `OPENAI_API_KEY` | OpenAI API key for AI features | Recommended |
| `ELEVENLABS_API_KEY` | ElevenLabs key for voice interviewer | Optional |
| `EXA_API_KEY` | Exa key for company research | Optional |
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `SECRET_KEY` | Application secret key | Yes |
| `NEXT_PUBLIC_API_URL` | Backend URL for frontend | Yes |
| `NEXT_PUBLIC_WS_URL` | WebSocket URL for frontend | Yes |

## API Endpoints

```
GET    /api/v1/health
GET    /api/v1/companies
POST   /api/v1/interviews
GET    /api/v1/interviews/{id}
POST   /api/v1/interviews/{id}/start
POST   /api/v1/interviews/{id}/complete
GET    /api/v1/interviews/{id}/timeline
GET    /api/v1/interviews/{id}/replay
GET    /api/v1/interviews/{id}/report
POST   /api/v1/interviews/{id}/report/generate
GET    /api/v1/interviews/{id}/hire-score
POST   /api/v1/ai/question
POST   /api/v1/ai/analyze-code
POST   /api/v1/ai/voice
GET    /api/v1/dashboard/stats
WS     /api/v1/ws/interview/{id}
```

## WebSocket Protocol

Connect to `ws://localhost:8000/api/v1/ws/interview/{interview_id}`.

**Client → Server:**

```json
{ "type": "code_edit", "code": "...", "language": "python" }
{ "type": "run_code", "code": "...", "language": "python" }
{ "type": "ai_question", "context": "..." }
{ "type": "candidate_response", "text": "..." }
{ "type": "thinking_pause", "duration": 30 }
```

**Server → Client:**

```json
{ "type": "code_analysis", "analysis": {...}, "compile_errors": {...} }
{ "type": "ai_question", "question": "...", "hints": [...] }
{ "type": "run_result", "success": true }
```

## Project Structure

```
Interview_ai/
├── docker-compose.yml
├── .env.example
├── README.md
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── main.py
│       ├── config.py
│       ├── database.py
│       ├── models/
│       ├── schemas/
│       ├── api/routes.py
│       ├── services/
│       │   ├── interview_service.py
│       │   ├── timeline_service.py
│       │   ├── ai_service.py
│       │   ├── evaluation_service.py
│       │   └── voice_service.py
│       └── websocket/handler.py
└── frontend/
    ├── Dockerfile
    ├── package.json
    └── src/
        ├── app/
        │   ├── page.tsx          (Landing)
        │   ├── dashboard/
        │   ├── interview/
        │   ├── replay/
        │   ├── reports/
        │   └── settings/
        ├── components/
        ├── hooks/
        └── lib/
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 15, TypeScript, Tailwind CSS, shadcn/ui, Framer Motion |
| Editor | Monaco Editor |
| Backend | FastAPI, SQLAlchemy 2.0, asyncpg |
| Database | PostgreSQL 16 |
| Real-time | WebSockets |
| AI | OpenAI GPT-4o |
| Voice | ElevenLabs |
| Research | Exa |
| Infrastructure | Docker Compose |

## License

MIT
