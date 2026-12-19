from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from flask_migrate import upgrade
from sqlalchemy import inspect

from app import create_app, db
from app.domain.models import Appointment
from tests.conftest import SETTINGS


def migrated_app(tmp_path):
    application = create_app(dict(SETTINGS, SQLALCHEMY_DATABASE_URI=f"sqlite:///{tmp_path}/migrated.db"))
    return application


def test_chain_produces_every_model_column(tmp_path):
    with migrated_app(tmp_path).app_context():
        upgrade()
        columns = {c["name"] for c in inspect(db.engine).get_columns("appointments")}
        assert {c.name for c in Appointment.__table__.columns} <= columns


def test_chain_matches_the_model_exactly(tmp_path):
    with migrated_app(tmp_path).app_context():
        upgrade()
        with db.engine.connect() as connection:
            diff = compare_metadata(MigrationContext.configure(connection), db.metadata)
        assert diff == []


def test_chain_has_a_single_head(tmp_path):
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    config = Config()
    config.set_main_option("script_location", "migrations")
    assert len(ScriptDirectory.from_config(config).get_heads()) == 1
