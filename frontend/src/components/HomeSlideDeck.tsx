"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileSearch,
  GitCompare,
  Lock,
  Pause,
  Play,
  Scale,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

interface HomeSlideDeckProps {
  onOpenSample: () => void;
  onOpenPlaybook: () => void;
  onOpenDiff: () => void;
}

interface SlideSpec {
  id: string;
  num: string;
  tabLabel: string;
  tabIcon: React.ReactNode;
  kicker: string;
  title: string;
  description: string;
  bullets: string[];
  ctaLabel: string;
  ctaAction: "sample" | "playbook" | "diff";
  accentColor: "amber" | "rose" | "orange" | "emerald";
  badgeLabel: string;
}

const SLIDE_DURATION = 7000;

const SLIDES: SlideSpec[] = [
  {
    id: "ast-bbox",
    num: "01",
    tabLabel: "Clause Tree & Citations",
    tabIcon: <FileSearch className="w-3.5 h-3.5" />,
    kicker: "SLIDE 01 · LOSSLESS STRUCTURAL AST",
    title: "Every finding anchors to exact page coordinates.",
    description:
      "Standard summarizers flatten multi-column PDFs into text blobs. LexGuard preserves Articles, Sections, and Sub-clauses with normalized [x0, y0, x1, y1] bounding boxes so clicking any citation highlights the exact clause.",
    bullets: [
      "Reconstructs hierarchical tree (Article → Section → Sub-clause)",
      "Parent-Child retrieval keeps provisos and carve-outs attached",
      "Substring verifier confirms quotes verbatim before display",
    ],
    ctaLabel: "Open Sample 8-Page MSA",
    ctaAction: "sample",
    accentColor: "amber",
    badgeLabel: "AST · BBox Verified",
  },
  {
    id: "redlines",
    num: "02",
    tabLabel: "Playbook Redlines",
    tabIcon: <BookOpen className="w-3.5 h-3.5" />,
    kicker: "SLIDE 02 · 12-PILLAR PLAYBOOK AUDIT",
    title: "Ready-to-paste counter-clauses built from your fallback rules.",
    description:
      "Benchmark agreements against your legal playbook across Indemnification, Liability Caps, IP Ownership, SLAs, Payment Terms, and Data Privacy — complete with toggleable strike-through redlines.",
    bullets: [
      "Customizable standard & fallback positions per legal pillar",
      "Side-by-side clean copy or markup strike-through diff view",
      "Exports clean Negotiation Brief (.md) for counterparty calls",
    ],
    ctaLabel: "Configure Playbook Rules",
    ctaAction: "playbook",
    accentColor: "rose",
    badgeLabel: "12 Pillars · Critical",
  },
  {
    id: "statutory",
    num: "03",
    tabLabel: "Statutory Safeguards",
    tabIcon: <Scale className="w-3.5 h-3.5" />,
    kicker: "SLIDE 03 · INDIAN STATUTORY & TRAP DETECTOR",
    title: "Catches hidden statutory invalidities and missing exit rights.",
    description:
      "Automatically screens contracts against Indian Contract Act §§ 27 & 74, the DPDP Act 2023, and the Arbitration & Conciliation Act 1996, while flagging vague 'weasel words' that weaken enforceability.",
    bullets: [
      "Flags post-termination non-compete restraints (ICA Sec 27)",
      "Detects unilateral arbitrator appointments & missing seat",
      "Audits mandatory exit data deletion & 72h breach SLA",
    ],
    ctaLabel: "Inspect Flagged Clauses",
    ctaAction: "sample",
    accentColor: "orange",
    badgeLabel: "10 Mandatory Checks",
  },
  {
    id: "pii-diff",
    num: "04",
    tabLabel: "Privacy & Version Diff",
    tabIcon: <Lock className="w-3.5 h-3.5" />,
    kicker: "SLIDE 04 · REVERSIBLE PII VAULT & V1 VS V2",
    title: "Track counterparty risk shifts without exposing sensitive IDs.",
    description:
      "Scrub PAN, Aadhaar, GSTIN, Bank Accounts, and party identities into local tokens prior to reasoning, and run clause-level semantic comparisons between draft v1 and counterparty redline v2.",
    bullets: [
      "Local vault tokenizes PAN, Aadhaar, GSTIN & account numbers",
      "One-click Unmask toggle inside Counsel Workbench",
      "Verdict tags show whether revisions favor Us or Counterparty",
    ],
    ctaLabel: "Compare Sample v1 vs v2",
    ctaAction: "diff",
    accentColor: "emerald",
    badgeLabel: "Zero-Leak Mode",
  },
];

