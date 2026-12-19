from datetime import datetime

from app import db


def _utc(value):
    """Timestamps are stored as naive UTC. The Z stops browsers reading them as local time."""
    return value.isoformat() + "Z"


class Appointment(db.Model):
    __tablename__ = "appointments"
    __table_args__ = (
        # NULLs never collide in a unique index, so a cancelled appointment (active_slot
        # NULL) frees its slot, while two live ones cannot share it even under a race.
        db.Index(
            "uq_appointments_doctor_slot",
            "doctor_id",
            "appointment_datetime",
            "active_slot",
            unique=True,
        ),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    doctor_id = db.Column(db.Integer, nullable=False)
    patient_id = db.Column(db.Integer, nullable=False)
    doctor_keycloak_id = db.Column(db.String(36), nullable=True, index=True)
    patient_keycloak_id = db.Column(db.String(36), nullable=True, index=True)
    appointment_datetime = db.Column(db.DateTime, nullable=False)
    status = db.Column(db.String(20), nullable=False, default="SCHEDULED")
    appointment_type = db.Column(db.String(20), nullable=False, default="CONSULTATION", server_default="CONSULTATION")
    active_slot = db.Column(db.Boolean, nullable=True, default=True)
    notes = db.Column(db.String(1000), nullable=True)
    doctor_notes = db.Column(db.String(2000), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def set_status(self, status):
        self.status = status
        self.active_slot = None if status == "CANCELLED" else True

    def to_dict(self):
        return {
            "id": self.id,
            "doctorId": self.doctor_id,
            "patientId": self.patient_id,
            "appointmentDatetime": _utc(self.appointment_datetime),
            "status": self.status,
            "appointmentType": self.appointment_type,
            "notes": self.notes,
            "doctorNotes": self.doctor_notes,
            "createdAt": _utc(self.created_at),
            "updatedAt": _utc(self.updated_at),
        }
