from pydantic import BaseModel

ZONE_NAMES = {1: "Sunny Meadow", 2: "River Crossing", 3: "Crystal Cave"}


class ProfileOut(BaseModel):
    id: int
    name: str
    crystals: int


class CompanionOut(BaseModel):
    id: str
    name: str
    stage: int


class QuestStateOut(BaseModel):
    quest_id: str
    status: str
    correct_count: int
    zone: int
    npc_name: str
    template: str
    challenge_count: int


class CosmeticOut(BaseModel):
    item_id: str
    slot: str
    label: str
    equipped: bool


class ZoneStateOut(BaseModel):
    zone: int
    name: str
    status: str  # "locked" | "active" | "complete"
    quest_count: int


class BootPayload(BaseModel):
    profile: ProfileOut
    companions: list[CompanionOut]
    quests: list[QuestStateOut]
    cosmetics: list[CosmeticOut]
    collection: list[str]
    flavor: dict[str, dict] = {}
    zones: list[ZoneStateOut] = []


class EquipRequest(BaseModel):
    item_id: str


class BuyRequest(BaseModel):
    item_id: str
