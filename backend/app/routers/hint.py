from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.ai.hint_graph import run_hint
from app.hints import scripted_hint
from app.models import IssuedQuestion
from app.routers.profile import get_or_create_profile

router = APIRouter(prefix="/api")


class HintIn(BaseModel):
    question_id: int
    level: int = Field(ge=1, le=3)


@router.post("/hint")
async def hint(body: HintIn, request: Request):
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        iq = s.get(IssuedQuestion, body.question_id)
        if iq is None or iq.profile_id != p.id:
            raise HTTPException(404, "unknown question")
        scripted = scripted_hint(iq, body.level)
        question = {"op": iq.payload["op"], "presentation": iq.payload["presentation"],
                    "given": iq.payload["given"]}
        answer = iq.answer

    llm = getattr(request.app.state, "llm", None)
    if llm is None:
        return {"text": scripted, "source": "scripted", "level": body.level}
    return await run_hint(llm, question=question, level=body.level,
                          answer=answer, scripted=scripted)
