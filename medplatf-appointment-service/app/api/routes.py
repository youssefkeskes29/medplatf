from datetime import datetime, time, timezone
from zoneinfo import ZoneInfo

from flask import Blueprint, current_app, jsonify, request
from marshmallow import ValidationError
from sqlalchemy.exc import IntegrityError

from app import db
from app.api.schemas import (
    AppointmentCreateSchema,
    AppointmentDoctorNotesSchema,
    AppointmentRescheduleSchema,
    AppointmentUpdateStatusSchema,
    AvailabilityQuerySchema,
)
from app.authz.decorators import require_permission
from app.domain.models import Appointment
from app.errors import ApiError
from app.infrastructure.user_service_client import get_doctor, get_patient

appointments_bp = Blueprint("appointments", __name__, url_prefix="/api/appointments")

create_schema = AppointmentCreateSchema()
status_schema = AppointmentUpdateStatusSchema()
reschedule_schema = AppointmentRescheduleSchema()
doctor_notes_schema = AppointmentDoctorNotesSchema()
availability_schema = AvailabilityQuerySchema()

SLOT_TAKEN = "This doctor already has an appointment at that time."


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_naive_utc(value):
    """Naive input is taken as UTC. Aware input is converted, so one instant has one form."""
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def require_working_hours(doctor, when):
    """Hours are clinic local time. A doctor with no hours set takes bookings at any time."""
    hours = doctor.get("workingHours")
    if not hours:
        return

    local = when.replace(tzinfo=timezone.utc).astimezone(ZoneInfo(current_app.config["CLINIC_TIMEZONE"]))
    for day in hours:
        if day["dayOfWeek"] == local.isoweekday():
            if time.fromisoformat(day["startTime"]) <= local.time() < time.fromisoformat(day["endTime"]):
                return
    raise ApiError(409, "The doctor does not work at that time.")


def is_owner(appointment):
    role = request.current_role
    sub = request.current_jwt["sub"]

    if role == "ADMIN":
        return True
    if role == "PATIENT":
        return appointment.patient_keycloak_id == sub
    if role == "DOCTOR":
        return appointment.doctor_keycloak_id == sub
    return False


def load_owned(appointment_id):
    """404 if the appointment is missing, 403 if it belongs to someone else."""
    appointment = db.session.get(Appointment, appointment_id)
    if appointment is None:
        raise ApiError(404, f"Appointment not found with id: {appointment_id}")
    if not is_owner(appointment):
        raise ApiError(403, "Access Denied: this is not your appointment.")
    return appointment


def commit_slot():
    """The unique index is the guarantee: this also catches two requests racing for a slot."""
    try:
        db.session.commit()
    except IntegrityError as error:
        db.session.rollback()
        raise ApiError(409, SLOT_TAKEN) from error


@appointments_bp.route("", methods=["POST"])
@require_permission
def create_appointment():
    """
    Book an appointment
    A patient can only book for themselves. Both the doctor and the patient must have
    signed in at least once, because ownership is tracked by Keycloak identity.
    ---
    tags:
      - Appointments
    security:
      - Bearer: []
        ApiKey: []
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required: [doctor_id, patient_id, appointment_datetime]
          properties:
            doctor_id:
              type: integer
            patient_id:
              type: integer
            appointment_datetime:
              type: string
              format: date-time
              description: Must be in the future. Treated as UTC if it has no offset.
            notes:
              type: string
              maxLength: 1000
            appointment_type:
              type: string
              enum: [CONSULTATION, FOLLOW_UP, CHECK_UP, VACCINATION]
    responses:
      201:
        description: Appointment created
      400:
        description: Validation error
      401:
        description: Missing or invalid API key or token
      403:
        description: Role not allowed, or a patient booking for someone else
      404:
        description: Doctor or patient not found
      409:
        description: Slot taken, outside the doctor's hours, or the doctor or patient has not signed in yet
      503:
        description: Keycloak or the user service is unreachable
    """
    data = create_schema.load(request.get_json(silent=True) or {})

    when = to_naive_utc(data["appointment_datetime"])
    if when <= utc_now():
        raise ValidationError({"appointment_datetime": ["Must be in the future."]})

    jwt_token = request.headers["Authorization"].removeprefix("Bearer ")

    doctor = get_doctor(data["doctor_id"], jwt_token)
    if doctor is None:
        raise ApiError(404, f"Doctor not found with id: {data['doctor_id']}")

    patient = get_patient(data["patient_id"], jwt_token)
    if patient is None:
        raise ApiError(404, f"Patient not found with id: {data['patient_id']}")

    if request.current_role == "PATIENT" and patient.get("keycloakId") != request.current_jwt["sub"]:
        raise ApiError(403, "You can only book appointments for yourself.")

    if not doctor.get("keycloakId"):
        raise ApiError(409, "This doctor has not signed in yet, so the appointment cannot be assigned.")
    if not patient.get("keycloakId"):
        raise ApiError(409, "This patient has not signed in yet, so the appointment cannot be assigned.")

    require_working_hours(doctor, when)

    appointment = Appointment(
        doctor_id=data["doctor_id"],
        patient_id=data["patient_id"],
        doctor_keycloak_id=doctor["keycloakId"],
        patient_keycloak_id=patient["keycloakId"],
        appointment_datetime=when,
        appointment_type=data["appointment_type"],
        notes=data.get("notes"),
    )

    db.session.add(appointment)
    commit_slot()

    return jsonify(appointment.to_dict()), 201


