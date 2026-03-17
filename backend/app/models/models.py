"""
SQLAlchemy ORM models — vertically partitioned schema.

Tables:
  - users
  - courses
  - notes           (lightweight metadata)
  - note_contents   (1:1 heavy text, vertically partitioned)
  - quizzes
  - quiz_notes      (M:N bridge)
  - summaries
"""

import enum
from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    Table,
)
from sqlalchemy.orm import relationship

from app.core.database import Base


# ── Enums ─────────────────────────────────────────────────
class NoteStatus(str, enum.Enum):
    PROCESSING = "processing"
    READY = "ready"
    ERROR = "error"


# ── Many-to-Many bridge: quiz_notes ──────────────────────
quiz_notes = Table(
    "quiz_notes",
    Base.metadata,
    Column("quiz_id", Integer, ForeignKey("quizzes.id", ondelete="CASCADE"), primary_key=True),
    Column("note_id", Integer, ForeignKey("notes.id", ondelete="CASCADE"), primary_key=True),
)


# ── Users ─────────────────────────────────────────────────
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=True)
    full_name = Column(String(255), nullable=True)
    google_id = Column(String(255), unique=True, nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationships
    courses = relationship("Course", back_populates="user", cascade="all, delete-orphan")


# ── Courses ───────────────────────────────────────────────
class Course(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    # Relationships
    user = relationship("User", back_populates="courses")
    notes = relationship("Note", back_populates="course", cascade="all, delete-orphan")
    quizzes = relationship("Quiz", back_populates="course", cascade="all, delete-orphan")


# ── Notes (lightweight metadata) ─────────────────────────
class Note(Base):
    __tablename__ = "notes"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    s3_url = Column(String(1024), nullable=True)
    status = Column(
        Enum(NoteStatus, name="note_status"),
        default=NoteStatus.PROCESSING,
        nullable=False,
    )
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    # Relationships
    course = relationship("Course", back_populates="notes")
    content = relationship(
        "NoteContent",
        back_populates="note",
        uselist=False,
        cascade="all, delete-orphan",
    )
    summaries = relationship("Summary", back_populates="note", cascade="all, delete-orphan")
    quizzes = relationship("Quiz", secondary=quiz_notes, back_populates="notes")


# ── NoteContents (vertically partitioned — heavy text) ───
class NoteContent(Base):
    __tablename__ = "note_contents"

    note_id = Column(
        Integer,
        ForeignKey("notes.id", ondelete="CASCADE"),
        primary_key=True,
    )
    full_text_markdown = Column(Text, nullable=False, default="")

    # Relationships
    note = relationship("Note", back_populates="content")


# ── Quizzes ───────────────────────────────────────────────
class Quiz(Base):
    __tablename__ = "quizzes"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    questions_json = Column(Text, nullable=False, default="[]")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    # Relationships
    course = relationship("Course", back_populates="quizzes")
    notes = relationship("Note", secondary=quiz_notes, back_populates="quizzes")


# ── Summaries ─────────────────────────────────────────────
class Summary(Base):
    __tablename__ = "summaries"

    id = Column(Integer, primary_key=True, index=True)
    note_id = Column(Integer, ForeignKey("notes.id", ondelete="CASCADE"), nullable=False, index=True)
    content = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    # Relationships
    note = relationship("Note", back_populates="summaries")
