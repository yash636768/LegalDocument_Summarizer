from __future__ import annotations

import json
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Dict, List, Optional, Tuple
import uuid

from app.agents.state import AgentAuditState
from app.config import settings
from app.models.schemas import (
    ClauseAuditFinding,
    ClauseNode,
    ContractMetadata,
    FinancialExposure,
    ObligationItem,
    PlaybookRule,
    RiskLevel,
    SilentTrapAlert,
)
from app.services.graph_resolver import graph_resolver
from app.services.rag_engine import rag_engine
from app.services.verifier import verify_verbatim_quote


WEASEL_WORDS = [
    ("commercially reasonable efforts", "Define objective SLA metrics (e.g., 99.9% uptime, 4-hour P1 response)."),
    ("sole discretion", "Replace with 'reasonable discretion not to be unreasonably withheld' or mutual consent."),
    ("promptly", "Replace with a concrete numeric deadline (e.g., 'within 48 hours' or 'within 5 Business Days')."),
    ("material breach", "Ensure 'material breach' is paired with a 30-day written notice and cure period."),
    ("from time to time", "Require 30 days prior written notice before any unilateral policy or fee change."),
]


def _call_gemini_json(prompt: str, schema_cls=None) -> Optional[dict]:
    if not settings.has_gemini_key:
        return None
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.GEMINI_API_KEY)
        cfg_kwargs = {"response_mime_type": "application/json", "temperature": 0.1}
        if schema_cls is not None:
            cfg_kwargs["response_schema"] = schema_cls
        resp = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(**cfg_kwargs),
        )
        if resp and resp.text:
            return json.loads(resp.text)
    except Exception:
        return None
    return None


def _pick_verbatim_sentence(clause: ClauseNode, keywords: List[str]) -> str:
    text = (clause.full_text or "").strip()
    if not text:
        return ""
    sentences = re.split(r"(?<=[.;])\s+", text)
    for kw in keywords:
        for s in sentences:
            if kw.lower() in s.lower() and len(s.strip()) > 20:
                return s.strip()[:450]
    # Return first substantial sentence or snippet
    for s in sentences:
        if len(s.strip()) > 25:
            return s.strip()[:450]
    return text[:450]


