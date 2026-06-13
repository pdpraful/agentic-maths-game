from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.ai.config import FLAVOR_MODEL
from app.ai.flavor_graph import DEFAULT_FLAVOR, run_flavor
from app.models import Quest, StoryFlavor

router = APIRouter(prefix="/api")


class PregenIn(BaseModel):
    quest_ids: list[str] | None = None
    force: bool = False


@router.post("/pregenerate")
async def pregenerate(body: PregenIn, request: Request):
    Session = request.app.state.session_factory
    llm = getattr(request.app.state, "llm", None)

    with Session() as s:
        q = s.query(Quest)
        if body.quest_ids:
            q = q.filter(Quest.id.in_(body.quest_ids))
        quests = q.order_by(Quest.order).all()
        targets = [(qt.id, qt.npc_name, qt.template, qt.zone) for qt in quests]
        existing = {sf.quest_id for sf in s.query(StoryFlavor).all()}

    generated = 0
    skipped = 0
    for quest_id, npc_name, template, zone in targets:
        if quest_id in existing and not body.force:
            skipped += 1
            continue
        if llm is None:
            payload, model = dict(DEFAULT_FLAVOR), "scripted"
        else:
            out = await run_flavor(llm, npc_name=npc_name, template=template, zone=zone)
            payload = out["payload"]
            model = FLAVOR_MODEL if out["source"] == "llm" else "scripted"
        with Session() as s:
            s.merge(StoryFlavor(quest_id=quest_id, payload=payload, model=model))
            s.commit()
        generated += 1

    return {"generated": generated, "skipped": skipped}
