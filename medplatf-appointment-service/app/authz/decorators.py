from functools import wraps

import jwt as pyjwt
from flask import jsonify, request

from app.auth.jwt_verifier import KeycloakUnavailable, verify_token
from app.authz.casbin_enforcer import check_permission


def extract_role(decoded_token):
    roles = decoded_token.get("realm_access", {}).get("roles", [])

    for role in ("ADMIN", "DOCTOR", "PATIENT"):
        if role in roles:
            return role

    return None


def require_permission(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization")

        if not auth_header or not auth_header.startswith("Bearer "):
            return jsonify({"error": "Missing or invalid Authorization header."}), 401

        token = auth_header.removeprefix("Bearer ")

        try:
            decoded_token = verify_token(token)
        except KeycloakUnavailable:
            return jsonify({"error": "The sign-in service is unreachable. Try again shortly."}), 503
        except pyjwt.ExpiredSignatureError:
            return jsonify({"error": "Token has expired."}), 401
        except pyjwt.PyJWTError as e:
            return jsonify({"error": f"Invalid token: {e}"}), 401

        role = extract_role(decoded_token)
        if role is None:
            return jsonify({"error": "No valid application role found in token."}), 403

        request.current_role = role
        request.current_jwt = decoded_token

        if not check_permission(role, request.path, request.method):
            return jsonify({"error": "Access Denied: insufficient permissions for this action."}), 403

        return f(*args, **kwargs)

    return decorated
