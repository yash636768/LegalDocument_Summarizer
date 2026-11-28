"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Briefcase,
  Search,
  ExternalLink,
  X,
  Loader2,
} from "lucide-react";
import type {
  ContractSummary,
  DiffCompareResponse,
  HighlightTarget,
  PortfolioQueryResponse,
} from "@/types/contract";
import { api } from "@/lib/api";

interface CenterPdfViewerProps {
  widthPct: number;
  docId: string;
  pageCount: number;
  highlight: HighlightTarget | null;
  onClearHighlight: () => void;
  diffMode: boolean;
  contracts: ContractSummary[];
  portfolioMode: boolean;
  onSelectDoc: (docId: string) => void;
}

const HIGHLIGHT_FILL: Record<string, { fill: string; stroke: string }> = {
  Critical: { fill: "rgba(225, 29, 72, 0.20)", stroke: "#BE123C" },
  High: { fill: "rgba(234, 88, 12, 0.20)", stroke: "#C2410C" },
  Medium: { fill: "rgba(217, 119, 6, 0.20)", stroke: "#B45309" },
  Low: { fill: "rgba(5, 150, 105, 0.18)", stroke: "#047857" },
};

export default function CenterPdfViewer({
  widthPct,
  docId,
  pageCount,
  highlight,
  onClearHighlight,
  diffMode,
  contracts,
  portfolioMode,
  onSelectDoc,
}: CenterPdfViewerProps) {
  const [zoom, setZoom] = useState(1.0);
  const [currentPage, setCurrentPage] = useState(1);
  const [numPages, setNumPages] = useState(pageCount || 1);
  const [renderedPages, setRenderedPages] = useState<Record<number, boolean>>({});
  const [pdfError, setPdfError] = useState<string | null>(null);

  const [v1Id, setV1Id] = useState("sample_msa_v1");
  const [v2Id, setV2Id] = useState("sample_msa_v2");
  const [diffResult, setDiffResult] = useState<DiffCompareResponse | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);

  const [portfolioQuery, setPortfolioQuery] = useState(
    "auto-renewal notice period and liability cap"
  );
  const [autoRenewalOnly, setAutoRenewalOnly] = useState(false);
  const [portfolioRes, setPortfolioRes] = useState<PortfolioQueryResponse | null>(null);
  const [portfolioLoading, setPortfolioLoading] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const canvasRefs = useRef<Record<number, HTMLCanvasElement | null>>({});
  const pdfDocRef = useRef<unknown>(null);

  useEffect(() => {
    if (!docId || diffMode || portfolioMode) return;
    let cancelled = false;

    async function loadPdf() {
      try {
        setPdfError(null);
        setRenderedPages({});
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

        const loadingTask = pdfjsLib.getDocument(api.getFileUrl(docId));
        const pdf = await loadingTask.promise;
        if (cancelled) return;
        pdfDocRef.current = pdf;
        setNumPages(pdf.numPages);
        setCurrentPage(1);
      } catch (err) {
        if (!cancelled) {
          setPdfError(err instanceof Error ? err.message : "Failed to load PDF");
        }
      }
    }

    loadPdf();
    return () => {
      cancelled = true;
    };
  }, [docId, diffMode, portfolioMode]);

  useEffect(() => {
    if (!pdfDocRef.current || diffMode || portfolioMode) return;
    let cancelled = false;

    async function renderPages() {
      const pdf = pdfDocRef.current as {
        numPages: number;
        getPage: (n: number) => Promise<{
          getViewport: (opts: { scale: number }) => { width: number; height: number };
          render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => {
            promise: Promise<void>;
          };
        }>;
      };

      for (let p = 1; p <= pdf.numPages; p++) {
        if (cancelled) return;
        const canvas = canvasRefs.current[p];
        if (!canvas) continue;
        try {
          const page = await pdf.getPage(p);
          const scale = 1.25 * zoom;
          const viewport = page.getViewport({ scale });
          const ctx = canvas.getContext("2d");
          if (!ctx) continue;
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvasContext: ctx, viewport }).promise;
          if (!cancelled) {
            setRenderedPages((prev) => (prev[p] ? prev : { ...prev, [p]: true }));
          }
        } catch {
          // ignore render race
        }
      }
    }

    renderPages();
    return () => {
      cancelled = true;
    };
  }, [numPages, zoom, docId, diffMode, portfolioMode]);

  useEffect(() => {
    if (diffMode || portfolioMode || !scrollContainerRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const pAttr = entry.target.getAttribute("data-page");
            if (pAttr) setCurrentPage(Number(pAttr));
          }
        }
      },
      { root: scrollContainerRef.current, threshold: 0.45 }
    );

    for (let p = 1; p <= numPages; p++) {
      const el = pageRefs.current[p];
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [numPages, diffMode, portfolioMode]);

  useEffect(() => {
    if (!highlight || diffMode || portfolioMode) return;
    const p = Math.max(1, Math.min(numPages, highlight.page_number));
    setCurrentPage(p);
    const el = pageRefs.current[p];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlight, numPages, diffMode, portfolioMode]);

  const jumpToPage = (p: number) => {
    const clamped = Math.max(1, Math.min(numPages, p));
    setCurrentPage(clamped);
    pageRefs.current[clamped]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    if (!diffMode) return;
    if (contracts.length >= 2) {
      if (!contracts.some((c) => c.doc_id === v1Id)) setV1Id(contracts[0].doc_id);
      if (!contracts.some((c) => c.doc_id === v2Id)) setV2Id(contracts[1].doc_id);
    }
  }, [diffMode, contracts, v1Id, v2Id]);

  const handleRunDiff = async () => {
    setDiffLoading(true);
    try {
      const res = await api.compareVersions(v1Id, v2Id);
      setDiffResult(res);
    } finally {
      setDiffLoading(false);
    }
  };

  const handlePortfolioSearch = async () => {
    setPortfolioLoading(true);
    try {
      const res = await api.queryPortfolio({
        query: portfolioQuery,
        auto_renewal_only: autoRenewalOnly,
      });
      setPortfolioRes(res);
    } finally {
      setPortfolioLoading(false);
    }
  };

  if (portfolioMode) {
    return (
      <section
        style={{ width: `${widthPct}%` }}
        className="bg-[#F6F5F1] dark:bg-[#0B0F17] border-r border-[#E7E5E0] dark:border-slate-800 flex flex-col h-full overflow-hidden shrink-0"
      >
        <div className="p-4 bg-white dark:bg-[#111827] border-b border-[#E7E5E0] dark:border-slate-800 space-y-3 shrink-0">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[#18181B] dark:text-amber-400" />
            <h2 className="font-serif text-base font-semibold text-[#18181B] dark:text-white">
              Portfolio Intelligence
            </h2>
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={portfolioQuery}
                onChange={(e) => setPortfolioQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handlePortfolioSearch()}
                placeholder="Search across all executed & draft agreements..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#F6F5F1] dark:bg-slate-900 text-[#18181B] dark:text-slate-100 border border-[#E7E5E0] dark:border-slate-700 rounded-lg focus:outline-none"
              />
            </div>
            <button
              onClick={handlePortfolioSearch}
              disabled={portfolioLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 rounded-lg hover:bg-stone-800 disabled:opacity-50 transition-all duration-200 active:scale-95"
            >
              {portfolioLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {portfolioLoading ? "Searching..." : "Query All"}
            </button>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-stone-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRenewalOnly}
              onChange={(e) => setAutoRenewalOnly(e.target.checked)}
              className="rounded border-stone-300 dark:border-slate-600"
            />
            Auto-Renewal Agreements Only
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {portfolioRes && (
            <div className="text-xs font-medium text-stone-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-xl p-3">
              {portfolioRes.summary}
            </div>
          )}

          {(portfolioRes?.matches || []).map((m, mIdx) => (
            <div
              key={m.doc_id}
              className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-xl p-3.5 shadow-xs hover:border-amber-400 hover:shadow-md hover:scale-[1.005] transition-all duration-200 animate-fade-in-up"
              style={{ animationDelay: `${Math.min(mIdx * 55, 275)}ms` }}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="font-serif text-sm font-semibold text-[#18181B] dark:text-white">
                  {m.filename}
                </div>
                <button
                  onClick={() => onSelectDoc(m.doc_id)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-400 hover:underline"
                >
                  Open <ExternalLink className="w-3 h-3" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px] text-stone-600 dark:text-slate-300 mb-2">
                <span className="px-2 py-0.5 bg-[#F6F5F1] dark:bg-slate-800 rounded font-medium">
                  {m.contract_type}
                </span>
                <span className="px-2 py-0.5 bg-[#F6F5F1] dark:bg-slate-800 rounded font-medium">
                  Expiry: {m.expiry_date || "N/A"}
                </span>
                <span className="px-2 py-0.5 bg-[#F6F5F1] dark:bg-slate-800 rounded font-medium">
                  Auto-Renew: {m.auto_renewal ? "Yes" : "No"}
                </span>
                {m.health_score != null && (
                  <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 rounded font-semibold">
                    Score: {m.health_score}/100
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed bg-[#F6F5F1] dark:bg-slate-900 p-2.5 rounded-lg border border-[#E7E5E0] dark:border-slate-800">
                {m.matching_excerpt}
              </p>
            </div>
          ))}

          {!portfolioRes && (
            <div className="text-center text-xs text-stone-400 py-14">
              Click &ldquo;Query All&rdquo; to search across {contracts.length} agreements.
            </div>
          )}
        </div>
      </section>
    );
  }

  if (diffMode) {
    return (
      <section
        style={{ width: `${widthPct}%` }}
        className="bg-[#F6F5F1] dark:bg-[#0B0F17] border-r border-[#E7E5E0] dark:border-slate-800 flex flex-col h-full overflow-hidden shrink-0"
      >
        <div className="p-3.5 bg-white dark:bg-[#111827] border-b border-[#E7E5E0] dark:border-slate-800 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-amber-800 dark:text-amber-400" />
              <h2 className="font-serif text-sm font-semibold text-[#18181B] dark:text-white">
                Semantic Redline Comparison
              </h2>
            </div>
            <button
              onClick={handleRunDiff}
              disabled={diffLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 rounded-lg hover:bg-stone-800 disabled:opacity-50 transition-all duration-200 active:scale-95"
            >
              {diffLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {diffLoading ? "Comparing..." : "Compare Versions"}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400 mb-1">
                Baseline (v1)
              </label>
              <select
                value={v1Id}
                onChange={(e) => setV1Id(e.target.value)}
                className="w-full text-xs bg-[#F6F5F1] dark:bg-slate-900 text-[#18181B] dark:text-slate-100 border border-[#E7E5E0] dark:border-slate-700 rounded-lg px-2 py-1.5"
              >
                {contracts.map((c) => (
                  <option key={c.doc_id} value={c.doc_id}>
                    {c.filename}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400 mb-1">
                Counterparty Markup (v2)
              </label>
              <select
                value={v2Id}
                onChange={(e) => setV2Id(e.target.value)}
                className="w-full text-xs bg-[#F6F5F1] dark:bg-slate-900 text-[#18181B] dark:text-slate-100 border border-[#E7E5E0] dark:border-slate-700 rounded-lg px-2 py-1.5"
              >
                {contracts.map((c) => (
                  <option key={c.doc_id} value={c.doc_id}>
                    {c.filename}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {diffResult ? (
            <>
              <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-xl p-3 text-xs text-stone-700 dark:text-slate-200">
                <div className="font-semibold text-[#18181B] dark:text-white mb-1">{diffResult.summary}</div>
                <div className="flex gap-3 text-[11px]">
                  <span className="text-rose-700 dark:text-rose-400 font-semibold">
                    Favors Counterparty: {diffResult.favors_counterparty_count}
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    Favors Us: {diffResult.favors_us_count}
                  </span>
                </div>
              </div>

              {diffResult.items.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-xl p-3.5 space-y-2 shadow-xs hover:shadow-sm transition-shadow animate-fade-in-up"
                  style={{ animationDelay: `${Math.min(idx * 60, 300)}ms` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-serif text-[13px] font-semibold text-[#18181B] dark:text-white">
                      <span className="font-mono text-xs text-stone-500 dark:text-slate-400 mr-1.5">
                        Sec {item.section_number}
                      </span>
                      {item.heading}
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        item.verdict === "Favors Counterparty"
                          ? "bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300"
                          : item.verdict === "Favors Us"
                          ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
                          : "bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-300"
                      }`}
                    >
                      {item.verdict}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-slate-300 italic">
                    {item.risk_shift_explanation}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-rose-50/50 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/50 rounded-lg p-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300 mb-1">
                        v1 Baseline
                      </div>
                      <p className="text-stone-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {item.v1_text || "(Absent)"}
                      </p>
                    </div>
                    <div className="bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/50 rounded-lg p-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 mb-1">
                        v2 Redlined
                      </div>
                      <p className="text-stone-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {item.v2_text || "(Removed)"}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </>
          ) : (
            <div className="text-center text-xs text-stone-400 py-14">
              Select two versions above and click &ldquo;Compare Versions&rdquo;.
            </div>
          )}
        </div>
      </section>
    );
  }

  const hlStyle = HIGHLIGHT_FILL[highlight?.risk_level || "Medium"] || HIGHLIGHT_FILL.Medium;

  return (
    <section
      style={{ width: `${widthPct}%` }}
      className="bg-[#EAE8E1] dark:bg-[#0B0F17] border-r border-[#E7E5E0] dark:border-slate-800 flex flex-col h-full overflow-hidden shrink-0"
    >
      {/* PDF Toolbar */}
      <div className="h-10 bg-white dark:bg-[#111827] border-b border-[#E7E5E0] dark:border-slate-800 px-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={() => jumpToPage(currentPage - 1)}
            disabled={currentPage <= 1}
            className="p-1 rounded hover:bg-[#F6F5F1] dark:hover:bg-slate-800 text-stone-700 dark:text-slate-300 disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono text-[11px] font-medium text-stone-700 dark:text-slate-300 px-1">
            {currentPage} / {numPages}
          </span>
          <button
            onClick={() => jumpToPage(currentPage + 1)}
            disabled={currentPage >= numPages}
            className="p-1 rounded hover:bg-[#F6F5F1] dark:hover:bg-slate-800 text-stone-700 dark:text-slate-300 disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {highlight && (
          <div
            key={highlight.pulseKey}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800 max-w-[200px] animate-scale-in"
          >
            <span className="truncate">{highlight.label || `Page ${highlight.page_number}`}</span>
            <button
              onClick={onClearHighlight}
              className="hover:text-rose-700 shrink-0 transition-colors"
              title="Clear highlight"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-1">
          <button
            onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
            className="p-1 rounded hover:bg-[#F6F5F1] dark:hover:bg-slate-800 text-stone-600 dark:text-slate-300 transition-all duration-150 hover:scale-105 active:scale-95"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setZoom(1.0)}
            className="font-mono text-[11px] font-semibold text-stone-700 dark:text-slate-200 w-11 text-center hover:bg-[#F6F5F1] dark:hover:bg-slate-800 rounded py-0.5 transition-all duration-150 hover:scale-105 active:scale-95"
            title="Reset Zoom to 100%"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.15).toFixed(2)))}
            className="p-1 rounded hover:bg-[#F6F5F1] dark:hover:bg-slate-800 text-stone-600 dark:text-slate-300 transition-all duration-150 hover:scale-105 active:scale-95"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable PDF Pages (Always crisp paper white for readability) */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-5 space-y-5">
        {pdfError ? (
          <div className="bg-white dark:bg-[#111827] border border-rose-200 dark:border-rose-800 rounded-xl p-4 text-xs text-rose-800 dark:text-rose-300">
            PDF preview error: {pdfError}. You can still inspect the outline and counsel brief.
          </div>
        ) : (
          Array.from({ length: numPages }, (_, idx) => idx + 1).map((pageNum) => {
            const isHighlightedPage = highlight && highlight.page_number === pageNum;
            const boxes = isHighlightedPage ? highlight.bboxes || [] : [];
            const isRendered = Boolean(renderedPages[pageNum]);

            return (
              <div
                key={pageNum}
                data-page={pageNum}
                ref={(el) => {
                  pageRefs.current[pageNum] = el;
                }}
                className={`relative mx-auto bg-white shadow-[0_2px_14px_rgba(0,0,0,0.12)] border border-[#D6D3CD] dark:border-slate-700 rounded-xs overflow-hidden w-fit min-h-[200px] min-w-[200px] transition-opacity duration-300 ${
                  isRendered ? "opacity-100 animate-fade-in" : "opacity-90"
                }`}
              >
                {!isRendered && (
                  <div className="absolute inset-0 bg-[#FAF9F6] skeleton-shimmer pointer-events-none" />
                )}
                <canvas
                  ref={(el) => {
                    canvasRefs.current[pageNum] = el;
                  }}
                  className="block"
                />

                {boxes.length > 0 && (
                  <svg
                    key={highlight?.pulseKey}
                    viewBox="0 0 1 1"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    {boxes.map((b, bIdx) => {
                      const [x0, y0, x1, y1] = b;
                      return (
                        <rect
                          key={bIdx}
                          x={x0}
                          y={y0}
                          width={Math.max(0.02, x1 - x0)}
                          height={Math.max(0.012, y1 - y0)}
                          fill={hlStyle.fill}
                          stroke={hlStyle.stroke}
                          strokeWidth="0.004"
                          rx="0.004"
                          className="animate-bbox-pulse"
                        />
                      );
                    })}
                  </svg>
                )}

                <div className="absolute bottom-2 right-2.5 font-mono text-[10px] font-medium text-stone-500 bg-white/95 px-1.5 py-0.5 rounded border border-[#E7E5E0]">
                  {pageNum}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
