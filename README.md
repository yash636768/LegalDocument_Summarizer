# LexGuard AI — Enterprise Legal Contract Analyzer

Production-grade **Agentic Hybrid-RAG + GraphRAG** legal contract analyzer featuring lossless structural AST parsing with normalized PDF bounding boxes, Qdrant dense + sparse BM25 RRF retrieval, NetworkX defined-term & cross-reference traversal, a 5-node LangGraph compliance & playbook audit workflow, semantic version diffing, reversible PII redaction, and an interactive **3-Pane Split Workspace**.

---

## Architecture

- **Backend (`/backend`)**: FastAPI, SQLAlchemy (async SQLite), PyMuPDF + python-docx (with Track Changes `<w:ins>`/`<w:del>`), Qdrant (Dense + Sparse BM25 RRF), NetworkX GraphRAG, RapidFuzz deterministic verbatim verifier, and LangGraph multi-agent workflow.
- **Frontend (`/frontend`)**: Next.js 15 (App Router), Tailwind CSS, `pdfjs-dist` canvas renderer with pulsing SVG bounding-box overlays, and a 3-pane legal workspace.
- **Zero-Friction First Run**: On startup, the backend automatically generates and seeds `Acme_Cloud_MSA_v1.pdf` (8-page SaaS MSA with deliberate legal traps), `Acme_Cloud_MSA_v2_Redlined.pdf`, and `default_playbook.json`.

---

## Setup & Run Instructions

### 1. Backend (Python 3.10+)

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
copy .env.example .env
# Edit .env and add your GEMINI_API_KEY (optional: works offline with deterministic fallback too)

uvicorn app.main:app --reload --port 8000
```

Backend API docs will be available at `http://127.0.0.1:8000/docs`.

### 2. Frontend (Node.js 20+)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.
