import re

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.ai.background_worker import BackgroundWorker
from app.ai.config import HINT_MODEL, HINT_TIMEOUT_S, api_key
from app.ai.llm_client import OpenRouterClient
from app.db import make_engine, make_session_factory
from app.models import Base
from app.routers import (challenge, coach, hint, pregenerate, profile, quests,
                         zones)
from app.seeds import seed_all


def create_app() -> FastAPI:
    app = FastAPI(title="Crystal Valley")
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=r"^http://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+):\d+$",
        allow_methods=["*"],
        allow_headers=["*"],
    )
    engine = make_engine()
    Base.metadata.create_all(engine)
    app.state.session_factory = make_session_factory(engine)
    with app.state.session_factory() as s:
        seed_all(s)

    key = api_key()
    if key:
        app.state.llm = OpenRouterClient(api_key=key, model=HINT_MODEL, timeout_s=HINT_TIMEOUT_S)

    # Initialize the background worker for adaptive learning
    app.state.background_worker = BackgroundWorker(
        llm=app.state.llm if hasattr(app.state, "llm") else None,
        session_factory=app.state.session_factory,
    )

    app.include_router(challenge.router)
    app.include_router(coach.router)
    app.include_router(hint.router)
    app.include_router(pregenerate.router)
    app.include_router(profile.router)
    app.include_router(quests.router)
    app.include_router(zones.router)

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    return app
