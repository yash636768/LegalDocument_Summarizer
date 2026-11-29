"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileSearch,
  GitCompare,
  Lock,
  Pause,
  Play,
  Scale,
  ShieldAlert,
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
  kicker: string;
  title: string;
  description: string;
  bullets: string[];
  ctaLabel: string;
  ctaAction: "sample" | "playbook" | "diff";
}

const SLIDES: SlideSpec[] = [
  {
    id: "ast-bbox",
    num: "01",
    tabLabel: "Clause Tree & Citations",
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
  },
  {
    id: "redlines",
    num: "02",
    tabLabel: "Playbook Redlines",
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
  },
  {
    id: "statutory",
    num: "03",
    tabLabel: "Statutory Safeguards",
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
  },
  {
    id: "pii-diff",
    num: "04",
    tabLabel: "Privacy & Version Diff",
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
  },
];

export default function HomeSlideDeck({
  onOpenSample,
  onOpenPlaybook,
  onOpenDiff,
}: HomeSlideDeckProps) {
  const [active, setActive] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [pausedByHover, setPausedByHover] = useState(false);

  useEffect(() => {
    if (!autoPlay || pausedByHover) return;
    const id = setInterval(() => {
      setActive((prev) => (prev + 1) % SLIDES.length);
    }, 6500);
    return () => clearInterval(id);
  }, [autoPlay, pausedByHover]);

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
      {/* Top Deck Bar — aligned title + interactive slide controls */}
      <div className="px-6 py-4 border-b border-[#E7E5E0] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900/60 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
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

        <div className="flex items-center gap-2 shrink-0 self-start md:self-auto">
          <span className="font-mono text-[11px] font-semibold text-stone-500 dark:text-slate-400 mr-1 tabular-nums">
            {String(active + 1).padStart(2, "0")} / {String(SLIDES.length).padStart(2, "0")}
          </span>

          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            title={autoPlay ? "Pause slide rotation" : "Resume slide rotation"}
            className="p-1.5 rounded-lg border border-[#E7E5E0] dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-600 dark:text-slate-300 hover:text-[#18181B] dark:hover:text-white transition-colors"
          >
            {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setActive((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)}
            aria-label="Previous slide"
            className="p-1.5 rounded-lg border border-[#E7E5E0] dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-200 hover:bg-[#F6F5F1] dark:hover:bg-slate-800 transition-all active:scale-95"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setActive((prev) => (prev + 1) % SLIDES.length)}
            aria-label="Next slide"
            className="p-1.5 rounded-lg border border-[#E7E5E0] dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-200 hover:bg-[#F6F5F1] dark:hover:bg-slate-800 transition-all active:scale-95"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontal Sliding Viewport */}
      <div className="overflow-hidden">
        <div
          className="flex transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${active * 100}%)` }}
        >
          {SLIDES.map((slide, idx) => (
            <div
              key={slide.id}
              className="w-full shrink-0 p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch"
            >
              {/* Left Narrative Column */}
              <div className="lg:col-span-5 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="font-mono text-[10px] font-bold tracking-widest uppercase text-amber-800 dark:text-amber-400">
                    {slide.kicker}
                  </div>
                  <h3 className="font-serif text-2xl font-semibold text-[#18181B] dark:text-white leading-tight">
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

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleCta(slide.ctaAction)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-stone-800 dark:hover:bg-amber-400 transition-all duration-200 hover:translate-x-0.5 active:scale-[0.98]"
                  >
                    <span>{slide.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Right Authentic Legal Specimen Frame */}
              <div className="lg:col-span-7 rounded-xl border border-[#E7E5E0] dark:border-slate-800 bg-[#F6F5F1] dark:bg-[#0B0F17] p-4 md:p-5 flex flex-col justify-between">
                {idx === 0 && (
                  <div className="space-y-3 my-auto">
                    <div className="flex items-center justify-between text-[10px] font-mono text-stone-500 dark:text-slate-400 border-b border-[#E7E5E0] dark:border-slate-800 pb-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B] dark:text-slate-200">
                        <FileSearch className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                        Acme_Cloud_MSA_v1.pdf · Page 4 of 8
                      </span>
                      <span>Verified Quote (100%)</span>
                    </div>

                    <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg p-4 space-y-2.5 shadow-2xs">
                      <div className="font-mono text-[10px] text-stone-400 uppercase tracking-wider">
                        ARTICLE 8: INDEMNIFICATION
                      </div>
                      <p className="text-[11px] text-stone-500 dark:text-slate-400 leading-relaxed">
                        8.1 Customer Indemnity. Customer shall indemnify Vendor from all claims arising
                        out of Customer Data or Customer&rsquo;s use of the Services.
                      </p>
                      <div className="p-2.5 rounded-md border-2 border-amber-500/80 bg-amber-50/70 dark:bg-amber-950/30 relative">
                        <span className="inline-block font-mono text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-600 text-white mb-1">
                          Sec 8.2(b) · bbox [0.10, 0.26, 0.54, 0.28]
                        </span>
                        <p className="text-[11px] font-medium text-[#18181B] dark:text-slate-100 leading-relaxed">
                          &ldquo;Customer&rsquo;s indemnification obligations under Section 8.1 shall
                          be uncapped and unlimited, and Customer shall reimburse Vendor&rsquo;s
                          legal fees on an as-incurred basis.&rdquo;
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[10px] font-mono">
                      <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-stone-600 dark:text-slate-300">
                        Parent: <strong className="text-[#18181B] dark:text-white">Article 8</strong>
                      </div>
                      <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-stone-600 dark:text-slate-300">
                        Cross-Ref: <strong className="text-[#18181B] dark:text-white">Sec 8.1</strong>
                      </div>
                      <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                        Match: Exact Verbatim
                      </div>
                    </div>
                  </div>
                )}

                {idx === 1 && (
                  <div className="space-y-3 my-auto">
                    <div className="flex items-center justify-between text-[10px] font-mono text-stone-500 dark:text-slate-400 border-b border-[#E7E5E0] dark:border-slate-800 pb-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B] dark:text-slate-200">
                        <BookOpen className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                        Playbook Audit · Sec 9.1 Limitation of Liability
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-bold">
                        CRITICAL DEVIATION
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="bg-white dark:bg-[#111827] border border-rose-200 dark:border-rose-900/60 rounded-lg p-3 space-y-1.5">
                        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                          Draft Clause (Vendor Paper)
                        </div>
                        <p className="text-[11px] text-stone-700 dark:text-slate-300 leading-relaxed line-through decoration-rose-400">
                          Vendor&rsquo;s aggregate liability shall not exceed the fees paid by
                          Customer in the three (3) months preceding the claim; Customer indemnity is
                          carved out uncapped.
                        </p>
                      </div>

                      <div className="bg-white dark:bg-[#111827] border border-emerald-200 dark:border-emerald-900/60 rounded-lg p-3 space-y-1.5">
                        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Proposed Counter-Clause
                        </div>
                        <p className="text-[11px] text-[#18181B] dark:text-slate-100 leading-relaxed font-medium">
                          Mutual aggregate liability capped at twelve (12) months fees paid or
                          payable; 2x super-cap reserved solely for data breach &amp; IP indemnity.
                        </p>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between text-[11px]">
                      <span className="text-stone-600 dark:text-slate-300">
                        Playbook Standard: <strong className="text-[#18181B] dark:text-white">12-month mutual cap</strong>
                      </span>
                      <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                        Copyable Markup Ready
                      </span>
                    </div>
                  </div>
                )}

                {idx === 2 && (
                  <div className="space-y-2.5 my-auto">
                    <div className="flex items-center justify-between text-[10px] font-mono text-stone-500 dark:text-slate-400 border-b border-[#E7E5E0] dark:border-slate-800 pb-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B] dark:text-slate-200">
                        <Scale className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                        Statutory &amp; Missing-Protection Matrix
                      </span>
                      <span>10 Mandatory Checks</span>
                    </div>

                    {[
                      {
                        code: "ICA § 27",
                        sev: "CRITICAL",
                        cls: "border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#111827]",
                        badgeCls: "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300",
                        title: "Post-Termination Non-Compete Restraint (Sec 12.1)",
                        note: "24-month restriction barring competing software across India is potentially void under Sec 27, Indian Contract Act, 1872.",
                      },
                      {
                        code: "ARB. ACT § 12",
                        sev: "HIGH",
                        cls: "border-orange-200 dark:border-orange-900/60 bg-white dark:bg-[#111827]",
                        badgeCls: "bg-orange-50 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300",
                        title: "Unilateral Sole Arbitrator Appointment (Sec 14.2)",
                        note: "Vendor appoints sole arbitrator without seat specification; unenforceable bias under Arbitration & Conciliation Act, 1996.",
                      },
                      {
                        code: "DPDP § 8(6)",
                        sev: "MISSING",
                        cls: "border-amber-200 dark:border-amber-900/60 bg-white dark:bg-[#111827]",
                        badgeCls: "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300",
                        title: "Absent 72h Breach Notice & Exit Data Destruction",
                        note: "No binding window to notify Customer of security incidents or certify portable data return within 30 days of termination.",
                      },
                    ].map((row) => (
                      <div
                        key={row.code}
                        className={`border rounded-lg p-3 space-y-1 ${row.cls}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#18181B] dark:text-white flex items-center gap-1.5">
                            <ShieldAlert className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400 shrink-0" />
                            {row.title}
                          </span>
                          <span className={`font-mono text-[9px] font-bold px-2 py-0.5 rounded shrink-0 ${row.badgeCls}`}>
                            {row.sev} · {row.code}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-600 dark:text-slate-300 leading-snug">
                          {row.note}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {idx === 3 && (
                  <div className="space-y-3 my-auto">
                    <div className="flex items-center justify-between text-[10px] font-mono text-stone-500 dark:text-slate-400 border-b border-[#E7E5E0] dark:border-slate-800 pb-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#18181B] dark:text-slate-200">
                        <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        Reversible Token Vault + v1/v2 Redline Shift
                      </span>
                      <span>Zero-Leak Mode</span>
                    </div>

                    <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg p-3.5 space-y-2">
                      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                        1 · Reversible PII Masking Before Reasoning
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                        <div className="p-2 rounded bg-[#FAF9F6] dark:bg-slate-900 border border-[#E7E5E0] dark:border-slate-800 text-stone-600 dark:text-slate-300">
                          PAN: AAACA1234B<br />
                          GSTIN: 29AAACA1234B1Z5
                        </div>
                        <div className="p-2 rounded bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300">
                          [PAN_TOKEN_1]<br />
                          [GSTIN_TOKEN_1]
                        </div>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-lg p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                          <GitCompare className="w-3 h-3" />
                          2 · v1 vs v2 Semantic Redline Delta
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                          Favors Us
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-700 dark:text-slate-200 leading-relaxed">
                        <strong>Sec 14.2 Arbitration:</strong> Shifted from unilateral Vendor arbitrator
                        appointment to <em>mutual appointment, Bengaluru seat</em>. Health score
                        improved <span className="font-mono font-bold">36 → 48</span>.
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Interactive Slide Stepper Tabs — equal 4-column aligned navigation */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-[#E7E5E0] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900/50 divide-y lg:divide-y-0 lg:divide-x divide-[#E7E5E0] dark:divide-slate-800">
        {SLIDES.map((s, idx) => {
          const isCurrent = idx === active;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setActive(idx)}
              className={`relative px-4 py-3 text-left transition-colors duration-200 ${
                isCurrent
                  ? "bg-white dark:bg-[#111827]"
                  : "hover:bg-white/60 dark:hover:bg-slate-900"
              }`}
            >
              {/* Top active hairline accent bar */}
              <div
                className={`absolute top-0 left-0 right-0 h-0.5 transition-all duration-300 ${
                  isCurrent ? "bg-amber-600 dark:bg-amber-400 opacity-100" : "opacity-0"
                }`}
              />
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono text-[10px] font-bold tabular-nums ${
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
                      : "text-stone-600 dark:text-slate-400"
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
