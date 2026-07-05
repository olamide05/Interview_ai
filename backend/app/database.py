import asyncio
import logging
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.config import get_settings

logger = logging.getLogger(__name__)

engine = None
AsyncSessionLocal = None
active_dialect: str | None = None
active_database_url: str | None = None


class Base(DeclarativeBase):
    pass


def _is_postgres_url(url: str) -> bool:
    return url.startswith("postgresql")


def _is_sqlite_url(url: str) -> bool:
    return url.startswith("sqlite")


def _ensure_sqlite_directory(url: str) -> None:
    if not _is_sqlite_url(url):
        return
    db_path = url.split("///", 1)[-1]
    if db_path and db_path != ":memory:":
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)


async def _postgres_available(url: str, timeout: float = 3.0) -> bool:
    probe_engine = create_async_engine(url, pool_pre_ping=True, pool_size=1)
    try:
        async with asyncio.timeout(timeout):
            async with probe_engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
        return True
    except Exception as exc:
        logger.debug("PostgreSQL probe failed: %s", exc)
        return False
    finally:
        await probe_engine.dispose()


async def resolve_database_url() -> tuple[str, str]:
    """Return (database_url, dialect). Prefer PostgreSQL; fall back to SQLite."""
    settings = get_settings()
    configured = settings.database_url

    if _is_sqlite_url(configured):
        _ensure_sqlite_directory(configured)
        return configured, "sqlite"

    if _is_postgres_url(configured) and await _postgres_available(configured):
        return configured, "postgresql"

    if _is_postgres_url(configured):
        fallback = settings.sqlite_database_url
        _ensure_sqlite_directory(fallback)
        logger.warning(
            "PostgreSQL unavailable at %s - falling back to SQLite at %s",
            configured.split("@")[-1] if "@" in configured else configured,
            fallback.split("///")[-1],
        )
        return fallback, "sqlite"

    return configured, "unknown"


async def setup_database() -> None:
    global engine, AsyncSessionLocal, active_dialect, active_database_url

    url, dialect = await resolve_database_url()
    active_dialect = dialect
    active_database_url = url

    connect_args: dict = {}
    if dialect == "sqlite":
        connect_args["check_same_thread"] = False

    engine = create_async_engine(
        url,
        echo=False,
        pool_pre_ping=True,
        connect_args=connect_args,
    )
    AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    logger.info("Using %s database", dialect)


def get_database_info() -> dict[str, str]:
    return {
        "dialect": active_dialect or "unknown",
        "url": active_database_url or "",
    }


def get_session_factory():
    if AsyncSessionLocal is None:
        logger.error("Database session factory requested before setup_database() completed")
        raise RuntimeError("Database not initialized")
    return AsyncSessionLocal


async def get_db():
    session_factory = get_session_factory()
    async with session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def init_db():
    if engine is None:
        raise RuntimeError("Database not initialized — call setup_database() first")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
