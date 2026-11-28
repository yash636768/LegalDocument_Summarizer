from __future__ import annotations

import sys
from pathlib import Path

from fastapi.testclient import TestClient

# Ensure backend root is on sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.main import app
from app.services.pii_scrubber import scrub_text, unmask_text


def test_pii_scrubber_reversible():
    sample = (
        "Acme Cloud Technologies Pvt. Ltd. (PAN: AAACA1234B, GSTIN: 29AAACA1234B1Z5, "
        "Aadhaar: 1234 5678 9012, Email: legal@acmecloud.in) agrees with Horizon Enterprise Solutions Pvt. Ltd."
    )
    masked, pii_map = scrub_text(sample)
    assert "AAACA1234B" not in masked
    assert "29AAACA1234B1Z5" not in masked
    assert "1234 5678 9012" not in masked
    assert "legal@acmecloud.in" not in masked
    assert "[PARTY_A]" in masked
    restored = unmask_text(masked, pii_map)
    assert restored == sample


def test_end_to_end_seeding_and_endpoints():
    with TestClient(app) as client:
        # 1. Health
        r = client.get("/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

        # 2. Contracts seeded
        r = client.get("/api/contracts")
        assert r.status_code == 200
        contracts = r.json()
        doc_ids = {c["doc_id"] for c in contracts}
        assert "sample_msa_v1" in doc_ids
        assert "sample_msa_v2" in doc_ids

        # 3. Contract AST & Glossary
        r = client.get("/api/contracts/sample_msa_v1")
        assert r.status_code == 200
        det = r.json()
        assert det["summary"]["page_count"] >= 6
        assert len(det["ast_tree"]) >= 5
        assert len(det["glossary"]) >= 3
        assert any(c["bboxes"] for c in det["flat_clauses"])

        # 4. PDF stream
        r = client.get("/api/contracts/sample_msa_v1/file")
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("application/pdf")

        # 5. Audit Report (12 pillars + verified quotes + silent traps + Indian statutory)
        r = client.get("/api/audit/sample_msa_v1")
        assert r.status_code == 200
        audit = r.json()
        assert 0 <= audit["health_score"] <= 100
        assert len(audit["findings"]) >= 8
        assert any(f["verified"] for f in audit["findings"])
        assert any("Sec 27" in t["title"] or "Section 27" in (t.get("statutory_reference") or "") for t in audit["silent_traps"])
        assert len(audit["obligations"]) >= 3

        # 6. Exports (.csv, .ics, .md)
        assert client.get("/api/audit/sample_msa_v1/export/csv").status_code == 200
        ics_res = client.get("/api/audit/sample_msa_v1/export/ics")
        assert ics_res.status_code == 200
        assert "BEGIN:VCALENDAR" in ics_res.text
        assert client.get("/api/audit/sample_msa_v1/export/brief").status_code == 200

        # 7. Grounded Q&A & What-If Simulator
        r_qa = client.post(
            "/api/chat/query",
            json={
                "doc_id": "sample_msa_v1",
                "query": "What is the liability cap?",
                "mode": "fact_lookup",
                "pii_unmask": True,
            },
        )
        assert r_qa.status_code == 200
        assert len(r_qa.json()["citations"]) >= 1

        r_absent = client.post(
            "/api/chat/query",
            json={
                "doc_id": "sample_msa_v1",
                "query": "What is the lunar rover parking fee?",
                "mode": "fact_lookup",
                "pii_unmask": True,
            },
        )
        assert r_absent.status_code == 200
        assert r_absent.json()["answer"] == "Not specified in the provided agreement."

        r_sim = client.post(
            "/api/chat/query",
            json={
                "doc_id": "sample_msa_v1",
                "query": "What happens if our API suffers an 18-hour outage during peak traffic?",
                "mode": "what_if",
                "pii_unmask": True,
            },
        )
        assert r_sim.status_code == 200
        assert len(r_sim.json()["citations"]) >= 1

        # 8. Semantic Version Diff
        r_diff = client.post(
            "/api/diff/compare",
            json={"doc_id_v1": "sample_msa_v1", "doc_id_v2": "sample_msa_v2"},
        )
        assert r_diff.status_code == 200
        diff_data = r_diff.json()
        assert diff_data["total_changes"] >= 3

        # 9. Portfolio Query
        r_port = client.post(
            "/api/contracts/portfolio/query",
            json={"query": "auto-renewal notice", "auto_renewal_only": True},
        )
        assert r_port.status_code == 200
        assert len(r_port.json()["matches"]) >= 1