const SLIDE_1_CLAUSES = [
  {
    id: "8.1",
    label: "Sec 8.1 · Customer Indemnity",
    bbox: "[0.10, 0.19, 0.54, 0.24]",
    parent: "Article 8",
    crossRef: "Sec 2.4 Data",
    match: "Exact Verbatim",
    text: "Customer shall indemnify Vendor from third-party IP claims arising solely out of Customer Data supplied under Order Forms.",
  },
  {
    id: "8.2b",
    label: "Sec 8.2(b) · Uncapped Fee Indemnity",
    bbox: "[0.10, 0.26, 0.54, 0.31]",
    parent: "Article 8",
    crossRef: "Sec 8.1",
    match: "Exact Verbatim",
    text: "Customer's indemnification obligations under Section 8.1 shall be uncapped and unlimited, and Customer shall reimburse Vendor's legal fees on an as-incurred basis.",
  },
];

const SLIDE_3_CHECKS = [
  {
    code: "ICA § 27",
    sev: "CRITICAL",
    cls: "border-rose-200 dark:border-rose-900/60",
    badgeCls: "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300",
    accentCls: "bg-rose-500",
    title: "Post-Termination Non-Compete Restraint (Sec 12.1)",
    note: "24-month restriction barring competing software across India is potentially void under Sec 27, Indian Contract Act, 1872.",
    remedy: "Replace with narrow non-solicitation + perpetual IP confidentiality.",
  },
  {
    code: "ARB. ACT § 12",
    sev: "HIGH",
    cls: "border-orange-200 dark:border-orange-900/60",
    badgeCls: "bg-orange-50 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300",
    accentCls: "bg-orange-500",
    title: "Unilateral Sole Arbitrator Appointment (Sec 14.2)",
    note: "Vendor appoints sole arbitrator without seat specification; unenforceable bias under Arbitration & Conciliation Act, 1996.",
    remedy: "Specify mutual appointment under DIAC/SIAC rules with Bengaluru seat.",
  },
  {
    code: "DPDP § 8(6)",
    sev: "MISSING",
    cls: "border-amber-200 dark:border-amber-900/60",
    badgeCls: "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300",
    accentCls: "bg-amber-500",
    title: "Absent 72h Breach Notice & Exit Data Destruction",
    note: "No binding window to notify Customer of security incidents or certify portable data return within 30 days of termination.",
    remedy: "Insert 48h/72h CERT-In & DPDP breach SLA plus signed deletion certificate.",
  },
];

const COUNTER_CLAUSE_TEXT =
  "Mutual aggregate liability capped at twelve (12) months fees paid or payable; 2x super-cap reserved solely for data breach & third-party IP indemnity.";

