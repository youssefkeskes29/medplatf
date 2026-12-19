"""Patient cancellation, rescheduling, consultation notes and availability."""
from datetime import timedelta

import pytest

from app import db
from app.domain.models import Appointment
from tests.conftest import (
    ADMIN,
    DOCTOR,
    OTHER_DOCTOR,
    OTHER_DOCTOR_SUB,
    OTHER_PATIENT,
    OTHER_PATIENT_SUB,
    PATIENT,
    headers,
)
from tests.test_appointments import SOON, URL, seed

NEW_TIME = "2099-03-03T10:00:00Z"


def get(appointment_id):
    db.session.expire_all()
    return db.session.get(Appointment, appointment_id)




def test_patient_cancels_own_and_history_is_kept(client):
    appointment_id = seed()
    response = client.put(f"{URL}/{appointment_id}/status", json={"status": "CANCELLED"}, headers=headers(**PATIENT))
    assert response.status_code == 200
    assert get(appointment_id).status == "CANCELLED"


def test_patient_cancelling_frees_the_slot(client):
    appointment_id = seed()
    client.put(f"{URL}/{appointment_id}/status", json={"status": "CANCELLED"}, headers=headers(**PATIENT))
    assert get(appointment_id).active_slot is None


def test_patient_cannot_cancel_someone_elses(client):
    response = client.put(f"{URL}/{seed()}/status", json={"status": "CANCELLED"}, headers=headers(**OTHER_PATIENT))
    assert response.status_code == 403


@pytest.mark.parametrize("status", ["COMPLETED", "SCHEDULED"])
def test_patient_cannot_set_other_statuses(client, status):
    appointment_id = seed()
    response = client.put(f"{URL}/{appointment_id}/status", json={"status": status}, headers=headers(**PATIENT))
    assert response.status_code == 403




@pytest.mark.parametrize(
    "caller, expected",
    [(ADMIN, 200), (DOCTOR, 200), (PATIENT, 200), (OTHER_DOCTOR, 403), (OTHER_PATIENT, 403)],
)
def test_reschedule_ownership(client, caller, expected):
    appointment_id = seed()
    response = client.put(
        f"{URL}/{appointment_id}/reschedule", json={"appointment_datetime": NEW_TIME}, headers=headers(**caller)
    )
    assert response.status_code == expected
    assert (get(appointment_id).appointment_datetime != SOON) == (expected == 200)


def test_reschedule_into_a_taken_slot_is_409_and_changes_nothing(client):
    taken = SOON + timedelta(hours=1)
    seed(when=taken, patient=OTHER_PATIENT_SUB, patient_id=11)
    appointment_id = seed()
    response = client.put(
        f"{URL}/{appointment_id}/reschedule",
        json={"appointment_datetime": taken.isoformat() + "Z"},
        headers=headers(**PATIENT),
    )
    assert response.status_code == 409
    assert get(appointment_id).appointment_datetime == SOON


def test_reschedule_to_the_past_is_400(client):
    response = client.put(
        f"{URL}/{seed()}/reschedule", json={"appointment_datetime": "2020-01-01T10:00:00Z"}, headers=headers(**PATIENT)
    )
    assert response.status_code == 400


@pytest.mark.parametrize("status", ["CANCELLED", "COMPLETED"])
def test_only_scheduled_can_move(client, status):
    response = client.put(
        f"{URL}/{seed(status=status)}/reschedule", json={"appointment_datetime": NEW_TIME}, headers=headers(**ADMIN)
    )
    assert response.status_code == 409


def test_reschedule_missing_is_404(client):
    response = client.put(f"{URL}/999/reschedule", json={"appointment_datetime": NEW_TIME}, headers=headers(**ADMIN))
    assert response.status_code == 404




@pytest.mark.parametrize("caller, expected", [(ADMIN, 200), (DOCTOR, 200), (OTHER_DOCTOR, 403), (PATIENT, 403)])
def test_doctor_notes_ownership(client, caller, expected):
    appointment_id = seed()
    response = client.put(
        f"{URL}/{appointment_id}/doctor-notes", json={"doctor_notes": "Rest for a week."}, headers=headers(**caller)
    )
    assert response.status_code == expected
    assert (get(appointment_id).doctor_notes == "Rest for a week.") == (expected == 200)


def test_patient_can_read_doctor_notes(client):
    appointment_id = seed()
    client.put(f"{URL}/{appointment_id}/doctor-notes", json={"doctor_notes": "Rest."}, headers=headers(**DOCTOR))
    assert client.get(f"{URL}/{appointment_id}", headers=headers(**PATIENT)).get_json()["doctorNotes"] == "Rest."


def test_blank_doctor_notes_clear_the_field(client):
    appointment_id = seed()
    client.put(f"{URL}/{appointment_id}/doctor-notes", json={"doctor_notes": "Rest."}, headers=headers(**DOCTOR))
    client.put(f"{URL}/{appointment_id}/doctor-notes", json={"doctor_notes": "  "}, headers=headers(**DOCTOR))
    assert get(appointment_id).doctor_notes is None


@pytest.mark.parametrize("payload", [{}, {"doctor_notes": "x" * 2001}])
def test_invalid_doctor_notes_are_400(client, payload):
    assert client.put(f"{URL}/{seed()}/doctor-notes", json=payload, headers=headers(**DOCTOR)).status_code == 400




def availability(client, caller, doctor_id=1, start="2099-01-01T00:00:00Z", end="2099-01-02T00:00:00Z"):
    return client.get(
        f"{URL}/availability", query_string={"doctor_id": doctor_id, "from": start, "to": end}, headers=headers(**caller)
    )


@pytest.mark.parametrize("caller", [ADMIN, DOCTOR, PATIENT])
def test_availability_lists_taken_times(client, caller):
    seed()
    assert availability(client, caller).get_json() == {"busy": ["2099-01-01T09:00:00Z"]}


def test_availability_reveals_nothing_about_the_other_patient(client):
    seed(patient=OTHER_PATIENT_SUB, patient_id=11)
    assert set(availability(client, PATIENT).get_json()) == {"busy"}


def test_availability_ignores_cancelled(client):
    seed(status="CANCELLED")
    assert availability(client, PATIENT).get_json() == {"busy": []}


def test_availability_is_per_doctor_and_per_range(client):
    seed(OTHER_DOCTOR_SUB, doctor_id=2)
    seed(when=SOON + timedelta(days=5))
    assert availability(client, PATIENT).get_json() == {"busy": []}


@pytest.mark.parametrize("query", [{}, {"doctor_id": 1}, {"doctor_id": "x", "from": "a", "to": "b"}])
def test_invalid_availability_is_400(client, query):
    assert client.get(f"{URL}/availability", query_string=query, headers=headers(**PATIENT)).status_code == 400


def test_availability_needs_a_token(client):
    assert client.get(f"{URL}/availability", headers={"X-API-Key": "test-api-key"}).status_code == 401
