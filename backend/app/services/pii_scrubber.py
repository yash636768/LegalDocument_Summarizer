from __future__ import annotations

import re
from typing import Dict, Iterable, List, Tuple


PII_PATTERNS: List[Tuple[str, re.Pattern]] = [
    ("PAN", re.compile(r"\b[A-Z]{5}[0-9]{4}[A-Z]\b")),
    ("GSTIN", re.compile(r"\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b")),
    ("AADHAAR", re.compile(r"\b\d{4}[\s-]\d{4}[\s-]\d{4}\b")),
    ("IFSC", re.compile(r"\b[A-Z]{4}0[A-Z0-9]{6}\b")),
    ("BANK_ACCT", re.compile(r"\b(?:Account|A/c|Acct)\s*(?:No\.?|Number|#)?\s*[:\-]?\s*(\d{9,18})\b", re.IGNORECASE)),
    ("EMAIL", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("PHONE", re.compile(r"(?:\+91[\s-]?)?[6-9]\d{9}\b")),
]

PARTY_LINE_RE = re.compile(
    r'([A-Z][A-Za-z0-9\s&.,\-]{2,60}?(?:Pvt\.?\s*Ltd\.?|Private\s+Limited|Inc\.?|LLC|LLP|Corp\.?|Limited))',
)


def extract_party_candidates(text: str) -> List[str]:
    candidates: List[str] = []
    for m in PARTY_LINE_RE.findall(text[:3000]):
        cleaned = " ".join(m.split()).strip(" ,.")
        if len(cleaned) >= 5 and cleaned not in candidates:
            candidates.append(cleaned)
    return candidates[:4]


def scrub_text(
    text: str,
    existing_map: Dict[str, str] | None = None,
    party_names: Iterable[str] | None = None,
) -> Tuple[str, Dict[str, str]]:
    """
    Reversibly mask sensitive PII (PAN, Aadhaar, GSTIN, Bank Accounts, Emails, Party Names)
    into deterministic tokens like [PAN_1], [PARTY_A].
    Returns (masked_text, token_to_original_map).
    """
    token_map: Dict[str, str] = dict(existing_map or {})
    reverse_map: Dict[str, str] = {v: k for k, v in token_map.items()}
    masked = text

    # 1. Mask Party Names first
    parties = list(party_names or [])
    if not parties:
        parties = extract_party_candidates(text)

    party_labels = ["A", "B", "C", "D", "E", "F"]
    for idx, party in enumerate(parties):
        if not party or len(party) < 4:
            continue
        if party in reverse_map:
            tok = reverse_map[party]
        else:
            label = party_labels[idx] if idx < len(party_labels) else str(idx + 1)
            tok = f"[PARTY_{label}]"
            while tok in token_map and token_map[tok] != party:
                tok = f"[PARTY_{idx + 1}_{len(token_map)}]"
            token_map[tok] = party
            reverse_map[party] = tok
        masked = re.sub(re.escape(party), tok, masked)

    # 2. Mask Regex PII
    counters: Dict[str, int] = {}
    for tok in token_map:
        m = re.match(r"^\[([A-Z_]+)_(\d+)\]$", tok)
        if m:
            counters[m.group(1)] = max(counters.get(m.group(1), 0), int(m.group(2)))

    for label, pattern in PII_PATTERNS:
        def _replace(match: re.Match, lbl: str = label) -> str:
            val = match.group(1) if match.lastindex else match.group(0)
            full_match = match.group(0)
            if val in reverse_map:
                tok = reverse_map[val]
            else:
                counters[lbl] = counters.get(lbl, 0) + 1
                tok = f"[{lbl}_{counters[lbl]}]"
                token_map[tok] = val
                reverse_map[val] = tok
            if match.lastindex:
                return full_match.replace(val, tok)
            return tok

        masked = pattern.sub(_replace, masked)

    return masked, token_map


def unmask_text(text: str, token_map: Dict[str, str] | None) -> str:
    """Restore masked PII tokens back to original values."""
    if not text or not token_map:
        return text
    restored = text
    # Replace longest tokens first
    for tok, orig in sorted(token_map.items(), key=lambda kv: len(kv[0]), reverse=True):
        restored = restored.replace(tok, orig)
    return restored
