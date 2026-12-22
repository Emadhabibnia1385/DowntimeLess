"""One step of a tool-using model, the same shape for Claude (Messages API) and ChatGPT (Chat Completions)."""
import json
from typing import Any, Dict, List, Tuple

import httpx

PROVIDERS = ("anthropic", "openai")
TIMEOUT = httpx.Timeout(180, connect=15)


class ProviderError(Exception):
    """The provider refused or failed; the message is a fixed word, never the provider's body (it may echo the key)."""


def start(provider: str, system: str, history: List[Dict[str, str]]) -> List[Dict[str, Any]]:
    msgs: List[Dict[str, Any]] = [] if provider == "anthropic" else [{"role": "system", "content": system}]
    for m in history:
        msgs.append({"role": m["role"], "content": m["content"]})
    return msgs


def _post(url: str, headers: Dict[str, str], body: Dict[str, Any]) -> Dict[str, Any]:
    try:
        res = httpx.post(url, headers=headers, json=body, timeout=TIMEOUT, follow_redirects=False)
    except httpx.HTTPError:
        raise ProviderError("unreachable") from None
    if res.status_code in (401, 403):
        raise ProviderError("rejected")
    if res.status_code == 429:
        raise ProviderError("limited")
    if res.status_code == 404:
        raise ProviderError("model")
    if res.status_code >= 400:
        raise ProviderError("failed")
    try:
        return res.json()
    except ValueError:
        raise ProviderError("failed") from None


def step(provider: str, model: str, key: str, system: str, msgs: List[Dict[str, Any]],
         tools: List[Dict[str, Any]]) -> Tuple[str, List[Dict[str, Any]]]:
    """Ask once. Appends the model's turn to `msgs` and returns its text and the tool calls it wants run."""
    if provider == "anthropic":
        data = _post("https://api.anthropic.com/v1/messages",
                     {"x-api-key": key, "anthropic-version": "2023-06-01"},
                     {"model": model, "max_tokens": 16000, "system": system, "messages": msgs, "cache_control": {"type": "ephemeral"},
                      "tools": [{"name": t["name"], "description": t["description"], "input_schema": t["schema"]} for t in tools]})
        content = data.get("content") or []
        msgs.append({"role": "assistant", "content": content})  # unchanged, thinking blocks included
        if data.get("stop_reason") == "refusal":
            return "مدل به این درخواست پاسخ نداد.", []
        text = "\n".join(b.get("text", "") for b in content if b.get("type") == "text").strip()
        calls = [{"id": b["id"], "name": b["name"], "input": b.get("input") or {}} for b in content if b.get("type") == "tool_use"]
        return text, calls
    data = _post("https://api.openai.com/v1/chat/completions", {"Authorization": "Bearer " + key},
                 {"model": model, "messages": msgs, "max_completion_tokens": 16000, "store": False,
                  "tools": [{"type": "function", "function": {"name": t["name"], "description": t["description"],
                                                              "parameters": t["schema"]}} for t in tools]})
    try:
        message = data["choices"][0]["message"]
    except (KeyError, IndexError, TypeError):
        raise ProviderError("failed") from None
    msgs.append({k: v for k, v in message.items() if k in ("role", "content", "tool_calls")})
    calls = []
    for c in message.get("tool_calls") or []:
        try:
            args = json.loads(c["function"].get("arguments") or "{}")
        except ValueError:
            args = {"_invalid": True}
        calls.append({"id": c["id"], "name": c["function"]["name"], "input": args if isinstance(args, dict) else {}})
    return (message.get("content") or "").strip(), calls


def results(provider: str, msgs: List[Dict[str, Any]], done: List[Tuple[str, str, bool]]) -> None:
    """Hand every tool result of one turn back at once: (call id, text, is_error)."""
    if provider == "anthropic":
        msgs.append({"role": "user", "content": [
            {"type": "tool_result", "tool_use_id": cid, "content": text, "is_error": err} for cid, text, err in done]})
    else:
        for cid, text, _ in done:
            msgs.append({"role": "tool", "tool_call_id": cid, "content": text})