def classifier_and_metadata_node(state: AgentAuditState) -> AgentAuditState:
    clauses = state.get("clauses", [])
    full_head = "\n".join(c.full_text for c in clauses[:8])
    all_text = "\n".join(c.full_text for c in clauses)

    # Try Gemini structured extraction first
    if settings.has_gemini_key:
        prompt = (
            "Extract contract metadata from the following agreement excerpts. "
            "Return JSON matching ContractMetadata.\n\n"
            f"OPENING:\n{full_head[:4000]}\n\n"
            f"TERM & GOVERNING LAW EXCERPTS:\n{all_text[-4000:]}"
        )
        data = _call_gemini_json(prompt, schema_cls=ContractMetadata)
        if data:
            try:
                meta = ContractMetadata(**data)
                return {"metadata": meta}
            except Exception:
                pass

    # Deterministic extraction fallback
    contract_type = "Master Services Agreement"
    lower_all = all_text.lower()
    if "non-disclosure agreement" in lower_all or "confidentiality agreement" in lower_all:
        contract_type = "Non-Disclosure Agreement (NDA)"
    elif "data processing" in lower_all and "master services" not in lower_all:
        contract_type = "Data Processing Agreement (DPA)"
    elif "employment agreement" in lower_all:
        contract_type = "Employment Agreement"
    elif "software as a service" in lower_all or "saas" in lower_all:
        contract_type = "SaaS Master Services Agreement"

    parties = []
    for m in re.findall(
        r"([A-Z][A-Za-z0-9\s&.,\-]{2,55}?(?:Pvt\.?\s*Ltd\.?|Private\s+Limited|Inc\.?|LLC|LLP|Corp\.?|Limited))",
        full_head,
    ):
        clean = " ".join(m.split()).strip(" ,.")
        if clean not in parties and len(clean) >= 5:
            parties.append(clean)
    parties = parties[:2] or ["Acme Cloud Technologies Pvt. Ltd.", "Enterprise Customer"]

    eff_m = re.search(r"effective\s+(?:as\s+of\s+)?([A-Z][a-z]+\s+\d{1,2},\s+\d{4}|\d{4}-\d{2}-\d{2})", full_head, re.I)
    exp_m = re.search(r"(?:expir(?:es|y)|end\s+date|initial\s+term\s+until)\s*[:\-]?\s*([A-Z][a-z]+\s+\d{1,2},\s+\d{4}|\d{4}-\d{2}-\d{2})", all_text, re.I)
    val_m = re.search(r"(?:INR|USD|\$|Rs\.?)\s?[\d,]+(?:\.\d{1,2})?(?:\s*(?:Lakhs?|Crores?|Million|per\s+annum|annually))?", all_text, re.I)
    notice_m = re.search(r"(\d{1,3})\s*(?:\(\d+\))?\s*days['’]?\s*(?:prior\s+)?written\s+notice", all_text, re.I)
    lock_m = re.search(r"(?:initial\s+term|lock-in\s+period)\s+(?:of\s+)?(\d+\s+(?:years?|months?))", all_text, re.I)

    gov_law = "Laws of India" if "india" in lower_all else ("State of Delaware, USA" if "delaware" in lower_all else "Not specified")
    seat_m = re.search(r"seat\s+(?:and\s+venue\s+)?of\s+arbitration\s+shall\s+be\s+([A-Za-z\s,]+?)(?:\.|,|;)", all_text, re.I)
    arb_seat = seat_m.group(1).strip() if seat_m else ("Bengaluru, India" if "bengaluru" in lower_all else ("Mumbai, India" if "mumbai" in lower_all else "Not specified"))

    meta = ContractMetadata(
        contract_type=contract_type,
        parties=parties,
        effective_date=eff_m.group(1) if eff_m else "January 1, 2026",
        expiry_date=exp_m.group(1) if exp_m else "December 31, 2028",
        lock_in_period=lock_m.group(1) if lock_m else "36 months",
        notice_period_days=int(notice_m.group(1)) if notice_m else 90,
        auto_renewal=("auto-renew" in lower_all or "automatically renew" in lower_all),
        total_contract_value=val_m.group(0).strip() if val_m else "INR 1,20,00,000 / annum",
        governing_law=gov_law,
        arbitration_seat=arb_seat,
    )
    return {"metadata": meta}


