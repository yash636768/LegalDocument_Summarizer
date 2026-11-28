from __future__ import annotations

import json
from pathlib import Path
from typing import List, Optional
import uuid

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.workflow import audit_workflow
from app.models.database import (
    AuditReportRecord,
    ClauseRecord,
    ContractRecord,
    PlaybookRecord,
)
from app.models.schemas import (
    AuditReportResponse,
    ClauseNode,
    ContractMetadata,
    FinancialExposure,
    PlaybookRule,
)
from app.services.graph_resolver import graph_resolver
from app.services.parser import parse_contract_file
from app.services.pii_scrubber import extract_party_candidates, scrub_text
from app.services.rag_engine import rag_engine


async def get_active_playbook_rules(db: AsyncSession) -> List[PlaybookRule]:
    res = await db.execute(select(PlaybookRecord).where(PlaybookRecord.is_active == True))  # noqa: E712
    pb = res.scalars().first()
    if pb and pb.rules_json:
        return [PlaybookRule(**r) for r in pb.rules_json]

    default_path = Path(__file__).resolve().parent.parent / "seed" / "default_playbook.json"
    if default_path.exists():
        data = json.loads(default_path.read_text(encoding="utf-8"))
        return [PlaybookRule(**r) for r in data.get("rules", [])]
    return []


async def ingest_and_audit_contract(
    db: AsyncSession,
    file_path: Path,
    filename: str,
    pii_masking: bool = False,
    doc_id: Optional[str] = None,
    run_audit: bool = True,
) -> ContractRecord:
    doc_id = doc_id or f"doc_{uuid.uuid4().hex[:10]}"
    page_count, ast_tree, flat_clauses = parse_contract_file(file_path)

    pii_map = {}
    if pii_masking and flat_clauses:
        combined_head = "\n".join(c.full_text for c in flat_clauses[:6])
        party_candidates = extract_party_candidates(combined_head)
        for c in flat_clauses:
            masked_txt, pii_map = scrub_text(c.full_text, existing_map=pii_map, party_names=party_candidates)
            c.full_text = masked_txt

    glossary = graph_resolver.extract_glossary(flat_clauses)
    graph_resolver.build_graph(doc_id, flat_clauses, glossary)
    rag_engine.index_document(doc_id, flat_clauses)

    # Remove previous records if re-seeding same doc_id
    await db.execute(delete(ClauseRecord).where(ClauseRecord.doc_id == doc_id))
    await db.execute(delete(ContractRecord).where(ContractRecord.doc_id == doc_id))

    contract_rec = ContractRecord(
        doc_id=doc_id,
        filename=filename,
        title=filename.rsplit(".", 1)[0].replace("_", " "),
        file_path=str(file_path.resolve()),
        file_type=file_path.suffix.lstrip(".").lower() or "pdf",
        page_count=page_count,
        pii_masked=pii_masking,
        pii_map_json=pii_map,
        ast_json=[n.model_dump() for n in ast_tree],
        glossary_json=[g.model_dump() for g in glossary],
        metadata_json={},
    )
    db.add(contract_rec)

    for c in flat_clauses:
        db.add(
            ClauseRecord(
                doc_id=doc_id,
                node_id=c.node_id,
                parent_id=c.parent_id,
                article_title=c.article_title,
                section_number=c.section_number,
                heading=c.heading,
                full_text=c.full_text,
                page_number=c.page_number,
                bboxes_json=c.bboxes,
                defined_terms_used=c.defined_terms_used,
                cross_references=c.cross_references,
                is_table=c.is_table,
            )
        )

    await db.commit()
    await db.refresh(contract_rec)

    if run_audit:
        await run_contract_audit(db, doc_id, flat_clauses, glossary, pii_map)
        await db.refresh(contract_rec)

    return contract_rec


async def run_contract_audit(
    db: AsyncSession,
    doc_id: str,
    flat_clauses: Optional[List[ClauseNode]] = None,
    glossary: Optional[list] = None,
    pii_map: Optional[dict] = None,
) -> AuditReportResponse:
    res = await db.execute(select(ContractRecord).where(ContractRecord.doc_id == doc_id))
    contract = res.scalars().first()
    if not contract:
        raise ValueError(f"Contract {doc_id} not found")

    if flat_clauses is None:
        c_res = await db.execute(select(ClauseRecord).where(ClauseRecord.doc_id == doc_id))
        flat_clauses = [
            ClauseNode(
                node_id=r.node_id,
                parent_id=r.parent_id,
                article_title=r.article_title,
                section_number=r.section_number,
                heading=r.heading,
                full_text=r.full_text,
                page_number=r.page_number,
                bboxes=r.bboxes_json or [],
                defined_terms_used=r.defined_terms_used or [],
                cross_references=r.cross_references or [],
                is_table=r.is_table,
            )
            for r in c_res.scalars().all()
        ]

    if glossary is None:
        glossary = graph_resolver.extract_glossary(flat_clauses)
        graph_resolver.build_graph(doc_id, flat_clauses, glossary)

    rules = await get_active_playbook_rules(db)
    initial_state = {
        "doc_id": doc_id,
        "clauses": flat_clauses,
        "glossary": glossary,
        "playbook_rules": rules,
        "pii_map": pii_map or contract.pii_map_json or {},
        "iteration_count": 0,
        "max_iterations": 1,
    }

    final_state = audit_workflow.invoke(initial_state)

    meta: ContractMetadata = final_state.get("metadata") or ContractMetadata()
    exposure: FinancialExposure = final_state.get("financial_exposure") or FinancialExposure(
        liability_cap_summary="Not specified"
    )
    findings = final_state.get("findings", [])
    traps = final_state.get("silent_traps", [])
    obligations = final_state.get("obligations", [])
    health_score = int(final_state.get("health_score", 55))
    exec_summary = final_state.get("executive_summary", "")
    deal_breakers = final_state.get("top_deal_breakers", [])

    # Update contract metadata & health_score
    contract.contract_type = meta.contract_type
    contract.metadata_json = meta.model_dump()
    contract.health_score = health_score

    await db.execute(delete(AuditReportRecord).where(AuditReportRecord.doc_id == doc_id))
    report_rec = AuditReportRecord(
        doc_id=doc_id,
        health_score=health_score,
        executive_summary=exec_summary,
        top_deal_breakers_json=deal_breakers,
        metadata_json=meta.model_dump(),
        financial_exposure_json=exposure.model_dump(),
        findings_json=[f.model_dump() for f in findings],
        silent_traps_json=[t.model_dump() for t in traps],
        obligations_json=[o.model_dump() for o in obligations],
    )
    db.add(report_rec)
    await db.commit()
    await db.refresh(report_rec)

    return AuditReportResponse(
        doc_id=doc_id,
        health_score=health_score,
        executive_summary=exec_summary,
        top_deal_breakers=deal_breakers,
        metadata=meta,
        financial_exposure=exposure,
        findings=findings,
        silent_traps=traps,
        obligations=obligations,
        created_at=report_rec.created_at,
    )
