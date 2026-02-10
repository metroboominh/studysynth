"""
Pydantic schemas for request / response validation.
"""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, EmailStr, Field


# ═══════════════════════════════════════════════════════════
# AUTH
# ═══════════════════════════════════════════════════════════
class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: Optional[str] = None


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: Optional[str]
    created_at: datetime

    model_config = {"from_attributes": True}


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


# ═══════════════════════════════════════════════════════════
# COURSES
# ═══════════════════════════════════════════════════════════
class CourseCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)


class CourseResponse(BaseModel):
    id: int
    user_id: int
    title: str
    created_at: datetime

    model_config = {"from_attributes": True}


# ═══════════════════════════════════════════════════════════
# NOTES
# ═══════════════════════════════════════════════════════════
class NoteResponse(BaseModel):
    id: int
    course_id: int
    title: str
    s3_url: Optional[str]
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class NoteUploadResponse(BaseModel):
    note_id: int
    status: str
    message: str


# ═══════════════════════════════════════════════════════════
# SUMMARIES
# ═══════════════════════════════════════════════════════════
class SummaryResponse(BaseModel):
    id: int
    note_id: int
    content: str
    created_at: datetime

    model_config = {"from_attributes": True}


# ═══════════════════════════════════════════════════════════
# QUIZZES
# ═══════════════════════════════════════════════════════════

# ── Individual question types ─────────────────────────────
class MCQOption(BaseModel):
    label: str  # "A", "B", "C", "D"
    text: str


class MCQQuestion(BaseModel):
    type: str = "mcq"
    question: str
    options: List[MCQOption]
    correct_answer: str  # the label, e.g. "B"
    explanation: str


class TrueFalseQuestion(BaseModel):
    type: str = "true_false"
    question: str
    correct_answer: bool
    explanation: str


class QuizGenerateRequest(BaseModel):
    course_id: int
    note_ids: List[int] = Field(min_length=1)
    num_mcq: int = Field(default=5, ge=1, le=20)
    num_tf: int = Field(default=3, ge=1, le=20)


class QuizGenerateResponse(BaseModel):
    quiz_id: int
    course_id: int
    questions: List[dict]  # mix of MCQ and TrueFalse
    created_at: datetime

    model_config = {"from_attributes": True}


# ═══════════════════════════════════════════════════════════
# ENRICHMENT (internal, used by ingestion pipeline)
# ═══════════════════════════════════════════════════════════
class ChunkEnrichment(BaseModel):
    concept_score: int = Field(ge=1, le=10)
    keywords: List[str] = Field(min_length=3, max_length=3)
