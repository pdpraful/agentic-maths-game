import os
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
except ImportError:
    pass


def api_key() -> str | None:
    return os.environ.get("OPENROUTER_API_KEY")


HINT_MODEL = os.environ.get("CV_HINT_MODEL", "deepseek/deepseek-v4-flash")
FLAVOR_MODEL = os.environ.get("CV_FLAVOR_MODEL", "deepseek/deepseek-v4-flash")
DIFFICULTY_MODEL = os.environ.get("CV_DIFFICULTY_MODEL", "deepseek/deepseek-v4-flash")
TUTORING_MODEL = os.environ.get("CV_TUTORING_MODEL", "deepseek/deepseek-v4-flash")
STORY_MODEL = os.environ.get("CV_STORY_MODEL", "deepseek/deepseek-v4-flash")
HINT_TIMEOUT_S = float(os.environ.get("CV_HINT_TIMEOUT_S", "8"))
FLAVOR_TIMEOUT_S = float(os.environ.get("CV_FLAVOR_TIMEOUT_S", "30"))
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

LIVE_MODELS = [m.strip() for m in
               os.environ.get("CV_LIVE_MODELS", "deepseek/deepseek-v4-flash").split(",")
               if m.strip()]
