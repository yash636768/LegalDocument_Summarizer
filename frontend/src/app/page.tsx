"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import TopBar from "@/components/TopBar";
import SummarizerHome from "@/components/SummarizerHome";
import LeftPaneNavigator from "@/components/LeftPaneNavigator";
import CenterPdfViewer from "@/components/CenterPdfViewer";
import RightPaneCopilot from "@/components/RightPaneCopilot";
import UploadModal from "@/components/UploadModal";
import PlaybookModal from "@/components/PlaybookModal";
import { api } from "@/lib/api";
import type {
  AuditReportResponse,
  ContractDetailResponse,
  ContractSummary,
  HighlightTarget,
} from "@/types/contract";

export default function LexGuardWorkspace() {
  const [contracts, setContracts] = useState<ContractSummary[]>([]);
  const [loadingContracts, setLoadingContracts] = useState(true);
  const [activeDocId, setActiveDocId] = useState<string>("");
  const [detail, setDetail] = useState<ContractDetailResponse | null>(null);
  const [audit, setAudit] = useState<AuditReportResponse | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const [homeMode, setHomeMode] = useState(true);
  const [summaryDepth, setSummaryDepth] = useState<"concise" | "detailed" | "bulleted">("concise");
  const [highlight, setHighlight] = useState<HighlightTarget | null>(null);
  const [diffMode, setDiffMode] = useState(false);
  const [portfolioMode, setPortfolioMode] = useState(false);
  const [privacyUnmask, setPrivacyUnmask] = useState(true);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [playbookOpen, setPlaybookOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [leftPct, setLeftPct] = useState(22);
  const [centerPct, setCenterPct] = useState(43);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<"left" | "right" | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("lexguard-theme");
      if (saved === "dark") setDarkMode(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add("dark");
    else root.classList.remove("dark");
    try {
      localStorage.setItem("lexguard-theme", darkMode ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2400);
  }, []);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const xPct = ((e.clientX - rect.left) / rect.width) * 100;

      if (draggingRef.current === "left") {
        const clampedLeft = Math.max(15, Math.min(34, xPct));
        const delta = clampedLeft - leftPct;
        if (centerPct - delta >= 28) {
          setLeftPct(clampedLeft);
          setCenterPct((c) => Math.max(28, c - delta));
        }
      } else if (draggingRef.current === "right") {
        const nextCenter = xPct - leftPct;
        const rightPct = 100 - leftPct - nextCenter;
        if (nextCenter >= 28 && rightPct >= 24) {
          setCenterPct(nextCenter);
        }
      }
    };
    const onMouseUp = () => {
      draggingRef.current = null;
      document.body.style.cursor = "";
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [leftPct, centerPct]);

  const refreshContracts = useCallback(
    async (preferredId?: string) => {
      try {
        const list = await api.listContracts();
        setContracts(list);
        if (preferredId) {
          setActiveDocId(preferredId);
        } else if (list.length > 0 && !activeDocId) {
          const sample = list.find((c) => c.doc_id === "sample_msa_v1") || list[0];
          setActiveDocId(sample.doc_id);
        }
      } finally {
        setLoadingContracts(false);
      }
    },
    [activeDocId]
  );

  useEffect(() => {
    refreshContracts().catch(() => {});
  }, [refreshContracts]);

  const loadDocumentData = useCallback(async (docId: string) => {
    if (!docId) return;
    setLoadingAudit(true);
    setHighlight(null);
    try {
      const [det, aud] = await Promise.all([
        api.getContractDetail(docId),
        api.getAuditReport(docId),
      ]);
      setDetail(det);
      setAudit(aud);
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  useEffect(() => {
    if (activeDocId) {
      loadDocumentData(activeDocId);
    }
  }, [activeDocId, loadDocumentData]);

  const handlePlaybookSaved = async () => {
    if (!activeDocId) return;
    setLoadingAudit(true);
    try {
      const freshAudit = await api.runAudit(activeDocId);
      setAudit(freshAudit);
      await refreshContracts(activeDocId);
      notify("Playbook updated & contract re-audited");
    } finally {
      setLoadingAudit(false);
    }
  };

  const rightPct = Math.max(24, 100 - leftPct - centerPct);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#F6F5F1] dark:bg-[#0B0F17]">
      <TopBar
        contracts={contracts}
        activeDocId={activeDocId}
        onSelectDoc={(id) => {
          setHomeMode(false);
          setPortfolioMode(false);
          setDiffMode(false);
          setActiveDocId(id);
        }}
        onOpenUpload={() => setUploadOpen(true)}
        onOpenPlaybook={() => setPlaybookOpen(true)}
        homeMode={homeMode}
        onToggleHome={() => setHomeMode((h) => !h)}
        diffMode={diffMode}
        onToggleDiff={() => {
          setHomeMode(false);
          setPortfolioMode(false);
          setDiffMode((d) => !d);
        }}
        portfolioMode={portfolioMode}
        onTogglePortfolio={() => {
          setHomeMode(false);
          setDiffMode(false);
          setPortfolioMode((p) => !p);
        }}
        privacyUnmask={privacyUnmask}
        onTogglePrivacyUnmask={() => {
          setPrivacyUnmask((u) => !u);
          notify(!privacyUnmask ? "PII Auto-Unmasking enabled" : "PII Redacted mode active");
        }}
        activePiiMasked={Boolean(detail?.summary.pii_masked)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />

      {homeMode ? (
        <SummarizerHome
          contracts={contracts}
          loadingContracts={loadingContracts}
          onOpenContract={(id) => {
            setActiveDocId(id);
            setDiffMode(false);
            setPortfolioMode(false);
            setHomeMode(false);
          }}
          onUploaded={(doc) => {
            refreshContracts(doc.doc_id);
            setHomeMode(false);
          }}
          onDeleted={(deletedId) => {
            setContracts((prev) => prev.filter((c) => c.doc_id !== deletedId));
            if (activeDocId === deletedId) setActiveDocId("");
          }}
          onOpenDiff={() => {
            setHomeMode(false);
            setPortfolioMode(false);
            setDiffMode(true);
          }}
          onOpenPlaybook={() => setPlaybookOpen(true)}
          summaryDepth={summaryDepth}
          onChangeDepth={setSummaryDepth}
          onNotify={notify}
        />
      ) : (
        <main ref={containerRef} className="flex flex-1 min-h-0 overflow-hidden relative animate-fade-in">
          <LeftPaneNavigator
            widthPct={leftPct}
            astTree={detail?.ast_tree || []}
            findings={audit?.findings || []}
            silentTraps={audit?.silent_traps || []}
            glossary={detail?.glossary || []}
            onJumpToClause={(target) => {
              setDiffMode(false);
              setPortfolioMode(false);
              setHighlight(target);
            }}
          />

          <div
            onMouseDown={() => {
              draggingRef.current = "left";
              document.body.style.cursor = "col-resize";
            }}
            className="w-1 bg-transparent hover:bg-amber-400/70 cursor-col-resize transition-colors shrink-0 z-20 -ml-0.5"
            title="Drag to resize pane"
          />

          <CenterPdfViewer
            widthPct={centerPct}
            docId={activeDocId}
            pageCount={detail?.summary.page_count || 1}
            highlight={highlight}
            onClearHighlight={() => setHighlight(null)}
            diffMode={diffMode}
            contracts={contracts}
            portfolioMode={portfolioMode}
            onSelectDoc={(id) => {
              setPortfolioMode(false);
              setActiveDocId(id);
            }}
          />

          <div
            onMouseDown={() => {
              draggingRef.current = "right";
              document.body.style.cursor = "col-resize";
            }}
            className="w-1 bg-transparent hover:bg-amber-400/70 cursor-col-resize transition-colors shrink-0 z-20 -ml-0.5"
            title="Drag to resize pane"
          />

          <RightPaneCopilot
            widthPct={rightPct}
            docId={activeDocId}
            audit={audit}
            loading={loadingAudit}
            privacyUnmask={privacyUnmask}
            summaryDepth={summaryDepth}
            onChangeDepth={setSummaryDepth}
            onJumpToClause={(target) => {
              setDiffMode(false);
              setPortfolioMode(false);
              setHighlight(target);
            }}
            onNotify={notify}
          />
        </main>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 animate-toast flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#18181B] dark:bg-slate-800 text-[#FAF9F6] text-xs font-medium shadow-lg border border-stone-700">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={(doc) => {
          refreshContracts(doc.doc_id);
          setHomeMode(false);
          notify(`Ingested & audited ${doc.filename}`);
        }}
      />

      <PlaybookModal
        open={playbookOpen}
        onClose={() => setPlaybookOpen(false)}
        onSaved={handlePlaybookSaved}
      />
    </div>
  );
}