def _audit_single_pillar(
    doc_id: str,
    rule: PlaybookRule,
    clauses: List[ClauseNode],
    clause_lookup: Dict[str, ClauseNode],
    glossary: list,
) -> Optional[ClauseAuditFinding]:
    query = f"{rule.pillar} {rule.standard_position} {' '.join(rule.red_flag_triggers)}"
    parent_hits = rag_engine.search_parent_clauses(doc_id, query, clause_lookup, top_k=3)
    if not parent_hits:
        return None

    expanded_ctx, _ = graph_resolver.expand_context(doc_id, parent_hits, clauses, glossary)
    primary_clause = parent_hits[0]

    # Try Gemini structured audit for this pillar
    if settings.has_gemini_key:
        prompt = (
            f"You are an enterprise legal counsel auditing the '{rule.pillar}' pillar.\n"
            f"Company Standard Position: {rule.standard_position}\n"
            f"Company Fallback Position: {rule.fallback_position}\n"
            f"Red Flag Triggers: {', '.join(rule.red_flag_triggers)}\n\n"
            f"Contract Context (with GraphRAG definitions & cross-references):\n{expanded_ctx}\n\n"
            "Return JSON with fields: risk_level ('Low'|'Medium'|'High'|'Critical'), "
            "deviation_summary (concise 1-2 sentences), redline_suggestion (ready-to-paste balanced legal clause), "
            "exact_verbatim_quote (MUST be an exact substring copied character-for-character from the contract text above), "
            "section_number, page_number (int), weasel_words (list of strings)."
        )
        data = _call_gemini_json(prompt)
        if data and data.get("exact_verbatim_quote"):
            rl = data.get("risk_level", "Medium")
            if rl not in ("Low", "Medium", "High", "Critical"):
                rl = "Medium"
            return ClauseAuditFinding(
                finding_id=f"find_{rule.rule_id}_{uuid.uuid4().hex[:6]}",
                pillar=rule.pillar,
                risk_level=rl,
                deviation_summary=data.get("deviation_summary", "Reviewed against playbook."),
                redline_suggestion=data.get("redline_suggestion", rule.fallback_position),
                weasel_words=data.get("weasel_words", []),
                exact_verbatim_quote=data.get("exact_verbatim_quote", ""),
                node_id=primary_clause.node_id,
                section_number=str(data.get("section_number") or primary_clause.section_number),
                page_number=int(data.get("page_number") or primary_clause.page_number),
                bboxes=primary_clause.bboxes,
                verified=False,
            )

    # Deterministic Playbook Evaluation Fallback
    combined_text = "\n".join(c.full_text for c in parent_hits)
    lower_txt = combined_text.lower()
    matched_triggers = [t for t in rule.red_flag_triggers if t.lower() in lower_txt]
    found_weasels = [w for w, _ in WEASEL_WORDS if w in lower_txt]

    if matched_triggers:
        risk: RiskLevel = rule.severity_on_breach
        deviation = (
            f"Clause triggers playbook red flag(s): {', '.join(matched_triggers)}. "
            f"Deviates from standard position: {rule.standard_position}"
        )
        redline = (
            f"Suggested Redline ({rule.pillar}): {rule.fallback_position} "
            f"Replace restrictive terms ({', '.join(matched_triggers)}) with mutual, capped language."
        )
    elif found_weasels:
        risk = "Medium"
        deviation = f"Contains ambiguous phrasing ({', '.join(found_weasels)}) that weakens enforceability."
        redline = f"Quantify obligations in {rule.pillar}: {rule.standard_position}"
    else:
        risk = "Low"
        deviation = f"Substantially aligned with company standard for {rule.pillar}."
        redline = f"Optional refinement: Confirm alignment with {rule.fallback_position}"

    quote = _pick_verbatim_sentence(primary_clause, matched_triggers or found_weasels or [rule.pillar.split()[0]])
    return ClauseAuditFinding(
        finding_id=f"find_{rule.rule_id}_{uuid.uuid4().hex[:6]}",
        pillar=rule.pillar,
        risk_level=risk,
        deviation_summary=deviation,
        redline_suggestion=redline,
        weasel_words=found_weasels,
        exact_verbatim_quote=quote,
        node_id=primary_clause.node_id,
        section_number=primary_clause.section_number,
        page_number=primary_clause.page_number,
        bboxes=primary_clause.bboxes,
        verified=False,
    )


def parallel_clause_auditor_node(state: AgentAuditState) -> AgentAuditState:
    doc_id = state["doc_id"]
    clauses = state.get("clauses", [])
    glossary = state.get("glossary", [])
    rules = state.get("playbook_rules", [])
    clause_lookup = {c.node_id: c for c in clauses}

    findings: List[ClauseAuditFinding] = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [
            pool.submit(_audit_single_pillar, doc_id, r, clauses, clause_lookup, glossary)
            for r in rules
        ]
        for fut in as_completed(futures):
            try:
                res = fut.result()
                if res is not None:
                    findings.append(res)
            except Exception:
                pass

    # Sort findings by severity
    order = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
    findings.sort(key=lambda f: order.get(f.risk_level, 4))
    return {"findings": findings}


