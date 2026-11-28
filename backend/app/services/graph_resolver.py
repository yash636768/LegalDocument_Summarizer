from __future__ import annotations

import re
from typing import Dict, List, Tuple
import networkx as nx

from app.config import settings
from app.models.schemas import ClauseNode, DefinedTerm


DEF_LINE_RE = re.compile(
    r'["\u201c]([A-Z][A-Za-z0-9\s\-/]{1,60})["\u201d]\s+(?:means|shall\s+mean|has\s+the\s+meaning|refers\s+to)\s+(.+)',
    re.IGNORECASE,
)


class ContractGraphResolver:
    def __init__(self) -> None:
        self._graphs: Dict[str, nx.DiGraph] = {}
        self._glossaries: Dict[str, Dict[str, DefinedTerm]] = {}

    def extract_glossary(self, clauses: List[ClauseNode]) -> List[DefinedTerm]:
        terms: Dict[str, DefinedTerm] = {}
        for c in clauses:
            # Prefer Definitions article or any clause with quoted "Term" means ...
            for line in (c.full_text or "").splitlines():
                m = DEF_LINE_RE.search(line.strip())
                if m:
                    term_name = m.group(1).strip()
                    definition = m.group(2).strip()
                    if term_name not in terms:
                        terms[term_name] = DefinedTerm(
                            term=term_name,
                            definition=definition,
                            node_id=c.node_id,
                            section_number=c.section_number,
                            page_number=c.page_number,
                            bboxes=c.bboxes,
                        )
        return list(terms.values())

    def build_graph(self, doc_id: str, clauses: List[ClauseNode], glossary: List[DefinedTerm] | None = None) -> nx.DiGraph:
        if glossary is None:
            glossary = self.extract_glossary(clauses)
        gloss_map = {g.term: g for g in glossary}
        self._glossaries[doc_id] = gloss_map

        G = nx.DiGraph()
        sec_to_node: Dict[str, ClauseNode] = {}
        for c in clauses:
            G.add_node(c.node_id, kind="clause", section_number=c.section_number, heading=c.heading)
            if c.section_number:
                sec_to_node[c.section_number.lower()] = c

        for g in glossary:
            term_node = f"term::{g.term}"
            G.add_node(term_node, kind="term", term=g.term)

        for c in clauses:
            # Link clause -> defined terms used
            for term_name in gloss_map:
                if term_name in c.full_text:
                    G.add_edge(c.node_id, f"term::{term_name}", rel="USES_TERM")

            # Link clause -> cross-referenced clauses
            for ref in c.cross_references:
                # Extract section number from e.g. "Section 10.1"
                m = re.search(r"(\d+(?:\.\d+)*(?:\([a-z0-9]+\))?)", ref, re.IGNORECASE)
                if m:
                    sec_key = m.group(1).lower()
                    target = sec_to_node.get(sec_key)
                    if target and target.node_id != c.node_id:
                        G.add_edge(c.node_id, target.node_id, rel="CROSS_REFERENCES")

        self._graphs[doc_id] = G
        return G

    def expand_context(
        self,
        doc_id: str,
        parent_clauses: List[ClauseNode],
        all_clauses: List[ClauseNode],
        glossary: List[DefinedTerm],
        max_tokens: int | None = None,
    ) -> Tuple[str, List[str]]:
        """
        1-hop GraphRAG expansion: injects exact definitions of capitalized terms
        and text of cross-referenced sections, guarded by a 2,500-token circuit breaker.
        """
        limit_tokens = max_tokens or settings.GRAPH_MAX_CONTEXT_TOKENS
        if doc_id not in self._graphs:
            self.build_graph(doc_id, all_clauses, glossary)

        G = self._graphs[doc_id]
        gloss_map = self._glossaries.get(doc_id, {g.term: g for g in glossary})
        clause_map = {c.node_id: c for c in all_clauses}

        sections_text: List[str] = []
        used_tokens = 0
        graph_notes: List[str] = []

        def _approx_tokens(txt: str) -> int:
            return max(1, int(len(txt.split()) * 1.3))

        # 1. Primary retrieved parent sections
        primary_ids = set()
        for c in parent_clauses:
            block = f"[Section {c.section_number} | {c.heading} | p.{c.page_number}]\n{c.full_text}"
            t = _approx_tokens(block)
            if used_tokens + t > limit_tokens:
                break
            sections_text.append(block)
            used_tokens += t
            primary_ids.add(c.node_id)

        # 2. Inject Definitions used in retrieved sections
        injected_terms = set()
        for c in parent_clauses:
            if not G.has_node(c.node_id):
                continue
            for nbr in G.successors(c.node_id):
                edge = G.get_edge_data(c.node_id, nbr) or {}
                if edge.get("rel") == "USES_TERM" and nbr.startswith("term::"):
                    tname = nbr.replace("term::", "", 1)
                    if tname in injected_terms or tname not in gloss_map:
                        continue
                    g = gloss_map[tname]
                    def_block = f"[Definition: \"{g.term}\" (Sec {g.section_number}, p.{g.page_number})]: {g.definition}"
                    t = _approx_tokens(def_block)
                    if used_tokens + t <= limit_tokens:
                        sections_text.append(def_block)
                        used_tokens += t
                        injected_terms.add(tname)
                        graph_notes.append(f"Def:{tname}")

        # 3. Inject 1-hop Cross-Referenced Sections
        for c in parent_clauses:
            if not G.has_node(c.node_id):
                continue
            for nbr in G.successors(c.node_id):
                edge = G.get_edge_data(c.node_id, nbr) or {}
                if edge.get("rel") == "CROSS_REFERENCES" and nbr not in primary_ids:
                    target = clause_map.get(nbr)
                    if not target:
                        continue
                    ref_block = (
                        f"[Cross-Referenced Section {target.section_number} | {target.heading} | p.{target.page_number}]\n"
                        f"{target.full_text}"
                    )
                    t = _approx_tokens(ref_block)
                    if used_tokens + t <= limit_tokens:
                        sections_text.append(ref_block)
                        used_tokens += t
                        primary_ids.add(nbr)
                        graph_notes.append(f"Ref:Sec {target.section_number}")

        return "\n\n---\n\n".join(sections_text), graph_notes


graph_resolver = ContractGraphResolver()
