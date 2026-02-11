"""
Quiz routes — generate quizzes from notes via RAG + Pinecone.
"""

import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Course, Note, Quiz, User, quiz_notes
from app.schemas.schemas import QuizGenerateRequest, QuizGenerateResponse
from app.services.openai_service import async_embed_single, async_generate_quiz
from app.services.pinecone_service import async_query_vectors

router = APIRouter(prefix="/quizzes", tags=["Quizzes"])


@router.post("/generate", response_model=QuizGenerateResponse, status_code=status.HTTP_201_CREATED)
async def generate_quiz_endpoint(
    payload: QuizGenerateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Generate a quiz from selected notes:
    1. Validate course & note ownership
    2. Create a query embedding from selected notes
    3. Perform a Pinecone search filtered by note_ids
    4. Filter by concept_score >= 7 for high-quality concepts
    5. Generate MCQ + True/False questions via OpenAI
    6. Persist the quiz with M:N note associations
    """
    # ── Validate course ownership ────────────────────────
    result = await db.execute(
        select(Course).where(
            Course.id == payload.course_id,
            Course.user_id == current_user.id,
        )
    )
    course = result.scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    # ── Validate note ownership and readiness ────────────
    result = await db.execute(
        select(Note).where(
            Note.id.in_(payload.note_ids),
            Note.course_id == payload.course_id,
        )
    )
    notes = result.scalars().all()
    if len(notes) != len(payload.note_ids):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more note_ids are invalid or do not belong to this course",
        )

    not_ready = [n for n in notes if n.status != "ready"]
    if not_ready:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Notes {[n.id for n in not_ready]} are not ready yet",
        )

    # ── Build query for Pinecone ─────────────────────────
    # Use a representative query to fetch relevant chunks
    query_text = f"Key concepts and important topics from notes: {', '.join(n.title for n in notes)}"
    query_embedding = await async_embed_single(query_text)

    # ── Pinecone search filtered by note_ids ─────────────
    pinecone_filter = {
        "note_id": {"$in": payload.note_ids},
    }

    matches = await async_query_vectors(
        query_embedding=query_embedding,
        top_k=50,  # fetch plenty, we'll filter by concept_score
        filter_dict=pinecone_filter,
    )

    if not matches:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No indexed content found for the selected notes. Ensure notes are fully processed.",
        )

    # ── Filter by concept_score >= 7 ─────────────────────
    high_quality_matches = [
        m for m in matches
        if m["metadata"].get("concept_score", 0) >= 7
    ]

    # Fall back to top matches if not enough high-quality ones
    if len(high_quality_matches) < 5:
        # Sort all matches by concept_score descending, take top 15
        sorted_matches = sorted(
            matches,
            key=lambda m: m["metadata"].get("concept_score", 0),
            reverse=True,
        )
        high_quality_matches = sorted_matches[:15]

    # ── Extract context chunks ───────────────────────────
    context_chunks = [
        m["metadata"].get("text", "")
        for m in high_quality_matches
        if m["metadata"].get("text")
    ]

    if not context_chunks:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No text content found in indexed chunks",
        )

    # ── Generate quiz via OpenAI (MCQ + T/F in parallel) ─
    questions = await async_generate_quiz(
        context_chunks=context_chunks,
        num_mcq=payload.num_mcq,
        num_tf=payload.num_tf,
    )

    # ── Persist quiz ─────────────────────────────────────
    quiz = Quiz(
        course_id=payload.course_id,
        questions_json=json.dumps(questions),
    )
    db.add(quiz)
    await db.flush()
    await db.refresh(quiz)

    # Create M:N associations
    for note in notes:
        await db.execute(
            quiz_notes.insert().values(quiz_id=quiz.id, note_id=note.id)
        )

    return QuizGenerateResponse(
        quiz_id=quiz.id,
        course_id=quiz.course_id,
        questions=questions,
        created_at=quiz.created_at,
    )


@router.get("/", response_model=List[QuizGenerateResponse])
async def list_quizzes(
    course_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all quizzes for a specific course."""
    # Validate course ownership
    result = await db.execute(
        select(Course).where(
            Course.id == course_id,
            Course.user_id == current_user.id,
        )
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    result = await db.execute(
        select(Quiz)
        .where(Quiz.course_id == course_id)
        .order_by(Quiz.created_at.desc())
    )
    quizzes = result.scalars().all()

    return [
        QuizGenerateResponse(
            quiz_id=q.id,
            course_id=q.course_id,
            questions=json.loads(q.questions_json),
            created_at=q.created_at,
        )
        for q in quizzes
    ]
