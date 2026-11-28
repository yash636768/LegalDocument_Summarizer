from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Dict, List
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.database import AuditReportRecord, ClauseRecord, ContractRecord, get_db
from app.models.schemas import (
    ClauseNode,
    ContractDetailResponse,
    ContractMetadata,
    ContractSummary,
    DefinedTerm,
    PortfolioMatch,
    PortfolioQueryRequest,
    PortfolioQueryResponse,
)
from app.services.contract_pipeline import ingest_and_audit_contract
from app.services.rag_engine import rag_engine

router = APIRouter(prefix="/api/contracts", tags=["contracts"])


def _to_summary(rec: ContractRecord) -> ContractSummary:
    meta = rec.metadata_json or {}
    return ContractSummary(
        doc_id=rec.doc_id,
        filename=rec.filename,
        title=rec.title,
        contract_type=rec.contract_type,
        page_count=rec.page_count,
        pii_masked=rec.pii_masked,
        health_score=rec.health_score,
        parties=meta.get("parties", []),
        effective_date=meta.get("effective_date"),
        expiry_date=meta.get("expiry_date"),
        auto_renewal=bool(meta.get("auto_renewal", False)),
        notice_period_days=meta.get("notice_period_days"),
        governing_law=meta.get("governing_law"),
        created_at=rec.created_at,
    )


@router.get("", response_model=List[ContractSummary])
async def list_contracts(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(ContractRecord).order_by(ContractRecord.created_at.desc()))
    return [_to_summary(r) for r in res.scalars().all()]


@router.post("/upload", response_model=ContractSummary)
async def upload_contract(
    file: UploadFile = File(...),
    pii_masking: bool = Form(False),
    db: AsyncSession = Depends(get_db),
):
    ext = Path(file.filename or "contract.pdf").suffix.lower()
    if ext not in (".pdf", ".docx"):
        raise HTTPException(status_code=400, detail="Only .pdf and .docx files are supported.")

    doc_id = f"doc_{uuid.uuid4().hex[:10]}"
    safe_name = f"{doc_id}_{Path(file.filename or 'contract').name}"
    dest = settings.upload_path / safe_name
    content = await file.read()
    dest.write_bytes(content)

    rec = await ingest_and_audit_contract(
        db=db,
        file_path=dest,
        filename=file.filename or safe_name,
        pii_masking=pii_masking,
        doc_id=doc_id,
        run_audit=True,
    )
    return _to_summary(rec)


@router.post("/load-sample", response_model=ContractSummary)
async def load_sample_contract(db: AsyncSession = Depends(get_db)):
    sample_path = Path(__file__).resolve().parent.parent / "seed" / "Acme_Cloud_MSA_v1.pdf"
    if not sample_path.exists():
        from app.seed.sample_generator import generate_sample_msa_pdf

        generate_sample_msa_pdf(sample_path, v2=False)

    rec = await ingest_and_audit_contract(
        db=db,
        file_path=sample_path,
        filename="Acme_Cloud_MSA_v1.pdf",
        pii_masking=False,
        doc_id="sample_msa_v1",
        run_audit=True,
    )
    return _to_summary(rec)


@router.get("/{doc_id}", response_model=ContractDetailResponse)
async def get_contract_detail(doc_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(ContractRecord).where(ContractRecord.doc_id == doc_id))
    rec = res.scalars().first()
    if not rec:
        raise HTTPException(status_code=404, detail="Contract not found")

    c_res = await db.execute(select(ClauseRecord).where(ClauseRecord.doc_id == doc_id).order_by(ClauseRecord.id))
    flat = [
        ClauseNode(
            node_id=c.node_id,
            parent_id=c.parent_id,
            article_title=c.article_title,
            section_number=c.section_number,
            heading=c.heading,
            full_text=c.full_text,
            page_number=c.page_number,
            bboxes=c.bboxes_json or [],
            defined_terms_used=c.defined_terms_used or [],
            cross_references=c.cross_references or [],
            is_table=c.is_table,
        )
        for c in c_res.scalars().all()
    ]

    ast_tree = [ClauseNode(**n) for n in (rec.ast_json or [])]
    glossary = [DefinedTerm(**g) for g in (rec.glossary_json or [])]
    meta = ContractMetadata(**rec.metadata_json) if rec.metadata_json else None

    return ContractDetailResponse(
        summary=_to_summary(rec),
        ast_tree=ast_tree,
        flat_clauses=flat,
        glossary=glossary,
        metadata=meta,
        pii_token_count=len(rec.pii_map_json or {}),
    )


