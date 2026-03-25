"""
Course routes.
"""

from collections import defaultdict
from typing import DefaultDict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import (
    Course, Quiz, QuizAttempt, QuestionAttempt,
    User, UserCourse,
)
from app.schemas.schemas import (
    CourseAvailableResponse, CourseCreate, CourseResponse,
    EnrollResponse, StudentStats, StudentTopicStat, TopicStat,
)

router = APIRouter(prefix="/courses", tags=["Courses"])


# ── Helpers ────────────────────────────────────────────────
async def get_enrollment(
    db: AsyncSession, user_id: int, course_id: int
) -> Optional[UserCourse]:
    result = await db.execute(
        select(UserCourse).where(
            UserCourse.user_id == user_id,
            UserCourse.course_id == course_id,
        )
    )
    return result.scalar_one_or_none()


async def require_enrollment(
    db: AsyncSession, user_id: int, course_id: int
) -> UserCourse:
    enrollment = await get_enrollment(db, user_id, course_id)
    if enrollment is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enrolled in this course")
    return enrollment


# ── List enrolled courses ──────────────────────────────────
@router.get("/", response_model=List[CourseResponse])
async def list_courses(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all courses the current user is enrolled in."""
    if current_user.is_teacher:
        # Teachers see all courses
        result = await db.execute(select(Course).order_by(Course.title))
        courses = result.scalars().all()
        return [
            CourseResponse(
                id=c.id,
                title=c.title,
                created_by=c.created_by,
                created_at=c.created_at,
            )
            for c in courses
        ]

    result = await db.execute(
        select(Course)
        .join(UserCourse, UserCourse.course_id == Course.id)
        .where(UserCourse.user_id == current_user.id)
        .order_by(Course.title)
    )
    courses = result.scalars().all()
    return [
        CourseResponse(
            id=c.id,
            title=c.title,
            created_by=c.created_by,
            created_at=c.created_at,
        )
        for c in courses
    ]


# ── Browse all available courses ───────────────────────────
@router.get("/available", response_model=List[CourseAvailableResponse])
async def list_available_courses(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all courses with enrollment status for the current user."""
    result = await db.execute(
        select(Course, func.count(UserCourse.user_id).label("member_count"))
        .outerjoin(UserCourse, UserCourse.course_id == Course.id)
        .group_by(Course.id)
        .order_by(Course.title)
    )
    rows = result.all()

    enrolled_result = await db.execute(
        select(UserCourse.course_id).where(UserCourse.user_id == current_user.id)
    )
    enrolled_ids = {row[0] for row in enrolled_result.all()}

    return [
        CourseAvailableResponse(
            id=course.id,
            title=course.title,
            created_at=course.created_at,
            enrolled=course.id in enrolled_ids,
            member_count=member_count,
        )
        for course, member_count in rows
    ]


# ── Create course ──────────────────────────────────────────
@router.post("/", response_model=CourseResponse, status_code=status.HTTP_201_CREATED)
async def create_course(
    payload: CourseCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a new course. Creator is auto-enrolled as a student."""
    title = payload.title.strip().upper()

    result = await db.execute(select(Course).where(Course.title == title))
    if result.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A course with this title already exists. Use enroll to join it.",
        )

    course = Course(title=title, created_by=current_user.id)
    db.add(course)
    await db.flush()
    await db.refresh(course)

    enrollment = UserCourse(user_id=current_user.id, course_id=course.id)
    db.add(enrollment)

    return CourseResponse(
        id=course.id,
        title=course.title,
        created_by=course.created_by,
        created_at=course.created_at,
    )


# ── Enroll in a course ─────────────────────────────────────
@router.post("/{course_id}/enroll", response_model=EnrollResponse, status_code=status.HTTP_201_CREATED)
async def enroll_in_course(
    course_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Enroll the current user in a course."""
    result = await db.execute(select(Course).where(Course.id == course_id))
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    existing = await get_enrollment(db, current_user.id, course_id)
    if existing:
        return EnrollResponse(course_id=course_id)

    enrollment = UserCourse(user_id=current_user.id, course_id=course_id)
    db.add(enrollment)
    return EnrollResponse(course_id=course_id)


# ── Get single course ──────────────────────────────────────
@router.get("/{course_id}", response_model=CourseResponse)
async def get_course(
    course_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get a course. User must be enrolled (or be a teacher)."""
    result = await db.execute(select(Course).where(Course.id == course_id))
    course = result.scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")

    if not current_user.is_teacher:
        await require_enrollment(db, current_user.id, course_id)

    return CourseResponse(
        id=course.id,
        title=course.title,
        created_by=course.created_by,
        created_at=course.created_at,
    )


# ── Delete course ──────────────────────────────────────────
@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_course(
    course_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a course. Teacher only."""
    if not current_user.is_teacher:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Teacher access required")

    result = await db.execute(select(Course).where(Course.id == course_id))
    course = result.scalar_one_or_none()
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")
    await db.delete(course)


# ── Topic stats (own) ──────────────────────────────────────
@router.get("/{course_id}/topic-stats", response_model=List[TopicStat])
async def get_topic_stats(
    course_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the current user's per-topic accuracy for this course."""
    if not current_user.is_teacher:
        await require_enrollment(db, current_user.id, course_id)

    result = await db.execute(
        select(QuestionAttempt)
        .join(QuizAttempt, QuestionAttempt.attempt_id == QuizAttempt.id)
        .join(Quiz, QuizAttempt.quiz_id == Quiz.id)
        .where(
            Quiz.course_id == course_id,
            QuizAttempt.user_id == current_user.id,
        )
    )
    question_attempts = result.scalars().all()

    totals: DefaultDict[str, int] = defaultdict(int)
    corrects: DefaultDict[str, int] = defaultdict(int)
    for qa in question_attempts:
        totals[qa.topic] += 1
        if qa.is_correct:
            corrects[qa.topic] += 1

    return [
        TopicStat(
            topic=topic,
            total=totals[topic],
            correct=corrects[topic],
            accuracy=round(corrects[topic] / totals[topic], 4),
        )
        for topic in sorted(totals.keys())
    ]


# ── Admin stats (teacher only) ─────────────────────────────
@router.get("/{course_id}/admin-stats", response_model=List[StudentStats])
async def get_admin_stats(
    course_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return per-student topic stats for this course. Teacher only."""
    if not current_user.is_teacher:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Teacher access required")

    result = await db.execute(
        select(User)
        .join(UserCourse, UserCourse.user_id == User.id)
        .where(UserCourse.course_id == course_id)
        .order_by(User.full_name)
    )
    students = result.scalars().all()

    stats_list = []
    for student in students:
        result = await db.execute(
            select(QuestionAttempt)
            .join(QuizAttempt, QuestionAttempt.attempt_id == QuizAttempt.id)
            .join(Quiz, QuizAttempt.quiz_id == Quiz.id)
            .where(
                Quiz.course_id == course_id,
                QuizAttempt.user_id == student.id,
            )
        )
        qas = result.scalars().all()

        totals: DefaultDict[str, int] = defaultdict(int)
        corrects: DefaultDict[str, int] = defaultdict(int)
        for qa in qas:
            totals[qa.topic] += 1
            if qa.is_correct:
                corrects[qa.topic] += 1

        topic_stats = [
            StudentTopicStat(
                topic=t,
                total=totals[t],
                correct=corrects[t],
                accuracy=round(corrects[t] / totals[t], 4),
            )
            for t in sorted(totals.keys())
        ]
        stats_list.append(StudentStats(
            user_id=student.id,
            full_name=student.full_name,
            email=student.email,
            topic_stats=topic_stats,
        ))

    return stats_list
