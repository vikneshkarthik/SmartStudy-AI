"""Connectivity check for the configured Gemini API key.

Prints only status information — the key itself is never logged.
"""
from __future__ import annotations

import json
import os
import pathlib
import sys

import httpx

ROOT = pathlib.Path(__file__).resolve().parents[1]


def load_env() -> dict[str, str]:
    values: dict[str, str] = {}
    env_path = ROOT / ".env"
    if env_path.exists():
        for raw in env_path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            values[key.strip()] = value.strip()
    return values


def main() -> int:
    env = load_env()
    key = env.get("GEMINI_API_KEY") or os.environ.get("GEMINI_API_KEY", "")
    model = env.get("GEMINI_MODEL", "gemini-2.5-flash")
    if not key:
        print("FAIL: no GEMINI_API_KEY configured")
        return 2

    base = "https://generativelanguage.googleapis.com/v1beta"
    headers = {"x-goog-api-key": key, "Content-Type": "application/json"}

    with httpx.Client(timeout=60) as client:
        listing = client.get(f"{base}/models?pageSize=100", headers=headers)
        print(f"list_models -> HTTP {listing.status_code}")
        available: list[str] = []
        if listing.status_code == 200:
            for item in listing.json().get("models", []):
                methods = item.get("supportedGenerationMethods", [])
                if "generateContent" in methods:
                    available.append(item["name"].replace("models/", ""))
            print("usable models:", ", ".join(available[:40]))

        candidates = [model, "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-flash-latest"]
        seen: set[str] = set()
        for candidate in candidates:
            if candidate in seen:
                continue
            seen.add(candidate)
            body = {
                "contents": [{"role": "user", "parts": [{"text": "Reply with the single word: ready"}]}],
                "generationConfig": {"maxOutputTokens": 32, "temperature": 0},
            }
            try:
                resp = client.post(f"{base}/models/{candidate}:generateContent", headers=headers, json=body)
            except httpx.HTTPError as exc:
                print(f"{candidate}: transport error {type(exc).__name__}")
                continue
            print(f"{candidate}: HTTP {resp.status_code}")
            if resp.status_code == 200:
                data = resp.json()
                text = ""
                for cand in data.get("candidates", []):
                    for part in cand.get("content", {}).get("parts", []):
                        text += part.get("text", "")
                print("response text:", json.dumps(text.strip()[:200]))
                print("RESULT: OK")
                return 0
            snippet = resp.text[:300].replace(key, "[redacted]")
            print("  detail:", snippet)
    print("RESULT: FAIL")
    return 1


if __name__ == "__main__":
    sys.exit(main())
