export type RiskLevel = "Low" | "Medium" | "High" | "Critical";
export type DiffVerdict = "Favors Counterparty" | "Favors Us" | "Neutral";

export interface ClauseNode {
  node_id: string;
  parent_id?: string | null;
  article_title: string;
  section_number: string;
  heading: string;
  full_text: string;
  page_number: number;
  bboxes: number[][];
  defined_terms_used: string[];
  cross_references: string[];
  is_table: boolean;
  risk_level?: RiskLevel | null;
  children: ClauseNode[];
}

export interface DefinedTerm {
  term: string;
  definition: string;
  node_id: string;
  section_number: string;
  page_number: number;
  bboxes: number[][];
}

export interface ContractMetadata {
  contract_type: string;
  parties: string[];
  effective_date?: string | null;
  expiry_date?: string | null;
  lock_in_period?: string | null;
  notice_period_days?: number | null;
  auto_renewal: boolean;
  total_contract_value?: string | null;
  governing_law?: string | null;
  arbitration_seat?: string | null;
}

export interface ClauseAuditFinding {
  finding_id: string;
  pillar: string;
  risk_level: RiskLevel;
  deviation_summary: string;
  redline_suggestion: string;
  weasel_words: string[];
  exact_verbatim_quote: string;
  node_id?: string | null;
  section_number: string;
  page_number: number;
  bboxes: number[][];
  verified: boolean;
  verification_score: number;
}

export interface SilentTrapAlert {
  trap_id: string;
  title: string;
  category: "Missing Clause" | "Indian Statutory" | "Ambiguity";
  severity: RiskLevel;
  description: string;
  statutory_reference?: string | null;
  recommended_clause: string;
  node_id?: string | null;
  section_number?: string | null;
  page_number?: number | null;
  bboxes: number[][];
}

export interface ObligationItem {
  obligation_id: string;
  owner: string;
  deliverable: string;
  frequency: string;
  trigger_event: string;
  deadline_days?: number | null;
  due_date?: string | null;
  breach_consequence: string;
  section_number: string;
  page_number: number;
  node_id?: string | null;
  bboxes: number[][];
}

export interface FinancialExposure {
  liability_cap_summary: string;
  uncapped_carveouts: string[];
  renewal_notice_cutoff_date?: string | null;
  estimated_max_exposure: string;
}

export interface AuditReportResponse {
  doc_id: string;
  health_score: number;
  executive_summary: string;
  top_deal_breakers: string[];
  metadata: ContractMetadata;
  financial_exposure: FinancialExposure;
  findings: ClauseAuditFinding[];
  silent_traps: SilentTrapAlert[];
  obligations: ObligationItem[];
  created_at?: string;
}

export interface ContractSummary {
  doc_id: string;
  filename: string;
  title: string;
  contract_type: string;
  page_count: number;
  pii_masked: boolean;
  health_score?: number | null;
  parties: string[];
  effective_date?: string | null;
  expiry_date?: string | null;
  auto_renewal: boolean;
  notice_period_days?: number | null;
  governing_law?: string | null;
  created_at: string;
}

export interface ContractDetailResponse {
  summary: ContractSummary;
  ast_tree: ClauseNode[];
  flat_clauses: ClauseNode[];
  glossary: DefinedTerm[];
  metadata?: ContractMetadata | null;
  pii_token_count: number;
}

export interface PlaybookRule {
  rule_id: string;
  pillar: string;
  standard_position: string;
  fallback_position: string;
  red_flag_triggers: string[];
  severity_on_breach: RiskLevel;
}

export interface PlaybookSchema {
  playbook_id: string;
  name: string;
  description: string;
  rules: PlaybookRule[];
}

export interface CitationPill {
  label: string;
  node_id?: string | null;
  section_number: string;
  page_number: number;
  exact_quote: string;
  bboxes: number[][];
  verified: boolean;
}

export interface ChatQueryResponse {
  answer: string;
  mode: string;
  citations: CitationPill[];
  graph_context_used: string[];
}

export interface ClauseDiffItem {
  section_number: string;
  heading: string;
  change_type: "modified" | "added" | "removed" | "unchanged";
  v1_text: string;
  v2_text: string;
  verdict: DiffVerdict;
  risk_shift_explanation: string;
  page_v1?: number | null;
  page_v2?: number | null;
  bboxes_v1: number[][];
  bboxes_v2: number[][];
}

export interface DiffCompareResponse {
  doc_id_v1: string;
  doc_id_v2: string;
  summary: string;
  total_changes: number;
  favors_counterparty_count: number;
  favors_us_count: number;
  items: ClauseDiffItem[];
}

export interface PortfolioMatch {
  doc_id: string;
  filename: string;
  contract_type: string;
  parties: string[];
  expiry_date?: string | null;
  auto_renewal: boolean;
  notice_period_days?: number | null;
  health_score?: number | null;
  matching_excerpt: string;
  page_number: number;
}

export interface PortfolioQueryResponse {
  query: string;
  summary: string;
  matches: PortfolioMatch[];
}

export interface HighlightTarget {
  page_number: number;
  bboxes: number[][];
  label?: string;
  risk_level?: RiskLevel;
  pulseKey: number;
}
