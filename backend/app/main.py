from __future__ import annotations

from contextlib import asynccontextmanager
import json
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select

from app.api.routes_audit import router as audit_router
from app.api.routes_chat import router as chat_router
from app.api.routes_contracts import router as contracts_router
from app.api.routes_diff import router as diff_router
from app.config import settings
from app.models.database import AsyncSessionLocal, ContractRecord, PlaybookRecord, init_db
from app.seed.sample_generator import generate_sample_msa_pdf
from app.services.contract_pipeline import ingest_and_audit_contract


async def _seed_startup_data() -> None:
    seed_dir = Path(__file__).resolve().parent / "seed"
    pb_path = seed_dir / "default_playbook.json"
    v1_path = seed_dir / "Acme_Cloud_MSA_v1.pdf"
    v2_path = seed_dir / "Acme_Cloud_MSA_v2_Redlined.pdf"

    if not v1_path.exists():
        generate_sample_msa_pdf(v1_path, v2=False)
    if not v2_path.exists():
        generate_sample_msa_pdf(v2_path, v2=True)

    async with AsyncSessionLocal() as db:
        # 1. Seed default playbook
        pb_res = await db.execute(select(PlaybookRecord).where(PlaybookRecord.playbook_id == "default"))
        if not pb_res.scalars().first() and pb_path.exists():
            pb_data = json.loads(pb_path.read_text(encoding="utf-8"))
            db.add(
                PlaybookRecord(
                    playbook_id=pb_data.get("playbook_id", "default"),
                    name=pb_data.get("name", "Enterprise Playbook"),
                    description=pb_data.get("description", ""),
                    rules_json=pb_data.get("rules", []),
                    is_active=True,
                )
            )
            await db.commit()

        # 2. Seed Acme_Cloud_MSA_v1.pdf
        c1_res = await db.execute(select(ContractRecord).where(ContractRecord.doc_id == "sample_msa_v1"))
        if not c1_res.scalars().first():
            await ingest_and_audit_contract(
                db=db,
                file_path=v1_path,
                filename="Acme_Cloud_MSA_v1.pdf",
                pii_masking=False,
                doc_id="sample_msa_v1",
                run_audit=True,
            )

        # 3. Seed Acme_Cloud_MSA_v2_Redlined.pdf
        c2_res = await db.execute(select(ContractRecord).where(ContractRecord.doc_id == "sample_msa_v2"))
        if not c2_res.scalars().first():
            await ingest_and_audit_contract(
                db=db,
                file_path=v2_path,
                filename="Acme_Cloud_MSA_v2_Redlined.pdf",
                pii_masking=False,
                doc_id="sample_msa_v2",
                run_audit=True,
            )


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await _seed_startup_data()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Enterprise Legal Contract Analyzer (Agentic Hybrid-RAG + GraphRAG)",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(contracts_router)
app.include_router(audit_router)
app.include_router(chat_router)
app.include_router(diff_router)


@app.get("/health")
async def health_check():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "gemini_configured": settings.has_gemini_key,
    }
