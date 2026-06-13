import os

from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker


def db_path() -> str:
    return os.environ.get("GAME_DB", "game.db")


def make_engine(path: str | None = None):
    engine = create_engine(f"sqlite:///{path or db_path()}")

    @event.listens_for(engine, "connect")
    def _set_pragmas(dbapi_conn, _):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA journal_mode=WAL")
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    return engine


def make_session_factory(engine):
    return sessionmaker(bind=engine, expire_on_commit=False)
