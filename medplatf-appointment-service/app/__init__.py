from flasgger import Swagger
from flask import Flask, jsonify
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy
from marshmallow import ValidationError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.auth.api_key_middleware import check_api_key
from app.errors import ApiError
from config import load_config

db = SQLAlchemy()
migrate = Migrate()

REQUIRED_SETTINGS = (
    "SQLALCHEMY_DATABASE_URI",
    "API_KEY",
    "USER_SERVICE_URL",
    "KEYCLOAK_ISSUER",
    "KEYCLOAK_INTERNAL_URL",
)


def create_app(overrides=None):
    app = Flask(__name__)
    app.config.update(load_config())
    app.config.update(overrides or {})

    missing = [name for name in REQUIRED_SETTINGS if not app.config.get(name)]
    if missing:
        raise RuntimeError(f"Missing required settings: {', '.join(missing)}")

    app.config["SWAGGER"] = {
        "title": "MedPlatf Appointment Service API",
        "uiversion": 3,
        "specs_route": "/apidocs/",
        "securityDefinitions": {
            "Bearer": {
                "type": "apiKey",
                "name": "Authorization",
                "in": "header",
                "description": "Enter: Bearer <your JWT token>",
            },
            "ApiKey": {"type": "apiKey", "name": "X-API-Key", "in": "header"},
        },
    }
    Swagger(app)
    db.init_app(app)
    migrate.init_app(app, db)

    from app.domain.models import Appointment  # noqa: F401  (registers the model)

    @app.before_request
    def enforce_api_key():
        return check_api_key()

    @app.errorhandler(ValidationError)
    def handle_validation_error(error):
        return jsonify(error.messages), 400

    @app.errorhandler(ApiError)
    def handle_api_error(error):
        return jsonify({"error": error.message}), error.status

    @app.get("/health")
    def health():
        try:
            db.session.execute(text("SELECT 1"))
        except SQLAlchemyError:
            return jsonify({"status": "down"}), 503
        return jsonify({"status": "up"}), 200

    from app.api.routes import appointments_bp

    app.register_blueprint(appointments_bp)

    return app
