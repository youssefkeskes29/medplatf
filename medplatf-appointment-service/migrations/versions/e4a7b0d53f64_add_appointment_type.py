"""add appointment_type

Revision ID: e4a7b0d53f64
Revises: d3f6a9c42e53
Create Date: 2026-11-05 14:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = 'e4a7b0d53f64'
down_revision = 'd3f6a9c42e53'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        'appointments',
        sa.Column('appointment_type', sa.String(length=20), nullable=False, server_default='CONSULTATION'),
    )


def downgrade():
    op.drop_column('appointments', 'appointment_type')
