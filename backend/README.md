# StudySynth Backend

AI-Powered Learning Platform — RAG-based study assistant built with FastAPI, PostgreSQL, Pinecone, Celery, and OpenAI.

## Architecture Overview

```
backend/
├── alembic/                    # Database migrations
│   ├── versions/               # Migration scripts
│   ├── env.py                  # Alembic environment config
│   └── script.py.mako          # Migration template
├── app/
│   ├── api/
│   │   └── routes/
│   │       ├── auth.py         # POST /register, POST /login
│   │       ├── courses.py      # CRUD /courses
│   │       ├── notes.py        # POST /upload, GET /notes/{id}/summary
│   │       └── quizzes.py      # POST /quizzes/generate, GET /quizzes
│   ├── core/
│   │   ├── celery_app.py       # Celery instance & config
│   │   ├── config.py           # Pydantic Settings (env vars)
│   │   ├── database.py         # Async + Sync SQLAlchemy engines
│   │   └── security.py         # JWT auth & password hashing
│   ├── models/
│   │   └── models.py           # SQLAlchemy ORM models
│   ├── schemas/
│   │   └── schemas.py          # Pydantic request/response schemas
│   ├── services/
│   │   ├── openai_service.py   # Enrichment, embedding, summary, quiz gen
│   │   ├── pinecone_service.py # Vector upsert & query
│   │   └── s3_service.py       # S3 upload & download
│   ├── tasks/
│   │   └── ingestion.py        # Celery ingestion pipeline (5 stages)
│   └── main.py                 # FastAPI app entry point
├── alembic.ini                 # Alembic config
├── requirements.txt            # Python dependencies
├── .env.example                # Environment variable template
└── README.md                   # This file
```

## Database Schema (Vertically Partitioned)

```
┌──────────┐     ┌───────────┐     ┌──────────┐
│  users   │────<│  courses  │────<│  notes   │
└──────────┘     └───────────┘     └────┬─────┘
                       │                │
                       │          ┌─────┴──────┐
                       │          │note_contents│  ← 1:1 vertical partition
                       │          └────────────┘
                       │                │
                  ┌────┴────┐    ┌──────┴─────┐
                  │ quizzes │───<│ quiz_notes │  ← M:N bridge
                  └─────────┘    └────────────┘
                                       │
                                 ┌─────┴─────┐
                                 │ summaries │
                                 └───────────┘
```

## Ingestion Pipeline (Celery Task)

```
PDF Upload ──► S3 ──► Celery Task
                         │
                    ┌────┴────────────────────────────────────────────┐
                    │ Stage 1: Extraction (PyMuPDF4LLM → Markdown)    │
                    │ Stage 2: Chunking (1000 chars, 150 overlap)     │
                    │ Stage 3: Enrichment (GPT-4o-mini → scores)      │
                    │ Stage 4: Vectorization (text-embedding-3-small) │
                    │ Stage 5: Upsert (Pinecone + metadata)           │
                    └─────────────────────────────────────────────────┘
```

## API Endpoints

### Auth

| Method | Endpoint                | Description         |
| ------ | ----------------------- | ------------------- |
| POST   | `/api/v1/auth/register` | Register a new user |
| POST   | `/api/v1/auth/login`    | Login → JWT token   |

### Courses

| Method | Endpoint               | Description           |
| ------ | ---------------------- | --------------------- |
| POST   | `/api/v1/courses/`     | Create a course       |
| GET    | `/api/v1/courses/`     | List user's courses   |
| GET    | `/api/v1/courses/{id}` | Get a specific course |
| DELETE | `/api/v1/courses/{id}` | Delete a course       |

### Notes

| Method | Endpoint                     | Description                |
| ------ | ---------------------------- | -------------------------- |
| POST   | `/api/v1/notes/upload`       | Upload PDF → S3 → pipeline |
| GET    | `/api/v1/notes/?course_id=X` | List notes for a course    |
| GET    | `/api/v1/notes/{id}`         | Get note metadata          |
| GET    | `/api/v1/notes/{id}/summary` | Get/generate summary (RAG) |

### Quizzes

| Method | Endpoint                       | Description                    |
| ------ | ------------------------------ | ------------------------------ |
| POST   | `/api/v1/quizzes/generate`     | Generate quiz from notes (RAG) |
| GET    | `/api/v1/quizzes/?course_id=X` | List quizzes for a course      |

## Getting Started

### 1. Prerequisites

- Python 3.11+
- PostgreSQL 15+
- Redis 7+
- AWS S3 bucket
- OpenAI API key
- Pinecone account & API key

### 2. Setup

```bash
# Create virtual environment
python -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy env template and fill in your values
cp .env.example .env

# Run database migrations
alembic upgrade head

# Start the API server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Start Celery worker (separate terminal)
celery -A app.core.celery_app worker --loglevel=info
```

### 3. Interactive API Docs

Once running, visit:

- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

## Design Decisions

1. **Vertical Partitioning**: `NoteContent` is separated from `Note` to avoid loading large markdown text when only metadata is needed.

2. **Dual SQLAlchemy Engines**: Async engine for FastAPI routes, sync engine for Celery workers (Celery doesn't natively support async).

3. **Strict JSON Mode**: All OpenAI calls use `response_format={"type": "json_object"}` to guarantee parseable output.

4. **Concept Score Filtering**: Quiz generation filters Pinecone results by `concept_score >= 7` to focus on the most important concepts.

5. **Lazy Summary Generation**: Summaries are generated on first request and cached in the database for subsequent calls.
