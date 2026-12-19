"""Bookings must fall inside the doctor's hours, which are in clinic time (UTC+1 here)."""
import pytest

from app import db
from app.domain.models import Appointment
from tests.conftest import ADMIN, DOCTOR_SUB, PATIENT, FakeResponse, headers
from tests.test_appointments import URL, body, seed

MONDAY_MORNINGS = [{"dayOfWeek": 1, "startTime": "08:00:00", "endTime": "12:00:00"}]


@pytest.fixture
def hours(user_service):
    user_service["/api/doctors/1"] = FakeResponse(
        200, {"id": 1, "keycloakId": DOCTOR_SUB, "workingHours": MONDAY_MORNINGS}
    )


@pytest.mark.parametrize(
    "when, expected",
    [
        ("2099-06-01T07:00:00Z", 201),  # Monday 08:00 clinic time, first slot
        ("2099-06-01T10:30:00Z", 201),  # Monday 11:30 clinic time, last slot
        ("2099-06-01T06:30:00Z", 409),  # Monday 07:30 clinic time, too early
        ("2099-06-01T11:00:00Z", 409),  # Monday 12:00 clinic time, already closed
        ("2099-06-02T08:00:00Z", 409),  # Tuesday, not a working day
    ],
)
def test_booking_respects_hours(client, hours, when, expected):
    response = client.post(URL, json=body(appointment_datetime=when), headers=headers(**ADMIN))
    assert response.status_code == expected


def test_refusal_says_why(client, hours):
    response = client.post(URL, json=body(appointment_datetime="2099-06-02T08:00:00Z"), headers=headers(**ADMIN))
    assert response.get_json() == {"error": "The doctor does not work at that time."}


def test_rescheduling_respects_hours(client, hours):
    appointment_id = seed()
    response = client.put(
        f"{URL}/{appointment_id}/reschedule",
        json={"appointment_datetime": "2099-06-02T08:00:00Z"},
        headers=headers(**PATIENT),
    )
    assert response.status_code == 409


def test_a_doctor_with_no_hours_set_is_unrestricted(client, user_service):
    response = client.post(URL, json=body(appointment_datetime="2099-06-07T22:00:00Z"), headers=headers(**ADMIN))
    assert response.status_code == 201




def test_type_defaults_to_consultation(client, user_service):
    created = client.post(URL, json=body(), headers=headers(**ADMIN)).get_json()
    assert created["appointmentType"] == "CONSULTATION"


def test_type_is_stored(client, user_service):
    created = client.post(URL, json=body(appointment_type="VACCINATION"), headers=headers(**ADMIN)).get_json()
    assert db.session.get(Appointment, created["id"]).appointment_type == "VACCINATION"


def test_unknown_type_is_400(client, user_service):
    assert client.post(URL, json=body(appointment_type="SURGERY"), headers=headers(**ADMIN)).status_code == 400
