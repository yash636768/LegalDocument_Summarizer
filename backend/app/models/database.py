from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Integer, String, Text, JSON
from sqlalchemy.ext.asyncio import AsyncAttrs, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.config import settings


engine = create_async_engine(settings.DATABASE_URL, echo=False, future=True)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


class Base(AsyncAttrs, DeclarativeBase):
    pass


class ContractRecord(Base):
    __tablename__ = "contracts"

    doc_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(512), nullable=False)
    file_type: Mapped[str] = mapped_column(String(16), default="pdf")
    page_count: Mapped[int] = mapped_column(Integer, default=1)
    contract_type: Mapped[str] = mapped_column(String(100), default="Master Services Agreement")
    pii_masked: Mapped[bool] = mapped_column(Boolean, default=False)
    pii_map_json: Mapped[dict] = mapped_column(JSON, default=dict)
    ast_json: Mapped[list] = mapped_column(JSON, default=list)
    glossary_json: Mapped[list] = mapped_column(JSON, default=list)
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict)
    health_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class ClauseRecord(Base):
    __tablename__ = "clauses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    doc_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    node_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    parent_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    article_title: Mapped[str] = mapped_column(String(255), default="")
    section_number: Mapped[str] = mapped_column(String(64), default="")
    heading: Mapped[str] = mapped_column(String(255), default="")
    full_text: Mapped[str] = mapped_column(Text, default="")
    page_number: Mapped[int] = mapped_column(Integer, default=1)
    bboxes_json: Mapped[list] = mapped_column(JSON, default=list)
    defined_terms_used: Mapped[list] = mapped_column(JSON, default=list)
    cross_references: Mapped[list] = mapped_column(JSON, default=list)
    is_table: Mapped[bool] = mapped_column(Boolean, default=False)


class PlaybookRecord(Base):
    __tablename__ = "playbooks"

    playbook_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    rules_json: Mapped[list] = mapped_column(JSON, default=list)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class AuditReportRecord(Base):
    __tablename__ = "audit_reports"

    doc_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    health_score: Mapped[int] = mapped_column(Integer, default=50)
    executive_summary: Mapped[str] = mapped_column(Text, default="")
    top_deal_breakers_json: Mapped[list] = mapped_column(JSON, default=list)
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict)
    financial_exposure_json: Mapped[dict] = mapped_column(JSON, default=dict)
    findings_json: Mapped[list] = mapped_column(JSON, default=list)
    silent_traps_json: Mapped[list] = mapped_column(JSON, default=list)
    obligations_json: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


async def init_db() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
