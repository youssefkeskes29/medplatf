"""add keycloak id columns

Revision ID: b1d4e7a20c31
Revises: f47b5c5953ae
Create Date: 2026-11-04 21:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = 'b1d4e7a20c31'
down_revision = 'f47b5c5953ae'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('appointments', sa.Column('doctor_keycloak_id', sa.String(length=36), nullable=True))
    op.add_column('appointments', sa.Column('patient_keycloak_id', sa.String(length=36), nullable=True))
    op.create_index('ix_appointments_doctor_keycloak_id', 'appointments', ['doctor_keycloak_id'])
    op.create_index('ix_appointments_patient_keycloak_id', 'appointments', ['patient_keycloak_id'])


def downgrade():
    op.drop_index('ix_appointments_patient_keycloak_id', table_name='appointments')
    op.drop_index('ix_appointments_doctor_keycloak_id', table_name='appointments')
    op.drop_column('appointments', 'patient_keycloak_id')
    op.drop_column('appointments', 'doctor_keycloak_id')