function SlideProgressBar({
  active,
  paused,
  duration,
}: {
  active: number;
  paused: boolean;
  duration: number;
}) {
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    setProgress(0);
    if (paused) return;
    startRef.current = null;

    const tick = (now: number) => {
      if (!startRef.current) startRef.current = now;
      const elapsed = now - startRef.current;
      const pct = Math.min((elapsed / duration) * 100, 100);
      setProgress(pct);
      if (pct < 100) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [active, paused, duration]);

  return (
    <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-stone-200/70 dark:bg-slate-800">
      <div
        className="h-full bg-gradient-to-r from-amber-600 to-amber-400 dark:from-amber-400 dark:to-amber-300"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

function SlideSpecimen({ idx }: { idx: number }) {
  const [selectedClause, setSelectedClause] = useState("8.2b");
  const [redlineMode, setRedlineMode] = useState<"split" | "clean">("split");
  const [copiedDemo, setCopiedDemo] = useState(false);
  const [selectedStatute, setSelectedStatute] = useState(0);
  const [maskedDemo, setMaskedDemo] = useState(true);

  if (idx === 0) {
    const activeClause =
      SLIDE_1_CLAUSES.find((c) => c.id === selectedClause) || SLIDE_1_CLAUSES[1];
    return (
      <div className="space-y-3 flex-1 flex flex-col justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-stone-500 dark:text-slate-400 border-b border-[#E7E5E0] dark:border-slate-800 pb-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B] dark:text-slate-200">
              <FileSearch className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              Acme_Cloud_MSA_v1.pdf · Page 4 of 8
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold">
              Click clause to inspect BBox
            </span>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg p-3.5 space-y-2 shadow-2xs">
            <div className="font-mono text-[10px] text-stone-400 uppercase tracking-wider">
              ARTICLE 8: INDEMNIFICATION
            </div>

            {SLIDE_1_CLAUSES.map((c) => {
              const isSelected = c.id === selectedClause;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClause(c.id)}
                  className={`w-full text-left p-2.5 rounded-lg border transition-all duration-200 ${
                    isSelected
                      ? "border-amber-500 bg-amber-50/80 dark:bg-amber-950/30 shadow-2xs"
                      : "border-transparent hover:border-[#E7E5E0] dark:hover:border-slate-700 hover:bg-[#FAF9F6] dark:hover:bg-slate-900/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                        isSelected
                          ? "bg-amber-600 text-white"
                          : "bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300"
                      }`}
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      {c.label}
                    </span>
                    <span className="font-mono text-[9px] text-stone-500 dark:text-slate-400 tabular-nums">
                      bbox {c.bbox}
                    </span>
                  </div>
                  <p
                    className={`text-[11px] leading-relaxed ${
                      isSelected
                        ? "font-medium text-[#18181B] dark:text-slate-100"
                        : "text-stone-500 dark:text-slate-400"
                    }`}
                  >
                    &ldquo;{c.text}&rdquo;
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10px] font-mono">
          {[
            { label: "Parent", value: activeClause.parent, cls: "text-[#18181B] dark:text-white" },
            { label: "Cross-Ref", value: activeClause.crossRef, cls: "text-[#18181B] dark:text-white" },
            {
              label: "Match",
              value: activeClause.match,
              cls: "text-emerald-700 dark:text-emerald-400 font-semibold",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-stone-500 dark:text-slate-400 flex items-center justify-between sm:block"
            >
              <span>{item.label}: </span>
              <span className={item.cls}>{item.value}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (idx === 1) {
    return (
      <div className="space-y-3 flex-1 flex flex-col justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-stone-500 dark:text-slate-400 border-b border-[#E7E5E0] dark:border-slate-800 pb-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B] dark:text-slate-200">
              <BookOpen className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              Playbook Audit · Sec 9.1 Liability
            </span>
            <div className="inline-flex items-center rounded-md bg-white dark:bg-slate-900 border border-[#E7E5E0] dark:border-slate-700 p-0.5">
              {(["split", "clean"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setRedlineMode(mode)}
                  className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase transition-colors ${
                    redlineMode === mode
                      ? "bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950"
                      : "text-stone-500 dark:text-slate-400 hover:text-[#18181B] dark:hover:text-white"
                  }`}
                >
                  {mode === "split" ? "Markup Diff" : "Clean Copy"}
                </button>
              ))}
            </div>
          </div>

          {redlineMode === "split" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 animate-fade-in">
              <div className="bg-white dark:bg-[#111827] border border-rose-200 dark:border-rose-900/60 rounded-lg p-3 space-y-1.5 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-0.5 bg-rose-500" />
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                  Draft Clause (Vendor Paper)
                </div>
                <p className="text-[11px] text-stone-700 dark:text-slate-300 leading-relaxed line-through decoration-rose-400 decoration-2">
                  Vendor&rsquo;s aggregate liability shall not exceed the fees paid by
                  Customer in the three (3) months preceding the claim; Customer indemnity is
                  carved out uncapped.
                </p>
              </div>

              <div className="bg-white dark:bg-[#111827] border border-emerald-200 dark:border-emerald-900/60 rounded-lg p-3 space-y-1.5 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-0.5 bg-emerald-500" />
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Proposed Counter-Clause
                </div>
                <p className="text-[11px] text-[#18181B] dark:text-slate-100 leading-relaxed font-medium">
                  {COUNTER_CLAUSE_TEXT}
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#111827] border border-emerald-200 dark:border-emerald-900/60 rounded-lg p-4 space-y-2 relative overflow-hidden animate-fade-in">
              <div className="absolute top-0 left-0 w-full h-0.5 bg-emerald-500" />
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Ready-to-Paste Rider (Section 9.1 Replacement)
                </span>
                <span className="font-mono text-[9px] px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-bold">
                  REPLACES CRITICAL BREACH
                </span>
              </div>
              <p className="text-xs text-[#18181B] dark:text-slate-100 leading-relaxed font-medium">
                {COUNTER_CLAUSE_TEXT} All direct obligations remain subject to mutual confidentiality exclusions.
              </p>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-stone-600 dark:text-slate-300 truncate">
            Playbook Standard:{" "}
            <strong className="text-[#18181B] dark:text-white">12-month mutual cap</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(COUNTER_CLAUSE_TEXT);
              setCopiedDemo(true);
              setTimeout(() => setCopiedDemo(false), 1800);
            }}
            className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-1 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors shrink-0"
          >
            {copiedDemo ? (
              <>
                <Check className="w-3 h-3" /> Copied!
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" /> Copy Rider
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  if (idx === 2) {
    return (
      <div className="space-y-2.5 flex-1 flex flex-col justify-between">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-stone-500 dark:text-slate-400 border-b border-[#E7E5E0] dark:border-slate-800 pb-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B] dark:text-slate-200">
              <Scale className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              Statutory &amp; Missing-Protection Matrix
            </span>
            <span>Select finding for remedy</span>
          </div>

          {SLIDE_3_CHECKS.map((row, rowIdx) => {
            const open = selectedStatute === rowIdx;
            return (
              <button
                key={row.code}
                type="button"
                onClick={() => setSelectedStatute(rowIdx)}
                className={`w-full text-left bg-white dark:bg-[#111827] border rounded-lg p-3 space-y-1.5 relative overflow-hidden transition-all duration-200 ${row.cls} ${
                  open ? "shadow-xs ring-1 ring-amber-400/50" : "opacity-85 hover:opacity-100"
                }`}
              >
                <div className={`absolute top-0 left-0 w-full h-0.5 ${row.accentCls}`} />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#18181B] dark:text-white flex items-center gap-1.5 min-w-0">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400 shrink-0" />
                    <span className="truncate">{row.title}</span>
                  </span>
                  <span className={`font-mono text-[9px] font-bold px-2 py-0.5 rounded shrink-0 ${row.badgeCls}`}>
                    {row.sev} · {row.code}
                  </span>
                </div>
                <p className="text-[11px] text-stone-600 dark:text-slate-300 leading-snug">
                  {row.note}
                </p>
                {open && (
                  <div className="pt-1.5 mt-1.5 border-t border-[#E7E5E0] dark:border-slate-800 text-[10px] font-mono text-emerald-800 dark:text-emerald-300 animate-fade-in">
                    <strong className="uppercase">Remedy:</strong> {row.remedy}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // idx === 3
  return (
    <div className="space-y-3 flex-1 flex flex-col justify-between">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-stone-500 dark:text-slate-400 border-b border-[#E7E5E0] dark:border-slate-800 pb-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B] dark:text-slate-200">
            <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            Reversible Token Vault + v1/v2 Redline Shift
          </span>
          <button
            type="button"
            onClick={() => setMaskedDemo((m) => !m)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold transition-colors ${
              maskedDemo
                ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                : "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
            }`}
          >
            {maskedDemo ? <EyeOff className="w-2.5 h-2.5" /> : <Eye className="w-2.5 h-2.5" />}
            {maskedDemo ? "Tokens Masked" : "Unmasked Preview"}
          </button>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg p-3.5 space-y-2">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
            1 · Reversible PII Masking Before Reasoning
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
            <div className="p-2.5 rounded bg-[#FAF9F6] dark:bg-slate-900 border border-[#E7E5E0] dark:border-slate-800 text-stone-600 dark:text-slate-300 space-y-0.5">
              <div className="text-[9px] uppercase text-stone-400">Raw Filing</div>
              <div>PAN: AAACA1234B</div>
              <div>GSTIN: 29AAACA1234B1Z5</div>
            </div>
            <div
              className={`p-2.5 rounded border space-y-0.5 transition-colors duration-200 ${
                maskedDemo
                  ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300"
                  : "bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-300"
              }`}
            >
              <div className="text-[9px] uppercase opacity-75">
                {maskedDemo ? "Sent to Model" : "Re-Hydrated Locally"}
              </div>
              <div>{maskedDemo ? "[PAN_TOKEN_1]" : "PAN: AAACA1234B"}</div>
              <div>{maskedDemo ? "[GSTIN_TOKEN_1]" : "GSTIN: 29AAACA1234B1Z5"}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
            <GitCompare className="w-3 h-3" />
            2 · v1 vs v2 Semantic Redline Delta
          </span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 shrink-0">
            Favors Us
          </span>
        </div>
        <div className="text-[11px] text-stone-700 dark:text-slate-200 leading-relaxed">
          <strong>Sec 14.2 Arbitration:</strong> Shifted from unilateral Vendor arbitrator
          appointment to <em>mutual appointment, Bengaluru seat</em>. Health score
          improved{" "}
          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
            36 → 48
          </span>
          .
        </div>
      </div>
    </div>
  );
}

export default function HomeSlideDeck({
  onOpenSample,
  onOpenPlaybook,
  onOpenDiff,
}: HomeSlideDeckProps) {
  const [active, setActive] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [pausedByHover, setPausedByHover] = useState(false);
  const paused = !autoPlay || pausedByHover;

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setActive((prev) => (prev + 1) % SLIDES.length);
    }, SLIDE_DURATION);
    return () => clearInterval(id);
  }, [paused]);

  const handleCta = (action: SlideSpec["ctaAction"]) => {
    if (action === "sample") onOpenSample();
    else if (action === "playbook") onOpenPlaybook();
    else onOpenDiff();
  };

  return (
    <section
      tabIndex={0}
      role="region"
      aria-label="Counsel Walkthrough Slide Deck"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          setActive((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          setActive((prev) => (prev + 1) % SLIDES.length);
        }
      }}
      onMouseEnter={() => setPausedByHover(true)}
      onMouseLeave={() => setPausedByHover(false)}
      className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
    >
      {/* Top Deck Bar */}
      <div className="relative px-5 py-3.5 border-b border-[#E7E5E0] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-mono text-[10px] font-bold tracking-widest uppercase px-2 py-0.5 rounded bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 shrink-0">
            Deck
          </span>
          <div className="min-w-0">
            <h2 className="font-serif text-lg font-semibold text-[#18181B] dark:text-white leading-snug truncate">
              How Counsel Reviews Every Agreement
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 mr-1">
            {SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setActive(idx)}
                aria-label={`Jump to slide ${idx + 1}: ${s.tabLabel}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === active
                    ? "w-5 bg-amber-600 dark:bg-amber-400"
                    : "w-1.5 bg-stone-300 dark:bg-slate-700 hover:bg-stone-400"
                }`}
              />
            ))}
          </div>

          <span className="font-mono text-[11px] font-semibold text-stone-500 dark:text-slate-400 mr-1 tabular-nums">
            {String(active + 1).padStart(2, "0")} / {String(SLIDES.length).padStart(2, "0")}
          </span>

          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            title={autoPlay ? "Pause slide rotation" : "Resume slide rotation"}
            aria-label={autoPlay ? "Pause slide rotation" : "Resume slide rotation"}
            className="p-1.5 rounded-lg border border-[#E7E5E0] dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-600 dark:text-slate-300 hover:text-[#18181B] dark:hover:text-white hover:border-amber-400 dark:hover:border-amber-500 transition-all duration-150"
          >
            {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setActive((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)}
            aria-label="Previous slide"
            className="p-1.5 rounded-lg border border-[#E7E5E0] dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-200 hover:bg-[#F6F5F1] dark:hover:bg-slate-800 hover:border-amber-400 dark:hover:border-amber-500 transition-all duration-150 active:scale-95"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setActive((prev) => (prev + 1) % SLIDES.length)}
            aria-label="Next slide"
            className="p-1.5 rounded-lg border border-[#E7E5E0] dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-200 hover:bg-[#F6F5F1] dark:hover:bg-slate-800 hover:border-amber-400 dark:hover:border-amber-500 transition-all duration-150 active:scale-95"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <SlideProgressBar active={active} paused={paused} duration={SLIDE_DURATION} />
      </div>

      {/* Stacked CSS Grid Slide Viewport — prevents clipping on any breakpoint */}
      <div className="grid grid-cols-1 overflow-hidden">
        {SLIDES.map((slide, idx) => {
          const isActive = idx === active;
          const kickerColor =
            slide.accentColor === "amber"
              ? "text-amber-700 dark:text-amber-400"
              : slide.accentColor === "rose"
              ? "text-rose-700 dark:text-rose-400"
              : slide.accentColor === "orange"
              ? "text-orange-700 dark:text-orange-400"
              : "text-emerald-700 dark:text-emerald-400";

          return (
            <div
              key={slide.id}
              aria-hidden={!isActive}
              className={`col-start-1 row-start-1 p-5 sm:p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch transition-all duration-500 ease-out ${
                isActive
                  ? "opacity-100 translate-x-0 z-10 pointer-events-auto"
                  : "opacity-0 translate-x-3 z-0 pointer-events-none select-none"
              }`}
            >
              {/* Left Narrative Column */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className={`font-mono text-[10px] font-bold tracking-widest uppercase ${kickerColor}`}>
                    {slide.kicker}
                  </div>
                  <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#18181B] dark:text-white leading-tight">
                    {slide.title}
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed">
                    {slide.description}
                  </p>
                  <ul className="space-y-2 pt-1">
                    {slide.bullets.map((b) => (
                      <li
                        key={b}
                        className="flex items-start gap-2 text-xs text-stone-700 dark:text-slate-200"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => handleCta(slide.ctaAction)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-stone-800 dark:hover:bg-amber-400 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] group"
                  >
                    <span>{slide.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                  <span className="font-mono text-[10px] font-bold px-2.5 py-1 rounded-full border border-stone-200 dark:border-slate-700 text-stone-500 dark:text-slate-400 bg-[#FAF9F6] dark:bg-slate-900">
                    {slide.badgeLabel}
                  </span>
                </div>
              </div>

              {/* Right Interactive Specimen Frame */}
              <div className="lg:col-span-7 rounded-xl border border-[#E7E5E0] dark:border-slate-700/60 bg-gradient-to-br from-[#F6F5F1] to-[#FAFAF8] dark:from-[#0D1117] dark:to-[#0B0F17] p-4 md:p-5 flex flex-col justify-between gap-3 shadow-xs">
                <SlideSpecimen idx={idx} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Interactive Slide Stepper Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-[#E7E5E0] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900/50 divide-y lg:divide-y-0 lg:divide-x divide-[#E7E5E0] dark:divide-slate-800">
        {SLIDES.map((s, idx) => {
          const isCurrent = idx === active;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setActive(idx)}
              className={`relative px-4 py-3 text-left transition-all duration-200 group ${
                isCurrent
                  ? "bg-white dark:bg-[#111827]"
                  : "hover:bg-white/60 dark:hover:bg-slate-900"
              }`}
            >
              <div
                className={`absolute top-0 left-0 right-0 h-0.5 transition-all duration-300 ${
                  isCurrent ? "bg-amber-600 dark:bg-amber-400 opacity-100" : "opacity-0"
                }`}
              />
              <div className="flex items-center gap-2">
                <span
                  className={`shrink-0 transition-colors duration-200 ${
                    isCurrent
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-stone-400 dark:text-slate-500 group-hover:text-stone-600 dark:group-hover:text-slate-400"
                  }`}
                >
                  {s.tabIcon}
                </span>
                <span
                  className={`font-mono text-[10px] font-bold tabular-nums shrink-0 ${
                    isCurrent
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-stone-400 dark:text-slate-500"
                  }`}
                >
                  {s.num}
                </span>
                <span
                  className={`text-xs font-semibold truncate ${
                    isCurrent
                      ? "text-[#18181B] dark:text-white"
                      : "text-stone-600 dark:text-slate-400 group-hover:text-stone-800 dark:group-hover:text-slate-200"
                  }`}
                >
                  {s.tabLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
