import base64
import logging

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class VoiceService:
    """ElevenLabs text-to-speech for the AI interviewer voice."""

    BASE_URL = "https://api.elevenlabs.io/v1"

    async def synthesize(self, text: str) -> bytes | None:
        if not settings.elevenlabs_api_key:
            logger.warning("ElevenLabs API key not configured")
            return None

        url = f"{self.BASE_URL}/text-to-speech/{settings.elevenlabs_voice_id}"
        headers = {
            "Accept": "audio/mpeg",
            "Content-Type": "application/json",
            "xi-api-key": settings.elevenlabs_api_key,
        }
        payload = {
            "text": text,
            "model_id": "eleven_monolingual_v1",
            "voice_settings": {
                "stability": 0.5,
                "similarity_boost": 0.75,
            },
        }

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(url, json=payload, headers=headers)
                response.raise_for_status()
                return response.content
        except Exception as e:
            logger.error("ElevenLabs TTS error: %s", e)
            return None

    async def synthesize_base64(self, text: str) -> str | None:
        audio = await self.synthesize(text)
        if audio:
            return base64.b64encode(audio).decode("utf-8")
        return None
