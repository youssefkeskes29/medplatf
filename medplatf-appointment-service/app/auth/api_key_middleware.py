import hmac

from flask import current_app, jsonify, request

EXEMPT_PATHS = ("/apidocs", "/apispec", "/flasgger_static", "/health")


def check_api_key():
    if request.path.startswith(EXEMPT_PATHS):
        return None

    provided = request.headers.get("X-API-Key", "")
    if not hmac.compare_digest(provided.encode(), current_app.config["API_KEY"].encode()):
        return jsonify({"error": "Invalid or missing API key."}), 401
    return None