@router.get("/{doc_id}/file")
async def stream_contract_file(doc_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(ContractRecord).where(ContractRecord.doc_id == doc_id))
    rec = res.scalars().first()
    if not rec:
        raise HTTPException(status_code=404, detail="Contract not found")
    fpath = Path(rec.file_path)
    if not fpath.exists():
        raise HTTPException(status_code=404, detail="Stored contract file missing on disk")
    media = (
        "application/pdf"
        if rec.file_type == "pdf"
        else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    return FileResponse(path=str(fpath), media_type=media, filename=rec.filename)


@router.delete("/{doc_id}")
async def delete_contract(doc_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(ContractRecord).where(ContractRecord.doc_id == doc_id))
    rec = res.scalars().first()
    if not rec:
        raise HTTPException(status_code=404, detail="Contract not found")

    rag_engine.delete_document(doc_id)
    await db.execute(delete(AuditReportRecord).where(AuditReportRecord.doc_id == doc_id))
    await db.execute(delete(ClauseRecord).where(ClauseRecord.doc_id == doc_id))
    await db.execute(delete(ContractRecord).where(ContractRecord.doc_id == doc_id))
    await db.commit()
    return {"status": "deleted", "doc_id": doc_id}


@router.post("/portfolio/query", response_model=PortfolioQueryResponse)
async def portfolio_query(req: PortfolioQueryRequest, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(ContractRecord))
    contracts = res.scalars().all()

    filtered: List[ContractRecord] = []
    for c in contracts:
        meta = c.metadata_json or {}
        if req.auto_renewal_only and not meta.get("auto_renewal", False):
            continue
        if req.contract_type and req.contract_type.lower() not in c.contract_type.lower():
            continue
        if req.expiring_within_days is not None and meta.get("expiry_date"):
            # Best-effort parse common date formats
            exp_str = str(meta["expiry_date"])
            parsed_dt = None
            for fmt in ("%B %d, %Y", "%Y-%m-%d", "%d/%m/%Y"):
                try:
                    parsed_dt = datetime.strptime(exp_str, fmt)
                    break
                except ValueError:
                    continue
            if parsed_dt is not None:
                delta = (parsed_dt - datetime.now()).days
                if delta > req.expiring_within_days:
                    continue
        filtered.append(c)

    # Search clauses across filtered contracts
    c_res = await db.execute(select(ClauseRecord))
    all_clauses = c_res.scalars().all()
    filtered_ids = {c.doc_id for c in filtered}

    lookup: Dict[str, ClauseNode] = {}
    clause_doc_map: Dict[str, str] = {}
    for cl in all_clauses:
        if cl.doc_id not in filtered_ids:
            continue
        node = ClauseNode(
            node_id=cl.node_id,
            parent_id=cl.parent_id,
            article_title=cl.article_title,
            section_number=cl.section_number,
            heading=cl.heading,
            full_text=cl.full_text,
            page_number=cl.page_number,
            bboxes=cl.bboxes_json or [],
        )
        key = f"{cl.doc_id}:{cl.node_id}"
        lookup[key] = node
        clause_doc_map[cl.node_id] = cl.doc_id

    hits = rag_engine.search_parent_clauses(None, req.query, lookup, top_k=8) if lookup else []
    contract_by_id = {c.doc_id: c for c in filtered}

    matches: List[PortfolioMatch] = []
    seen_docs = set()
    for h in hits:
        d_id = clause_doc_map.get(h.node_id)
        if not d_id or d_id in seen_docs or d_id not in contract_by_id:
            continue
        seen_docs.add(d_id)
        c = contract_by_id[d_id]
        meta = c.metadata_json or {}
        matches.append(
            PortfolioMatch(
                doc_id=c.doc_id,
                filename=c.filename,
                contract_type=c.contract_type,
                parties=meta.get("parties", []),
                expiry_date=meta.get("expiry_date"),
                auto_renewal=bool(meta.get("auto_renewal", False)),
                notice_period_days=meta.get("notice_period_days"),
                health_score=c.health_score,
                matching_excerpt=f"[Sec {h.section_number}] {h.full_text[:280]}...",
                page_number=h.page_number,
            )
        )

    # If no RAG hits matched but metadata filters matched, return filtered contracts
    if not matches:
        for c in filtered:
            meta = c.metadata_json or {}
            matches.append(
                PortfolioMatch(
                    doc_id=c.doc_id,
                    filename=c.filename,
                    contract_type=c.contract_type,
                    parties=meta.get("parties", []),
                    expiry_date=meta.get("expiry_date"),
                    auto_renewal=bool(meta.get("auto_renewal", False)),
                    notice_period_days=meta.get("notice_period_days"),
                    health_score=c.health_score,
                    matching_excerpt=f"Matched portfolio filter ({c.contract_type}, Auto-Renewal: {meta.get('auto_renewal', False)}).",
                    page_number=1,
                )
            )

    summary = f"Found {len(matches)} agreement(s) matching portfolio criteria for '{req.query}'."
    return PortfolioQueryResponse(query=req.query, summary=summary, matches=matches)
