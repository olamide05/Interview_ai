import logging
from dataclasses import dataclass
from typing import Protocol

import httpx

from app.config import Settings

logger = logging.getLogger(__name__)


@dataclass
class ChatMessage:
    role: str
    content: str


class AIProvider(Protocol):
    name: str

    def available(self) -> bool:
        ...

    async def chat(self, messages: list[ChatMessage], temperature: float) -> str:
        ...


class OpenAICompatibleProvider:
    def __init__(self, name: str, api_key: str, model: str, base_url: str):
        self.name = name
        self.api_key = api_key
        self.model = model
        self.base_url = base_url.rstrip("/")

    def available(self) -> bool:
        return bool(self.api_key)

    async def chat(self, messages: list[ChatMessage], temperature: float) -> str:
        payload = {
            "model": self.model,
            "messages": [message.__dict__ for message in messages],
            "temperature": temperature,
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                f"{self.base_url}/chat/completions",
                json=payload,
                headers=headers,
            )
            response.raise_for_status()
            data = response.json()
            return data["choices"][0]["message"]["content"] or ""


class GeminiProvider:
    name = "gemini"
    API_BASE = "https://generativelanguage.googleapis.com/v1beta"
    SUPPORTED_MODELS = {
        "gemini-2.5-flash",
        "gemini-2.5-pro",
    }

    def __init__(self, api_key: str, model: str):
        self.api_key = api_key
        self.model = self._normalize_model(model)

    def _normalize_model(self, model: str) -> str:
        requested = (model or "").strip()
        if requested in self.SUPPORTED_MODELS:
            return requested
        if requested:
            logger.warning(
                "Unsupported Gemini model '%s'. Falling back to gemini-2.5-flash. "
                "Supported models: %s",
                requested,
                ", ".join(sorted(self.SUPPORTED_MODELS)),
            )
        return "gemini-2.5-flash"

    def available(self) -> bool:
        return bool(self.api_key)

    async def chat(self, messages: list[ChatMessage], temperature: float) -> str:
        prompt = "\n\n".join(f"{message.role.upper()}:\n{message.content}" for message in messages)
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": temperature},
        }
        url = f"{self.API_BASE}/models/{self.model}:generateContent"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            if response.status_code >= 400:
                logger.error(
                    "Gemini request failed: status=%s model=%s url=%s body=%s",
                    response.status_code,
                    self.model,
                    url,
                    response.text[:1000],
                )
                response.raise_for_status()
            data = response.json()
            candidates = data.get("candidates") or []
            if not candidates:
                logger.error("Gemini returned no candidates: model=%s body=%s", self.model, data)
                return ""
            return candidates[0].get("content", {}).get("parts", [{}])[0].get("text", "") or ""


class ClaudeProvider:
    name = "anthropic"

    def __init__(self, api_key: str, model: str):
        self.api_key = api_key
        self.model = model

    def available(self) -> bool:
        return bool(self.api_key)

    async def chat(self, messages: list[ChatMessage], temperature: float) -> str:
        system = "\n\n".join(message.content for message in messages if message.role == "system")
        user_messages = [
            {"role": "user" if message.role == "system" else message.role, "content": message.content}
            for message in messages
            if message.role != "system"
        ]
        payload = {
            "model": self.model,
            "max_tokens": 1800,
            "temperature": temperature,
            "system": system,
            "messages": user_messages or [{"role": "user", "content": system}],
        }
        headers = {
            "x-api-key": self.api_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post("https://api.anthropic.com/v1/messages", json=payload, headers=headers)
            response.raise_for_status()
            data = response.json()
            return data["content"][0]["text"] or ""


def build_provider_chain(settings: Settings) -> list[AIProvider]:
    providers: dict[str, AIProvider] = {
        "gemini": GeminiProvider(settings.gemini_api_key, settings.gemini_model),
        "qwen": OpenAICompatibleProvider(
            "qwen",
            settings.qwen_api_key,
            settings.qwen_model,
            "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
        ),
        "openai": OpenAICompatibleProvider(
            "openai",
            settings.openai_api_key,
            settings.openai_model,
            "https://api.openai.com/v1",
        ),
        "anthropic": ClaudeProvider(settings.anthropic_api_key, settings.anthropic_model),
        "openrouter": OpenAICompatibleProvider(
            "openrouter",
            settings.openrouter_api_key,
            settings.openrouter_model,
            "https://openrouter.ai/api/v1",
        ),
    }
    preferred = settings.ai_provider.lower().strip()
    ordered = [providers[preferred]] if preferred in providers else []
    ordered.extend(provider for name, provider in providers.items() if name != preferred)
    return ordered


async def chat_with_failover(
    providers: list[AIProvider],
    messages: list[ChatMessage],
    temperature: float,
) -> tuple[str | None, str | None]:
    for provider in providers:
        if not provider.available():
            continue
        try:
            return await provider.chat(messages, temperature), provider.name
        except Exception as exc:
            logger.warning("%s provider failed, trying next provider: %s", provider.name, exc)
    return None, None
