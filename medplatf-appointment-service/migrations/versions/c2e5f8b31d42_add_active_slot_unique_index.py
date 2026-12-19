"""add active_slot and unique doctor slot index

active_slot is 1 for a live appointment and NULL for a cancelled one. NULLs never
collide in a unique index, so only live appointments compete for a doctor's slot.

Revision ID: c2e5f8b31d42
Revises: b1d4e7a20c31
Create Date: 2026-11-04 21:01:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = 'c2e5f8b31d42'
down_revision = 'b1d4e7a20c31'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('appointments', sa.Column('active_slot', sa.Boolean(), nullable=True))
    op.execute("UPDATE appointments SET active_slot = 1 WHERE status <> 'CANCELLED'")
    op.create_index(
        'uq_appointments_doctor_slot',
        'appointments',
        ['doctor_id', 'appointment_datetime', 'active_slot'],
        unique=True,
    )


def downgrade():
    op.drop_index('uq_appointments_doctor_slot', table_name='appointments')
    op.drop_column('appointments', 'active_slot')
