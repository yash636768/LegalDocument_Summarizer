from __future__ import annotations

import hashlib
import math
import re
import uuid
from collections import Counter
from typing import Dict, List, Optional, Tuple

from qdrant_client import QdrantClient, models

from app.config import settings
from app.models.schemas import ClauseNode


DENSE_DIM = 768
TOKEN_RE = re.compile(r"[a-zA-Z0-9]+")


def _tokenize(text: str) -> List[str]:
    return [t.lower() for t in TOKEN_RE.findall(text or "") if len(t) > 1]


def _sparse_vector(text: str) -> models.SparseVector:
    tokens = _tokenize(text)
    if not tokens:
        return models.SparseVector(indices=[0], values=[0.0])
    counts = Counter(tokens)
    total = float(len(tokens))
    idx_val: Dict[int, float] = {}
    for tok, cnt in counts.items():
        # Deterministic 31-bit positive integer index
        h = int(hashlib.md5(tok.encode("utf-8")).hexdigest()[:8], 16) & 0x7FFFFFFF
        tf = 1.0 + math.log1p(cnt / total * 10.0)
        idx_val[h] = idx_val.get(h, 0.0) + tf
    indices = sorted(idx_val.keys())
    values = [idx_val[i] for i in indices]
    return models.SparseVector(indices=indices, values=values)


def _deterministic_dense_vector(text: str) -> List[float]:
    """
    Deterministic 768-dim L2-normalized semantic-hash projection fallback
    used when GEMINI_API_KEY is not configured.
    """
    vec = [0.0] * DENSE_DIM
    tokens = _tokenize(text)
    if not tokens:
        vec[0] = 1.0
        return vec
    # Unigrams + bigrams
    grams = tokens + [f"{tokens[i]}_{tokens[i+1]}" for i in range(len(tokens) - 1)]
    for g in grams:
        digest = hashlib.sha256(g.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "little") % DENSE_DIM
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 6) for v in vec]


def embed_texts(texts: List[str]) -> List[List[float]]:
    if not texts:
        return []
    if settings.has_gemini_key:
        try:
            from google import genai

            client = genai.Client(api_key=settings.GEMINI_API_KEY)
            resp = client.models.embed_content(
                model=settings.GEMINI_EMBEDDING_MODEL,
                contents=texts,
            )
            if resp and resp.embeddings:
                return [list(e.values) for e in resp.embeddings]
        except Exception:
            pass
    return [_deterministic_dense_vector(t) for t in texts]


def _chunk_clause(clause: ClauseNode, max_words: int = 220, overlap: int = 35) -> List[str]:
    words = (clause.full_text or "").split()
    prefix = f"[{clause.article_title or 'Agreement'} > {clause.section_number} {clause.heading}] ".strip()
    if len(words) <= max_words:
        return [f"{prefix}{clause.full_text}"]
    chunks: List[str] = []
    step = max(50, max_words - overlap)
    for start in range(0, len(words), step):
        part = " ".join(words[start : start + max_words])
        chunks.append(f"{prefix}{part}")
        if start + max_words >= len(words):
            break
    return chunks


