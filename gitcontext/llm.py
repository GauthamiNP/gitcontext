"""Minimal client for a local Ollama server (no API key, no cost)."""

from __future__ import annotations

import httpx

from . import config


class OllamaError(RuntimeError):
    pass


def chat(messages: list[dict], model: str = config.LLM_MODEL,
         temperature: float = 0.1, timeout: float = 180.0) -> dict:
    """Send a chat request; return {'text', 'model', 'prompt_tokens', 'output_tokens', 'gen_ms'}."""
    try:
        r = httpx.post(f"{config.OLLAMA_URL}/api/chat", timeout=timeout, json={
            "model": model,
            "messages": messages,
            "stream": False,
            "options": {"temperature": temperature, "num_ctx": 8192},
        })
    except httpx.ConnectError as e:
        raise OllamaError(
            f"Can't reach Ollama at {config.OLLAMA_URL}. Start it with `ollama serve` "
            f"(or open the Ollama app) and run `ollama pull {model}`.") from e
    if r.status_code == 404:
        raise OllamaError(f"Model '{model}' isn't pulled yet. Run: ollama pull {model}")
    r.raise_for_status()
    d = r.json()
    return {
        "text": d["message"]["content"].strip(),
        "model": d.get("model", model),
        "prompt_tokens": d.get("prompt_eval_count"),
        "output_tokens": d.get("eval_count"),
        "gen_ms": (d.get("total_duration") or 0) / 1e6,
    }