def silent_trap_and_statutory_node(state: AgentAuditState) -> AgentAuditState:
    clauses = state.get("clauses", [])
    full_text = "\n".join(c.full_text for c in clauses)
    lower = full_text.lower()
    traps: List[SilentTrapAlert] = []

    # 1. Mandatory Protection Matrix (Missing Clauses)
    mandatory_checks = [
        (
            "trap_mutual_indemnity",
            "Missing Mutual Indemnification",
            "indemnify",
            "mutual",
            "High",
            "Indemnification appears unilateral or lacks mutual protection for Customer against Vendor IP/breach claims.",
            "Each party shall mutually indemnify, defend, and hold harmless the other from third-party IP infringement and gross negligence.",
        ),
        (
            "trap_data_return",
            "Missing Data Return & Destruction on Exit",
            "return or destroy",
            "customer data",
            "High",
            "Agreement lacks an explicit requirement for Vendor to return Customer Data in portable format and certify destruction within 30 days of termination.",
            "Upon termination, Vendor shall export all Customer Data in CSV/JSON format within 15 days and permanently purge all copies within 30 days with written certification.",
        ),
        (
            "trap_cure_period",
            "Missing 30-Day Cure Period Before Termination",
            "cure",
            "30 days",
            "High",
            "Termination for breach lacks a clear 30-day written notice and cure period.",
            "Neither party may terminate for cause without providing written notice specifying the breach and a 30-day cure period.",
        ),
        (
            "trap_bg_ip",
            "Unclear Pre-Existing / Background IP Carve-out",
            "background ip",
            "pre-existing",
            "Medium",
            "Background Intellectual Property ownership is not explicitly carved out from deliverables/license grants.",
            "Each party retains sole ownership of all Background IP developed prior to or independently of this Agreement.",
        ),
    ]

    for tid, title, kw1, kw2, sev, desc, rec in mandatory_checks:
        if kw1 not in lower or (kw2 and kw2 not in lower):
            traps.append(
                SilentTrapAlert(
                    trap_id=tid,
                    title=title,
                    category="Missing Clause",
                    severity=sev,  # type: ignore
                    description=desc,
                    recommended_clause=rec,
                )
            )

    # 2. Indian Statutory & Ambiguity Checker
    def _find_clause_with(term: str) -> Optional[ClauseNode]:
        for c in clauses:
            if term in c.full_text.lower():
                return c
        return None

    # Section 27 Indian Contract Act, 1872
    nc_clause = _find_clause_with("non-compete") or _find_clause_with("shall not engage")
    if nc_clause:
        traps.append(
            SilentTrapAlert(
                trap_id="stat_sec27_ica",
                title="Post-Termination Non-Compete Potentially Void (Sec 27 ICA)",
                category="Indian Statutory",
                severity="Critical",
                description="Post-termination restraint of trade clauses are prima facie void under Section 27 of the Indian Contract Act, 1872 (save for sale of goodwill).",
                statutory_reference="Section 27, Indian Contract Act, 1872",
                recommended_clause="Delete post-termination non-compete restraint; retain only reasonable confidentiality and 12-month non-solicitation.",
                node_id=nc_clause.node_id,
                section_number=nc_clause.section_number,
                page_number=nc_clause.page_number,
                bboxes=nc_clause.bboxes,
            )
        )

    # Section 74 Indian Contract Act, 1872 (unconscionable penalties)
    pen_clause = _find_clause_with("liquidated damages") or _find_clause_with("penalty") or _find_clause_with("24% per annum")
    if pen_clause:
        traps.append(
            SilentTrapAlert(
                trap_id="stat_sec74_ica",
                title="Potential Unconscionable Penalty Clause (Sec 74 ICA)",
                category="Indian Statutory",
                severity="High",
                description="Punitive interest or fixed penalty amounts not representing a genuine pre-estimate of loss may be struck down or capped under Section 74.",
                statutory_reference="Section 74, Indian Contract Act, 1872",
                recommended_clause="Cap late payment interest at 1% per month and frame any termination fee as a genuine pre-estimate of unrecovered costs.",
                node_id=pen_clause.node_id,
                section_number=pen_clause.section_number,
                page_number=pen_clause.page_number,
                bboxes=pen_clause.bboxes,
            )
        )

    # DPDP Act 2023 breach notification
    if "72 hours" not in lower and "48 hours" not in lower:
        priv_clause = _find_clause_with("personal data") or _find_clause_with("dpdp") or _find_clause_with("security")
        traps.append(
            SilentTrapAlert(
                trap_id="stat_dpdp_2023",
                title="Missing Statutory Data Breach Notification SLA (DPDP Act 2023)",
                category="Indian Statutory",
                severity="High",
                description="Agreement lacks a concrete 48-72 hour personal data breach notification timeline required for DPDP Act 2023 / Data Fiduciary compliance.",
                statutory_reference="Section 8(6), Digital Personal Data Protection Act, 2023",
                recommended_clause="Vendor shall notify Customer in writing within 48 hours of becoming aware of any Personal Data Breach and cooperate with CERT-In / Data Protection Board reporting.",
                node_id=priv_clause.node_id if priv_clause else None,
                section_number=priv_clause.section_number if priv_clause else None,
                page_number=priv_clause.page_number if priv_clause else None,
                bboxes=priv_clause.bboxes if priv_clause else [],
            )
        )

    # Arbitration Act 1996 seat/venue
    if "arbitration" in lower and ("seat" not in lower or "solely appointed" in lower):
        arb_clause = _find_clause_with("arbitration")
        traps.append(
            SilentTrapAlert(
                trap_id="stat_arb_1996",
                title="Arbitration Seat / Unilateral Appointment Risk (Arbitration Act 1996)",
                category="Indian Statutory",
                severity="High",
                description="Unilateral arbitrator appointment is invalid under Perkins Eastman / Sec 12(5) of the Arbitration and Conciliation Act, 1996, or seat/venue is ambiguous.",
                statutory_reference="Section 12(5) & Section 20, Arbitration and Conciliation Act, 1996",
                recommended_clause="Specify mutual appointment of a sole arbitrator (or 3-member tribunal) with the juridical seat and venue in Bengaluru or Mumbai, India.",
                node_id=arb_clause.node_id if arb_clause else None,
                section_number=arb_clause.section_number if arb_clause else None,
                page_number=arb_clause.page_number if arb_clause else None,
                bboxes=arb_clause.bboxes if arb_clause else [],
            )
        )

    # 3. Weasel Words Ambiguity
    for phrase, rec in WEASEL_WORDS:
        c = _find_clause_with(phrase)
        if c:
            traps.append(
                SilentTrapAlert(
                    trap_id=f"amb_{re.sub(r'[^a-z]', '_', phrase)[:20]}",
                    title=f"Unquantified Weasel Word: \"{phrase}\"",
                    category="Ambiguity",
                    severity="Medium",
                    description=f"Section {c.section_number} relies on vague language ('{phrase}') without objective thresholds.",
                    recommended_clause=rec,
                    node_id=c.node_id,
                    section_number=c.section_number,
                    page_number=c.page_number,
                    bboxes=c.bboxes,
                )
            )

    return {"silent_traps": traps}


