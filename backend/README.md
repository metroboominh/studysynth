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
├── docker-compose.yml          # PostgreSQL & Redis containers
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

- **Python 3.9+**
- **Docker & Docker Compose** — [Install Docker Desktop](https://www.docker.com/products/docker-desktop/)
- **AWS Account** — for S3 file storage
- **OpenAI Account** — for GPT-4o-mini & embeddings
- **Pinecone Account** — for vector database (free tier works)

### 2. Clone & Install

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate        # macOS / Linux
# venv\Scripts\activate         # Windows

# Install dependencies
pip install -r requirements.txt
```

### 3. Start PostgreSQL & Redis (Docker)

```bash
docker compose up -d
```

This spins up:

| Service       | Container             | Port             |
| ------------- | --------------------- | ---------------- |
| PostgreSQL 16 | `studysynth-postgres` | `localhost:5432` |
| Redis 7       | `studysynth-redis`    | `localhost:6379` |

Verify they're running:

```bash
docker compose ps
# Both should show status "healthy"
```

### 4. Configure Environment Variables

```bash
cp .env.example .env
```

Open `.env` and fill in the following values:

#### Database & Redis (pre-set for Docker — no changes needed)

```env
DATABASE_URL=postgresql+asyncpg://postgres:password@localhost:5432/studysynth
DATABASE_URL_SYNC=postgresql+psycopg2://postgres:password@localhost:5432/studysynth
CELERY_BROKER_URL=redis://localhost:6379/0
CELERY_RESULT_BACKEND=redis://localhost:6379/1
```

#### AWS S3

1. Go to [AWS IAM Console](https://console.aws.amazon.com/iam/) → Create a user with `AmazonS3FullAccess` policy
2. Under the user's **Security Credentials** tab → Create an **Access Key** (choose "Application running outside AWS")
3. Go to [S3 Console](https://s3.console.aws.amazon.com/s3/) → **Create a bucket**

```env
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=wJal...
AWS_S3_BUCKET_NAME=your-bucket-name
AWS_S3_REGION=ap-southeast-1
```

#### OpenAI

1. Go to [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
2. Click **"+ Create new secret key"** and copy it

```env
OPENAI_API_KEY=sk-proj-...
```

#### Pinecone

1. Go to [app.pinecone.io](https://app.pinecone.io/) → Sign up (free tier available)
2. Copy your **API Key** from the API Keys page
3. **Create an Index**: name = `studysynth-notes`, dimensions = `1536`, metric = `cosine`, type = Serverless

```env
PINECONE_API_KEY=pcsk_...
PINECONE_INDEX_NAME=studysynth-notes
PINECONE_ENVIRONMENT=us-east-1
```

#### Auth Secret

Generate a random secret key:

```bash
openssl rand -hex 32
```

```env
SECRET_KEY=<paste-generated-key-here>
```

### 5. Run the Backend

You need **two terminals** running side by side:

**Terminal 1 — API Server:**

```bash
cd backend && source venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

**Terminal 2 — Celery Worker** (processes PDF uploads in background):

```bash
cd backend && source venv/bin/activate
celery -A app.core.celery_app worker --loglevel=info
```

### 6. Test the API

- **Swagger UI**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc**: [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **Postman**: Import `StudySynth_API.postman_collection.json` from this directory

#### Quick Test Flow

1. `POST /api/v1/auth/register` — create a user
2. `POST /api/v1/auth/login` — get JWT token
3. `POST /api/v1/courses/` — create a course
4. `POST /api/v1/notes/upload` — upload a PDF (triggers ingestion pipeline)
5. `GET /api/v1/notes/{id}` — poll status until `"status": "ready"`
6. `GET /api/v1/notes/{id}/summary` — generate AI summary
7. `POST /api/v1/quizzes/generate` — generate quiz questions from notes

## Common Commands

```bash
# Start Docker services
docker compose up -d

# Stop Docker services (data persists)
docker compose down

# Full reset — deletes all database & Redis data
docker compose down -v && docker compose up -d

# Reset Pinecone vectors only
source venv/bin/activate && python -c "
from app.services.pinecone_service import _get_index
_get_index().delete(delete_all=True)
print('Pinecone reset complete')
"
```

## Design Decisions

1. **Vertical Partitioning**: `NoteContent` is separated from `Note` to avoid loading large markdown text when only metadata is needed.

2. **Dual SQLAlchemy Engines**: Async engine for FastAPI routes, sync engine for Celery workers (Celery doesn't natively support async).

3. **Strict JSON Mode**: All OpenAI calls use `response_format={"type": "json_object"}` to guarantee parseable output.

4. **Concept Score Filtering**: Quiz generation filters Pinecone results by `concept_score >= 7` to focus on the most important concepts.

5. **Lazy Summary Generation**: Summaries are generated on first request and cached in the database for subsequent calls.

6. **Docker for Infrastructure**: PostgreSQL and Redis run in Docker containers for easy setup and reproducible environments across machines.
