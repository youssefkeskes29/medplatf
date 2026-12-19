import requests
from flask import current_app

from app.errors import ApiError


def get_doctor(doctor_id, jwt_token):
    return _get_resource("doctors", doctor_id, jwt_token)


def get_patient(patient_id, jwt_token):
    return _get_resource("patients", patient_id, jwt_token)


def _get_resource(resource_type, resource_id, jwt_token):
    """Returns the resource, or None on 404. A 403 stays a 403 rather than looking like a 404."""
    url = f"{current_app.config['USER_SERVICE_URL']}/api/{resource_type}/{resource_id}"
    headers = {
        "X-API-Key": current_app.config["API_KEY"],
        "Authorization": f"Bearer {jwt_token}",
    }

    try:
        response = requests.get(url, headers=headers, timeout=5)
    except requests.exceptions.RequestException as error:
        raise ApiError(503, "The user service is unreachable. Try again shortly.") from error

    if response.status_code == 200:
        return response.json()
    if response.status_code == 404:
        return None
    if response.status_code == 403:
        raise ApiError(403, "You can only book appointments for yourself.")
    raise ApiError(503, "The user service could not answer. Try again shortly.")
