from app.db import make_engine, make_session_factory
from app.models import Base, Profile


def test_tables_create_and_profile_roundtrip(tmp_path):
    engine = make_engine(str(tmp_path / "t.db"))
    Base.metadata.create_all(engine)
    Session = make_session_factory(engine)
    with Session() as s:
        s.add(Profile(name="Hero", crystals=0))
        s.commit()
        p = s.query(Profile).one()
        assert p.name == "Hero"
        assert p.crystals == 0


def test_wal_enabled(tmp_path):
    engine = make_engine(str(tmp_path / "t.db"))
    with engine.connect() as conn:
        from sqlalchemy import text
        mode = conn.execute(text("PRAGMA journal_mode")).scalar()
    assert mode == "wal"
