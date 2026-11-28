from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.database import ClauseRecord, get_db
from app.models.schemas import ClauseNode, DiffCompareRequest, DiffCompareResponse
from app.services.version_diff import compare_contract_versions

router = APIRouter(prefix="/api/diff", tags=["diff"])


async def _load_clauses(db: AsyncSession, doc_id: str):
    res = await db.execute(select(ClauseRecord).where(ClauseRecord.doc_id == doc_id).order_by(ClauseRecord.id))
    rows = res.scalars().all()
    if not rows:
        raise HTTPException(status_code=404, detail=f"Contract '{doc_id}' not found or has no parsed clauses.")
    return [
        ClauseNode(
            node_id=r.node_id,
            parent_id=r.parent_id,
            article_title=r.article_title,
            section_number=r.section_number,
            heading=r.heading,
            full_text=r.full_text,
            page_number=r.page_number,
            bboxes=r.bboxes_json or [],
        )
        for r in rows
    ]


@router.post("/compare", response_model=DiffCompareResponse)
async def compare_versions(req: DiffCompareRequest, db: AsyncSession = Depends(get_db)):
    c1 = await _load_clauses(db, req.doc_id_v1)
    c2 = await _load_clauses(db, req.doc_id_v2)
    return compare_contract_versions(req.doc_id_v1, c1, req.doc_id_v2, c2)
