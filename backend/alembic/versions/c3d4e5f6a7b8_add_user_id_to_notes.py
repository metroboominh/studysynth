"""add user_id to notes

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-03-25 01:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c3d4e5f6a7b8'
down_revision: Union[str, None] = 'b2c3d4e5f6a7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('notes', sa.Column('user_id', sa.Integer(), nullable=True))
    op.create_foreign_key(
        'fk_notes_user_id', 'notes', 'users', ['user_id'], ['id'], ondelete='CASCADE'
    )
    op.create_index('ix_notes_user_id', 'notes', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_notes_user_id', table_name='notes')
    op.drop_constraint('fk_notes_user_id', 'notes', type_='foreignkey')
    op.drop_column('notes', 'user_id')
