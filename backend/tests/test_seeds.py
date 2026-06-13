import pytest
from app.db import make_engine, make_session_factory
from app.models import Base, Concept, Quest
from app.seeds import seed_all, validate_content


@pytest.fixture
def session(tmp_path):
    engine = make_engine(str(tmp_path / "t.db"))
    Base.metadata.create_all(engine)
    with make_session_factory(engine)() as s:
        yield s


def test_seed_loads_catalogs(session):
    seed_all(session)
    assert session.query(Concept).count() == 9
    assert session.query(Quest).count() == 12


def test_seed_is_idempotent(session):
    seed_all(session)
    seed_all(session)
    assert session.query(Concept).count() == 9


def test_validate_rejects_bad_quest_reference(session):
    seed_all(session)
    bad = {"id": "qx", "zone": 1, "order": 99, "npc_name": "X", "template": "BUILD",
           "tracks": ["geometry"], "max_concept_order": {"geometry": 1},
           "challenge_count": 3, "reward": {}}
    with pytest.raises(ValueError, match="unknown track"):
        validate_content(concepts=_concepts(session), quests=[bad], cosmetics=[])


def _concepts(session):
    return [{"id": c.id, "track": c.track, "order": c.order, "label": c.label}
            for c in session.query(Concept).all()]
