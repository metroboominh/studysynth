"""add is_teacher to users, drop role from user_courses

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-03-25 02:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd4e5f6a7b8c9'
down_revision: Union[str, None] = 'c3d4e5f6a7b8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add is_teacher flag to users (default False)
    op.add_column('users', sa.Column('is_teacher', sa.Boolean(), nullable=False, server_default='false'))

    # Drop role from user_courses (everyone is just "enrolled")
    op.drop_column('user_courses', 'role')
    op.execute("DROP TYPE IF EXISTS user_course_role")


def downgrade() -> None:
    op.execute("CREATE TYPE user_course_role AS ENUM ('teacher', 'student')")
    op.add_column('user_courses', sa.Column(
        'role',
        sa.Enum('teacher', 'student', name='user_course_role'),
        nullable=False,
        server_default='student',
    ))
    op.drop_column('users', 'is_teacher')
