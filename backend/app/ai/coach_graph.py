"""LLM coach: generate themed word problems and diagnose mistakes.

Mirrors hint_graph exactly — single LLM call, validate, fall back to the
scripted text on any timeout/error/validation failure. This is the legitimate,
player-reachable job for the LLM: variety in word problems and a warm, specific
tip when the child slips. The math itself stays server-authoritative; the LLM
only writes words around fixed numbers and never reveals the answer.
"""

from typing import TypedDict

from langgraph.graph import END, StateGraph

from app.ai.llm_client import LLMClient, LLMError, LLMTimeout
from app.ai.prompts import (diagnosis_user, tutoring_system, word_problem_system,
                            word_problem_user)
from app.ai.validator import validate_hint, validate_word_problem


class _WPState(TypedDict, total=False):
    theme_item: str
    op: str
    presentation: str
    given: dict
    answer: int
    scripted: str
    text: str
    source: str


def _wp_graph(llm: LLMClient):
    async def call(state: _WPState) -> _WPState:
        try:
            reply = await llm.complete(
                system=word_problem_system(),
                user=word_problem_user(
                    theme_item=state["theme_item"], op=state["op"],
                    presentation=state["presentation"], given=state["given"],
                    answer=state["answer"],
                ),
                max_tokens=90,
            )
        except (LLMTimeout, LLMError):
            return {**state, "text": state["scripted"], "source": "scripted"}
        ok, _ = validate_word_problem(reply, state["given"], state["answer"])
        if not ok:
            return {**state, "text": state["scripted"], "source": "scripted"}
        return {**state, "text": reply, "source": "llm"}

    g = StateGraph(_WPState)
    g.add_node("call", call)
    g.set_entry_point("call")
    g.add_edge("call", END)
    return g.compile()


async def run_word_problem(llm: LLMClient, *, theme_item: str, op: str,
                           presentation: str, given: dict, answer: int,
                           scripted: str) -> dict:
    out = await _wp_graph(llm).ainvoke({
        "theme_item": theme_item, "op": op, "presentation": presentation,
        "given": given, "answer": answer, "scripted": scripted,
    })
    return {"text": out["text"], "source": out["source"]}


class _DxState(TypedDict, total=False):
    op: str
    presentation: str
    given: dict
    answer: int
    answer_given: int
    scripted: str
    text: str
    source: str


def _dx_graph(llm: LLMClient):
    async def call(state: _DxState) -> _DxState:
        try:
            reply = await llm.complete(
                system=tutoring_system(),
                user=diagnosis_user(
                    op=state["op"], presentation=state["presentation"],
                    given=state["given"], answer=state["answer"],
                    answer_given=state["answer_given"],
                ),
                max_tokens=70,
            )
        except (LLMTimeout, LLMError):
            return {**state, "text": state["scripted"], "source": "scripted"}
        # Reuse the hint validator at level 1 (rejects empty / too long / answer leak).
        ok, _ = validate_hint(reply, level=1, answer=state["answer"])
        if not ok:
            return {**state, "text": state["scripted"], "source": "scripted"}
        return {**state, "text": reply, "source": "llm"}

    g = StateGraph(_DxState)
    g.add_node("call", call)
    g.set_entry_point("call")
    g.add_edge("call", END)
    return g.compile()


async def run_diagnosis(llm: LLMClient, *, op: str, presentation: str, given: dict,
                        answer: int, answer_given: int, scripted: str) -> dict:
    out = await _dx_graph(llm).ainvoke({
        "op": op, "presentation": presentation, "given": given, "answer": answer,
        "answer_given": answer_given, "scripted": scripted,
    })
    return {"text": out["text"], "source": out["source"]}
