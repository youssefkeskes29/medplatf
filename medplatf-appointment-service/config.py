import os

from dotenv import load_dotenv
from sqlalchemy.engine import URL

load_dotenv()


def database_uri():
    """DATABASE_URL wins. Otherwise build from parts, so a password needs no URL-escaping."""
    uri = os.getenv("DATABASE_URL")
    if uri:
        return uri
    if not os.getenv("DB_HOST"):
        return None
    return URL.create(
        "mysql",
        username=os.getenv("DB_USERNAME"),
        password=os.getenv("DB_PASSWORD"),
        host=os.getenv("DB_HOST"),
        port=int(os.getenv("DB_PORT", "3306")),
        database=os.getenv("DB_NAME", "medplatf_appointment_db"),
    ).render_as_string(hide_password=False)


def load_config():
    return {
        "SQLALCHEMY_DATABASE_URI": database_uri(),
        "SQLALCHEMY_TRACK_MODIFICATIONS": False,
        "SQLALCHEMY_ENGINE_OPTIONS": {"pool_pre_ping": True},
        "API_KEY": os.getenv("API_KEY"),
        # Doctors' working hours are in this time zone.
        "CLINIC_TIMEZONE": os.getenv("CLINIC_TIMEZONE", "Africa/Tunis"),
        "USER_SERVICE_URL": os.getenv("USER_SERVICE_URL"),
        # Public URL: must equal the iss claim that browsers receive in their tokens.
        "KEYCLOAK_ISSUER": os.getenv("KEYCLOAK_ISSUER"),
        # Internal URL: where this container can actually reach Keycloak.
        "KEYCLOAK_INTERNAL_URL": os.getenv("KEYCLOAK_INTERNAL_URL"),
    }
