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
    is_teacher: bool = False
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
    title: str
    created_by: Optional[int]
    created_at: datetime

    model_config = {"from_attributes": True}


class CourseAvailableResponse(BaseModel):
    id: int
    title: str
    created_at: datetime
    enrolled: bool
    member_count: int

    model_config = {"from_attributes": True}


class EnrollResponse(BaseModel):
    course_id: int


# ── Admin stats ───────────────────────────────────────────
class StudentTopicStat(BaseModel):
    topic: str
    total: int
    correct: int
    accuracy: float


class StudentStats(BaseModel):
    user_id: int
    full_name: Optional[str]
    email: str
    topic_stats: List[StudentTopicStat]


# ═══════════════════════════════════════════════════════════
# NOTES
# ═══════════════════════════════════════════════════════════
class NoteResponse(BaseModel):
    id: int
    course_id: int
    user_id: Optional[int]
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
    weak_topics: Optional[List[str]] = None


class QuizGenerateResponse(BaseModel):
    quiz_id: int
    course_id: int
    user_id: int = 0
    note_ids: List[int] = []
    questions: List[dict]  # mix of MCQ and TrueFalse
    created_at: datetime

    model_config = {"from_attributes": True}


class QuizSubmitAnswer(BaseModel):
    question_index: int
    user_answer: str  # label string: "A"/"B"/"C"/"D" or "True"/"False"


class QuizSubmitRequest(BaseModel):
    answers: List[QuizSubmitAnswer]


class QuizSubmitResponse(BaseModel):
    attempt_id: int
    score: float        # 0.0 – 1.0
    correct: int
    total: int


class TopicStat(BaseModel):
    topic: str
    total: int
    correct: int
    accuracy: float


class AttemptQuestionDetail(BaseModel):
    question_index: int
    topic: str
    question: str
    type: str                       # "mcq" or "true_false"
    options: Optional[List[dict]]   # MCQ options, None for T/F
    user_answer: str
    correct_answer: str
    is_correct: bool
    explanation: str


class AttemptDetail(BaseModel):
    attempt_id: int
    score: float
    correct: int
    total: int
    completed_at: datetime
    questions: List[AttemptQuestionDetail]


# ═══════════════════════════════════════════════════════════
# ENRICHMENT (internal, used by ingestion pipeline)
# ═══════════════════════════════════════════════════════════
class ChunkEnrichment(BaseModel):
    concept_score: int = Field(ge=1, le=10)
    keywords: List[str] = Field(min_length=3, max_length=3)
