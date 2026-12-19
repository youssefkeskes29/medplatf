import time

import pytest
from jwt.exceptions import PyJWKClientConnectionError

from app.auth import jwt_verifier
from tests.conftest import ADMIN, API_KEY, WRONG_KEY, headers, make_token

URL = "/api/appointments"


def bearer(token):
    return {"X-API-Key": API_KEY, "Authorization": f"Bearer {token}"}


def test_missing_api_key(client):
    response = client.get(URL, headers={"Authorization": f"Bearer {make_token()}"})
    assert response.status_code == 401


def test_wrong_api_key(client):
    response = client.get(URL, headers={"X-API-Key": "nope", "Authorization": f"Bearer {make_token()}"})
    assert response.status_code == 401


def test_health_needs_no_key(client):
    assert client.get("/health").status_code == 200


def test_missing_token(client):
    assert client.get(URL, headers={"X-API-Key": API_KEY}).status_code == 401


def test_garbage_token(client):
    assert client.get(URL, headers=bearer("not-a-jwt")).status_code == 401


def test_valid_token(client):
    assert client.get(URL, headers=headers()).status_code == 200


def test_expired_token(client):
    token = make_token(exp=int(time.time()) - 10)
    response = client.get(URL, headers=bearer(token))
    assert response.status_code == 401
    assert "expired" in response.get_json()["error"].lower()


def test_wrong_audience(client):
    assert client.get(URL, headers=bearer(make_token(aud="someone-else"))).status_code == 401


def test_wrong_issuer(client):
    # The internal URL is a valid Keycloak address but must not pass as the issuer.
    token = make_token(iss="http://keycloak.test:8080/realms/medplatf")
    assert client.get(URL, headers=bearer(token)).status_code == 401


def test_wrong_signature(client):
    assert client.get(URL, headers=bearer(make_token(key=WRONG_KEY))).status_code == 401


def test_token_without_app_role_is_forbidden(client):
    assert client.get(URL, headers=headers(role=None)).status_code == 403


def test_keycloak_unreachable_is_503(app, client, monkeypatch):
    def unreachable(token):
        raise jwt_verifier.KeycloakUnavailable("down")

    monkeypatch.setattr("app.auth.jwt_verifier._signing_key", unreachable)
    assert client.get(URL, headers=headers(**ADMIN)).status_code == 503


def test_jwks_connection_error_becomes_keycloak_unavailable(app, monkeypatch):
    """Covers the real _signing_key, which the other tests replace."""
    from tests.conftest import SETTINGS  # noqa: F401

    class Client:
        def get_signing_key_from_jwt(self, token):
            raise PyJWKClientConnectionError("refused")

    monkeypatch.undo()
    urls = []
    monkeypatch.setattr(jwt_verifier, "_jwks_client", lambda url: urls.append(url) or Client())
    with pytest.raises(jwt_verifier.KeycloakUnavailable):
        jwt_verifier._signing_key("token")
    # Keys come from the internal host, never from the public issuer.
    assert urls == ["http://keycloak.test:8080/realms/medplatf/protocol/openid-connect/certs"]


def test_app_refuses_to_start_without_api_key(monkeypatch):
    from app import create_app

    monkeypatch.delenv("API_KEY", raising=False)
    with pytest.raises(RuntimeError, match="API_KEY"):
        create_app({"API_KEY": None, "SQLALCHEMY_DATABASE_URI": "sqlite://"})
