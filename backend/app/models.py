from datetime import datetime, timezone

from sqlalchemy import (JSON, Boolean, DateTime, ForeignKey, Index, Integer,
                        String, UniqueConstraint)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


# ---------- catalogs (seeded from JSON) ----------

class Concept(Base):
    __tablename__ = "concept"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    track: Mapped[str] = mapped_column(String)
    order: Mapped[int] = mapped_column(Integer)
    label: Mapped[str] = mapped_column(String)


class Quest(Base):
    __tablename__ = "quest"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    zone: Mapped[int] = mapped_column(Integer)
    order: Mapped[int] = mapped_column(Integer)
    npc_name: Mapped[str] = mapped_column(String)
    template: Mapped[str] = mapped_column(String)
    tracks: Mapped[list] = mapped_column(JSON)
    max_concept_order: Mapped[dict] = mapped_column(JSON)
    challenge_count: Mapped[int] = mapped_column(Integer)
    reward: Mapped[dict] = mapped_column(JSON)


class CosmeticItem(Base):
    __tablename__ = "cosmetic_item"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    slot: Mapped[str] = mapped_column(String)
    label: Mapped[str] = mapped_column(String)
    cost: Mapped[int] = mapped_column(Integer)
    source: Mapped[str] = mapped_column(String)


class Companion(Base):
    __tablename__ = "companion"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)
    subject: Mapped[str] = mapped_column(String)
    active: Mapped[bool] = mapped_column(Boolean, default=False)


# ---------- player state ----------

class Profile(Base):
    __tablename__ = "profile"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String)
    crystals: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class TrackState(Base):
    __tablename__ = "track_state"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    track: Mapped[str] = mapped_column(String, primary_key=True)
    active_concept_id: Mapped[str] = mapped_column(ForeignKey("concept.id"))


class Mastery(Base):
    __tablename__ = "mastery"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    concept_id: Mapped[str] = mapped_column(ForeignKey("concept.id"), primary_key=True)
    score: Mapped[int] = mapped_column(Integer, default=40)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    recent: Mapped[list] = mapped_column(JSON, default=list)


class QuestState(Base):
    __tablename__ = "quest_state"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    quest_id: Mapped[str] = mapped_column(ForeignKey("quest.id"), primary_key=True)
    status: Mapped[str] = mapped_column(String, default="locked")
    correct_count: Mapped[int] = mapped_column(Integer, default=0)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    streak: Mapped[dict] = mapped_column(JSON, default=dict)
    # Maps concept_id → consecutive wrong count, e.g. {"add_within_10": 2}


class Attempt(Base):
    __tablename__ = "attempt"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    client_attempt_id: Mapped[str] = mapped_column(String)
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"))
    concept_id: Mapped[str] = mapped_column(ForeignKey("concept.id"))
    quest_id: Mapped[str] = mapped_column(ForeignKey("quest.id"))
    question: Mapped[dict] = mapped_column(JSON)
    answer_given: Mapped[int] = mapped_column(Integer)
    correct: Mapped[bool] = mapped_column(Boolean)
    response_ms: Mapped[int] = mapped_column(Integer)
    hints_used: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    __table_args__ = (UniqueConstraint("profile_id", "client_attempt_id"),)


class IssuedQuestion(Base):
    __tablename__ = "issued_question"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"))
    quest_id: Mapped[str] = mapped_column(ForeignKey("quest.id"))
    concept_id: Mapped[str] = mapped_column(ForeignKey("concept.id"))
    payload: Mapped[dict] = mapped_column(JSON)
    answer: Mapped[int] = mapped_column(Integer)
    answered: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class OwnedCosmetic(Base):
    __tablename__ = "owned_cosmetic"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    item_id: Mapped[str] = mapped_column(ForeignKey("cosmetic_item.id"), primary_key=True)
    equipped: Mapped[bool] = mapped_column(Boolean, default=False)


class CompanionState(Base):
    __tablename__ = "companion_state"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    companion_id: Mapped[str] = mapped_column(ForeignKey("companion.id"), primary_key=True)
    stage: Mapped[int] = mapped_column(Integer, default=1)


class CollectionEntry(Base):
    __tablename__ = "collection_entry"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    item_key: Mapped[str] = mapped_column(String, primary_key=True)
    found_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class StoryFlavor(Base):
    __tablename__ = "story_flavor"
    quest_id: Mapped[str] = mapped_column(ForeignKey("quest.id"), primary_key=True)
    payload: Mapped[dict] = mapped_column(JSON)
    model: Mapped[str] = mapped_column(String, default="scripted")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class ZoneState(Base):
    __tablename__ = "zone_state"
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), primary_key=True)
    zone: Mapped[int] = mapped_column(Integer, primary_key=True)
    status: Mapped[str] = mapped_column(String, default="locked")  # locked | active | complete


# ---------- adaptive learning ----------

class Recommendation(Base):
    __tablename__ = "recommendation"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("profile.id"), index=True)
    pillar: Mapped[str] = mapped_column(String)  # "difficulty" | "tutoring" | "story"
    action: Mapped[str] = mapped_column(String)  # pillar-specific action
    concept_id: Mapped[str | None] = mapped_column(String, nullable=True)
    dialogue: Mapped[str | None] = mapped_column(String, nullable=True)
    payload: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    consumed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    __table_args__ = (
        Index("ix_rec_profile_pillar_consumed", "profile_id", "pillar", "consumed"),
    )
