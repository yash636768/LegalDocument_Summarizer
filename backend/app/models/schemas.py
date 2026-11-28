from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


RiskLevel = Literal["Low", "Medium", "High", "Critical"]
DiffVerdict = Literal["Favors Counterparty", "Favors Us", "Neutral"]


class ClauseNode(BaseModel):
    node_id: str
    parent_id: Optional[str] = None
    article_title: str = ""
    section_number: str = ""
    heading: str = ""
    full_text: str = ""
    page_number: int = 1
    bboxes: List[List[float]] = Field(default_factory=list)
    defined_terms_used: List[str] = Field(default_factory=list)
    cross_references: List[str] = Field(default_factory=list)
    is_table: bool = False
    risk_level: Optional[RiskLevel] = None
    children: List["ClauseNode"] = Field(default_factory=list)


ClauseNode.model_rebuild()


class DefinedTerm(BaseModel):
    term: str
    definition: str
    node_id: str
    section_number: str
    page_number: int
    bboxes: List[List[float]] = Field(default_factory=list)


class ContractMetadata(BaseModel):
    contract_type: str = "Master Services Agreement"
    parties: List[str] = Field(default_factory=list)
    effective_date: Optional[str] = None
    expiry_date: Optional[str] = None
    lock_in_period: Optional[str] = None
    notice_period_days: Optional[int] = None
    auto_renewal: bool = False
    total_contract_value: Optional[str] = None
    governing_law: Optional[str] = None
    arbitration_seat: Optional[str] = None


class ClauseAuditFinding(BaseModel):
    finding_id: str
    pillar: str
    risk_level: RiskLevel
    deviation_summary: str
    redline_suggestion: str
    weasel_words: List[str] = Field(default_factory=list)
    exact_verbatim_quote: str
    node_id: Optional[str] = None
    section_number: str = ""
    page_number: int = 1
    bboxes: List[List[float]] = Field(default_factory=list)
    verified: bool = False
    verification_score: float = 0.0


class SilentTrapAlert(BaseModel):
    trap_id: str
    title: str
    category: Literal["Missing Clause", "Indian Statutory", "Ambiguity"]
    severity: RiskLevel
    description: str
    statutory_reference: Optional[str] = None
    recommended_clause: str
    node_id: Optional[str] = None
    section_number: Optional[str] = None
    page_number: Optional[int] = None
    bboxes: List[List[float]] = Field(default_factory=list)


class ObligationItem(BaseModel):
    obligation_id: str
    owner: str
    deliverable: str
    frequency: str
    trigger_event: str
    deadline_days: Optional[int] = None
    due_date: Optional[str] = None
    breach_consequence: str
    section_number: str = ""
    page_number: int = 1
    node_id: Optional[str] = None
    bboxes: List[List[float]] = Field(default_factory=list)


class FinancialExposure(BaseModel):
    liability_cap_summary: str
    uncapped_carveouts: List[str] = Field(default_factory=list)
    renewal_notice_cutoff_date: Optional[str] = None
    estimated_max_exposure: str = "Uncapped / High"


class AuditReportResponse(BaseModel):
    doc_id: str
    health_score: int = Field(ge=0, le=100)
    executive_summary: str
    top_deal_breakers: List[str] = Field(default_factory=list)
    metadata: ContractMetadata
    financial_exposure: FinancialExposure
    findings: List[ClauseAuditFinding] = Field(default_factory=list)
    silent_traps: List[SilentTrapAlert] = Field(default_factory=list)
    obligations: List[ObligationItem] = Field(default_factory=list)
    created_at: Optional[datetime] = None


class ContractSummary(BaseModel):
    doc_id: str
    filename: str
    title: str
    contract_type: str
    page_count: int
    pii_masked: bool
    health_score: Optional[int] = None
    parties: List[str] = Field(default_factory=list)
    effective_date: Optional[str] = None
    expiry_date: Optional[str] = None
    auto_renewal: bool = False
    notice_period_days: Optional[int] = None
    governing_law: Optional[str] = None
    created_at: datetime


class ContractDetailResponse(BaseModel):
    summary: ContractSummary
    ast_tree: List[ClauseNode]
    flat_clauses: List[ClauseNode]
    glossary: List[DefinedTerm]
    metadata: Optional[ContractMetadata] = None
    pii_token_count: int = 0


class PlaybookRule(BaseModel):
    rule_id: str
    pillar: str
    standard_position: str
    fallback_position: str
    red_flag_triggers: List[str] = Field(default_factory=list)
    severity_on_breach: RiskLevel = "High"


class PlaybookSchema(BaseModel):
    playbook_id: str = "default"
    name: str
    description: str = ""
    rules: List[PlaybookRule]


class CitationPill(BaseModel):
    label: str
    node_id: Optional[str] = None
    section_number: str
    page_number: int
    exact_quote: str
    bboxes: List[List[float]] = Field(default_factory=list)
    verified: bool = False


class ChatQueryRequest(BaseModel):
    doc_id: str
    query: str
    mode: Literal["fact_lookup", "what_if"] = "fact_lookup"
    pii_unmask: bool = True


class ChatQueryResponse(BaseModel):
    answer: str
    mode: str
    citations: List[CitationPill] = Field(default_factory=list)
    graph_context_used: List[str] = Field(default_factory=list)


class DiffCompareRequest(BaseModel):
    doc_id_v1: str
    doc_id_v2: str


class ClauseDiffItem(BaseModel):
    section_number: str
    heading: str
    change_type: Literal["modified", "added", "removed", "unchanged"]
    v1_text: str
    v2_text: str
    verdict: DiffVerdict
    risk_shift_explanation: str
    page_v1: Optional[int] = None
    page_v2: Optional[int] = None
    bboxes_v1: List[List[float]] = Field(default_factory=list)
    bboxes_v2: List[List[float]] = Field(default_factory=list)


class DiffCompareResponse(BaseModel):
    doc_id_v1: str
    doc_id_v2: str
    summary: str
    total_changes: int
    favors_counterparty_count: int
    favors_us_count: int
    items: List[ClauseDiffItem]


class PortfolioQueryRequest(BaseModel):
    query: str
    expiring_within_days: Optional[int] = None
    auto_renewal_only: bool = False
    contract_type: Optional[str] = None


class PortfolioMatch(BaseModel):
    doc_id: str
    filename: str
    contract_type: str
    parties: List[str]
    expiry_date: Optional[str]
    auto_renewal: bool
    notice_period_days: Optional[int]
    health_score: Optional[int]
    matching_excerpt: str
    page_number: int = 1


class PortfolioQueryResponse(BaseModel):
    query: str
    summary: str
    matches: List[PortfolioMatch]