@appointments_bp.route("", methods=["GET"])
@require_permission
def get_all_appointments():
    """
    List appointments
    An admin sees all of them, a doctor or patient only their own.
    ---
    tags:
      - Appointments
    security:
      - Bearer: []
        ApiKey: []
    responses:
      200:
        description: Appointments visible to the caller, soonest first
      401:
        description: Missing or invalid API key or token
      503:
        description: Keycloak is unreachable
    """
    query = Appointment.query
    sub = request.current_jwt["sub"]

    if request.current_role == "DOCTOR":
        query = query.filter_by(doctor_keycloak_id=sub)
    elif request.current_role == "PATIENT":
        query = query.filter_by(patient_keycloak_id=sub)

    appointments = query.order_by(Appointment.appointment_datetime).all()
    return jsonify([a.to_dict() for a in appointments]), 200


@appointments_bp.route("/availability", methods=["GET"])
@require_permission
def get_availability():
    """
    List a doctor's taken times
    Returns times only, never who the appointment is with, so any role can use it.
    ---
    tags:
      - Appointments
    security:
      - Bearer: []
        ApiKey: []
    parameters:
      - in: query
        name: doctor_id
        type: integer
        required: true
      - in: query
        name: from
        type: string
        format: date-time
        required: true
      - in: query
        name: to
        type: string
        format: date-time
        required: true
    responses:
      200:
        description: Taken start times, as UTC timestamps
      400:
        description: Validation error
    """
    data = availability_schema.load(request.args.to_dict())
    start, end = to_naive_utc(data["from"]), to_naive_utc(data["to"])

    taken = Appointment.query.filter(
        Appointment.doctor_id == data["doctor_id"],
        Appointment.active_slot.is_(True),
        Appointment.appointment_datetime >= start,
        Appointment.appointment_datetime < end,
    ).order_by(Appointment.appointment_datetime)

    return jsonify({"busy": [a.appointment_datetime.isoformat() + "Z" for a in taken]}), 200


@appointments_bp.route("/<int:appointment_id>", methods=["GET"])
@require_permission
def get_appointment_by_id(appointment_id):
    """
    Get one appointment
    ---
    tags:
      - Appointments
    security:
      - Bearer: []
        ApiKey: []
    parameters:
      - in: path
        name: appointment_id
        type: integer
        required: true
    responses:
      200:
        description: The appointment
      403:
        description: Not your appointment
      404:
        description: Not found
    """
    return jsonify(load_owned(appointment_id).to_dict()), 200


