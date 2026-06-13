import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("GAME_DB", str(tmp_path / "test.db"))
    from app.main import create_app
    app = create_app()
    # Keep the non-live suite hermetic: even if OPENROUTER_API_KEY is present in
    # backend/.env (needed by the live tier), no ordinary test should hit the
    # network. Tests that exercise the LLM path install a FakeLLM explicitly.
    if hasattr(app.state, "llm"):
        delattr(app.state, "llm")
    with TestClient(app) as c:
        yield c
