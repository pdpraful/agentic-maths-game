import os
from datetime import datetime, timezone, timedelta

from sqlalchemy.orm import Session

from app.models import Recommendation

RECOMMENDATION_TTL = timedelta(
    seconds=int(os.environ.get("CV_RECOMMENDATION_TTL_S", "600"))
)


def get_active(
    session: Session, profile_id: int, pillar: str
) -> Recommendation | None:
    """Get the active (unconsumed, non-expired) recommendation for a pillar."""
    cutoff = datetime.now(timezone.utc) - RECOMMENDATION_TTL
    rec = (
        session.query(Recommendation)
        .filter_by(profile_id=profile_id, pillar=pillar, consumed=False)
        .filter(Recommendation.created_at > cutoff)
        .first()
    )
    return rec


def consume(session: Session, recommendation: Recommendation) -> None:
    """Mark a recommendation as consumed."""
    recommendation.consumed = True


def expire_stale(session: Session, profile_id: int) -> int:
    """Delete recommendations older than TTL. Returns count deleted."""
    cutoff = datetime.now(timezone.utc) - RECOMMENDATION_TTL
    count = (
        session.query(Recommendation)
        .filter_by(profile_id=profile_id, consumed=False)
        .filter(Recommendation.created_at <= cutoff)
        .delete()
    )
    return count
