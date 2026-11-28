from __future__ import annotations

from typing import Any, Dict, List, TypedDict

from app.models.schemas import (
    ClauseAuditFinding,
    ClauseNode,
    ContractMetadata,
    DefinedTerm,
    FinancialExposure,
    ObligationItem,
    PlaybookRule,
    SilentTrapAlert,
)


class AgentAuditState(TypedDict, total=False):
    doc_id: str
    clauses: List[ClauseNode]
    glossary: List[DefinedTerm]
    playbook_rules: List[PlaybookRule]
    pii_map: Dict[str, str]
    iteration_count: int
    max_iterations: int

    metadata: ContractMetadata
    findings: List[ClauseAuditFinding]
    silent_traps: List[SilentTrapAlert]
    obligations: List[ObligationItem]
    financial_exposure: FinancialExposure
    health_score: int
    executive_summary: str
    top_deal_breakers: List[str]
    errors: List[str]
