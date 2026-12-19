from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.exc import IntegrityError

from app import db
from app.domain.models import Appointment
from tests.conftest import (
    ADMIN,
    DOCTOR,
    DOCTOR_SUB,
    OTHER_DOCTOR,
    OTHER_DOCTOR_SUB,
    OTHER_PATIENT,
    OTHER_PATIENT_SUB,
    PATIENT,
    PATIENT_SUB,
    FakeResponse,
    headers,
)

URL = "/api/appointments"
SOON = datetime(2099, 1, 1, 9, 0)


def seed(doctor=DOCTOR_SUB, patient=PATIENT_SUB, when=SOON, doctor_id=1, patient_id=10, status="SCHEDULED"):
    appointment = Appointment(
        doctor_id=doctor_id,
        patient_id=patient_id,
        doctor_keycloak_id=doctor,
        patient_keycloak_id=patient,
        appointment_datetime=when,
    )
    db.session.add(appointment)
    db.session.commit()
    # As in the app: a new row is always live, and a status change comes later.
    appointment.set_status(status)
    db.session.commit()
    return appointment.id


def body(**overrides):
    return {"doctor_id": 1, "patient_id": 10, "appointment_datetime": "2099-06-01T10:00:00Z", **overrides}




def test_admin_sees_all(client):
    seed()
    seed(OTHER_DOCTOR_SUB, OTHER_PATIENT_SUB, doctor_id=2, patient_id=11)
    assert len(client.get(URL, headers=headers(**ADMIN)).get_json()) == 2


def test_doctor_sees_only_own(client):
    own = seed()
    seed(OTHER_DOCTOR_SUB, OTHER_PATIENT_SUB, doctor_id=2, patient_id=11)
    assert [a["id"] for a in client.get(URL, headers=headers(**DOCTOR)).get_json()] == [own]


def test_patient_sees_only_own(client):
    own = seed()
    seed(DOCTOR_SUB, OTHER_PATIENT_SUB, when=SOON + timedelta(hours=1), patient_id=11)
    assert [a["id"] for a in client.get(URL, headers=headers(**PATIENT)).get_json()] == [own]


def test_identity_without_appointments_sees_nothing(client):
    seed()
    assert client.get(URL, headers=headers(**OTHER_PATIENT)).get_json() == []


def test_list_is_soonest_first(client):
    later = seed(when=SOON + timedelta(days=1))
    sooner = seed(when=SOON)
    assert [a["id"] for a in client.get(URL, headers=headers(**ADMIN)).get_json()] == [sooner, later]




@pytest.mark.parametrize(
    "caller, expected",
    [(ADMIN, 200), (DOCTOR, 200), (PATIENT, 200), (OTHER_DOCTOR, 403), (OTHER_PATIENT, 403)],
)
def test_get_item_ownership(client, caller, expected):
    assert client.get(f"{URL}/{seed()}", headers=headers(**caller)).status_code == expected


@pytest.mark.parametrize("caller, expected", [(ADMIN, 200), (DOCTOR, 200), (OTHER_DOCTOR, 403), (PATIENT, 403)])
def test_status_ownership(client, caller, expected):
    response = client.put(f"{URL}/{seed()}/status", json={"status": "COMPLETED"}, headers=headers(**caller))
    assert response.status_code == expected


@pytest.mark.parametrize("caller, expected", [(ADMIN, 204), (PATIENT, 204), (OTHER_PATIENT, 403), (DOCTOR, 403)])
def test_delete_ownership(client, caller, expected):
    appointment_id = seed()
    assert client.delete(f"{URL}/{appointment_id}", headers=headers(**caller)).status_code == expected
    assert (db.session.get(Appointment, appointment_id) is None) == (expected == 204)


def test_forbidden_status_change_writes_nothing(client):
    appointment_id = seed()
    client.put(f"{URL}/{appointment_id}/status", json={"status": "CANCELLED"}, headers=headers(**OTHER_DOCTOR))
    db.session.expire_all()
    assert db.session.get(Appointment, appointment_id).status == "SCHEDULED"


@pytest.mark.parametrize(
    "method, path",
    [("get", "/999"), ("put", "/999/status"), ("delete", "/999")],
)
def test_missing_is_404(client, method, path):
    response = getattr(client, method)(URL + path, json={"status": "COMPLETED"}, headers=headers(**ADMIN))
    assert response.status_code == 404




def test_doctor_cannot_book(client, user_service):
    assert client.post(URL, json=body(), headers=headers(**DOCTOR)).status_code == 403


def test_patient_cannot_change_status(client):
    appointment_id = seed()
    response = client.put(f"{URL}/{appointment_id}/status", json={"status": "COMPLETED"}, headers=headers(**PATIENT))
    assert response.status_code == 403




def test_patient_books_for_self(client, user_service):
    response = client.post(URL, json=body(notes="Check-up"), headers=headers(**PATIENT))
    assert response.status_code == 201
    created = db.session.get(Appointment, response.get_json()["id"])
    assert created.patient_keycloak_id == PATIENT_SUB
    assert created.doctor_keycloak_id == DOCTOR_SUB