class HybridRAGEngine:
    def __init__(self) -> None:
        self._client: Optional[QdrantClient] = None
        self._initialized = False

    @property
    def client(self) -> QdrantClient:
        if self._client is None:
            if settings.QDRANT_URL:
                self._client = QdrantClient(url=settings.QDRANT_URL)
            else:
                try:
                    self._client = QdrantClient(path=settings.QDRANT_PATH)
                except Exception:
                    self._client = QdrantClient(":memory:")
        return self._client

    def ensure_collection(self) -> None:
        if self._initialized:
            return
        col = settings.QDRANT_COLLECTION
        try:
            exists = self.client.collection_exists(col)
        except Exception:
            exists = False
        if not exists:
            self.client.create_collection(
                collection_name=col,
                vectors_config={
                    "dense": models.VectorParams(size=DENSE_DIM, distance=models.Distance.COSINE)
                },
                sparse_vectors_config={
                    "bm25": models.SparseVectorParams(modifier=models.Modifier.IDF)
                },
            )
        self._initialized = True

    def index_document(self, doc_id: str, clauses: List[ClauseNode]) -> int:
        self.ensure_collection()
        self.delete_document(doc_id)

        chunk_records: List[Tuple[str, ClauseNode, str]] = []
        for c in clauses:
            if not (c.full_text or "").strip():
                continue
            parent_ref = c.parent_id or c.node_id
            for chunk_text in _chunk_clause(c):
                chunk_records.append((chunk_text, c, parent_ref))

        if not chunk_records:
            return 0

        # Batch embeddings
        texts = [r[0] for r in chunk_records]
        dense_vecs: List[List[float]] = []
        batch_size = 32
        for i in range(0, len(texts), batch_size):
            dense_vecs.extend(embed_texts(texts[i : i + batch_size]))

        points: List[models.PointStruct] = []
        for idx, (chunk_text, clause, parent_ref) in enumerate(chunk_records):
            pid = str(uuid.uuid5(uuid.NAMESPACE_DNS, f"{doc_id}:{clause.node_id}:{idx}"))
            points.append(
                models.PointStruct(
                    id=pid,
                    vector={
                        "dense": dense_vecs[idx],
                        "bm25": _sparse_vector(chunk_text),
                    },
                    payload={
                        "doc_id": doc_id,
                        "node_id": clause.node_id,
                        "parent_id": parent_ref,
                        "section_number": clause.section_number,
                        "heading": clause.heading,
                        "page_number": clause.page_number,
                        "chunk_text": chunk_text,
                    },
                )
            )

        self.client.upsert(collection_name=settings.QDRANT_COLLECTION, points=points)
        return len(points)

    def delete_document(self, doc_id: str) -> None:
        self.ensure_collection()
        try:
            self.client.delete(
                collection_name=settings.QDRANT_COLLECTION,
                points_selector=models.FilterSelector(
                    filter=models.Filter(
                        must=[
                            models.FieldCondition(
                                key="doc_id",
                                match=models.MatchValue(value=doc_id),
                            )
                        ]
                    )
                ),
            )
        except Exception:
            pass

    def _rerank_score(self, query: str, chunk_text: str, rrf_rank: int) -> float:
        q_tokens = set(_tokenize(query))
        c_tokens = set(_tokenize(chunk_text))
        if not q_tokens:
            return 1.0 / (rrf_rank + 1)
        overlap = len(q_tokens & c_tokens) / float(len(q_tokens))
        exact_phrase = 0.25 if query.lower() in chunk_text.lower() else 0.0
        return overlap * 0.65 + exact_phrase + (1.0 / (rrf_rank + 2)) * 0.35

    def search_parent_clauses(
        self,
        doc_id: Optional[str],
        query: str,
        clause_lookup: Dict[str, ClauseNode],
        top_k: int = 6,
    ) -> List[ClauseNode]:
        """
        Hybrid Dense + Sparse BM25 RRF search in Qdrant, reranked and mapped back
        to unique Parent Sections so sub-clauses retain full context.
        """
        self.ensure_collection()
        q_dense = embed_texts([query])[0]
        q_sparse = _sparse_vector(query)

        q_filter = None
        if doc_id:
            q_filter = models.Filter(
                must=[models.FieldCondition(key="doc_id", match=models.MatchValue(value=doc_id))]
            )

        try:
            res = self.client.query_points(
                collection_name=settings.QDRANT_COLLECTION,
                prefetch=[
                    models.Prefetch(query=q_dense, using="dense", limit=18, filter=q_filter),
                    models.Prefetch(query=q_sparse, using="bm25", limit=18, filter=q_filter),
                ],
                query=models.FusionQuery(fusion=models.Fusion.RRF),
                limit=15,
                with_payload=True,
            )
            hits = res.points or []
        except Exception:
            hits = []

        # Rerank child hits
        scored_hits = []
        for idx, pt in enumerate(hits):
            payload = pt.payload or {}
            chunk_text = payload.get("chunk_text", "")
            score = self._rerank_score(query, chunk_text, idx)
            scored_hits.append((score, payload))
        scored_hits.sort(key=lambda x: x[0], reverse=True)

        # Map child hits back to unique Parent Sections
        selected_parents: List[ClauseNode] = []
        seen_ids = set()
        for _, payload in scored_hits:
            parent_id = payload.get("parent_id") or payload.get("node_id")
            node_id = payload.get("node_id")
            doc_prefix = payload.get("doc_id")
            # Support both doc-scoped lookup and global lookup
            candidate = (
                clause_lookup.get(parent_id)
                or clause_lookup.get(f"{doc_prefix}:{parent_id}")
                or clause_lookup.get(node_id)
                or clause_lookup.get(f"{doc_prefix}:{node_id}")
            )
            if candidate and candidate.node_id not in seen_ids:
                seen_ids.add(candidate.node_id)
                selected_parents.append(candidate)
                if len(selected_parents) >= top_k:
                    break

        # Fallback lexical scan if Qdrant returned nothing
        if not selected_parents and clause_lookup:
            q_toks = set(_tokenize(query))
            ranked = []
            for c in clause_lookup.values():
                c_toks = set(_tokenize(c.full_text))
                overlap = len(q_toks & c_toks)
                if overlap > 0:
                    ranked.append((overlap, c))
            ranked.sort(key=lambda x: x[0], reverse=True)
            for _, c in ranked[:top_k]:
                if c.node_id not in seen_ids:
                    seen_ids.add(c.node_id)
                    selected_parents.append(c)

        return selected_parents


rag_engine = HybridRAGEngine()
