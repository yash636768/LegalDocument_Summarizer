from __future__ import annotations

import csv
from datetime import datetime, timedelta, timezone
import io
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.database import AuditReportRecord, PlaybookRecord, get_db
from app.models.schemas import (
    AuditReportResponse,
    ClauseAuditFinding,
    ContractMetadata,
    FinancialExposure,
    ObligationItem,
    PlaybookRule,
    PlaybookSchema,
    SilentTrapAlert,
)
from app.services.contract_pipeline import get_active_playbook_rules, run_contract_audit

router = APIRouter(prefix="/api/audit", tags=["audit"])


def _record_to_response(rec: AuditReportRecord) -> AuditReportResponse:
    return AuditReportResponse(
        doc_id=rec.doc_id,
        health_score=rec.health_score,
        executive_summary=rec.executive_summary,
        top_deal_breakers=rec.top_deal_breakers_json or [],
        metadata=ContractMetadata(**(rec.metadata_json or {})),
        financial_exposure=FinancialExposure(**(rec.financial_exposure_json or {"liability_cap_summary": "N/A"})),
        findings=[ClauseAuditFinding(**f) for f in (rec.findings_json or [])],
        silent_traps=[SilentTrapAlert(**t) for t in (rec.silent_traps_json or [])],
        obligations=[ObligationItem(**o) for o in (rec.obligations_json or [])],
        created_at=rec.created_at,
    )


@router.get("/playbook/active", response_model=PlaybookSchema)
async def get_active_playbook(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(PlaybookRecord).where(PlaybookRecord.is_active == True))  # noqa: E712
    pb = res.scalars().first()
    if pb:
        return PlaybookSchema(
            playbook_id=pb.playbook_id,
            name=pb.name,
            description=pb.description,
            rules=[PlaybookRule(**r) for r in (pb.rules_json or [])],
        )
    rules = await get_active_playbook_rules(db)
    return PlaybookSchema(
        playbook_id="default",
        name="Enterprise SaaS & Indian Commercial Playbook",
        description="Default company playbook",
        rules=rules,
    )


@router.put("/playbook/active", response_model=PlaybookSchema)
async def update_active_playbook(payload: PlaybookSchema, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(PlaybookRecord).where(PlaybookRecord.playbook_id == payload.playbook_id))
    pb = res.scalars().first()
    if pb:
        pb.name = payload.name
        pb.description = payload.description
        pb.rules_json = [r.model_dump() for r in payload.rules]
        pb.is_active = True
        pb.updated_at = datetime.now(timezone.utc)
    else:
        pb = PlaybookRecord(
            playbook_id=payload.playbook_id,
            name=payload.name,
            description=payload.description,
            rules_json=[r.model_dump() for r in payload.rules],
            is_active=True,
        )
        db.add(pb)
    await db.commit()
    return payload


@router.get("/{doc_id}", response_model=AuditReportResponse)
async def get_audit_report(doc_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(AuditReportRecord).where(AuditReportRecord.doc_id == doc_id))
    rec = res.scalars().first()
    if not rec:
        try:
            return await run_contract_audit(db, doc_id)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc))
    return _record_to_response(rec)


@router.post("/{doc_id}/run", response_model=AuditReportResponse)
async def trigger_audit_run(doc_id: str, db: AsyncSession = Depends(get_db)):
    try:
        return await run_contract_audit(db, doc_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/{doc_id}/export/csv")
async def export_obligations_csv(doc_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(AuditReportRecord).where(AuditReportRecord.doc_id == doc_id))
    rec = res.scalars().first()
    if not rec:
        raise HTTPException(status_code=404, detail="Audit report not found")

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["ID", "Owner", "Deliverable", "Frequency", "Trigger Event", "Deadline (Days)", "Due Date", "Breach Consequence", "Section", "Page"])
    for o in rec.obligations_json or []:
        writer.writerow([
            o.get("obligation_id", ""),
            o.get("owner", ""),
            o.get("deliverable", ""),
            o.get("frequency", ""),
            o.get("trigger_event", ""),
            o.get("deadline_days", ""),
            o.get("due_date", ""),
            o.get("breach_consequence", ""),
            o.get("section_number", ""),
            o.get("page_number", ""),
        ])

    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{doc_id}_obligations.csv"'},
    )


