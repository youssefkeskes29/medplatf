"""SQLite plus a locally generated RSA key standing in for Keycloak."""
import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa

from app import create_app, db

ISSUER = "http://public.test:8080/realms/medplatf"
API_KEY = "test-api-key"

ADMIN_SUB = "admin-sub"
DOCTOR_SUB = "doctor-sub"
OTHER_DOCTOR_SUB = "other-doctor-sub"
PATIENT_SUB = "patient-sub"
OTHER_PATIENT_SUB = "other-patient-sub"

PRIVATE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
WRONG_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)

SETTINGS = {
    "TESTING": True,
    "API_KEY": API_KEY,
    "USER_SERVICE_URL": "http://user-service.test",
    "KEYCLOAK_ISSUER": ISSUER,
    "KEYCLOAK_INTERNAL_URL": "http://keycloak.test:8080",
}


def make_token(sub=PATIENT_SUB, role="PATIENT", key=PRIVATE_KEY, **claims):
    now = int(time.time())
    payload = {
        "sub": sub,
        "iss": ISSUER,
        "aud": "account",
        "iat": now,
        "exp": now + 300,
        "realm_access": {"roles": [role] if role else []},
    }
    payload.update(claims)
    return jwt.encode(payload, key, algorithm="RS256")


def headers(sub=PATIENT_SUB, role="PATIENT", **claims):
    return {"X-API-Key": API_KEY, "Authorization": f"Bearer {make_token(sub, role, **claims)}"}


ADMIN = {"sub": ADMIN_SUB, "role": "ADMIN"}
DOCTOR = {"sub": DOCTOR_SUB, "role": "DOCTOR"}
OTHER_DOCTOR = {"sub": OTHER_DOCTOR_SUB, "role": "DOCTOR"}
PATIENT = {"sub": PATIENT_SUB, "role": "PATIENT"}
OTHER_PATIENT = {"sub": OTHER_PATIENT_SUB, "role": "PATIENT"}


@pytest.fixture
def app(tmp_path, monkeypatch):
    monkeypatch.setattr("app.auth.jwt_verifier._signing_key", lambda token: PRIVATE_KEY.public_key())
    application = create_app(dict(SETTINGS, SQLALCHEMY_DATABASE_URI=f"sqlite:///{tmp_path}/test.db"))
    with application.app_context():
        db.create_all()
        yield application
        db.session.remove()


@pytest.fixture
def client(app):
    return app.test_client()


class FakeResponse:
    def __init__(self, status_code, body=None):
        self.status_code = status_code
        self._body = body

    def json(self):
        return self._body


@pytest.fixture(autouse=True)
def user_service(monkeypatch):
    """A stand-in for the user service. Tests add or change entries in `directory`."""
    directory = {
        "/api/doctors/1": FakeResponse(200, {"id": 1, "keycloakId": DOCTOR_SUB}),
        "/api/doctors/2": FakeResponse(200, {"id": 2, "keycloakId": OTHER_DOCTOR_SUB}),
        "/api/patients/10": FakeResponse(200, {"id": 10, "keycloakId": PATIENT_SUB}),
        "/api/patients/11": FakeResponse(200, {"id": 11, "keycloakId": OTHER_PATIENT_SUB}),
    }

    def fake_get(url, headers, timeout):
        assert headers["X-API-Key"] == API_KEY
        return directory.get(url.removeprefix(SETTINGS["USER_SERVICE_URL"]), FakeResponse(404))

    monkeypatch.setattr("app.infrastructure.user_service_client.requests.get", fake_get)
    return directory
