from typing import TypedDict

from langgraph.graph import END, StateGraph

from app.ai.content_validator import validate_content
from app.ai.llm_client import LLMClient, LLMError, LLMTimeout
from app.ai.prompts import tutoring_system, tutoring_user


class TutoringState(TypedDict, total=False):
    question: dict  # op, presentation, given
    answer: int
    streak: int  # current streak count
    scripted: str  # fallback level-3 hint
    text: str
    source: str


def _build_graph(llm: LLMClient):
    async def call(state: TutoringState) -> TutoringState:
        allow_answer = state["streak"] >= 3
        try:
            reply = await llm.complete(
                system=tutoring_system(),
                user=tutoring_user(
                    question=state["question"],
                    answer=state["answer"],
                    allow_answer=allow_answer,
                ),
                max_tokens=100,
            )
        except (LLMTimeout, LLMError):
            return {**state, "text": state["scripted"], "source": "scripted"}
        ok, _ = validate_content(
            reply,
            category="tutoring",
            answer=state["answer"],
            allow_answer=allow_answer,
        )
        if not ok:
            return {**state, "text": state["scripted"], "source": "scripted"}
        return {**state, "text": reply, "source": "llm"}

    g = StateGraph(TutoringState)
    g.add_node("call", call)
    g.set_entry_point("call")
    g.add_edge("call", END)
    return g.compile()


async def run_tutoring(
    llm: LLMClient,
    *,
    question: dict,
    answer: int,
    streak: int,
    scripted: str,
) -> dict:
    graph = _build_graph(llm)
    out = await graph.ainvoke(
        {"question": question, "answer": answer, "streak": streak, "scripted": scripted}
    )
    return {"text": out["text"], "source": out["source"]}
