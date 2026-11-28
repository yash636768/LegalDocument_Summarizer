from __future__ import annotations

import re
from typing import List, Optional, Tuple
from rapidfuzz import fuzz

from app.config import settings
from app.models.schemas import ClauseNode


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip().lower()


def verify_verbatim_quote(
    quote: str,
    clauses: List[ClauseNode],
    threshold: int | None = None,
) -> Tuple[bool, float, Optional[ClauseNode], List[List[float]]]:
    """
    Deterministic normalized substring + rapidfuzz verification (>= 92% threshold).
    Returns (verified, score, matched_clause, bboxes).
    """
    min_score = threshold or settings.FUZZY_VERIFY_THRESHOLD
    norm_quote = _normalize(quote)
    if not norm_quote or len(norm_quote) < 8:
        return False, 0.0, None, []

    best_score = 0.0
    best_clause: Optional[ClauseNode] = None

    for clause in clauses:
        norm_clause = _normalize(clause.full_text)
        if not norm_clause:
            continue

        # Exact normalized substring match -> 100%
        if norm_quote in norm_clause:
            return True, 100.0, clause, clause.bboxes

        # Partial fuzzy match
        score = float(fuzz.partial_ratio(norm_quote, norm_clause))
        if score > best_score:
            best_score = score
            best_clause = clause

    if best_clause is not None and best_score >= min_score:
        return True, round(best_score, 2), best_clause, best_clause.bboxes

    return False, round(best_score, 2), best_clause, []
