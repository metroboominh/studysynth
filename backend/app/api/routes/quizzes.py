"""
Quiz routes — generate quizzes from notes via RAG + Pinecone.
"""

import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Course, Note, Quiz, QuizAttempt, QuestionAttempt, User, UserCourse, quiz_notes
from app.schemas.schemas import (
    AttemptDetail, AttemptQuestionDetail,
    QuizGenerateRequest, QuizGenerateResponse,
    QuizSubmitRequest, QuizSubmitResponse,
)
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
    # ── Validate enrollment ───────────────────────────────
    enrollment = await db.execute(
        select(UserCourse).where(
            UserCourse.user_id == current_user.id,
            UserCourse.course_id == payload.course_id,
        )
    )
    if enrollment.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enrolled in this course")

    result = await db.execute(select(Course).where(Course.id == payload.course_id))
    course = result.scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    # ── Validate notes belong to this course and current user ─
    result = await db.execute(
        select(Note).where(
            Note.id.in_(payload.note_ids),
            Note.course_id == payload.course_id,
            Note.user_id == current_user.id,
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
        weak_topics=payload.weak_topics or [],
    )

    # ── Persist quiz ─────────────────────────────────────
    quiz = Quiz(
        course_id=payload.course_id,
        user_id=current_user.id,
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
        user_id=quiz.user_id,
        note_ids=[n.id for n in notes],
        questions=questions,
        created_at=quiz.created_at,
    )


@router.get("/", response_model=List[QuizGenerateResponse])
async def list_quizzes(
    course_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all quizzes the current user has generated for a course."""
    enrollment = await db.execute(
        select(UserCourse).where(
            UserCourse.user_id == current_user.id,
            UserCourse.course_id == course_id,
        )
    )
    if enrollment.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enrolled in this course")

    result = await db.execute(
        select(Quiz)
        .options(selectinload(Quiz.notes))
        .where(Quiz.course_id == course_id, Quiz.user_id == current_user.id)
        .order_by(Quiz.created_at.desc())
    )
    quizzes = result.scalars().all()

    return [
        QuizGenerateResponse(
            quiz_id=q.id,
            course_id=q.course_id,
            user_id=q.user_id,
            note_ids=[n.id for n in q.notes],
            questions=json.loads(q.questions_json),
            created_at=q.created_at,
        )
        for q in quizzes
    ]


@router.get("/{quiz_id}", response_model=QuizGenerateResponse)
async def get_quiz(
    quiz_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch a single quiz by ID (for retaking a previous quiz)."""
    result = await db.execute(
        select(Quiz)
        .options(selectinload(Quiz.notes))
        .where(Quiz.id == quiz_id, Quiz.user_id == current_user.id)
    )
    quiz = result.scalar_one_or_none()
    if quiz is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found")

    return QuizGenerateResponse(
        quiz_id=quiz.id,
        course_id=quiz.course_id,
        user_id=quiz.user_id,
        note_ids=[n.id for n in quiz.notes],
        questions=json.loads(quiz.questions_json),
        created_at=quiz.created_at,
    )


def _normalize_correct_answer(raw: object) -> str:
    """Convert correct_answer from questions_json to a comparable string."""
    if isinstance(raw, bool):
        return "True" if raw else "False"
    return str(raw)


@router.post("/{quiz_id}/submit", response_model=QuizSubmitResponse, status_code=status.HTTP_201_CREATED)
async def submit_quiz(
    quiz_id: int,
    payload: QuizSubmitRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Submit quiz answers, persist the attempt, and return the score.
    Each answer is checked against the stored correct_answer.
    """
    # ── Validate quiz belongs to current user ─────────────
    result = await db.execute(
        select(Quiz).where(Quiz.id == quiz_id, Quiz.user_id == current_user.id)
    )
    quiz = result.scalar_one_or_none()
    if quiz is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found")

    questions = json.loads(quiz.questions_json)

    if not questions:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Quiz has no questions")

    # ── Grade each answer ─────────────────────────────────
    question_records = []
    correct_count = 0

    for ans in payload.answers:
        idx = ans.question_index
        if idx < 0 or idx >= len(questions):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"question_index {idx} is out of range",
            )
        q = questions[idx]
        correct_str = _normalize_correct_answer(q.get("correct_answer"))
        is_correct = ans.user_answer == correct_str
        if is_correct:
            correct_count += 1

        question_records.append(QuestionAttempt(
            question_index=idx,
            topic=q.get("topic", "General"),
            user_answer=ans.user_answer,
            correct_answer=correct_str,
            is_correct=is_correct,
        ))

    total = len(payload.answers)
    score = correct_count / total if total > 0 else 0.0

    # ── Persist attempt ───────────────────────────────────
    attempt = QuizAttempt(
        quiz_id=quiz_id,
        user_id=current_user.id,
        score=score,
    )
    db.add(attempt)
    await db.flush()
    await db.refresh(attempt)

    for qr in question_records:
        qr.attempt_id = attempt.id
        db.add(qr)

    return QuizSubmitResponse(
        attempt_id=attempt.id,
        score=score,
        correct=correct_count,
        total=total,
    )


@router.get("/{quiz_id}/attempts", response_model=List[AttemptDetail])
async def list_quiz_attempts(
    quiz_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Return all attempts the current user has made on a quiz, each with full
    per-question detail (merged from question_attempts + questions_json).
    """
    # Validate quiz belongs to current user
    result = await db.execute(
        select(Quiz).where(Quiz.id == quiz_id, Quiz.user_id == current_user.id)
    )
    quiz = result.scalar_one_or_none()
    if quiz is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found")

    questions = json.loads(quiz.questions_json)

    # Load all attempts with their question attempts, newest first
    result = await db.execute(
        select(QuizAttempt)
        .options(selectinload(QuizAttempt.question_attempts))
        .where(
            QuizAttempt.quiz_id == quiz_id,
            QuizAttempt.user_id == current_user.id,
        )
        .order_by(QuizAttempt.completed_at.desc())
    )
    attempts = result.scalars().all()

    details = []
    for attempt in attempts:
        question_details = []
        for qa in sorted(attempt.question_attempts, key=lambda x: x.question_index):
            idx = qa.question_index
            raw_q = questions[idx] if idx < len(questions) else {}
            question_details.append(AttemptQuestionDetail(
                question_index=idx,
                topic=qa.topic,
                question=raw_q.get("question", ""),
                type=raw_q.get("type", "mcq"),
                options=raw_q.get("options") if raw_q.get("type") == "mcq" else None,
                user_answer=qa.user_answer,
                correct_answer=qa.correct_answer,
                is_correct=qa.is_correct,
                explanation=raw_q.get("explanation", ""),
            ))
        details.append(AttemptDetail(
            attempt_id=attempt.id,
            score=attempt.score,
            correct=sum(1 for q in question_details if q.is_correct),
            total=len(question_details),
            completed_at=attempt.completed_at,
            questions=question_details,
        ))

    return details
