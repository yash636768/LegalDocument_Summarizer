from __future__ import annotations

import json
import re
from typing import AsyncGenerator, Dict, List

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.database import ClauseRecord, ContractRecord, get_db
from app.models.schemas import (
    ChatQueryRequest,
    ChatQueryResponse,
    CitationPill,
    ClauseNode,
    DefinedTerm,
)
from app.services.graph_resolver import graph_resolver
from app.services.pii_scrubber import unmask_text
from app.services.rag_engine import rag_engine
from app.services.verifier import verify_verbatim_quote

router = APIRouter(prefix="/api/chat", tags=["chat"])


def _generate_grounded_answer(
    query: str,
    mode: str,
    expanded_context: str,
    parent_hits: List[ClauseNode],
    pii_map: Dict[str, str],
    unmask: bool,
) -> tuple[str, List[CitationPill]]:
    if not parent_hits:
        return "Not specified in the provided agreement.", []

    answer_text = ""
    if settings.has_gemini_key:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=settings.GEMINI_API_KEY)
            if mode == "what_if":
                sys_prompt = (
                    "You are a senior legal risk simulator. Analyze how the retrieved SLA, Force Majeure, "
                    "Limitation of Liability, and Termination clauses interact under the user's hypothetical scenario. "
                    "Cite exact section numbers and page numbers like [Sec 8.2(b) • p. 5]. "
                    "Only rely on the provided contract context."
                )
            else:
                sys_prompt = (
                    "You are a precision legal contract analyst. Answer the user's question strictly from the "
                    "provided contract context, citing exact section numbers and page numbers like [Sec 8.2(b) • p. 5]. "
                    "If the answer is not present in the contract text, reply verbatim: 'Not specified in the provided agreement.'"
                )

            resp = client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=f"{sys_prompt}\n\nCONTRACT CONTEXT:\n{expanded_context}\n\nUSER QUESTION: {query}",
                config=types.GenerateContentConfig(temperature=0.1),
            )
            answer_text = (resp.text or "").strip()
        except Exception:
            answer_text = ""

    if not answer_text:
        # Deterministic grounded synthesis when offline / no API key
        if mode == "what_if":
            sections_summary = " | ".join(
                f"Sec {c.section_number} ({c.heading}, p.{c.page_number})" for c in parent_hits[:4]
            )
            snippets = "\n".join(
                f"- **[Sec {c.section_number} • p.{c.page_number}] ({c.heading}):** {c.full_text[:240]}..."
                for c in parent_hits[:4]
            )
            answer_text = (
                f"**What-If Scenario Simulation** across {sections_summary}:\n\n"
                f"{snippets}\n\n"
                f"**Combined Exposure Assessment:** Under the referenced provisions, remedies are constrained by the "
                f"Limitation of Liability cap and SLA wording (e.g., whether 'commercially reasonable efforts' or "
                f"consequential damage exclusions apply). Verify whether Force Majeure excuses performance without "
                f"excusing Customer payment obligations."
            )
        else:
            top = parent_hits[0]
            # Check if query terms actually appear in top hits
            q_words = [w.lower() for w in re.findall(r"[a-zA-Z]{4,}", query)]
            combined = " ".join(c.full_text.lower() for c in parent_hits)
            if q_words and not any(w in combined for w in q_words):
                return "Not specified in the provided agreement.", []

            bullets = "\n".join(
                f"- **[Sec {c.section_number} • p.{c.page_number}]**: {c.full_text[:280]}"
                for c in parent_hits[:3]
            )
            answer_text = (
                f"Based on **Section {top.section_number} ({top.heading}, p.{top.page_number})** and related provisions:\n\n"
                f"{bullets}"
            )

    if unmask and pii_map:
        answer_text = unmask_text(answer_text, pii_map)

    citations: List[CitationPill] = []
    for c in parent_hits[:4]:
        quote = (c.full_text or "").split(".")[0][:220].strip()
        is_ok, _, _, bboxes = verify_verbatim_quote(quote, [c])
        if unmask and pii_map:
            quote = unmask_text(quote, pii_map)
        citations.append(
            CitationPill(
                label=f"Sec {c.section_number} • p.{c.page_number}",
                node_id=c.node_id,
                section_number=c.section_number,
                page_number=c.page_number,
                exact_quote=quote,
                bboxes=bboxes or c.bboxes,
                verified=is_ok,
            )
        )

    return answer_text, citations


async def _load_doc_context(db: AsyncSession, doc_id: str):
    res = await db.execute(select(ContractRecord).where(ContractRecord.doc_id == doc_id))
    contract = res.scalars().first()
    if not contract:
        raise HTTPException(status_code=404, detail="Contract not found")

    c_res = await db.execute(select(ClauseRecord).where(ClauseRecord.doc_id == doc_id))
    clauses = [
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
    glossary = [DefinedTerm(**g) for g in (contract.glossary_json or [])]
    return contract, clauses, glossary


@router.post("/query", response_model=ChatQueryResponse)
async def chat_query(req: ChatQueryRequest, db: AsyncSession = Depends(get_db)):
    contract, clauses, glossary = await _load_doc_context(db, req.doc_id)
    clause_lookup = {c.node_id: c for c in clauses}

    search_q = req.query
    if req.mode == "what_if":
        search_q = f"{req.query} SLA uptime force majeure liability cap termination breach remedies"

    parent_hits = rag_engine.search_parent_clauses(req.doc_id, search_q, clause_lookup, top_k=6)
    expanded_ctx, graph_notes = graph_resolver.expand_context(req.doc_id, parent_hits, clauses, glossary)

    answer, citations = _generate_grounded_answer(
        query=req.query,
        mode=req.mode,
        expanded_context=expanded_ctx,
        parent_hits=parent_hits,
        pii_map=contract.pii_map_json or {},
        unmask=req.pii_unmask,
    )
    return ChatQueryResponse(
        answer=answer,
        mode=req.mode,
        citations=citations,
        graph_context_used=graph_notes,
    )


@router.post("/stream")
async def chat_stream(req: ChatQueryRequest, db: AsyncSession = Depends(get_db)):
    contract, clauses, glossary = await _load_doc_context(db, req.doc_id)
    clause_lookup = {c.node_id: c for c in clauses}

    search_q = req.query
    if req.mode == "what_if":
        search_q = f"{req.query} SLA uptime force majeure liability cap termination breach remedies"

    parent_hits = rag_engine.search_parent_clauses(req.doc_id, search_q, clause_lookup, top_k=6)
    expanded_ctx, graph_notes = graph_resolver.expand_context(req.doc_id, parent_hits, clauses, glossary)

    answer, citations = _generate_grounded_answer(
        query=req.query,
        mode=req.mode,
        expanded_context=expanded_ctx,
        parent_hits=parent_hits,
        pii_map=contract.pii_map_json or {},
        unmask=req.pii_unmask,
    )

    async def _event_gen() -> AsyncGenerator[str, None]:
        words = answer.split(" ")
        chunk_size = 6
        for i in range(0, len(words), chunk_size):
            piece = " ".join(words[i : i + chunk_size]) + (" " if i + chunk_size < len(words) else "")
            yield f"data: {json.dumps({'type': 'token', 'content': piece})}\n\n"
        payload = {
            "type": "done",
            "citations": [c.model_dump() for c in citations],
            "graph_context_used": graph_notes,
        }
        yield f"data: {json.dumps(payload)}\n\n"

    return StreamingResponse(_event_gen(), media_type="text/event-stream")