@appointments_bp.route("/<int:appointment_id>/status", methods=["PUT"])
@require_permission
def update_appointment_status(appointment_id):
    """
    Change an appointment's status
    Admins and the doctor who owns it can set any status. A patient can only cancel their own.
    ---
    tags:
      - Appointments
    security:
      - Bearer: []
        ApiKey: []
    parameters:
      - in: path
        name: appointment_id
        type: integer
        required: true
      - in: body
        name: body
        required: true
        schema:
          type: object
          required: [status]
          properties:
            status:
              type: string
              enum: [SCHEDULED, COMPLETED, CANCELLED]
    responses:
      200:
        description: Updated appointment
      400:
        description: Validation error
      403:
        description: Role not allowed, or not your appointment
      404:
        description: Not found
      409:
        description: Reactivating would double-book the doctor
    """
    data = status_schema.load(request.get_json(silent=True) or {})
    if request.current_role == "PATIENT" and data["status"] != "CANCELLED":
        raise ApiError(403, "Access Denied: patients can only cancel an appointment.")

    appointment = load_owned(appointment_id)
    appointment.set_status(data["status"])
    commit_slot()

    return jsonify(appointment.to_dict()), 200


@appointments_bp.route("/<int:appointment_id>/reschedule", methods=["PUT"])
@require_permission
def reschedule_appointment(appointment_id):
    """
    Move an appointment to a new time
    Admins, and the doctor or patient who owns it. Only scheduled appointments can move.
    ---
    tags:
      - Appointments
    security:
      - Bearer: []
        ApiKey: []
    parameters:
      - in: path
        name: appointment_id
        type: integer
        required: true
      - in: body
        name: body
        required: true
        schema:
          type: object
          required: [appointment_datetime]
          properties:
            appointment_datetime:
              type: string
              format: date-time
    responses:
      200:
        description: Updated appointment
      400:
        description: Validation error, including a time in the past
      403:
        description: Not your appointment
      404:
        description: Not found
      409:
        description: Slot taken, outside the doctor's hours, or the appointment is no longer scheduled
    """
    data = reschedule_schema.load(request.get_json(silent=True) or {})
    when = to_naive_utc(data["appointment_datetime"])
    if when <= utc_now():
        raise ValidationError({"appointment_datetime": ["Must be in the future."]})

    appointment = load_owned(appointment_id)
    if appointment.status != "SCHEDULED":
        raise ApiError(409, "Only a scheduled appointment can be moved.")

    doctor = get_doctor(appointment.doctor_id, request.headers["Authorization"].removeprefix("Bearer "))
    if doctor is not None:
        require_working_hours(doctor, when)

    appointment.appointment_datetime = when
    commit_slot()

    return jsonify(appointment.to_dict()), 200


@appointments_bp.route("/<int:appointment_id>/doctor-notes", methods=["PUT"])
@require_permission
def update_doctor_notes(appointment_id):
    """
    Save the doctor's consultation notes
    Admins and the doctor who owns the appointment. The patient can read them.
    ---
    tags:
      - Appointments
    security:
      - Bearer: []
        ApiKey: []
    parameters:
      - in: path
        name: appointment_id
        type: integer
        required: true
      - in: body
        name: body
        required: true
        schema:
          type: object
          required: [doctor_notes]
          properties:
            doctor_notes:
              type: string
              maxLength: 2000
    responses:
      200:
        description: Updated appointment
      400:
        description: Validation error
      403:
        description: Role not allowed, or not your appointment
      404:
        description: Not found
    """
    data = doctor_notes_schema.load(request.get_json(silent=True) or {})
    if request.current_role == "PATIENT":
        raise ApiError(403, "Access Denied: only the doctor can write consultation notes.")

    appointment = load_owned(appointment_id)
    appointment.doctor_notes = data["doctor_notes"].strip() or None
    db.session.commit()

    return jsonify(appointment.to_dict()), 200


@appointments_bp.route("/<int:appointment_id>", methods=["DELETE"])
@require_permission
def delete_appointment(appointment_id):
    """
    Delete an appointment
    Admins and the patient who owns the appointment only.
    ---
    tags:
      - Appointments
    security:
      - Bearer: []
        ApiKey: []
    parameters:
      - in: path
        name: appointment_id
        type: integer
        required: true
    responses:
      204:
        description: Deleted
      403:
        description: Role not allowed, or not your appointment
      404:
        description: Not found
    """
    db.session.delete(load_owned(appointment_id))
    db.session.commit()

    return "", 204
