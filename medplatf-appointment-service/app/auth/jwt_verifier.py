from functools import lru_cache

import jwt
from flask import current_app
from jwt import PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError


class KeycloakUnavailable(Exception):
    """The signing keys could not be fetched, so the token can be neither accepted nor rejected."""


@lru_cache(maxsize=4)
def _jwks_client(url):
    # PyJWKClient refetches when it meets an unknown kid, which handles key rotation.
    return PyJWKClient(url, cache_jwk_set=True, lifespan=300, timeout=5)


def _signing_key(token):
    realm = current_app.config["KEYCLOAK_ISSUER"].rstrip("/").rsplit("/", 1)[-1]
    internal = current_app.config["KEYCLOAK_INTERNAL_URL"].rstrip("/")
    url = f"{internal}/realms/{realm}/protocol/openid-connect/certs"
    try:
        return _jwks_client(url).get_signing_key_from_jwt(token).key
    except PyJWKClientConnectionError as error:
        raise KeycloakUnavailable(str(error)) from error


def verify_token(token):
    return jwt.decode(
        token,
        _signing_key(token),
        algorithms=["RS256"],
        audience="account",
        issuer=current_app.config["KEYCLOAK_ISSUER"],
        options={"require": ["exp", "iat", "sub"]},
    )
