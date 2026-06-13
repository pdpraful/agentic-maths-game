"""Story Agent LangGraph graph.

Generates personalized Numeri companion dialogue for game events:
- quest_start: greeting when a quest becomes active (reference NPC name)
- quest_complete: celebration after finishing a quest (reference crystals earned)
- promotion: encouragement when mastering a concept (reference the skill)

Follows the same StateGraph pattern as hint_graph.py.
"""

from typing import TypedDict

from langgraph.graph import END, StateGraph

from app.ai.content_validator import validate_content
from app.ai.llm_client import LLMClient, LLMError, LLMTimeout
from app.ai.prompts import story_system, story_user


class StoryState(TypedDict, total=False):
    event_type: str  # "quest_start" | "quest_complete" | "promotion"
    npc_name: str
    quest_outcome: dict | None
    concept_label: str | None
    scripted: str
    dialogue: str
    source: str


def _build_graph(llm: LLMClient):
    async def call(state: StoryState) -> StoryState:
        try:
            reply = await llm.complete(
                system=story_system(),
                user=story_user(state),
                max_tokens=60,
            )
        except (LLMTimeout, LLMError):
            return {**state, "dialogue": state["scripted"], "source": "scripted"}
        ok, _ = validate_content(reply, category="story", answer=None)
        if not ok:
            return {**state, "dialogue": state["scripted"], "source": "scripted"}
        return {**state, "dialogue": reply, "source": "llm"}

    g = StateGraph(StoryState)
    g.add_node("call", call)
    g.set_entry_point("call")
    g.add_edge("call", END)
    return g.compile()


async def run_story(
    llm: LLMClient,
    *,
    event_type: str,
    npc_name: str = "",
    quest_outcome: dict | None = None,
    concept_label: str | None = None,
    scripted: str = "",
) -> dict:
    """Run the story agent graph and return a result dict."""
    graph = _build_graph(llm)
    out = await graph.ainvoke(
        {
            "event_type": event_type,
            "npc_name": npc_name,
            "quest_outcome": quest_outcome,
            "concept_label": concept_label,
            "scripted": scripted,
        }
    )
    return {"dialogue": out["dialogue"], "source": out["source"]}
