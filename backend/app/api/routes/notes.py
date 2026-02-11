"""
Notes routes — upload, list, get, and summary generation.
"""

from typing import List

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Course, Note, NoteContent, NoteStatus, Summary, User
from app.schemas.schemas import NoteResponse, NoteUploadResponse, SummaryResponse
from app.services.s3_service import upload_file_to_s3
from app.services.openai_service import async_generate_summary
from app.tasks.ingestion import process_note

router = APIRouter(prefix="/notes", tags=["Notes"])


# ═══════════════════════════════════════════════════════════
# POST /upload — Receive file, save to S3, trigger pipeline
# ═══════════════════════════════════════════════════════════
@router.post("/upload", response_model=NoteUploadResponse, status_code=status.HTTP_202_ACCEPTED)
async def upload_note(
    course_id: int = Form(...),
    title: str = Form(...),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Upload a PDF note:
    1. Validate course ownership
    2. Upload file to S3
    3. Create Note record (status=processing)
    4. Dispatch Celery ingestion task
    """
    # Validate file type
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files are supported",
        )

    # Validate course ownership
    result = await db.execute(
        select(Course).where(Course.id == course_id, Course.user_id == current_user.id)
    )
    course = result.scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    # Read file content
    file_content = await file.read()

    # Upload to S3
    s3_url = upload_file_to_s3(
        file_content=file_content,
        original_filename=file.filename,
        user_id=current_user.id,
        course_id=course_id,
    )

    # Create Note record
    note = Note(
        course_id=course_id,
        title=title,
        s3_url=s3_url,
        status=NoteStatus.PROCESSING,
    )
    db.add(note)
    await db.flush()
    await db.refresh(note)

    # Dispatch Celery task
    process_note.delay(
        note_id=note.id,
        user_id=current_user.id,
        course_id=course_id,
    )

    return NoteUploadResponse(
        note_id=note.id,
        status="processing",
        message="File uploaded successfully. Processing has started.",
    )


# ═══════════════════════════════════════════════════════════
# GET /notes — List notes for a course
# ═══════════════════════════════════════════════════════════
@router.get("/", response_model=List[NoteResponse])
async def list_notes(
    course_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all notes for a specific course."""
    # Validate course ownership
    result = await db.execute(
        select(Course).where(Course.id == course_id, Course.user_id == current_user.id)
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    result = await db.execute(
        select(Note)
        .where(Note.course_id == course_id)
        .order_by(Note.created_at.desc())
    )
    return result.scalars().all()


# ═══════════════════════════════════════════════════════════
# GET /notes/{id} — Get a single note
# ═══════════════════════════════════════════════════════════
@router.get("/{note_id}", response_model=NoteResponse)
async def get_note(
    note_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get a specific note by ID."""
    result = await db.execute(
        select(Note)
        .join(Course)
        .where(Note.id == note_id, Course.user_id == current_user.id)
    )
    note = result.scalar_one_or_none()
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")
    return note


# ═══════════════════════════════════════════════════════════
# GET /notes/{id}/summary — Generate or retrieve summary
# ═══════════════════════════════════════════════════════════
@router.get("/{note_id}/summary", response_model=SummaryResponse)
async def get_note_summary(
    note_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    If a summary exists, return it.
    Otherwise, retrieve full_text_markdown from NoteContents
    and generate a structured summary using RAG.
    """
    # Validate note ownership
    result = await db.execute(
        select(Note)
        .join(Course)
        .where(Note.id == note_id, Course.user_id == current_user.id)
    )
    note = result.scalar_one_or_none()
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")

    if note.status != NoteStatus.READY:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Note is still {note.status.value}. Please wait for processing to complete.",
        )

    # Check for existing summary
    result = await db.execute(
        select(Summary).where(Summary.note_id == note_id).order_by(Summary.created_at.desc())
    )
    existing_summary = result.scalar_one_or_none()
    if existing_summary:
        return existing_summary

    # No existing summary — generate one
    result = await db.execute(
        select(NoteContent).where(NoteContent.note_id == note_id)
    )
    note_content = result.scalar_one_or_none()
    if note_content is None or not note_content.full_text_markdown:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Note content not found. The file may not have been processed yet.",
        )

    # Generate summary via OpenAI
    summary_text = await async_generate_summary(note_content.full_text_markdown)

    # Persist the summary
    summary = Summary(
        note_id=note_id,
        content=summary_text,
    )
    db.add(summary)
    await db.flush()
    await db.refresh(summary)

    return summary
