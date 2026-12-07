"""Thin, resilient client for the Google Gemini API.

Every AI request in SmartStudy AI flows through this module on the server; the
key is read from backend/.env and is never returned to the browser.
"""
from __future__ import annotations

import asyncio
import json
import re
from typing import Any

import httpx

from ..config import get_settings

API_ROOT = "https://generativelanguage.googleapis.com/v1beta"
RETRYABLE = {429, 500, 502, 503, 504}


class GeminiError(RuntimeError):
    """Raised when every configured model fails."""


def _extract_text(payload: dict[str, Any]) -> tuple[str, str]:
    text = ""
    finish = ""
    for candidate in payload.get("candidates", []) or []:
        finish = candidate.get("finishReason") or finish
        for part in candidate.get("content", {}).get("parts", []) or []:
            if isinstance(part.get("text"), str):
                text += part["text"]
    return text, finish


def _loose_json(text: str) -> Any:
    """Parse JSON even when the model wraps it in prose or fences."""
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?", "", cleaned).strip()
    cleaned = re.sub(r"```$", "", cleaned).strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass
    decoder = json.JSONDecoder()
    for index, char in enumerate(cleaned):
        if char in "[{":
            try:
                value, _ = decoder.raw_decode(cleaned[index:])
                return value
            except json.JSONDecodeError:
                continue
    raise GeminiError("The AI response was not valid JSON. Please try again.")


class GeminiService:
    def __init__(self) -> None:
        settings = get_settings()
        self.api_key = settings.gemini_api_key
        self.models = settings.models
        self.last_model: str = ""

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    def _headers(self) -> dict[str, str]:
        return {"x-goog-api-key": self.api_key, "Content-Type": "application/json"}

    async def _call(self, model: str, payload: dict[str, Any], timeout: float = 180.0) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(
                f"{API_ROOT}/models/{model}:generateContent",
                headers=self._headers(),
                json=payload,
            )
        if response.status_code == 200:
            return response.json()
        detail = ""
        try:
            detail = response.json().get("error", {}).get("message", "")
        except Exception:  # noqa: BLE001 - error body is best effort
            detail = response.text[:300]
        error = GeminiError(f"Gemini {response.status_code}: {detail[:400]}")
        error.status = response.status_code  # type: ignore[attr-defined]
        raise error

    async def generate(
        self,
        prompt: str,
        *,
        system: str | None = None,
        temperature: float = 0.4,
        max_tokens: int = 8192,
        json_mode: bool = False,
        grounding: bool = False,
        timeout: float = 180.0,
    ) -> dict[str, Any]:
        if not self.configured:
            raise GeminiError("Gemini API key is not configured on the server.")

        generation: dict[str, Any] = {
            "temperature": temperature,
            "maxOutputTokens": max_tokens,
        }
        if json_mode:
            generation["responseMimeType"] = "application/json"
        payload: dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": generation,
        }
        if system:
            payload["systemInstruction"] = {"parts": [{"text": system}]}
        if grounding:
            payload["tools"] = [{"google_search": {}}]

        last_error: Exception | None = None
        for model in self.models:
            for attempt in range(2):
                try:
                    data = await self._call(model, payload, timeout=timeout)
                    text, finish = _extract_text(data)
                    if not text.strip() and finish == "MAX_TOKENS":
                        raise GeminiError("The AI response was cut off. Retrying with a shorter request.")
                    self.last_model = model
                    usage = data.get("usageMetadata", {})
                    return {"text": text, "finish": finish, "model": model, "usage": usage, "raw": data}
                except GeminiError as exc:
                    last_error = exc
                    status = getattr(exc, "status", 0)
                    if status in RETRYABLE or "cut off" in str(exc):
                        if attempt == 0:
                            await asyncio.sleep(1.5)
                            continue
                    break
                except httpx.TimeoutException:
                    last_error = GeminiError("The AI request timed out. Try a smaller selection.")
                    break
                except httpx.HTTPError as exc:
                    last_error = GeminiError(f"Could not reach Gemini: {exc.__class__.__name__}")
                    await asyncio.sleep(1.0)
                    break
        raise GeminiError(str(last_error) if last_error else "Gemini request failed.")

    async def generate_json(
        self,
        prompt: str,
        *,
        system: str | None = None,
        temperature: float = 0.25,
        max_tokens: int = 8192,
        timeout: float = 200.0,
    ) -> tuple[Any, str]:
        result = await self.generate(
            prompt,
            system=system,
            temperature=temperature,
            max_tokens=max_tokens,
            json_mode=True,
            timeout=timeout,
        )
        try:
            return _loose_json(result["text"]), result["model"]
        except GeminiError:
            # One retry with a stricter instruction — models occasionally add prose.
            retry = await self.generate(
                prompt + "\n\nReturn ONLY the raw JSON object. No markdown fences, no commentary.",
                system=system,
                temperature=0.1,
                max_tokens=max_tokens,
                json_mode=True,
                timeout=timeout,
            )
            return _loose_json(retry["text"]), retry["model"]

    async def research(self, query: str) -> dict[str, Any]:
        """Grounded web research. Sources come from Gemini's grounding metadata."""
        result = await self.generate(
            f"Research this academic topic using reliable educational sources and summarise "
            f"the key examinable points in 5 short bullets with concrete facts only:\n{query}",
            temperature=0.2,
            max_tokens=2048,
            grounding=True,
            timeout=150.0,
        )
        raw = result.get("raw", {})
        chunks: list[dict[str, str]] = []
        for candidate in raw.get("candidates", []) or []:
            meta = candidate.get("groundingMetadata", {}) or {}
            for chunk in meta.get("groundingChunks", []) or []:
                web = chunk.get("web") or {}
                if web.get("uri"):
                    chunks.append({"title": web.get("title") or web["uri"], "url": web["uri"]})
            queries = meta.get("webSearchQueries") or []
            if queries:
                chunks.append({"title": "Search queries used", "url": "", "queries": ", ".join(queries[:3])})
        deduped: list[dict[str, str]] = []
        seen: set[str] = set()
        for item in chunks:
            key = item.get("url") or item.get("title", "")
            if key and key not in seen:
                seen.add(key)
                deduped.append(item)
        return {
            "summary": result["text"].strip(),
            "sources": deduped[:8],
            "grounded": bool(deduped),
            "model": result["model"],
        }

    async def health(self) -> dict[str, Any]:
        if not self.configured:
            return {"ok": False, "configured": False, "message": "GEMINI_API_KEY is missing on the server."}
        try:
            result = await self.generate(
                "Reply with exactly: ready",
                temperature=0,
                max_tokens=512,
                timeout=45.0,
            )
            return {
                "ok": True,
                "configured": True,
                "model": result["model"],
                "reply": result["text"].strip()[:80],
                "message": "Gemini connection is healthy.",
            }
        except GeminiError as exc:
            return {"ok": False, "configured": True, "model": self.models[0] if self.models else "", "message": str(exc)}


gemini = GeminiService()