def test_patient_cannot_book_for_someone_else_when_user_service_refuses(client, user_service):
    user_service["/api/patients/11"] = FakeResponse(403)
    response = client.post(URL, json=body(patient_id=11), headers=headers(**PATIENT))
    assert response.status_code == 403
    assert Appointment.query.count() == 0


def test_patient_cannot_book_for_someone_else_even_if_user_service_answers(client, user_service):
    assert client.post(URL, json=body(patient_id=11), headers=headers(**PATIENT)).status_code == 403
    assert Appointment.query.count() == 0


def test_admin_books_for_anyone(client, user_service):
    assert client.post(URL, json=body(patient_id=11), headers=headers(**ADMIN)).status_code == 201


def test_unknown_doctor_is_404(client, user_service):
    assert client.post(URL, json=body(doctor_id=99), headers=headers(**ADMIN)).status_code == 404


def test_unknown_patient_is_404(client, user_service):
    assert client.post(URL, json=body(patient_id=99), headers=headers(**ADMIN)).status_code == 404


@pytest.mark.parametrize(
    "path, override",
    [("/api/doctors/1", {"doctor_id": 1}), ("/api/patients/10", {"patient_id": 10})],
)
def test_unlinked_account_cannot_be_booked(client, user_service, path, override):
    """Otherwise the appointment would be saved invisible to its owner."""
    user_service[path] = FakeResponse(200, {"id": 1, "keycloakId": None})
    assert client.post(URL, json=body(**override), headers=headers(**ADMIN)).status_code == 409


def test_user_service_down_is_503(client, user_service, monkeypatch):
    import requests

    def down(*args, **kwargs):
        raise requests.exceptions.ConnectionError()

    monkeypatch.setattr("app.infrastructure.user_service_client.requests.get", down)
    assert client.post(URL, json=body(), headers=headers(**ADMIN)).status_code == 503




@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"doctor_id": 1, "patient_id": 10},
        body(doctor_id=0),
        body(patient_id="x"),
        body(appointment_datetime="not-a-date"),
        body(notes="x" * 1001),
        body(unknown_field=1),
    ],
)
def test_invalid_booking_is_400(client, user_service, payload):
    assert client.post(URL, json=payload, headers=headers(**ADMIN)).status_code == 400


def test_non_json_body_is_400(client, user_service):
    response = client.post(URL, data="nope", content_type="text/plain", headers=headers(**ADMIN))
    assert response.status_code == 400


def test_past_booking_is_400(client, user_service):
    past = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
    response = client.post(URL, json=body(appointment_datetime=past), headers=headers(**ADMIN))
    assert response.status_code == 400
    assert "appointment_datetime" in response.get_json()


@pytest.mark.parametrize("payload", [{}, {"status": "DONE"}])
def test_invalid_status_is_400(client, payload):
    assert client.put(f"{URL}/{seed()}/status", json=payload, headers=headers(**ADMIN)).status_code == 400




def test_same_doctor_same_time_is_409(client, user_service):
    assert client.post(URL, json=body(), headers=headers(**ADMIN)).status_code == 201
    assert client.post(URL, json=body(patient_id=11), headers=headers(**ADMIN)).status_code == 409


def test_same_instant_in_another_timezone_is_409(client, user_service):
    client.post(URL, json=body(), headers=headers(**ADMIN))
    same = body(patient_id=11, appointment_datetime="2099-06-01T11:00:00+01:00")
    assert client.post(URL, json=same, headers=headers(**ADMIN)).status_code == 409


def test_other_doctor_same_time_is_fine(client, user_service):
    client.post(URL, json=body(), headers=headers(**ADMIN))
    assert client.post(URL, json=body(doctor_id=2, patient_id=11), headers=headers(**ADMIN)).status_code == 201


def test_cancelling_frees_the_slot(client, user_service):
    first = client.post(URL, json=body(), headers=headers(**ADMIN)).get_json()["id"]
    client.put(f"{URL}/{first}/status", json={"status": "CANCELLED"}, headers=headers(**ADMIN))
    assert client.post(URL, json=body(patient_id=11), headers=headers(**ADMIN)).status_code == 201


def test_reactivating_into_a_taken_slot_is_409(client, user_service):
    first = client.post(URL, json=body(), headers=headers(**ADMIN)).get_json()["id"]
    client.put(f"{URL}/{first}/status", json={"status": "CANCELLED"}, headers=headers(**ADMIN))
    client.post(URL, json=body(patient_id=11), headers=headers(**ADMIN))
    response = client.put(f"{URL}/{first}/status", json={"status": "SCHEDULED"}, headers=headers(**ADMIN))
    assert response.status_code == 409


def test_unique_index_blocks_a_race(app):
    """Not just the route: the database refuses it, which is what stops two racing requests."""
    seed()
    with pytest.raises(IntegrityError):
        seed(patient=OTHER_PATIENT_SUB, patient_id=11)
    db.session.rollback()




def test_times_are_marked_utc(client):
    appointment_id = seed()
    data = client.get(f"{URL}/{appointment_id}", headers=headers(**ADMIN)).get_json()
    assert data["appointmentDatetime"] == "2099-01-01T09:00:00Z"
    assert "doctor_keycloak_id" not in data
