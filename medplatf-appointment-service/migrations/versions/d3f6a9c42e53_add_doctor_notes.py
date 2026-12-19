"""add doctor_notes

Revision ID: d3f6a9c42e53
Revises: c2e5f8b31d42
Create Date: 2026-11-05 10:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = 'd3f6a9c42e53'
down_revision = 'c2e5f8b31d42'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('appointments', sa.Column('doctor_notes', sa.String(length=2000), nullable=True))


def downgrade():
    op.drop_column('appointments', 'doctor_notes')
