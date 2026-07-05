import asyncio
import random
import time
from dataclasses import dataclass
from typing import Protocol

import httpx

from app.config import get_settings


@dataclass
class ExecutionResult:
    stdout: str
    stderr: str
    exit_code: int
    execution_time_ms: int
    memory_mb: float
    provider: str
    command: str
    status: str

    def as_dict(self) -> dict:
        return {
            "stdout": self.stdout,
            "stderr": self.stderr,
            "exit_code": self.exit_code,
            "execution_time_ms": self.execution_time_ms,
            "memory_mb": self.memory_mb,
            "provider": self.provider,
            "command": self.command,
            "status": self.status,
        }


class ExecutionProvider(Protocol):
    name: str

    async def execute(self, code: str, language: str, stdin: str = "") -> ExecutionResult:
        ...


class MockExecutor:
    name = "mock"

    async def execute(self, code: str, language: str, stdin: str = "") -> ExecutionResult:
        start = time.perf_counter()
        await asyncio.sleep(0.45)
        command = f"{language} solution.{self._extension(language)}"

        try:
            if language == "python":
                compile(code, "<solution.py>", "exec")
        except SyntaxError as exc:
            return ExecutionResult(
                stdout="",
                stderr=f"SyntaxError: {exc.msg} (line {exc.lineno})",
                exit_code=1,
                execution_time_ms=int((time.perf_counter() - start) * 1000),
                memory_mb=round(random.uniform(15.0, 24.0), 1),
                provider=self.name,
                command=command,
                status="failed",
            )

        lowered = code.lower()
        if "raise " in lowered:
            stderr = "RuntimeError: simulated exception raised by candidate code"
            exit_code = 1
            status = "failed"
            stdout = ""
        elif "assert false" in lowered:
            stderr = "AssertionError: simulated failing assertion"
            exit_code = 1
            status = "failed"
            stdout = ""
        else:
            stdout = self._mock_stdout(code, language, stdin)
            stderr = ""
            exit_code = 0
            status = "completed"

        return ExecutionResult(
            stdout=stdout,
            stderr=stderr,
            exit_code=exit_code,
            execution_time_ms=int((time.perf_counter() - start) * 1000),
            memory_mb=round(random.uniform(16.0, 32.0), 1),
            provider=self.name,
            command=command,
            status=status,
        )

    def _extension(self, language: str) -> str:
        return {"python": "py", "javascript": "js", "typescript": "ts", "java": "java", "go": "go"}.get(language, "txt")

    def _mock_stdout(self, code: str, language: str, stdin: str) -> str:
        if "two_sum" in code:
            return "Input: nums=[2,7,11,15], target=9\nOutput: [0, 1]\nResult: passed sample case"
        if "LRUCache" in code:
            return "Input: put(1,1), put(2,2), get(1), put(3,3)\nOutput: 1, -1\nResult: recency behavior looks valid"
        if "Twitter" in code:
            return "Input: post_tweet(1,'hello'), get_news_feed(1)\nOutput: ['hello']\nResult: basic feed retrieval passed"
        if stdin.strip():
            return f"Input:\n{stdin}\nOutput:\nExecution completed with no runtime errors"
        return "Execution completed with no runtime errors\nNo explicit test input provided"


class PistonExecutor:
    name = "piston"

    def __init__(self, api_url: str):
        self.api_url = api_url.rstrip("/")

    async def execute(self, code: str, language: str, stdin: str = "") -> ExecutionResult:
        runtime = {"python": "python", "javascript": "javascript", "typescript": "typescript"}.get(language, language)
        payload = {
            "language": runtime,
            "version": "*",
            "files": [{"name": "solution", "content": code}],
            "stdin": stdin,
        }
        start = time.perf_counter()
        async with httpx.AsyncClient(timeout=12.0) as client:
            response = await client.post(f"{self.api_url}/execute", json=payload)
            response.raise_for_status()
            data = response.json()
        run = data.get("run", {})
        return ExecutionResult(
            stdout=run.get("stdout", ""),
            stderr=run.get("stderr", ""),
            exit_code=run.get("code", 0),
            execution_time_ms=int((time.perf_counter() - start) * 1000),
            memory_mb=0.0,
            provider=self.name,
            command=f"{runtime} solution",
            status="completed" if run.get("code", 0) == 0 else "failed",
        )


class Judge0Executor:
    name = "judge0"

    async def execute(self, code: str, language: str, stdin: str = "") -> ExecutionResult:
        raise RuntimeError("Judge0 executor is not configured in this demo environment")


class DockerExecutor:
    name = "docker"

    async def execute(self, code: str, language: str, stdin: str = "") -> ExecutionResult:
        raise RuntimeError("Docker executor is disabled; using mock fallback")


class ExecutionService:
    def __init__(self):
        settings = get_settings()
        self.provider_name = settings.execution_provider.lower().strip()
        self.providers: dict[str, ExecutionProvider] = {
            "mock": MockExecutor(),
            "piston": PistonExecutor(settings.piston_api_url),
            "judge0": Judge0Executor(),
            "docker": DockerExecutor(),
        }

    async def execute(self, code: str, language: str, stdin: str = "") -> dict:
        primary = self.providers.get(self.provider_name, self.providers["mock"])
        try:
            return (await primary.execute(code, language, stdin)).as_dict()
        except Exception as exc:
            fallback = await self.providers["mock"].execute(code, language, stdin)
            data = fallback.as_dict()
            data["provider_error"] = f"{primary.name} failed: {exc}"
            return data
