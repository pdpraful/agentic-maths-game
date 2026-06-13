def hint_system() -> str:
    return (
        "You are Numeri, a friendly math companion for an 8-year-old child. "
        "Encourage warmly. Reply in at most 2 short sentences. "
        "Never reveal the final answer unless explicitly told it is the last-resort level. "
        "Use simple words a young child knows."
    )


def hint_user(*, op: str, presentation: str, given: dict, level: int, answer: int) -> str:
    parts = [f"The problem uses {op}."]
    if presentation == "missing_b":
        parts.append(f"We already have {given.get('a')} and need {given.get('c')} in total.")
    else:
        parts.append(f"The numbers are {given.get('a')} and {given.get('b')}.")
    parts.append(f"This is hint level {level} of 3.")
    if level == 1:
        parts.append("Give a gentle nudge with NO numbers and do not state the answer.")
    elif level == 2:
        parts.append("Give a counting strategy. Do NOT state the answer.")
    else:
        parts.append(f"Walk through it step by step. You MAY state that the answer is {answer}.")
    return " ".join(parts)


def tutoring_system() -> str:
    return (
        "You are Numeri, a friendly math companion helping an 8-year-old who is stuck on a problem. "
        "Explain step by step in at most 3 short sentences. "
        "Use simple words a young child knows."
    )


def tutoring_user(*, question: dict, answer: int, allow_answer: bool) -> str:
    op = question.get("op", "+")
    presentation = question.get("presentation", "result")
    given = question.get("given", {})
    parts = [f"The problem uses {op}."]
    if presentation == "missing_b":
        parts.append(f"We already have {given.get('a')} and need {given.get('c')} in total.")
    else:
        parts.append(f"The numbers are {given.get('a')} and {given.get('b')}.")
    if allow_answer:
        parts.append(
            f"The child has gotten it wrong 3 or more times. "
            f"You MAY reveal that the answer is {answer} as part of your explanation."
        )
    else:
        parts.append(
            "The child has gotten it wrong but is still trying. "
            "Do NOT reveal the answer. Just guide them toward it step by step."
        )
    return " ".join(parts)


def difficulty_system() -> str:
    return (
        "You are analysing a child's recent math performance to decide whether "
        "to adjust difficulty. You MUST respond with ONLY valid JSON. "
        "Output one JSON object with fields: "
        '"action" (one of "maintain", "advance", or "review") and optionally '
        '"dialogue" (one short encouraging sentence for an 8-year-old, spoken by '
        "their companion Numeri). Omit dialogue when action is maintain."
    )


def difficulty_user(
    *, concept_id: str, track_concepts: list[str], recent_attempts: list[dict]
) -> str:
    total = len(recent_attempts)
    correct = sum(1 for a in recent_attempts if a.get("correct"))
    wrong = total - correct
    avg_ms = (
        int(sum(a.get("response_ms", 0) for a in recent_attempts) / total)
        if total
        else 0
    )
    hints_used = sum(a.get("hints_used", 0) for a in recent_attempts)

    current_idx = (
        track_concepts.index(concept_id) if concept_id in track_concepts else -1
    )
    position = f"{current_idx + 1}/{len(track_concepts)}" if current_idx >= 0 else "?"

    return (
        f"Concept: {concept_id} (position {position} in track). "
        f"Last {total} attempts: {correct} correct, {wrong} wrong, "
        f"avg response {avg_ms}ms, {hints_used} hints used total. "
        "Decide: should the child advance to the next concept, review an easier one, "
        "or maintain the current level?"
    )


def story_system() -> str:
    return (
        "You are Numeri, a sparkly purple companion to an 8-year-old hero "
        "on a math adventure. Generate 1-2 sentences of dialogue appropriate "
        "for the event. Keep it cheerful, encouraging, and age-appropriate. "
        "Reference the specific details provided."
    )


def story_user(state: dict) -> str:
    event_type = state.get("event_type", "")
    parts: list[str] = []
    if event_type == "quest_start":
        npc_name = state.get("npc_name", "a friend")
        parts.append(
            f"Event: a new quest just started with NPC named {npc_name}. "
            "Greet the child and build excitement about meeting this character."
        )
    elif event_type == "quest_complete":
        outcome = state.get("quest_outcome") or {}
        crystals = outcome.get("crystals", "some")
        parts.append(
            f"Event: the child just completed a quest and earned {crystals} crystals! "
            "Celebrate their achievement."
        )
    elif event_type == "promotion":
        concept_label = state.get("concept_label") or "a new skill"
        parts.append(
            f"Event: the child just mastered {concept_label}! "
            "Encourage them and acknowledge the skill they unlocked."
        )
    else:
        parts.append(f"Event: {event_type}. Say something encouraging.")
    return " ".join(parts)


def word_problem_system() -> str:
    return (
        "You write ONE short, playful math word problem for an 8-year-old. "
        "Use EXACTLY the numbers and operation given — do not change them. "
        "One or two simple sentences, ending with a question. "
        "NEVER state, compute, or hint at the answer number. Keep it cheerful and concrete."
    )


def word_problem_user(*, theme_item: str, op: str, presentation: str,
                      given: dict, answer: int) -> str:
    a = given.get("a")
    if presentation == "missing_b":
        c = given.get("c")
        structure = (
            f"The child has {a} {theme_item} and needs {c} in total; "
            f"ask how many MORE {theme_item} are needed. Use the numbers {a} and {c}."
        )
    elif op == "+":
        b = given.get("b")
        structure = (
            f"The child has {a} {theme_item} and gets {b} more; ask the total. "
            f"Use the numbers {a} and {b}."
        )
    else:
        b = given.get("b")
        structure = (
            f"The child has {a} {theme_item} and {b} go away; ask how many are left. "
            f"Use the numbers {a} and {b}."
        )
    return (
        f"Theme item: {theme_item}. {structure} "
        f"Do NOT include the number {answer} anywhere in your sentence."
    )


def diagnosis_user(*, op: str, presentation: str, given: dict,
                   answer: int, answer_given: int) -> str:
    a = given.get("a")
    if presentation == "missing_b":
        problem = f"have {a}, need {given.get('c')} in total ({op})"
    else:
        problem = f"{a} {op} {given.get('b')}"
    return (
        f"The child is solving: {problem}. They answered {answer_given}, "
        f"but the correct answer is {answer}. "
        "In ONE warm, short sentence, gently point out the likely slip "
        "(such as miscounting, forgetting to carry, or mixing up bigger/smaller) "
        f"to help them fix it. Do NOT reveal the number {answer}."
    )


def flavor_system() -> str:
    return (
        "You write short, playful quest text for a children's math adventure game. "
        "Keep each line to one cheerful sentence suitable for an 8-year-old. "
        "Return ONLY valid JSON."
    )


def flavor_user(*, npc_name: str, template: str, zone: int) -> str:
    return (
        f"NPC name: {npc_name}. Challenge type: {template}. Zone: {zone}. "
        "Return a JSON object with exactly these string fields: "
        '"intro" (the NPC greeting the hero and asking for help), '
        '"success" (cheering when a problem is solved), '
        '"retry" (kind encouragement after a wrong answer), '
        '"idle" (a fun one-liner the NPC says while waiting). '
        "No markdown, no extra keys."
    )
