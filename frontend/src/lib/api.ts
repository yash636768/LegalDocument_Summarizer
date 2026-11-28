import type {
  AuditReportResponse,
  ChatQueryResponse,
  CitationPill,
  ContractDetailResponse,
  ContractSummary,
  DiffCompareResponse,
  PlaybookSchema,
  PortfolioQueryResponse,
} from "@/types/contract";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getFileUrl: (docId: string) => `${API_BASE}/api/contracts/${docId}/file`,
  getExportCsvUrl: (docId: string) => `${API_BASE}/api/audit/${docId}/export/csv`,
  getExportIcsUrl: (docId: string) => `${API_BASE}/api/audit/${docId}/export/ics`,
  getExportBriefUrl: (docId: string) => `${API_BASE}/api/audit/${docId}/export/brief`,

  listContracts: () => apiFetch<ContractSummary[]>("/api/contracts"),

  getContractDetail: (docId: string) =>
    apiFetch<ContractDetailResponse>(`/api/contracts/${docId}`),

  uploadContract: async (file: File, piiMasking: boolean): Promise<ContractSummary> => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("pii_masking", String(piiMasking));
    return apiFetch<ContractSummary>("/api/contracts/upload", {
      method: "POST",
      body: fd,
    });
  },

  loadSampleContract: () =>
    apiFetch<ContractSummary>("/api/contracts/load-sample", { method: "POST" }),

  deleteContract: (docId: string) =>
    apiFetch<{ status: string }>(`/api/contracts/${docId}`, { method: "DELETE" }),

  getAuditReport: (docId: string) =>
    apiFetch<AuditReportResponse>(`/api/audit/${docId}`),

  runAudit: (docId: string) =>
    apiFetch<AuditReportResponse>(`/api/audit/${docId}/run`, { method: "POST" }),

  getActivePlaybook: () => apiFetch<PlaybookSchema>("/api/audit/playbook/active"),

  updateActivePlaybook: (playbook: PlaybookSchema) =>
    apiFetch<PlaybookSchema>("/api/audit/playbook/active", {
      method: "PUT",
      body: JSON.stringify(playbook),
    }),

  compareVersions: (docIdV1: string, docIdV2: string) =>
    apiFetch<DiffCompareResponse>("/api/diff/compare", {
      method: "POST",
      body: JSON.stringify({ doc_id_v1: docIdV1, doc_id_v2: docIdV2 }),
    }),

  queryPortfolio: (payload: {
    query: string;
    expiring_within_days?: number | null;
    auto_renewal_only?: boolean;
    contract_type?: string | null;
  }) =>
    apiFetch<PortfolioQueryResponse>("/api/contracts/portfolio/query", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  chatQuery: (payload: {
    doc_id: string;
    query: string;
    mode: "fact_lookup" | "what_if";
    pii_unmask: boolean;
  }) =>
    apiFetch<ChatQueryResponse>("/api/chat/query", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  streamChat: async (
    payload: {
      doc_id: string;
      query: string;
      mode: "fact_lookup" | "what_if";
      pii_unmask: boolean;
    },
    onToken: (token: string) => void,
    onDone: (citations: CitationPill[], graphContext: string[]) => void
  ) => {
    const res = await fetch(`${API_BASE}/api/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.body) {
      throw new Error("Stream request failed");
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n\n");
      buffer = lines.pop() || "";
      for (const block of lines) {
        const line = block.trim();
        if (!line.startsWith("data: ")) continue;
        const jsonStr = line.slice(6);
        try {
          const evt = JSON.parse(jsonStr);
          if (evt.type === "token") {
            onToken(evt.content || "");
          } else if (evt.type === "done") {
            onDone(evt.citations || [], evt.graph_context_used || []);
          }
        } catch {
          // ignore malformed chunk
        }
      }
    }
  },
};
