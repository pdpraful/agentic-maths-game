import random
from dataclasses import dataclass

GAIN = 8
FAST_BONUS = 2
LOSS = 10
FAST_MS = 8000
PROMOTE_SCORE = 70
PROMOTE_RESET = 40
DEMOTE_SCORE = 25
DEMOTE_RESET = 50
REVIEW_SHARE = 0.2
RECENT_WINDOW = 5


@dataclass(frozen=True)
class MasteryUpdate:
    score: int
    recent: list
    promoted: bool
    demoted: bool


def apply_attempt(score: int, recent: list, correct: bool,
                  response_ms: int, hints_used: int) -> MasteryUpdate:
    recent = (recent + [correct])[-RECENT_WINDOW:]
    if correct:
        gain = GAIN + (FAST_BONUS if response_ms <= FAST_MS else 0)
        gain //= 2 ** hints_used
        score = min(100, score + gain)
    else:
        score = max(0, score - LOSS)

    promoted = score >= PROMOTE_SCORE and recent.count(True) >= 4
    demoted = score < DEMOTE_SCORE
    return MasteryUpdate(score=score, recent=recent, promoted=promoted, demoted=demoted)


def pick_concept(track_concepts: list, active: str, rng: random.Random) -> str:
    """80% active concept, 20% spaced review from earlier concepts in the track."""
    idx = track_concepts.index(active)
    if idx > 0 and rng.random() < REVIEW_SHARE:
        return rng.choice(track_concepts[:idx])
    return active