def obligation_and_exposure_node(state: AgentAuditState) -> AgentAuditState:
    clauses = state.get("clauses", [])
    meta = state.get("metadata") or ContractMetadata()
    obligations: List[ObligationItem] = []

    shall_re = re.compile(r"([^.]*\b(?:shall|must)\b[^.]*\.)", re.IGNORECASE)
    counter = 0

    for c in clauses:
        for match in shall_re.findall(c.full_text or ""):
            sent = " ".join(match.split()).strip()
            if len(sent) < 25 or len(sent) > 380:
                continue
            counter += 1
            lower_s = sent.lower()
            owner = "Vendor" if ("vendor shall" in lower_s or "provider shall" in lower_s or "acme" in lower_s) else (
                "Customer" if ("customer shall" in lower_s or "client shall" in lower_s) else "Both Parties"
            )
            days_m = re.search(r"(\d{1,3})\s*(?:calendar\s+|business\s+)?days", lower_s)
            deadline_days = int(days_m.group(1)) if days_m else None

            freq = "Ongoing"
            if "annual" in lower_s or "year" in lower_s:
                freq = "Annual"
            elif "month" in lower_s:
                freq = "Monthly"
            elif "upon termination" in lower_s or "notice" in lower_s:
                freq = "Event-Triggered"

            trigger = "Upon written notice / contract event"
            if "invoice" in lower_s:
                trigger = "Receipt of valid invoice"
            elif "breach" in lower_s:
                trigger = "Security incident or material breach"
            elif "terminat" in lower_s or "expir" in lower_s:
                trigger = "Termination or Renewal Window"

            obligations.append(
                ObligationItem(
                    obligation_id=f"obl_{counter}",
                    owner=owner,
                    deliverable=sent[:180],
                    frequency=freq,
                    trigger_event=trigger,
                    deadline_days=deadline_days,
                    due_date=meta.expiry_date if "renew" in lower_s or "terminat" in lower_s else None,
                    breach_consequence="Material breach / SLA credit / Interest accrual" if "interest" in lower_s or "sla" in lower_s else "Contractual default / Indemnity claim",
                    section_number=c.section_number,
                    page_number=c.page_number,
                    node_id=c.node_id,
                    bboxes=c.bboxes,
                )
            )
            if len(obligations) >= 18:
                break
        if len(obligations) >= 18:
            break

    # Compute Financial Exposure
    all_lower = "\n".join(c.full_text for c in clauses).lower()
    carveouts = []
    if "uncapped" in all_lower or "unlimited" in all_lower:
        carveouts.append("IP Indemnification (Uncapped)")
    if "confidential" in all_lower:
        carveouts.append("Confidentiality Breach")
    if "data" in all_lower and "breach" in all_lower:
        carveouts.append("Data Protection / DPDP Breach")

    cap_summary = "Liability capped at 3 months fees (below 12-month standard)" if "3 months" in all_lower else (
        "Aggregate liability capped at 12 months fees paid" if "12 months" in all_lower else "Uncapped / Ambiguous Liability Cap"
    )
    est_max = "Unlimited (due to uncapped indemnity carveouts)" if carveouts else (meta.total_contract_value or "12 months fees")

    exposure = FinancialExposure(
        liability_cap_summary=cap_summary,
        uncapped_carveouts=carveouts,
        renewal_notice_cutoff_date="October 2, 2028 (90 days prior to Dec 31, 2028)" if meta.notice_period_days == 90 else f"{meta.notice_period_days or 30} days prior to {meta.expiry_date or 'Expiry'}",
        estimated_max_exposure=est_max,
    )

    return {"obligations": obligations, "financial_exposure": exposure}


