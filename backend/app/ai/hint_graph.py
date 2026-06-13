from typing import TypedDict

from langgraph.graph import END, StateGraph

from app.ai.config import HINT_MODEL
from app.ai.llm_client import LLMClient, LLMError, LLMTimeout
from app.ai.prompts import hint_system, hint_user
from app.ai.validator import validate_hint


class HintState(TypedDict, total=False):
    question: dict
    level: int
    answer: int
    scripted: str
    text: str
    source: str


def _build_graph(llm: LLMClient):
    async def call(state: HintState) -> HintState:
        q = state["question"]
        try:
            reply = await llm.complete(
                system=hint_system(),
                user=hint_user(
                    op=q["op"],
                    presentation=q["presentation"],
                    given=q["given"],
                    level=state["level"],
                    answer=state["answer"],
                ),
                max_tokens=80,
            )
        except (LLMTimeout, LLMError):
            return {**state, "text": state["scripted"], "source": "scripted"}
        ok, _ = validate_hint(reply, level=state["level"], answer=state["answer"])
        if not ok:
            return {**state, "text": state["scripted"], "source": "scripted"}
        return {**state, "text": reply, "source": "llm"}

    g = StateGraph(HintState)
    g.add_node("call", call)
    g.set_entry_point("call")
    g.add_edge("call", END)
    return g.compile()


async def run_hint(
    llm: LLMClient,
    *,
    question: dict,
    level: int,
    answer: int,
    scripted: str,
) -> dict:
    graph = _build_graph(llm)
    out = await graph.ainvoke(
        {"question": question, "level": level, "answer": answer, "scripted": scripted}
    )
    return {"text": out["text"], "source": out["source"], "level": level}
