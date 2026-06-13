from typing import Protocol

import httpx

from app.ai.config import OPENROUTER_URL


class LLMTimeout(Exception):
    pass


class LLMError(Exception):
    pass


class LLMClient(Protocol):
    async def complete(self, *, system: str, user: str, max_tokens: int) -> str: ...


class OpenRouterClient:
    def __init__(self, api_key: str, model: str, timeout_s: float):
        self._key = api_key
        self._model = model
        self._timeout = timeout_s

    async def complete(self, *, system: str, user: str, max_tokens: int) -> str:
        headers = {"Authorization": f"Bearer {self._key}",
                   "Content-Type": "application/json"}
        payload = {
            "model": self._model,
            "max_tokens": max_tokens,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
        }
        try:
            async with httpx.AsyncClient(timeout=self._timeout) as c:
                resp = await c.post(OPENROUTER_URL, json=payload, headers=headers)
        except httpx.TimeoutException as e:
            raise LLMTimeout(str(e)) from e
        except httpx.HTTPError as e:
            raise LLMError(str(e)) from e
        if resp.status_code != 200:
            raise LLMError(f"status {resp.status_code}")
        data = resp.json()
        # Be defensive: rate-limits / safety refusals / malformed responses can
        # omit choices or return null content. Treat any of these as an LLMError
        # so the caller falls back to the scripted hint instead of crashing.
        try:
            content = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as e:
            raise LLMError(f"malformed response: {e}") from e
        if not content or not content.strip():
            raise LLMError("empty content")
        return content.strip()


class FakeLLM:
    def __init__(self, reply: str = "", raise_timeout: bool = False, raise_error: bool = False):
        self.reply = reply
        self.raise_timeout = raise_timeout
        self.raise_error = raise_error
        self.calls: list[dict] = []

    async def complete(self, *, system: str, user: str, max_tokens: int) -> str:
        self.calls.append({"system": system, "user": user, "max_tokens": max_tokens})
        if self.raise_timeout:
            raise LLMTimeout("fake timeout")
        if self.raise_error:
            raise LLMError("fake error")
        return self.reply
