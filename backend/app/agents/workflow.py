from __future__ import annotations

from langgraph.graph import END, START, StateGraph

from app.agents.nodes import (
    classifier_and_metadata_node,
    obligation_and_exposure_node,
    parallel_clause_auditor_node,
    silent_trap_and_statutory_node,
    verbatim_verifier_node,
)
from app.agents.state import AgentAuditState


def _should_continue(state: AgentAuditState) -> str:
    # Circuit breaker: prevent infinite verification loops
    if state.get("iteration_count", 0) >= state.get("max_iterations", 1):
        return END
    return END


def build_audit_workflow():
    graph = StateGraph(AgentAuditState)

    graph.add_node("classifier", classifier_and_metadata_node)
    graph.add_node("clause_auditor", parallel_clause_auditor_node)
    graph.add_node("silent_trap_checker", silent_trap_and_statutory_node)
    graph.add_node("obligation_extractor", obligation_and_exposure_node)
    graph.add_node("verbatim_verifier", verbatim_verifier_node)

    graph.add_edge(START, "classifier")
    # Fan-out from classifier to parallel analysis nodes
    graph.add_edge("classifier", "clause_auditor")
    graph.add_edge("classifier", "silent_trap_checker")
    graph.add_edge("classifier", "obligation_extractor")

    # Fan-in to deterministic verbatim verifier
    graph.add_edge("clause_auditor", "verbatim_verifier")
    graph.add_edge("silent_trap_checker", "verbatim_verifier")
    graph.add_edge("obligation_extractor", "verbatim_verifier")

    graph.add_conditional_edges("verbatim_verifier", _should_continue)

    return graph.compile()


audit_workflow = build_audit_workflow()
