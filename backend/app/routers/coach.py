"""LLM coach endpoints — themed word problems + mistake diagnosis.

Async, exactly like /hint: build the scripted fallback first, then let the LLM
improve it (validated, never leaks the answer). If no key is configured the
scripted text is returned. Deliberately separate from the sync /challenge and
/attempt routes so the core loop is never blocked or destabilised.
"""

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.ai.coach_graph import run_diagnosis, run_word_problem
from app.models import IssuedQuestion, Quest
from app.routers.profile import get_or_create_profile
from app.word_problems import (scripted_diagnosis, scripted_word_problem,
                               theme_item)

router = APIRouter(prefix="/api")


class WordProblemIn(BaseModel):
    question_id: int


class DiagnoseIn(BaseModel):
    question_id: int
    answer_given: int


def _load(request: Request, question_id: int):
    """Return (op, presentation, given, answer, template) for a profile-owned question."""
    Session = request.app.state.session_factory
    with Session() as s:
        p = get_or_create_profile(s)
        iq = s.get(IssuedQuestion, question_id)
        if iq is None or iq.profile_id != p.id:
            raise HTTPException(404, "unknown question")
        quest = s.get(Quest, iq.quest_id)
        template = quest.template if quest else "BUILD"
        return (iq.payload["op"], iq.payload["presentation"],
                iq.payload["given"], iq.answer, template)


@router.post("/word_problem")
async def word_problem(body: WordProblemIn, request: Request):
    op, presentation, given, answer, template = _load(request, body.question_id)
    scripted = scripted_word_problem(template=template, op=op,
                                     presentation=presentation, given=given)
    llm = getattr(request.app.state, "llm", None)
    if llm is None:
        return {"text": scripted, "source": "scripted"}
    return await run_word_problem(llm, theme_item=theme_item(template), op=op,
                                  presentation=presentation, given=given,
                                  answer=answer, scripted=scripted)


@router.post("/diagnose")
async def diagnose(body: DiagnoseIn, request: Request):
    op, presentation, given, answer, _ = _load(request, body.question_id)
    if body.answer_given == answer:
        return {"text": "", "source": "scripted"}
    scripted = scripted_diagnosis(op=op, answer=answer, answer_given=body.answer_given)
    llm = getattr(request.app.state, "llm", None)
    if llm is None:
        return {"text": scripted, "source": "scripted"}
    return await run_diagnosis(llm, op=op, presentation=presentation, given=given,
                               answer=answer, answer_given=body.answer_given,
                               scripted=scripted)
