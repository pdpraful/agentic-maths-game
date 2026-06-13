import json
import re

from app.ai.llm_client import LLMClient, LLMError, LLMTimeout
from app.ai.prompts import flavor_system, flavor_user

REQUIRED = {"intro", "success", "retry", "idle"}

DEFAULT_FLAVOR = {
    "intro": "Hello, hero! Can you help me with a little math?",
    "success": "Wonderful! You did it!",
    "retry": "Almost — let's try once more, you've got this!",
    "idle": "Hmm, let me think about these numbers...",
}


def _parse(reply: str) -> dict | None:
    text = reply.strip()
    if text.startswith("```"):
        text = re.sub(r"^```[a-zA-Z]*\s*", "", text)
        text = re.sub(r"\s*```$", "", text).strip()
    candidates = [text]
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if m:
        candidates.append(m.group(0))
    for cand in candidates:
        try:
            data = json.loads(cand)
        except (json.JSONDecodeError, TypeError):
            continue
        if not isinstance(data, dict) or not REQUIRED.issubset(data):
            continue
        if not all(isinstance(data[k], str) and data[k].strip() for k in REQUIRED):
            continue
        return {k: data[k] for k in REQUIRED}
    return None


async def run_flavor(llm: LLMClient, *, npc_name: str, template: str, zone: int) -> dict:
    try:
        reply = await llm.complete(
            system=flavor_system(),
            user=flavor_user(npc_name=npc_name, template=template, zone=zone),
            max_tokens=300,
        )
    except (LLMTimeout, LLMError):
        return {"payload": dict(DEFAULT_FLAVOR), "source": "scripted"}
    parsed = _parse(reply)
    if parsed is None:
        return {"payload": dict(DEFAULT_FLAVOR), "source": "scripted"}
    return {"payload": parsed, "source": "llm"}
