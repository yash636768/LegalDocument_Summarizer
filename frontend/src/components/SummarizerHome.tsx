"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileCheck2,
  FileText,
  GitCompare,
  Layers,
  Loader2,
  Lock,
  Network,
  Scale,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { ContractSummary } from "@/types/contract";
import HomeSlideDeck from "@/components/HomeSlideDeck";

interface SummarizerHomeProps {
  contracts: ContractSummary[];
  loadingContracts?: boolean;
  onOpenContract: (docId: string) => void;
  onUploaded: (doc: ContractSummary) => void;
  onDeleted: (docId: string) => void;
  onOpenDiff: () => void;
  onOpenPlaybook: () => void;
  summaryDepth: "concise" | "detailed" | "bulleted";
  onChangeDepth: (d: "concise" | "detailed" | "bulleted") => void;
  onNotify: (msg: string) => void;
}

/** Animated health-score progress bar that eases from 0 → score on mount. */
function HealthBar({ score }: { score: number }) {
  const [width, setWidth] = useState(0);
  React.useEffect(() => {
    const t = setTimeout(() => setWidth(score), 80);
    return () => clearTimeout(t);
  }, [score]);
  const color =
    score >= 75
      ? "bg-emerald-600"
      : score >= 50
      ? "bg-amber-600"
      : "bg-rose-600";
  return (
    <div className="h-1.5 w-full rounded-full bg-stone-200/80 dark:bg-slate-800 overflow-hidden">
      <div
        className={`h-full rounded-full ${color} transition-all duration-700 ease-out`}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

/** Animated counter that counts up cleanly via rAF ease-out on mount/change. */
function AnimatedStat({ value, suffix = "" }: { value: number | null; suffix?: string }) {
  const [display, setDisplay] = useState(0);
  React.useEffect(() => {
    if (value === null) return;
    const end = value;
    if (end <= 0) {
      setDisplay(0);
      return;
    }
    let rafId = 0;
    const startTs = performance.now();
    const duration = 650;
    const tick = (now: number) => {
      const progress = Math.min((now - startTs) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(end * eased));
      if (progress < 1) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);
  if (value === null) return <span>—</span>;
  return <span>{display}{suffix}</span>;
}

const REFERENCE_FAQ = [
  {
    q: "How are quoted clauses verified before showing up in redlines?",
    a: "Every extracted quote and chat citation passes through a deterministic substring and fuzzy verifier against the lossless PDF/DOCX structural AST. If a quote matches verbatim, it receives a verified badge and exact normalized [x0, y0, x1, y1] page coordinates.",
  },
  {
    q: "What happens to PAN, Aadhaar, GSTIN, and party names in PII Redaction mode?",
    a: "Prior to LLM reasoning, regex and NER scrubbers replace Indian statutory identifiers, bank accounts, emails, and entity names with reversible placeholder tokens stored locally. You can toggle unmasking inside the Counsel Workbench without re-uploading.",
  },
  {
    q: "Why does LexGuard use Parent-Child GraphRAG instead of flat PDF chunking?",
    a: "Flat fixed-size chunks frequently sever an obligation from its exceptions or defined terms on earlier pages. LexGuard retrieves granular child clauses via Dense + BM25 RRF fusion, expands back to the parent clause, and injects 1-hop NetworkX definitions and cross-references.",
  },
  {
    q: "Can counsel customize company fallback positions across the 12 legal pillars?",
    a: "Yes. Open the Company Playbook modal at any time to adjust Standard Position, Fallback Position, and breach severity per pillar. Saving updates immediately re-runs the compliance audit against your revised rules.",
  },
];

export default function SummarizerHome({
  contracts,
  loadingContracts = false,
  onOpenContract,
  onUploaded,
  onDeleted,
  onOpenDiff,
  onOpenPlaybook,
  summaryDepth,
  onChangeDepth,
  onNotify,
}: SummarizerHomeProps) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [piiMasking, setPiiMasking] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Library filtering, sorting & inline delete confirm
  const [libraryQuery, setLibraryQuery] = useState("");
  const [libraryFilter, setLibraryFilter] = useState<"all" | "auto_renew" | "pii">("all");
  const [librarySort, setLibrarySort] = useState<"risk_asc" | "score_desc" | "name">("risk_asc");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Section refs & active chapter tracking for slide-like navigation
  const [activeChapter, setActiveChapter] = useState("01");
  const [scrollPct, setScrollPct] = useState(0);
  const scrollRootRef = useRef<HTMLDivElement | null>(null);
  const secIntakeRef = useRef<HTMLDivElement | null>(null);
  const secDeckRef = useRef<HTMLDivElement | null>(null);
  const secMethodRef = useRef<HTMLDivElement | null>(null);
  const secLibraryRef = useRef<HTMLDivElement | null>(null);
  const secRefFaq = useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const rootEl = scrollRootRef.current;
    if (!rootEl) return;
    const chapters = [
      { id: "01", el: secIntakeRef.current },
      { id: "02", el: secDeckRef.current },
      { id: "03", el: secMethodRef.current },
      { id: "04", el: secLibraryRef.current },
      { id: "05", el: secRefFaq.current },
    ].filter((c): c is { id: string; el: HTMLDivElement } => Boolean(c.el));

    const handleScroll = () => {
      const { scrollTop, clientHeight, scrollHeight } = rootEl;
      const maxScroll = Math.max(scrollHeight - clientHeight, 1);
      setScrollPct(Math.min(Math.max((scrollTop / maxScroll) * 100, 0), 100));

      if (scrollTop < 60) {
        setActiveChapter("01");
        return;
      }
      if (scrollTop + clientHeight >= scrollHeight - 24) {
        setActiveChapter("05");
        return;
      }
      const thresholdY = scrollTop + 140;
      let current = "01";
      for (const ch of chapters) {
        if (ch.el.offsetTop <= thresholdY) {
          current = ch.id;
        }
      }
      setActiveChapter(current);
    };

    handleScroll();
    rootEl.addEventListener("scroll", handleScroll, { passive: true });
    return () => rootEl.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToSection = (id: string, ref: React.RefObject<HTMLDivElement | null>) => {
    setActiveChapter(id);
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleFile = (f: File | null) => {
    if (!f) return;
    const ext = f.name.toLowerCase();
    if (!ext.endsWith(".pdf") && !ext.endsWith(".docx")) {
      setError("Please select a .pdf or .docx legal document.");
      return;
    }
    setError(null);
    setSelectedFile(f);
  };

  const handleAnalyze = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setError(null);
    try {
      const doc = await api.uploadContract(selectedFile, piiMasking);
      setSelectedFile(null);
      onUploaded(doc);
      onNotify(`Analyzed ${doc.filename}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze document");
    } finally {
      setUploading(false);
    }
  };

  const handleOpenOrLoadSample = async () => {
    const existing = contracts.find((c) => c.doc_id === "sample_msa_v1");
    if (existing) {
      onOpenContract(existing.doc_id);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const doc = await api.loadSampleContract();
      onUploaded(doc);
      onNotify("Loaded Sample 8-Page SaaS MSA");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteConfirmed = async (
    e: React.MouseEvent,
    docId: string,
    filename: string
  ) => {
    e.stopPropagation();
    try {
      await api.deleteContract(docId);
      setConfirmDeleteId(null);
      onDeleted(docId);
      onNotify(`Removed ${filename}`);
    } catch {
      onNotify("Could not delete contract");
    }
  };

  const portfolioStats = useMemo(() => {
    const scored = contracts.filter((c) => c.health_score != null);
    const avgScore = scored.length
      ? Math.round(scored.reduce((acc, c) => acc + (c.health_score || 0), 0) / scored.length)
      : null;
    const autoRenewCount = contracts.filter((c) => c.auto_renewal).length;
    return {
      total: contracts.length,
      avgScore,
      autoRenewCount,
    };
  }, [contracts]);

  const filteredContracts = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    const list = contracts.filter((c) => {
      if (libraryFilter === "auto_renew" && !c.auto_renewal) return false;
      if (libraryFilter === "pii" && !c.pii_masked) return false;
      if (!q) return true;
      return (
        c.filename.toLowerCase().includes(q) ||
        c.contract_type.toLowerCase().includes(q) ||
        (c.governing_law || "").toLowerCase().includes(q) ||
        c.parties.some((p) => p.toLowerCase().includes(q))
      );
    });
    list.sort((a, b) => {
      if (librarySort === "risk_asc") {
        return (a.health_score ?? 999) - (b.health_score ?? 999);
      }
      if (librarySort === "score_desc") {
        return (b.health_score ?? -1) - (a.health_score ?? -1);
      }
      return a.filename.localeCompare(b.filename);
    });
    return list;
  }, [contracts, libraryQuery, libraryFilter, librarySort]);

  return (
    <div
      ref={scrollRootRef}
      className="flex-1 overflow-y-auto bg-[#F6F5F1] dark:bg-[#0B0F17] text-[#18181B] dark:text-slate-100 scroll-smooth"
    >
      {/* Sub-navigation Slide Index Bar — aligns with container below */}
      <div className="sticky top-0 z-20 bg-[#F6F5F1]/95 dark:bg-[#0B0F17]/95 backdrop-blur-md border-b border-[#E7E5E0] dark:border-slate-800/80">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-11 flex items-center justify-between gap-4">
          <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono text-stone-500 dark:text-slate-400 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 inline-block" />
            <span>COUNSEL BRIEFING DESK</span>
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar w-full sm:w-auto justify-start sm:justify-end">
            {[
              { id: "01", label: "01 Intake", ref: secIntakeRef },
              { id: "02", label: "02 Slide Deck", ref: secDeckRef },
              { id: "03", label: "03 Workflow", ref: secMethodRef },
              { id: "04", label: `04 Library (${contracts.length})`, ref: secLibraryRef },
              { id: "05", label: "05 Standards", ref: secRefFaq },
            ].map((item) => {
              const isCurrent = activeChapter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id, item.ref)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
                    isCurrent
                      ? "bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 font-semibold shadow-2xs"
                      : "text-stone-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-[#18181B] dark:hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
        <div
          className="h-[1.5px] bg-amber-600/80 dark:bg-amber-400/80 transition-[width] duration-75"
          style={{ width: `${scrollPct}%` }}
        />
      </div>

      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-7 space-y-10">
        {/* 4-Cell Portfolio Ledger Strip */}
        <section className="grid grid-cols-2 md:grid-cols-4 bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-xl divide-y md:divide-y-0 md:divide-x divide-[#E7E5E0] dark:divide-slate-800 shadow-xs animate-fade-in overflow-hidden">
          <div className="p-4 flex flex-col justify-between gap-1 group hover:bg-[#FAFAF8] dark:hover:bg-slate-800/40 transition-colors duration-200">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-400 dark:text-slate-500">
              Active Matters
            </span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-serif text-2xl font-semibold text-[#18181B] dark:text-white tabular-nums animate-number-tick">
                {loadingContracts ? "—" : <AnimatedStat value={portfolioStats.total} />}
              </span>
              <span className="text-[11px] text-stone-500 dark:text-slate-400">
                Indexed ASTs
              </span>
            </div>
            <div className="mt-1 h-0.5 w-8 rounded-full bg-stone-200 dark:bg-slate-700 group-hover:w-full transition-all duration-500 ease-out" />
          </div>

          <div className="p-4 flex flex-col justify-between gap-1 group hover:bg-[#FAFAF8] dark:hover:bg-slate-800/40 transition-colors duration-200">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-400 dark:text-slate-500">
              Mean Health Score
            </span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-serif text-2xl font-semibold text-[#18181B] dark:text-white tabular-nums animate-number-tick">
                {portfolioStats.avgScore != null ? (
                  <>
                    <AnimatedStat value={portfolioStats.avgScore} />
                    <span className="text-xs font-normal text-stone-400 ml-0.5">/100</span>
                  </>
                ) : "—"}
              </span>
              <span className="text-[11px] text-stone-500 dark:text-slate-400">
                Across portfolio
              </span>
            </div>
            <div className="mt-1 h-0.5 w-8 rounded-full bg-stone-200 dark:bg-slate-700 group-hover:w-full transition-all duration-500 ease-out" />
          </div>

          <div className="p-4 flex flex-col justify-between gap-1 group hover:bg-amber-50/40 dark:hover:bg-amber-950/10 transition-colors duration-200">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-400 dark:text-slate-500">
              Auto-Renew Clauses
            </span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-serif text-2xl font-semibold text-amber-800 dark:text-amber-400 tabular-nums animate-number-tick">
                {loadingContracts ? "—" : <AnimatedStat value={portfolioStats.autoRenewCount} />}
              </span>
              <span className="text-[11px] text-stone-500 dark:text-slate-400">
                Tracked cutoffs
              </span>
            </div>
            <div className="mt-1 h-0.5 w-8 rounded-full bg-amber-200 dark:bg-amber-900/60 group-hover:w-full transition-all duration-500 ease-out" />
          </div>

          <div className="p-4 flex flex-col justify-between gap-1 group hover:bg-[#FAFAF8] dark:hover:bg-slate-800/40 transition-colors duration-200">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-400 dark:text-slate-500">
              Audit Rulebook
            </span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-serif text-2xl font-semibold text-[#18181B] dark:text-white tabular-nums">
                12 Pillars
              </span>
              <button
                type="button"
                onClick={onOpenPlaybook}
                className="text-[11px] font-semibold text-amber-800 dark:text-amber-400 hover:underline inline-flex items-center gap-0.5 animated-underline"
              >
                Edit rules →
              </button>
            </div>
            <div className="mt-1 h-0.5 w-8 rounded-full bg-stone-200 dark:bg-slate-700 group-hover:w-full transition-all duration-500 ease-out" />
          </div>
        </section>

        {/* SLIDE 01: Aligned Asymmetric Intake & Editorial Spec Brief */}
        <section
          ref={secIntakeRef}
          data-chapter="01"
          className="scroll-mt-16 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
        >
          {/* Left Editorial Spec Card */}
          <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-2xl p-6 shadow-xs flex flex-col justify-between gap-6 animate-fade-in-up hover:border-stone-300 dark:hover:border-slate-600 transition-all duration-300">
            <div className="space-y-4">
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-amber-800 dark:text-amber-400 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block animate-pulse" />
                01 / CONTRACT REVIEW &amp; BRIEFING
              </div>

              <h1 className="font-serif text-[28px] font-semibold tracking-tight text-[#18181B] dark:text-white leading-[1.2]">
                Read every contract with{" "}
                <span className="underline decoration-amber-500/75 decoration-2 underline-offset-4">
                  verbatim citations
                </span>{" "}
                — before execution.
              </h1>

              <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed">
                Ingest born-digital PDFs, scanned contracts (OCR), or DOCX agreements with Track
                Changes. LexGuard builds a lossless structural clause tree, flags statutory defects
                and playbook deviations, and pairs every summary claim with page coordinates.
              </p>

              {/* Editorial Spec Ledger — disciplined aligned rows */}
              <div className="border border-[#E7E5E0] dark:border-slate-800 rounded-xl divide-y divide-[#E7E5E0] dark:divide-slate-800 bg-[#FAF9F6] dark:bg-slate-900/40 text-[11px] overflow-hidden">
                {[
                  {
                    k: "FORMATS",
                    v: "Native PDF, OCR Scan, DOCX Track Changes",
                    Icon: FileText,
                  },
                  {
                    k: "RETRIEVAL",
                    v: "Parent-Child Hybrid RAG + Defined-Term Graph",
                    Icon: Network,
                  },
                  {
                    k: "STATUTES",
                    v: "ICA §§ 27 & 74, DPDP Act 2023, Arb. Act 1996",
                    Icon: Scale,
                  },
                  {
                    k: "DELIVERABLES",
                    v: "Negotiation Brief (.md), Matrix (.csv), (.ics)",
                    Icon: FileCheck2,
                  },
                ].map((row) => {
                  const Icon = row.Icon;
                  return (
                    <div
                      key={row.k}
                      className="px-3.5 py-2.5 grid grid-cols-12 gap-2 items-center hover:bg-white dark:hover:bg-slate-800/50 transition-colors duration-150"
                    >
                      <span className="col-span-4 font-mono text-[10px] font-semibold text-stone-500 dark:text-slate-400 flex items-center gap-1.5">
                        <Icon className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0" />
                        {row.k}
                      </span>
                      <span className="col-span-8 font-medium text-[#18181B] dark:text-slate-200">
                        {row.v}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Discipline spec strip */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {[
                  "Verbatim Verifier",
                  "GraphRAG",
                  "Reversible PII Vault",
                  "12-Pillar Playbook",
                ].map((badge) => (
                  <span
                    key={badge}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-[#E7E5E0] dark:border-slate-700 bg-white dark:bg-slate-800/50 text-[10px] font-mono font-medium text-stone-600 dark:text-slate-300"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3 min-h-[46px] border-t border-[#E7E5E0] dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
              <button
                type="button"
                onClick={handleOpenOrLoadSample}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-400 hover:underline disabled:opacity-50 animated-underline"
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin-slow" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                Inspect Sample 8-Page SaaS MSA →
              </button>

              {contracts.length >= 2 && (
                <button
                  type="button"
                  onClick={onOpenDiff}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 dark:text-slate-300 hover:text-[#18181B] dark:hover:text-white transition-colors"
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  Compare v1 vs v2
                </button>
              )}
            </div>
          </div>

          {/* Right Document Intake Box — equal height & aligned header/footer */}
          <div
            className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-2xl p-6 shadow-xs flex flex-col justify-between gap-4 animate-fade-in-up hover:border-stone-300 dark:hover:border-slate-600 transition-all duration-300"
            style={{ animationDelay: "70ms" }}
          >
            {/* Header Row */}
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#18181B] dark:text-white">
                  New Agreement Intake
                </h2>
                <p className="text-[11px] text-stone-500 dark:text-slate-400">
                  {summaryDepth === "concise"
                    ? "Briefing depth: Executive takeaway & critical deal-breakers."
                    : summaryDepth === "detailed"
                    ? "Briefing depth: Full liability exposure & statutory risk context."
                    : "Briefing depth: Scannable partner memo with key action items."}
                </p>
              </div>

              <div className="flex items-center gap-1 bg-[#F6F5F1] dark:bg-slate-800 p-1 rounded-lg border border-[#E7E5E0] dark:border-slate-700 shrink-0">
                <span className="text-[10px] font-mono font-semibold text-stone-500 dark:text-slate-400 px-1.5">
                  DEPTH
                </span>
                {(["concise", "detailed", "bulleted"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onChangeDepth(d)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize transition-all duration-200 ${
                      summaryDepth === d
                        ? "bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 shadow-xs"
                        : "text-stone-600 dark:text-slate-300 hover:text-[#18181B] dark:hover:text-white"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {/* Dropzone */}
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFile(e.dataTransfer.files?.[0] || null);
              }}
              className={`group flex-1 min-h-[210px] flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-6 cursor-pointer transition-all duration-300 focus-within:ring-2 focus-within:ring-amber-500/50 ${
                dragActive
                  ? "border-amber-500 bg-amber-50/60 dark:bg-amber-950/20 animate-border-pulse scale-[1.005]"
                  : selectedFile
                  ? "border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20"
                  : "border-stone-300 dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900/50 hover:border-amber-500/80 dark:hover:border-amber-600 hover:bg-amber-50/20 dark:hover:bg-amber-950/10"
              }`}
            >
              <UploadCloud
                className={`w-9 h-9 mb-3 transition-transform duration-300 ${
                  dragActive
                    ? "scale-125 text-amber-600"
                    : selectedFile
                    ? "text-emerald-600"
                    : "text-stone-400 dark:text-slate-500 group-hover:scale-110 group-hover:text-amber-700 dark:group-hover:text-amber-400"
                }`}
              />

              {selectedFile ? (
                <div className="flex flex-col items-center gap-2 text-center">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-emerald-300 dark:border-emerald-800 shadow-2xs">
                    <span className="font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                      {selectedFile.name.split(".").pop()}
                    </span>
                    <span className="text-xs font-semibold text-[#18181B] dark:text-white max-w-[260px] truncate">
                      {selectedFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setSelectedFile(null);
                      }}
                      className="p-0.5 rounded hover:bg-stone-100 dark:hover:bg-slate-800 text-stone-400 hover:text-rose-600"
                      title="Clear selected file"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="font-mono text-[11px] text-stone-500 dark:text-slate-400">
                    {(selectedFile.size / 1024).toFixed(1)} KB · Ready for AST extraction &amp; 12-pillar audit
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-center">
                  <span className="text-sm font-semibold text-[#18181B] dark:text-white">
                    Drop a contract PDF or DOCX here to inspect
                  </span>
                  <span className="text-[11px] text-stone-500 dark:text-slate-400">
                    or click to browse local files · supports scanned OCR &amp; redlined Track Changes
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleOpenOrLoadSample();
                    }}
                    className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-white dark:bg-slate-800 border border-[#E7E5E0] dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:border-amber-500 hover:text-amber-800 dark:hover:text-amber-300 transition-colors"
                  >
                    <span>Or open sample Acme Cloud MSA (8 pp)</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}

              <input
                type="file"
                accept=".pdf,.docx"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0] || null)}
              />
            </label>

            {error && (
              <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2 animate-fade-in">
                {error}
              </div>
            )}

            {/* Footer Control Bar — aligned left-to-right */}
            <div className="pt-3 min-h-[46px] border-t border-[#E7E5E0] dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
              <label className="inline-flex items-center gap-2 text-xs text-stone-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={piiMasking}
                  onChange={(e) => setPiiMasking(e.target.checked)}
                  className="rounded border-stone-300 dark:border-slate-600"
                />
                <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>Reversible PII Masking</span>
                <span className="hidden sm:inline font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#F6F5F1] dark:bg-slate-800 text-stone-500 dark:text-slate-400 border border-[#E7E5E0] dark:border-slate-700">
                  [PAN] [GSTIN]
                </span>
              </label>

              <button
                type="button"
                onClick={handleAnalyze}
                disabled={!selectedFile || uploading}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-stone-800 dark:hover:bg-amber-400 disabled:opacity-40 transition-all duration-200 shadow-xs hover:scale-[1.01] active:scale-[0.98]"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin-slow" />
                    Parsing &amp; Auditing...
                  </>
                ) : (
                  <>
                    Generate Brief &amp; Audit
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* SLIDE 02: Interactive Counsel Review Slide Deck */}
        <div ref={secDeckRef} data-chapter="02" className="scroll-mt-16">
          <HomeSlideDeck
            onOpenSample={handleOpenOrLoadSample}
            onOpenPlaybook={onOpenPlaybook}
            onOpenDiff={onOpenDiff}
          />
        </div>

        {/* SLIDE 03: Three-Stage Verification Architecture Strip */}
        <section ref={secMethodRef} data-chapter="03" className="scroll-mt-16 space-y-4">
          <div className="flex items-end justify-between gap-4 border-b border-[#E7E5E0] dark:border-slate-800 pb-3">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-stone-500 dark:text-slate-400">
                03 / VERIFICATION PIPELINE
              </div>
              <h2 className="font-serif text-xl font-semibold text-[#18181B] dark:text-white mt-0.5">
                From Raw Filing to Click-to-Highlight Counsel Workspace
              </h2>
            </div>
            <span className="font-mono text-[11px] text-stone-500 dark:text-slate-400 hidden sm:inline">
              Deterministic verification before presentation
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5 items-stretch">
            {[
              {
                step: "01",
                title: "Structural Parse & Coordinate Map",
                body: "Builds an Article → Section → Sub-clause AST preserving tables, DOCX Track Changes, and normalized page bounding boxes for every sentence.",
                tag: "AST · BBox [x0, y0, x1, y1]",
                Icon: Layers,
                accent: "text-amber-700 dark:text-amber-400",
                barColor: "bg-amber-500",
              },
              {
                step: "02",
                title: "Parent-Child Hybrid & Graph Audit",
                body: "Pairs dense semantic vectors with exact BM25 statutory matching, expands 1-hop NetworkX defined terms, and benchmarks against 12 company pillars.",
                tag: "Qdrant RRF · NetworkX · Playbook",
                Icon: Network,
                accent: "text-rose-700 dark:text-rose-400",
                barColor: "bg-rose-500",
              },
              {
                step: "03",
                title: "Grounded Redlines & Calendar Export",
                body: "Verifies quoted clause strings before display, highlights deviation risk on the page canvas, and exports obligations as .csv or .ics reminders.",
                tag: "Brief (.md) · Matrix (.csv) · (.ics)",
                Icon: FileCheck2,
                accent: "text-emerald-700 dark:text-emerald-400",
                barColor: "bg-emerald-500",
              },
            ].map((stage, idx) => {
              const Icon = stage.Icon;
              return (
                <div key={stage.step} className="relative flex items-stretch">
                  <div
                    className="flex-1 bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-2xl p-5 pt-6 flex flex-col justify-between gap-4 shadow-xs animate-fade-in-up hover:shadow-md hover:border-amber-400/80 dark:hover:border-amber-500/70 transition-all duration-200 relative overflow-hidden"
                    style={{ animationDelay: `${idx * 65}ms` }}
                  >
                    <div className={`absolute top-0 left-0 right-0 h-0.5 ${stage.barColor}`} />
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-lg bg-[#FAF9F6] dark:bg-slate-800 border border-[#E7E5E0] dark:border-slate-700 flex items-center justify-center">
                            <Icon className={`w-3.5 h-3.5 ${stage.accent}`} />
                          </span>
                          <span className="font-serif text-xl font-semibold text-stone-300 dark:text-slate-600 tabular-nums">
                            {stage.step}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F6F5F1] dark:bg-slate-800 text-stone-600 dark:text-slate-300 border border-[#E7E5E0] dark:border-slate-700">
                          Stage {idx + 1}
                        </span>
                      </div>
                      <h3 className="font-serif text-base font-semibold text-[#18181B] dark:text-white leading-snug">
                        {stage.title}
                      </h3>
                      <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed">
                        {stage.body}
                      </p>
                    </div>

                    <div
                      className={`pt-3 border-t border-[#E7E5E0] dark:border-slate-800 font-mono text-[10px] font-semibold ${stage.accent}`}
                    >
                      {stage.tag}
                    </div>
                  </div>

                  {idx < 2 && (
                    <div
                      aria-hidden="true"
                      className="hidden md:flex items-center justify-center absolute -right-4 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-700 shadow-xs"
                    >
                      <ChevronRight className="w-3.5 h-3.5 text-stone-400 dark:text-slate-400" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* SLIDE 04: Filterable & Searchable Matter Library */}
        <section ref={secLibraryRef} data-chapter="04" className="scroll-mt-16 space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-[#E7E5E0] dark:border-slate-800 pb-3">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-stone-500 dark:text-slate-400">
                04 / MATTER LIBRARY
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <Clock className="w-4 h-4 text-stone-500 dark:text-slate-400" />
                <h2 className="font-serif text-xl font-semibold text-[#18181B] dark:text-white">
                  Indexed Agreements ({filteredContracts.length}
                  {filteredContracts.length !== contracts.length ? ` of ${contracts.length}` : ""})
                </h2>
              </div>
            </div>

            {/* Aligned Search + Filter + Sort Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2 pointer-events-none" />
                <input
                  type="text"
                  value={libraryQuery}
                  onChange={(e) => setLibraryQuery(e.target.value)}
                  placeholder="Filter filename, party, law..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#111827] text-[#18181B] dark:text-slate-100 border border-[#E7E5E0] dark:border-slate-700 rounded-lg focus:outline-none focus:border-amber-500 w-48 sm:w-56"
                />
              </div>

              <div className="inline-flex rounded-lg bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-700 p-0.5">
                {[
                  { id: "all", label: "All" },
                  { id: "auto_renew", label: "Auto-Renew" },
                  { id: "pii", label: "PII Masked" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLibraryFilter(f.id as typeof libraryFilter)}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                      libraryFilter === f.id
                        ? "bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950"
                        : "text-stone-600 dark:text-slate-300 hover:text-[#18181B] dark:hover:text-white"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <select
                value={librarySort}
                onChange={(e) => setLibrarySort(e.target.value as typeof librarySort)}
                aria-label="Sort agreements"
                className="px-2.5 py-1.5 text-[11px] font-medium bg-white dark:bg-[#111827] text-[#18181B] dark:text-slate-100 border border-[#E7E5E0] dark:border-slate-700 rounded-lg focus:outline-none cursor-pointer"
              >
                <option value="risk_asc">Sort: Highest Risk First</option>
                <option value="score_desc">Sort: Safest First</option>
                <option value="name">Sort: Filename A–Z</option>
              </select>
            </div>
          </div>

          {loadingContracts ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-[#E7E5E0] dark:border-slate-800 bg-white dark:bg-[#111827] p-4 h-[196px] overflow-hidden relative"
                >
                  <div className="h-full w-full rounded-xl bg-[#F6F5F1] dark:bg-slate-800 skeleton-shimmer" />
                </div>
              ))}
            </div>
          ) : contracts.length === 0 ? (
            <div className="bg-white dark:bg-[#111827] border border-dashed border-[#D6D3CD] dark:border-slate-700 rounded-2xl p-8 text-center space-y-3 animate-fade-in">
              <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center mx-auto text-amber-700 dark:text-amber-400">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif text-base font-semibold text-[#18181B] dark:text-white">
                  No agreements indexed yet
                </h3>
                <p className="text-xs text-stone-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                  Upload a PDF or DOCX agreement above, or load the 8-page SaaS MSA specimen.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenOrLoadSample}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-stone-800 dark:hover:bg-amber-400 transition-all duration-200 disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin-slow" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                Load Sample 8-Page SaaS MSA
              </button>
            </div>
          ) : filteredContracts.length === 0 ? (
            <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-2xl p-6 text-center text-xs text-stone-500 dark:text-slate-400">
              No agreements match &ldquo;{libraryQuery}&rdquo; with current filters.{" "}
              <button
                type="button"
                onClick={() => {
                  setLibraryQuery("");
                  setLibraryFilter("all");
                }}
                className="font-semibold text-amber-800 dark:text-amber-400 hover:underline ml-1"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
              {filteredContracts.map((c, idx) => {
                const score = c.health_score ?? 0;
                const scoreTone =
                  score >= 75
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                    : score >= 50
                    ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800"
                    : "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";
                const isConfirming = confirmDeleteId === c.doc_id;

                const riskBadge =
                  c.health_score == null
                    ? null
                    : score >= 75
                    ? "Execution Ready"
                    : score >= 50
                    ? "Negotiable"
                    : "Heavy Redlines";

                return (
                  <div
                    key={c.doc_id}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setConfirmDeleteId(null);
                        onOpenContract(c.doc_id);
                      }
                    }}
                    onClick={() => {
                      setConfirmDeleteId(null);
                      onOpenContract(c.doc_id);
                    }}
                    className="group bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500 rounded-2xl p-4 cursor-pointer transition-all duration-200 shadow-xs hover:shadow-lg hover:-translate-y-1 flex flex-col justify-between gap-3.5 animate-scale-in h-full relative overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
                    style={{ animationDelay: `${Math.min(idx * 45, 270)}ms` }}
                  >
                    {/* Hover tint overlay */}
                    <div className="absolute inset-0 z-0 opacity-0 group-hover:opacity-100 bg-gradient-to-br from-amber-50/35 to-transparent dark:from-amber-950/15 dark:to-transparent pointer-events-none transition-opacity duration-300 rounded-2xl" />
                    <div className="relative z-10 space-y-3">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-2 min-h-[38px]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-[#F6F5F1] dark:bg-slate-800 border border-[#E7E5E0] dark:border-slate-700 flex items-center justify-center shrink-0 group-hover:bg-amber-50 dark:group-hover:bg-amber-950/30 transition-colors duration-200">
                            <FileText className="w-4 h-4 text-stone-700 dark:text-slate-300 group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors duration-200" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#18181B] dark:text-white truncate">
                              {c.filename}
                            </div>
                            <div className="font-mono text-[10px] text-stone-500 dark:text-slate-400 truncate">
                              {c.contract_type} · {c.page_count} pp
                            </div>
                          </div>
                        </div>

                        {c.health_score != null && (
                          <span
                            className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 tabular-nums ${scoreTone}`}
                          >
                            {c.health_score}/100
                          </span>
                        )}
                      </div>

                      {c.health_score != null && <HealthBar score={c.health_score} />}

                      {/* Aligned Fact Rows */}
                      <div className="bg-[#FAF9F6] dark:bg-slate-900/50 border border-[#E7E5E0] dark:border-slate-800 rounded-lg px-3 py-2 space-y-1 text-[11px]">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-[9px] uppercase text-stone-400 shrink-0">
                            PARTIES
                          </span>
                          <span className="text-stone-700 dark:text-slate-200 font-medium truncate text-right">
                            {c.parties.length > 0 ? c.parties.join(" ↔ ") : "AST extracted"}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-[9px] uppercase text-stone-400 shrink-0">
                            LAW / NOTICE
                          </span>
                          <span className="text-stone-600 dark:text-slate-300 truncate text-right">
                            {c.governing_law || "General"} · {c.notice_period_days ?? 30}d
                          </span>
                        </div>
                      </div>

                      {/* Uniform tag strip */}
                      <div className="flex flex-wrap items-center gap-1.5 min-h-[22px] text-[10px]">
                        <span
                          className={`px-2 py-0.5 rounded font-medium ${
                            c.auto_renewal
                              ? "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300"
                              : "bg-[#F6F5F1] dark:bg-slate-800 text-stone-600 dark:text-slate-300"
                          }`}
                        >
                          {c.auto_renewal ? "Auto-Renewal" : "Fixed Term"}
                        </span>
                        {c.pii_masked && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-medium">
                            PII Masked
                          </span>
                        )}
                        {riskBadge && (
                          <span className="px-2 py-0.5 rounded bg-[#FAF9F6] dark:bg-slate-800/80 border border-[#E7E5E0] dark:border-slate-700 text-stone-600 dark:text-slate-300 font-mono text-[9px]">
                            {riskBadge}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Footer Action Row */}
                    <div className="relative z-10 pt-2.5 border-t border-[#E7E5E0] dark:border-slate-800 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-400 group-hover:translate-x-0.5 transition-transform duration-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Open Workbench →
                      </span>

                      {isConfirming ? (
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => handleDeleteConfirmed(e, c.doc_id, c.filename)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white hover:bg-rose-700 transition-colors"
                          >
                            <Check className="w-3 h-3" />
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(null);
                            }}
                            className="p-0.5 rounded text-stone-500 hover:bg-stone-100 dark:hover:bg-slate-800"
                            title="Cancel delete"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(c.doc_id);
                          }}
                          title="Delete agreement"
                          className="p-1 rounded-md text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SLIDE 05: Statutory Matrix & Reference Accordion */}
        <section
          ref={secRefFaq}
          data-chapter="05"
          className="scroll-mt-16 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
        >
          <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-4 shadow-xs">
            <div className="space-y-4">
              <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-stone-500 dark:text-slate-400">
                05 / STATUTORY &amp; PLAYBOOK SCOPE
              </div>
              <h2 className="font-serif text-lg font-semibold text-[#18181B] dark:text-white leading-snug">
                Built for Indian &amp; Cross-Border Commercial Counsel
              </h2>
              <div className="divide-y divide-[#E7E5E0] dark:divide-slate-800 text-xs">
                {[
                  {
                    name: "Indian Contract Act, 1872",
                    tag: "ICA §§ 27, 74",
                    detail: "Sec 27 restraints of trade & Sec 74 unconscionable penalties",
                  },
                  {
                    name: "DPDP Act, 2023 & GDPR",
                    tag: "Privacy & SLA",
                    detail: "Breach reporting SLAs, sub-processor liability & exit deletion",
                  },
                  {
                    name: "Arbitration & Conciliation Act, 1996",
                    tag: "Neutral Seat",
                    detail: "Unilateral arbitrator bias checks, seat & venue verification",
                  },
                  {
                    name: "12-Pillar Playbook Enforcement",
                    tag: "Playbook Rules",
                    detail: "Indemnity, Liability Caps, IP, SLAs, Payment, Assignment",
                  },
                ].map((st) => (
                  <div
                    key={st.name}
                    className="py-2.5 flex items-start justify-between gap-3 group hover:bg-[#FAF9F6] dark:hover:bg-slate-900/40 px-2 -mx-2 rounded-lg transition-colors"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-[#18181B] dark:text-white">{st.name}</div>
                      <div className="text-[11px] text-stone-500 dark:text-slate-400">{st.detail}</div>
                    </div>
                    <span className="font-mono text-[9px] font-semibold px-2 py-0.5 rounded bg-[#F6F5F1] dark:bg-slate-800 border border-[#E7E5E0] dark:border-slate-700 text-stone-500 dark:text-slate-400 shrink-0 mt-0.5">
                      {st.tag}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-3 shadow-xs">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h2 className="font-serif text-lg font-semibold text-[#18181B] dark:text-white">
                Counsel Technical Reference
              </h2>
              <button
                type="button"
                onClick={onOpenPlaybook}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-400 hover:underline animated-underline"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Open Playbook
              </button>
            </div>

            <div className="flex-1 divide-y divide-[#E7E5E0] dark:divide-slate-800 border-t border-[#E7E5E0] dark:border-slate-800">
              {REFERENCE_FAQ.map((item, i) => {
                const isOpen = openFaq === i;
                return (
                  <div key={item.q} className="py-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? null : i)}
                      className="w-full flex items-center justify-between gap-3 text-left group rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
                    >
                      <span className="text-xs font-semibold text-[#18181B] dark:text-slate-100 group-hover:text-amber-800 dark:group-hover:text-amber-400 transition-colors">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-stone-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-amber-700 dark:text-amber-400" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-[11px] text-stone-600 dark:text-slate-300 leading-relaxed pr-6 animate-fade-in">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Quiet Editorial Desk Footer */}
        <footer className="pt-4 pb-8 border-t border-[#E7E5E0] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-mono text-stone-500 dark:text-slate-400">
          <span>LexGuard Counsel Workspace · Lossless Structural AST &amp; GraphRAG</span>
          <span>12-Pillar Audit · Reversible PII Masking · Verbatim Quote Verifier</span>
        </footer>
      </div>
    </div>
  );
}
