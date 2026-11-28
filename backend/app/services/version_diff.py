from __future__ import annotations

import json
import re
from typing import Dict, List, Tuple
from rapidfuzz import fuzz

from app.config import settings
from app.models.schemas import ClauseDiffItem, ClauseNode, DiffCompareResponse, DiffVerdict


PRO_COUNTERPARTY_SIGNALS = [
    ("reasonable efforts", "best efforts", "Upgrades obligation from 'reasonable efforts' to strict 'best efforts', increasing performance liability."),
    ("mutual", "vendor", "Narrows mutual obligation to favor the counterparty."),
    ("30 days", "90 days", "Extends notice or payment lock-in window from 30 days to 90 days."),
    ("capped", "uncapped", "Removes or weakens liability cap protection."),
    ("12 months", "3 months", "Reduces liability cap lookback from 12 months to 3 months of fees."),
    ("prior written consent", "sole discretion", "Replaces mutual written consent with counterparty's sole discretion."),
    ("shall not", "may", "Weakens a mandatory prohibition into a discretionary permission."),
]

PRO_US_SIGNALS = [
    ("best efforts", "commercially reasonable efforts", "Softens strict 'best efforts' to 'commercially reasonable efforts'."),
    ("sole discretion", "mutual written agreement", "Replaces unilateral discretion with mutual written agreement."),
    ("uncapped", "capped at 12 months", "Adds a 12-month fee liability cap protection."),
    ("90 days", "30 days", "Shortens notice/cure/payment period from 90 days to 30 days."),
]


def _heuristic_verdict(v1_text: str, v2_text: str) -> Tuple[DiffVerdict, str]:
    l1 = v1_text.lower()
    l2 = v2_text.lower()

    for old_w, new_w, reason in PRO_COUNTERPARTY_SIGNALS:
        if old_w in l1 and new_w in l2 and old_w not in l2:
            return "Favors Counterparty", reason

    for old_w, new_w, reason in PRO_US_SIGNALS:
        if old_w in l1 and new_w in l2 and old_w not in l2:
            return "Favors Us", reason

    if "unlimited" in l2 and "unlimited" not in l1:
        return "Favors Counterparty", "Introduces unlimited liability or uncapped exposure."
    if "non-compete" in l2 and "non-compete" not in l1:
        return "Favors Counterparty", "Adds restrictive non-compete covenant."
    if "cure period" in l2 and "cure period" not in l1:
        return "Favors Us", "Introduces a cure period before termination."

    return "Neutral", "Editorial or clarifying wording modification without clear unilateral risk shift."


def _llm_analyze_diffs(modified_pairs: List[Dict]) -> Dict[str, Tuple[DiffVerdict, str]]:
    if not settings.has_gemini_key or not modified_pairs:
        return {}
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.GEMINI_API_KEY)
        prompt = (
            "You are a senior enterprise contract attorney. For each modified clause pair (v1 vs v2), "
            "determine whether the change Favors Counterparty, Favors Us (the customer/buyer), or is Neutral, "
            "and provide a concise 1-sentence legal risk shift explanation.\n\n"
            f"Pairs:\n{json.dumps(modified_pairs, indent=2)}"
        )
        resp = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
            ),
        )
        data = json.loads(resp.text or "{}")
        results: Dict[str, Tuple[DiffVerdict, str]] = {}
        items = data if isinstance(data, list) else data.get("items", [])
        for item in items:
            sec = str(item.get("section_number", ""))
            verdict = item.get("verdict", "Neutral")
            if verdict not in ("Favors Counterparty", "Favors Us", "Neutral"):
                verdict = "Neutral"
            results[sec] = (verdict, item.get("risk_shift_explanation", ""))
        return results
    except Exception:
        return {}


def compare_contract_versions(
    doc_id_v1: str,
    clauses_v1: List[ClauseNode],
    doc_id_v2: str,
    clauses_v2: List[ClauseNode],
) -> DiffCompareResponse:
    # Filter to section/subclause nodes (skip top-level article headers if empty)
    c1_map: Dict[str, ClauseNode] = {}
    for c in clauses_v1:
        key = c.section_number or c.node_id
        if key not in c1_map:
            c1_map[key] = c

    c2_map: Dict[str, ClauseNode] = {}
    for c in clauses_v2:
        key = c.section_number or c.node_id
        if key not in c2_map:
            c2_map[key] = c

    all_keys = list(c1_map.keys())
    for k in c2_map:
        if k not in c1_map:
            all_keys.append(k)

    raw_items: List[ClauseDiffItem] = []
    modified_for_llm: List[Dict] = []

    for key in all_keys:
        n1 = c1_map.get(key)
        n2 = c2_map.get(key)

        if n1 and not n2:
            raw_items.append(
                ClauseDiffItem(
                    section_number=n1.section_number,
                    heading=n1.heading,
                    change_type="removed",
                    v1_text=n1.full_text,
                    v2_text="",
                    verdict="Favors Counterparty",
                    risk_shift_explanation="Clause was deleted in v2; verify whether protective language was removed.",
                    page_v1=n1.page_number,
                    bboxes_v1=n1.bboxes,
                )
            )
        elif n2 and not n1:
            raw_items.append(
                ClauseDiffItem(
                    section_number=n2.section_number,
                    heading=n2.heading,
                    change_type="added",
                    v1_text="",
                    v2_text=n2.full_text,
                    verdict="Favors Counterparty",
                    risk_shift_explanation="New clause inserted in v2; review obligations and restrictions.",
                    page_v2=n2.page_number,
                    bboxes_v2=n2.bboxes,
                )
            )
        elif n1 and n2:
            t1 = re.sub(r"\s+", " ", n1.full_text).strip()
            t2 = re.sub(r"\s+", " ", n2.full_text).strip()
            if t1 == t2 or fuzz.ratio(t1, t2) >= 99.5:
                continue
            verdict, explanation = _heuristic_verdict(n1.full_text, n2.full_text)
            modified_for_llm.append(
                {
                    "section_number": n1.section_number,
                    "v1_text": n1.full_text[:1200],
                    "v2_text": n2.full_text[:1200],
                }
            )
            raw_items.append(
                ClauseDiffItem(
                    section_number=n1.section_number,
                    heading=n2.heading or n1.heading,
                    change_type="modified",
                    v1_text=n1.full_text,
                    v2_text=n2.full_text,
                    verdict=verdict,
                    risk_shift_explanation=explanation,
                    page_v1=n1.page_number,
                    page_v2=n2.page_number,
                    bboxes_v1=n1.bboxes,
                    bboxes_v2=n2.bboxes,
                )
            )

    llm_overrides = _llm_analyze_diffs(modified_for_llm[:12])
    for item in raw_items:
        if item.section_number in llm_overrides:
            v, exp = llm_overrides[item.section_number]
            item.verdict = v
            if exp:
                item.risk_shift_explanation = exp

    cp_count = sum(1 for i in raw_items if i.verdict == "Favors Counterparty")
    us_count = sum(1 for i in raw_items if i.verdict == "Favors Us")
    summary = (
        f"Detected {len(raw_items)} substantive clause changes between v1 and v2: "
        f"{cp_count} shift risk toward Counterparty, {us_count} improve our position."
    )

    return DiffCompareResponse(
        doc_id_v1=doc_id_v1,
        doc_id_v2=doc_id_v2,
        summary=summary,
        total_changes=len(raw_items),
        favors_counterparty_count=cp_count,
        favors_us_count=us_count,
        items=raw_items,
    )