@router.get("/{doc_id}/export/ics")
async def export_calendar_ics(doc_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(AuditReportRecord).where(AuditReportRecord.doc_id == doc_id))
    rec = res.scalars().first()
    if not rec:
        raise HTTPException(status_code=404, detail="Audit report not found")

    meta = rec.metadata_json or {}
    now_utc = datetime.now(timezone.utc)
    dtstamp = now_utc.strftime("%Y%m%dT%H%M%SZ")

    events: List[str] = []
    # 1. Renewal Notice Cutoff Reminder
    notice_days = meta.get("notice_period_days") or 30
    cutoff_dt = now_utc + timedelta(days=90)
    events.append(
        "\r\n".join([
            "BEGIN:VEVENT",
            f"UID:{doc_id}-renewal-cutoff@lexguard.ai",
            f"DTSTAMP:{dtstamp}",
            f"DTSTART;VALUE=DATE:{cutoff_dt.strftime('%Y%m%d')}",
            f"SUMMARY:Contract Renewal Notice Cutoff ({notice_days}-day window)",
            f"DESCRIPTION:Auto-renewal notice deadline for {doc_id}. Expiry: {meta.get('expiry_date', 'TBD')}.",
            "END:VEVENT",
        ])
    )

    # 2. Obligation Deadline Events
    for idx, o in enumerate((rec.obligations_json or [])[:10]):
        days = o.get("deadline_days") or 30
        ev_dt = now_utc + timedelta(days=int(days))
        summary = f"[{o.get('owner', 'Party')}] {str(o.get('deliverable', 'Obligation'))[:60]}"
        desc = f"Section {o.get('section_number', '')} (p.{o.get('page_number', 1)}): {o.get('deliverable', '')}"
        events.append(
            "\r\n".join([
                "BEGIN:VEVENT",
                f"UID:{doc_id}-obl-{idx}@lexguard.ai",
                f"DTSTAMP:{dtstamp}",
                f"DTSTART;VALUE=DATE:{ev_dt.strftime('%Y%m%d')}",
                f"SUMMARY:{summary}",
                f"DESCRIPTION:{desc}",
                "END:VEVENT",
            ])
        )

    ics_body = "\r\n".join([
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//LexGuard AI//Legal Contract Analyzer//EN",
        *events,
        "END:VCALENDAR",
        "",
    ])
    return Response(
        content=ics_body,
        media_type="text/calendar",
        headers={"Content-Disposition": f'attachment; filename="{doc_id}_reminders.ics"'},
    )


@router.get("/{doc_id}/export/brief")
async def export_executive_brief(doc_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(AuditReportRecord).where(AuditReportRecord.doc_id == doc_id))
    rec = res.scalars().first()
    if not rec:
        raise HTTPException(status_code=404, detail="Audit report not found")

    meta = rec.metadata_json or {}
    exp = rec.financial_exposure_json or {}
    lines = [
        f"# LexGuard AI — Executive Negotiation Brief ({doc_id})",
        "",
        f"**Contract Health Score:** {rec.health_score}/100",
        f"**Contract Type:** {meta.get('contract_type', 'N/A')}",
        f"**Parties:** {', '.join(meta.get('parties', []))}",
        f"**Governing Law & Seat:** {meta.get('governing_law', 'N/A')} | {meta.get('arbitration_seat', 'N/A')}",
        f"**Total Value:** {meta.get('total_contract_value', 'N/A')}",
        f"**Liability Cap:** {exp.get('liability_cap_summary', 'N/A')}",
        "",
        "## Executive Summary",
        rec.executive_summary,
        "",
        "## Top Deal-Breakers",
        *[f"- {db_item}" for db_item in (rec.top_deal_breakers_json or [])],
        "",
        "## Clause Audit Findings & Redlines",
    ]
    for f in rec.findings_json or []:
        lines.extend([
            f"### [{f.get('risk_level')}] {f.get('pillar')} (Sec {f.get('section_number')} • p.{f.get('page_number')})",
            f"- **Deviation:** {f.get('deviation_summary')}",
            f"- **Verbatim Quote ({'Verified' if f.get('verified') else 'Unverified'}):** \"{f.get('exact_verbatim_quote')}\"",
            f"- **Suggested Redline:** {f.get('redline_suggestion')}",
            "",
        ])

    return Response(
        content="\n".join(lines),
        media_type="text/markdown",
        headers={"Content-Disposition": f'attachment; filename="{doc_id}_negotiation_brief.md"'},
    )