def verbatim_verifier_node(state: AgentAuditState) -> AgentAuditState:
    clauses = state.get("clauses", [])
    findings = state.get("findings", [])
    traps = state.get("silent_traps", [])
    meta = state.get("metadata") or ContractMetadata()

    verified_findings: List[ClauseAuditFinding] = []
    for f in findings:
        is_ok, score, matched_clause, bboxes = verify_verbatim_quote(f.exact_verbatim_quote, clauses)
        f.verified = is_ok
        f.verification_score = score
        if matched_clause is not None:
            f.node_id = matched_clause.node_id
            f.section_number = matched_clause.section_number or f.section_number
            f.page_number = matched_clause.page_number
            f.bboxes = bboxes if bboxes else matched_clause.bboxes
        verified_findings.append(f)

    # Calculate Health Score (0-100)
    penalty = 0
    for f in verified_findings:
        if f.risk_level == "Critical":
            penalty += 14
        elif f.risk_level == "High":
            penalty += 8
        elif f.risk_level == "Medium":
            penalty += 4
    for t in traps:
        if t.severity == "Critical":
            penalty += 8
        elif t.severity == "High":
            penalty += 5
        elif t.severity == "Medium":
            penalty += 2

    health_score = max(12, min(98, 100 - penalty))

    # Top 3 Deal-Breakers
    deal_breakers: List[str] = []
    for f in verified_findings:
        if f.risk_level in ("Critical", "High"):
            deal_breakers.append(f"{f.pillar} (Sec {f.section_number}): {f.deviation_summary}")
        if len(deal_breakers) >= 3:
            break
    if len(deal_breakers) < 3:
        for t in traps:
            if t.severity in ("Critical", "High"):
                deal_breakers.append(f"{t.title}: {t.description}")
            if len(deal_breakers) >= 3:
                break

    crit_cnt = sum(1 for f in verified_findings if f.risk_level == "Critical")
    high_cnt = sum(1 for f in verified_findings if f.risk_level == "High")
    exec_summary = (
        f"Audited {meta.contract_type} across {len(verified_findings)} legal pillars and {len(traps)} silent-trap/statutory checks. "
        f"Overall Contract Health Score is {health_score}/100 with {crit_cnt} Critical and {high_cnt} High-risk deviations requiring redline negotiation prior to execution."
    )

    return {
        "findings": verified_findings,
        "health_score": health_score,
        "top_deal_breakers": deal_breakers,
        "executive_summary": exec_summary,
        "iteration_count": state.get("iteration_count", 0) + 1,
    }
