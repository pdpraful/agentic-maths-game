import json
from pathlib import Path

from sqlalchemy.orm import Session

from app.models import Companion, Concept, CosmeticItem, Quest

CONTENT_DIR = Path(__file__).parent / "content"

VALID_TEMPLATES = {"BUILD", "TRADE", "REPAIR", "UNLOCK"}

# Module-level cache for flavor NPC data, loaded at seed time
_flavor_npcs: dict = {}


def _load(name: str):
    return json.loads((CONTENT_DIR / name).read_text())


def validate_content(concepts: list, quests: list, cosmetics: list) -> None:
    """Fail fast at boot on malformed content. Raises ValueError."""
    tracks = {}
    for c in concepts:
        tracks.setdefault(c["track"], set()).add(c["order"])
    cosmetic_ids = {c["id"] for c in cosmetics}
    orders = set()
    for q in quests:
        if q["template"] not in VALID_TEMPLATES:
            raise ValueError(f"quest {q['id']}: unknown template {q['template']}")
        if q["order"] in orders:
            raise ValueError(f"quest {q['id']}: duplicate order {q['order']}")
        orders.add(q["order"])
        for t in q["tracks"]:
            if t not in tracks:
                raise ValueError(f"quest {q['id']}: unknown track {t}")
            cap = q["max_concept_order"].get(t)
            if cap is None or cap not in tracks[t]:
                raise ValueError(f"quest {q['id']}: bad max_concept_order for {t}")
        cos = q["reward"].get("cosmetic_id")
        if cos and cos not in cosmetic_ids:
            raise ValueError(f"quest {q['id']}: unknown cosmetic {cos}")


def validate_flavor_npcs(data: dict) -> None:
    """Validate flavor_npcs.json structure. Raises ValueError on malformed data."""
    if not isinstance(data, dict):
        raise ValueError("flavor_npcs.json must be a JSON object")
    for npc_id, entry in data.items():
        if not isinstance(entry, dict):
            raise ValueError(f"flavor NPC '{npc_id}': entry must be an object")
        if "npc_name" not in entry:
            raise ValueError(f"flavor NPC '{npc_id}': missing required key 'npc_name'")
        if "scripted" not in entry:
            raise ValueError(f"flavor NPC '{npc_id}': missing required key 'scripted'")
        if not isinstance(entry["scripted"], list) or len(entry["scripted"]) == 0:
            raise ValueError(f"flavor NPC '{npc_id}': 'scripted' must be a non-empty list")


def get_flavor_npcs() -> dict:
    """Return cached flavor NPC data. Must be called after seed_all."""
    return _flavor_npcs


def seed_all(session: Session) -> None:
    global _flavor_npcs

    concepts = _load("concepts.json")
    quests = _load("quests.json")
    cosmetics = _load("cosmetics.json")
    companions = _load("companions.json")
    validate_content(concepts, quests, cosmetics)

    # Load and validate flavor NPCs
    flavor_npcs = _load("flavor_npcs.json")
    validate_flavor_npcs(flavor_npcs)
    _flavor_npcs = flavor_npcs

    for row in concepts:
        session.merge(Concept(**row))
    for row in quests:
        session.merge(Quest(**row))
    for row in cosmetics:
        session.merge(CosmeticItem(**row))
    for row in companions:
        session.merge(Companion(**row))
    session.commit()
