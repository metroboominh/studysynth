"""
Notes routes — upload, list, get, and summary generation.
Notes are per-user within a course: each user uploads and sees only their own notes.
Any enrolled user can upload notes.
"""

from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Course, Note, NoteContent, NoteStatus, Summary, User, UserCourse  # noqa: F401
from app.schemas.schemas import NoteResponse, NoteUploadResponse, SummaryResponse
from app.services.s3_service import upload_file_to_s3, generate_presigned_url
from app.services.openai_service import async_generate_summary
from app.tasks.ingestion import process_note

router = APIRouter(prefix="/notes", tags=["Notes"])


async def _require_enrolled(db: AsyncSession, user_id: int, course_id: int) -> UserCourse:
    result = await db.execute(
        select(UserCourse).where(
            UserCourse.user_id == user_id,
            UserCourse.course_id == course_id,
        )
    )
    enrollment = result.scalar_one_or_none()
    if enrollment is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enrolled in this course")
    return enrollment


@router.post("/upload", response_model=NoteUploadResponse, status_code=status.HTTP_202_ACCEPTED)
async def upload_note(
    course_id: int = Form(...),
    title: str = Form(...),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Upload a PDF note. Any enrolled user can upload their own notes."""
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only PDF files are supported")

    await _require_enrolled(db, current_user.id, course_id)

    result = await db.execute(select(Course).where(Course.id == course_id))
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    file_content = await file.read()
    s3_url = upload_file_to_s3(
        file_content=file_content,
        original_filename=file.filename,
        user_id=current_user.id,
        course_id=course_id,
    )

    note = Note(
        course_id=course_id,
        user_id=current_user.id,
        title=title,
        s3_url=s3_url,
        status=NoteStatus.PROCESSING,
    )
    db.add(note)
    await db.flush()
    await db.refresh(note)

    process_note.delay(note_id=note.id, user_id=current_user.id, course_id=course_id)

    return NoteUploadResponse(
        note_id=note.id,
        status="processing",
        message="File uploaded successfully. Processing has started.",
    )


@router.get("/", response_model=List[NoteResponse])
async def list_notes(
    course_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List the current user's notes for a course."""
    await _require_enrolled(db, current_user.id, course_id)

    result = await db.execute(
        select(Note)
        .where(Note.course_id == course_id, Note.user_id == current_user.id)
        .order_by(Note.created_at.desc())
    )
    return result.scalars().all()


@router.get("/{note_id}/pdf-url")
async def get_note_pdf_url(
    note_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return a short-lived presigned S3 URL to download the PDF."""
    result = await db.execute(
        select(Note).where(Note.id == note_id, Note.user_id == current_user.id)
    )
    note = result.scalar_one_or_none()
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")
    if not note.s3_url:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No PDF for this note")
    await _require_enrolled(db, current_user.id, note.course_id)
    return {"url": generate_presigned_url(note.s3_url)}


@router.get("/{note_id}", response_model=NoteResponse)
async def get_note(
    note_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get a specific note. Must belong to the current user."""
    result = await db.execute(
        select(Note).where(Note.id == note_id, Note.user_id == current_user.id)
    )
    note = result.scalar_one_or_none()
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")

    await _require_enrolled(db, current_user.id, note.course_id)
    return note


@router.get("/{note_id}/summary", response_model=SummaryResponse)
async def get_note_summary(
    note_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generate or retrieve a summary. Note must belong to the current user."""
    result = await db.execute(
        select(Note).where(Note.id == note_id, Note.user_id == current_user.id)
    )
    note = result.scalar_one_or_none()
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")

    await _require_enrolled(db, current_user.id, note.course_id)

    if note.status != NoteStatus.READY:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Note is still {note.status.value}. Please wait for processing to complete.",
        )

    result = await db.execute(
        select(Summary).where(Summary.note_id == note_id).order_by(Summary.created_at.desc())
    )
    existing = result.scalar_one_or_none()
    if existing:
        return existing

    result = await db.execute(select(NoteContent).where(NoteContent.note_id == note_id))
    note_content = result.scalar_one_or_none()
    if note_content is None or not note_content.full_text_markdown:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note content not found.")

    summary_text = await async_generate_summary(note_content.full_text_markdown)
    summary = Summary(note_id=note_id, content=summary_text)
    db.add(summary)
    await db.flush()
    await db.refresh(summary)
    return summary
