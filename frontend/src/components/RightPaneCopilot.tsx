"use client";

import React, { useMemo, useState, useEffect, useRef } from "react";
import {
  Activity,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileWarning,
  Loader2,
  MessageSquare,
  Send,
  ShieldAlert,
  Trash2,
  Wand2,
} from "lucide-react";
import type {
  AuditReportResponse,
  CitationPill,
  HighlightTarget,
  RiskLevel,
} from "@/types/contract";
import { api } from "@/lib/api";

interface RightPaneCopilotProps {
  widthPct: number;
  docId: string;
  audit: AuditReportResponse | null;
  loading: boolean;
  privacyUnmask: boolean;
  summaryDepth: "concise" | "detailed" | "bulleted";
  onChangeDepth: (d: "concise" | "detailed" | "bulleted") => void;
  onJumpToClause: (target: HighlightTarget) => void;
  onNotify: (msg: string) => void;
}

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
  mode?: string;
  citations?: CitationPill[];
}

const RISK_BADGE: Record<RiskLevel, string> = {
  Critical: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  High: "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800",
  Medium: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  Low: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
};

export default function RightPaneCopilot({
  widthPct,
  docId,
  audit,
  loading,
  privacyUnmask,
  summaryDepth,
  onChangeDepth,
  onJumpToClause,
  onNotify,
}: RightPaneCopilotProps) {
  const [activeTab, setActiveTab] = useState<"brief" | "audit" | "obligations" | "chat">("brief");
  const [riskFilter, setRiskFilter] = useState<"All" | "CriticalHigh" | "Medium" | "Low">("All");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [reviewedIds, setReviewedIds] = useState<Record<string, boolean>>({});
  const [markupView, setMarkupView] = useState<Record<string, boolean>>({});
  const [oblOwnerFilter, setOblOwnerFilter] = useState<string>("All");
  const [checkedObls, setCheckedObls] = useState<Record<string, boolean>>({});
  const [oblSortAsc, setOblSortAsc] = useState(true);

  const [chatMode, setChatMode] = useState<"fact_lookup" | "what_if">("fact_lookup");
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [streaming, setStreaming] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const findings = useMemo(() => audit?.findings || [], [audit]);

  const riskCounts = useMemo(() => {
    const counts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    for (const f of findings) counts[f.risk_level] = (counts[f.risk_level] || 0) + 1;
    return counts;
  }, [findings]);

  const reviewedCount = useMemo(
    () => findings.filter((f) => reviewedIds[f.finding_id]).length,
    [findings, reviewedIds]
  );

  const filteredFindings = useMemo(() => {
    if (riskFilter === "CriticalHigh") {
      return findings.filter((f) => f.risk_level === "Critical" || f.risk_level === "High");
    }
    if (riskFilter === "Medium") return findings.filter((f) => f.risk_level === "Medium");
    if (riskFilter === "Low") return findings.filter((f) => f.risk_level === "Low");
    return findings;
  }, [findings, riskFilter]);

  const sortedObligations = useMemo(() => {
    let list = [...(audit?.obligations || [])];
    if (oblOwnerFilter !== "All") {
      list = list.filter((o) => o.owner === oblOwnerFilter);
    }
    list.sort((a, b) => {
      const da = a.deadline_days ?? 999;
      const db = b.deadline_days ?? 999;
      return oblSortAsc ? da - db : db - da;
    });
    return list;
  }, [audit, oblSortAsc, oblOwnerFilter]);

  const copyText = (id: string, text: string, label = "Counter-clause copied to clipboard") => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    onNotify(label);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const toggleReviewed = (id: string) => {
    setReviewedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const sendChat = async (promptText?: string) => {
    const q = (promptText ?? chatInput).trim();
    if (!q || !docId || streaming) return;
    if (!promptText) setChatInput("");

    const userMsg: ChatMsg = { role: "user", content: q, mode: chatMode };
    setMessages((prev) => [...prev, userMsg, { role: "assistant", content: "", mode: chatMode }]);
    setStreaming(true);

    try {
      await api.streamChat(
        { doc_id: docId, query: q, mode: chatMode, pii_unmask: privacyUnmask },
        (tok) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            next[next.length - 1] = { ...last, content: last.content + tok };
            return next;
          });
        },
        (citations) => {
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            next[next.length - 1] = { ...last, citations };
            return next;
          });
        }
      );
    } catch {
      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = {
          role: "assistant",
          content: "Unable to reach the analysis service. Please verify the backend is running.",
        };
        return next;
      });
    } finally {
      setStreaming(false);
    }
  };

  const starterPrompts = [
    { label: "What is the liability cap and what carveouts are uncapped?", mode: "fact_lookup" as const },
    { label: "What is the auto-renewal notice window?", mode: "fact_lookup" as const },
    { label: "What happens if our API suffers an 18-hour outage during peak traffic?", mode: "what_if" as const },
    { label: "Can Customer terminate early for convenience in Month 14?", mode: "what_if" as const },
  ];

  const score = audit?.health_score ?? 0;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const [displayScore, setDisplayScore] = useState(0);
  const gaugeColor = score >= 75 ? "#059669" : score >= 50 ? "#D97706" : "#BE123C";
  const scoreVerdict =
    score >= 75 ? "Execution Ready" : score >= 50 ? "Negotiable Terms" : "Heavy Redlining Required";

  /* Animate gauge from 0 → score on mount/change */
  useEffect(() => {
    if (!audit) return;
    setDisplayScore(0);
    const raf = requestAnimationFrame(() => {
      setTimeout(() => setDisplayScore(score), 50);
    });
    return () => cancelAnimationFrame(raf);
  }, [audit, score]);

  const strokeDashoffset = circumference - (displayScore / 100) * circumference;

  const plainSummaryText = useMemo(() => {
    if (!audit) return "";
    if (summaryDepth === "detailed") {
      return `${audit.executive_summary} Key financial exposure: ${audit.financial_exposure.liability_cap_summary}. ${audit.silent_traps.length} silent traps or statutory compliance alerts were flagged under ${audit.metadata.governing_law || "applicable law"}.`;
    }
    if (summaryDepth === "bulleted") {
      return `• Scope: ${audit.metadata.contract_type} (${audit.metadata.lock_in_period || "Standard term"})\n• Exposure: ${audit.financial_exposure.estimated_max_exposure}\n• Action Items: ${riskCounts.Critical + riskCounts.High} high-priority redlines & ${audit.obligations.length} tracked obligations`;
    }
    return audit.executive_summary;
  }, [audit, summaryDepth, riskCounts]);

  return (
    <aside
      style={{ width: `${widthPct}%` }}
      className="min-w-[320px] bg-white dark:bg-[#111827] flex flex-col h-full overflow-hidden shrink-0"
    >
      <div className="grid grid-cols-4 border-b border-[#E7E5E0] dark:border-slate-800 bg-[#F6F5F1] dark:bg-slate-900 p-1 gap-1 shrink-0">
        {[
          { id: "brief", label: "Summary", icon: Activity },
          { id: "audit", label: "Redlines", icon: FileWarning },
          { id: "obligations", label: "Obligations", icon: Calendar },
          { id: "chat", label: "Q&A", icon: MessageSquare },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-md text-[11px] font-semibold transition-all truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 ${
                active
                  ? "bg-white dark:bg-slate-800 text-[#18181B] dark:text-white shadow-xs border border-[#E7E5E0] dark:border-slate-700"
                  : "text-stone-500 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {loading && !audit ? (
          <div className="space-y-3 py-6">
            <div className="h-24 rounded-xl bg-[#F6F5F1] dark:bg-slate-800 overflow-hidden relative">
              <div className="absolute inset-0 skeleton-shimmer" />
            </div>
            <div className="h-32 rounded-xl bg-[#F6F5F1] dark:bg-slate-800 overflow-hidden relative">
              <div className="absolute inset-0 skeleton-shimmer" />
            </div>
            <div className="h-28 rounded-xl bg-[#F6F5F1] dark:bg-slate-800 overflow-hidden relative">
              <div className="absolute inset-0 skeleton-shimmer" />
            </div>
          </div>
        ) : !audit ? (
          <div className="text-xs text-stone-400 text-center py-14">
            Select an agreement to open its counsel review.
          </div>
        ) : (
          <>
            {activeTab === "brief" && (
              <div key="brief" className="space-y-4 animate-fade-in">
                <div className="p-4 rounded-xl border border-[#E7E5E0] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900/60 flex items-start gap-4">
                  <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
                    <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                      <circle
                        cx="40"
                        cy="40"
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        className="text-[#E7E5E0] dark:text-slate-800"
                        strokeWidth="6"
                      />
                      <circle
                        cx="40"
                        cy="40"
                        r={radius}
                        fill="none"
                        stroke={gaugeColor}
                        strokeWidth="6"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        strokeLinecap="round"
                        style={{ transition: "stroke-dashoffset 1s ease-out" }}
                      />
                    </svg>
                    <div className="absolute text-center">
                      <div className="font-serif text-xl font-bold text-[#18181B] dark:text-white leading-none">
                        {displayScore}
                      </div>
                      <div className="text-[9px] font-semibold text-stone-500 dark:text-slate-400">/ 100</div>
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                        {scoreVerdict}
                      </span>
                      <button
                        onClick={() => copyText("summary", plainSummaryText, "Summary copied to clipboard")}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-stone-500 dark:text-slate-400 hover:text-[#18181B] dark:hover:text-white"
                      >
                        {copiedId === "summary" ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        Copy
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                      <h3 className="font-serif text-sm font-semibold text-[#18181B] dark:text-white">
                        Plain-English Summary
                      </h3>
                      <div className="inline-flex rounded-md bg-white dark:bg-slate-950 border border-[#E7E5E0] dark:border-slate-700 p-0.5">
                        {(["concise", "detailed", "bulleted"] as const).map((d) => (
                          <button
                            key={d}
                            onClick={() => onChangeDepth(d)}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-semibold capitalize transition-colors ${
                              summaryDepth === d
                                ? "bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950"
                                : "text-stone-500 dark:text-slate-400 hover:text-[#18181B] dark:hover:text-white"
                            }`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>
                    {summaryDepth === "bulleted" ? (
                      <ul
                        key={summaryDepth}
                        className="text-[11px] text-stone-600 dark:text-slate-300 space-y-1 list-disc pl-4 animate-fade-in"
                      >
                        <li>
                          <strong>Scope:</strong> {audit.metadata.contract_type} ({audit.metadata.lock_in_period || "Standard term"})
                        </li>
                        <li>
                          <strong>Exposure:</strong> {audit.financial_exposure.estimated_max_exposure}
                        </li>
                        <li>
                          <strong>Action Items:</strong> {riskCounts.Critical + riskCounts.High} high-priority redlines &amp;{" "}
                          {audit.obligations.length} tracked obligations
                        </li>
                      </ul>
                    ) : (
                      <p
                        key={summaryDepth}
                        className="text-[11px] text-stone-600 dark:text-slate-300 leading-relaxed animate-fade-in"
                      >
                        {plainSummaryText}
                      </p>
                    )}
                  </div>
                </div>

                {/* Clickable Risk Breakdown Strip */}
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: "Critical", count: riskCounts.Critical, filter: "CriticalHigh" as const, cls: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800" },
                    { label: "High", count: riskCounts.High, filter: "CriticalHigh" as const, cls: "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800" },
                    { label: "Medium", count: riskCounts.Medium, filter: "Medium" as const, cls: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800" },
                    { label: "Low", count: riskCounts.Low, filter: "Low" as const, cls: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800" },
                  ].map((item, i) => (
                    <button
                      key={item.label}
                      onClick={() => {
                        setRiskFilter(item.filter);
                        setActiveTab("audit");
                      }}
                      className={`p-2 rounded-lg border text-center transition-all duration-200 hover:scale-[1.05] active:scale-95 animate-counter-up ${item.cls}`}
                      style={{ animationDelay: `${i * 70}ms` }}
                    >
                      <div className="font-serif text-base font-bold leading-none">{item.count}</div>
                      <div className="text-[10px] font-semibold mt-0.5">{item.label}</div>
                    </button>
                  ))}
                </div>

                {/* Key Metadata Ledger */}
                <div className="border border-[#E7E5E0] dark:border-slate-800 rounded-xl p-3.5 bg-white dark:bg-slate-900/40">
                  <div className="font-serif text-[13px] font-semibold text-[#18181B] dark:text-white mb-2.5 pb-1.5 border-b border-[#E7E5E0] dark:border-slate-800">
                    Agreement Particulars
                  </div>
                  <div className="grid grid-cols-2 gap-y-2.5 gap-x-3 text-[11px]">
                    <div>
                      <span className="text-stone-400 block text-[10px] uppercase tracking-wider">Type</span>
                      <span className="font-semibold text-[#18181B] dark:text-slate-100">
                        {audit.metadata.contract_type}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[10px] uppercase tracking-wider">Contract Value</span>
                      <span className="font-semibold text-[#18181B] dark:text-slate-100">
                        {audit.metadata.total_contract_value || "Not specified"}
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[10px] uppercase tracking-wider">Term &amp; Notice</span>
                      <span className="font-semibold text-[#18181B] dark:text-slate-100">
                        {audit.metadata.lock_in_period || "N/A"} · {audit.metadata.notice_period_days ?? 30}d notice
                      </span>
                    </div>
                    <div>
                      <span className="text-stone-400 block text-[10px] uppercase tracking-wider">Governing Law</span>
                      <span className="font-semibold text-[#18181B] dark:text-slate-100">
                        {audit.metadata.governing_law} ({audit.metadata.arbitration_seat})
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-stone-400 block text-[10px] uppercase tracking-wider">Counterparties</span>
                      <span className="font-semibold text-[#18181B] dark:text-slate-100">
                        {audit.metadata.parties.join("  /  ") || "Not extracted"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Financial Exposure */}
                <div className="border border-[#E7E5E0] dark:border-slate-800 rounded-xl p-3.5 bg-white dark:bg-slate-900/40 space-y-2">
                  <div className="font-serif text-[13px] font-semibold text-[#18181B] dark:text-white">
                    Liability &amp; Renewal Exposure
                  </div>
                  <div className="text-[11px] text-stone-700 dark:text-slate-300">
                    <span className="font-semibold text-[#18181B] dark:text-white">Cap: </span>
                    {audit.financial_exposure.liability_cap_summary}
                  </div>
                  <div className="text-[11px] text-stone-700 dark:text-slate-300">
                    <span className="font-semibold text-[#18181B] dark:text-white">Max Exposure: </span>
                    <span className="text-rose-700 dark:text-rose-400 font-semibold">
                      {audit.financial_exposure.estimated_max_exposure}
                    </span>
                  </div>
                  <div className="text-[11px] text-stone-700 dark:text-slate-300">
                    <span className="font-semibold text-[#18181B] dark:text-white">Notice Cutoff: </span>
                    {audit.financial_exposure.renewal_notice_cutoff_date || "N/A"}
                  </div>
                  {audit.financial_exposure.uncapped_carveouts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {audit.financial_exposure.uncapped_carveouts.map((c) => (
                        <span
                          key={c}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                        >
                          Uncapped: {c}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top Deal-Breakers */}
                <div className="border border-rose-200/80 dark:border-rose-900/60 rounded-xl p-3.5 bg-rose-50/40 dark:bg-rose-950/25 space-y-2">
                  <div className="flex items-center gap-1.5 font-serif text-[13px] font-semibold text-rose-900 dark:text-rose-300">
                    <ShieldAlert className="w-4 h-4" />
                    Priority Redline Issues
                  </div>
                  <ul className="space-y-1.5">
                    {audit.top_deal_breakers.map((db, idx) => (
                      <li key={idx} className="text-[11px] text-stone-800 dark:text-slate-200 leading-relaxed flex gap-2">
                        <span className="font-mono font-bold text-rose-700 dark:text-rose-400">{idx + 1}.</span>
                        <span>{db}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {activeTab === "audit" && (
              <div key="audit" className="space-y-3 animate-fade-in">
                <div
                  className={`p-2.5 rounded-xl bg-[#F6F5F1] dark:bg-slate-900 border flex items-center justify-between gap-3 transition-colors duration-300 ${
                    findings.length > 0 && reviewedCount === findings.length
                      ? "border-emerald-400 dark:border-emerald-700"
                      : "border-[#E7E5E0] dark:border-slate-800"
                  }`}
                >
                  <div className="text-[11px] font-semibold text-stone-700 dark:text-slate-300 flex items-center gap-1.5">
                    <span>
                      Review Progress:{" "}
                      <span className="font-mono text-[#18181B] dark:text-white">
                        {reviewedCount}/{findings.length}
                      </span>
                    </span>
                    {findings.length > 0 && reviewedCount === findings.length && (
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 animate-scale-in">
                        ✓ Done
                      </span>
                    )}
                  </div>
                  <div className="flex-1 h-1.5 bg-[#E7E5E0] dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full bg-emerald-600 transition-all duration-500 ease-out ${
                        findings.length > 0 && reviewedCount === findings.length ? "animate-pulse" : ""
                      }`}
                      style={{ width: `${findings.length ? (reviewedCount / findings.length) * 100 : 0}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { id: "All", label: `All (${findings.length})` },
                    { id: "CriticalHigh", label: "Critical / High" },
                    { id: "Medium", label: "Medium" },
                    { id: "Low", label: "Low" },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setRiskFilter(f.id as typeof riskFilter)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all ${
                        riskFilter === f.id
                          ? "bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 border-[#18181B] dark:border-amber-500"
                          : "bg-[#F6F5F1] dark:bg-slate-900 text-stone-600 dark:text-slate-300 border-[#E7E5E0] dark:border-slate-700"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {filteredFindings.map((f, fIdx) => {
                  const isReviewed = Boolean(reviewedIds[f.finding_id]);
                  const showMarkup = Boolean(markupView[f.finding_id]);

                  return (
                    <div
                      key={f.finding_id}
                      className={`border rounded-xl p-3.5 transition-all duration-200 space-y-2.5 animate-fade-in-up ${
                        isReviewed
                          ? "bg-[#FAF9F6] dark:bg-slate-900/40 border-emerald-200 dark:border-emerald-900 opacity-80"
                          : "bg-white dark:bg-slate-900/60 border-[#E7E5E0] dark:border-slate-800 shadow-xs hover:shadow-sm"
                      }`}
                      style={{ animationDelay: `${fIdx * 50}ms` }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-serif text-[14px] font-semibold text-[#18181B] dark:text-white leading-snug">
                            {f.pillar}
                          </div>
                          <div className="font-mono text-[10px] text-stone-500 dark:text-slate-400">
                            Sec {f.section_number} · Page {f.page_number}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              RISK_BADGE[f.risk_level]
                            }`}
                          >
                            {f.risk_level}
                          </span>
                          <button
                            onClick={() => toggleReviewed(f.finding_id)}
                            title={isReviewed ? "Mark unreviewed" : "Mark reviewed"}
                            className={`p-1 rounded-md border transition-colors ${
                              isReviewed
                                ? "bg-emerald-600 text-white border-emerald-600"
                                : "bg-white dark:bg-slate-900 text-stone-400 border-[#E7E5E0] dark:border-slate-700 hover:text-emerald-700"
                            }`}
                          >
                            <Check className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <p className="text-[11px] text-stone-700 dark:text-slate-300 leading-relaxed">
                        {f.deviation_summary}
                      </p>

                      <button
                        onClick={() =>
                          onJumpToClause({
                            page_number: f.page_number,
                            bboxes: f.bboxes || [],
                            label: `Sec ${f.section_number}`,
                            risk_level: f.risk_level,
                            pulseKey: Date.now(),
                          })
                        }
                        className="w-full text-left p-2.5 rounded-lg bg-[#F6F5F1] dark:bg-slate-950/60 border border-[#E7E5E0] dark:border-slate-800 hover:border-amber-400 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" />
                            {f.verified ? `Verified (${f.verification_score}%)` : "Located Clause"}
                          </span>
                          <span className="font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-400">
                            Locate p.{f.page_number} →
                          </span>
                        </div>
                        <p className="text-[11px] italic text-stone-600 dark:text-slate-300 line-clamp-3">
                          &ldquo;{f.exact_verbatim_quote}&rdquo;
                        </p>
                      </button>

                      {f.weasel_words.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {f.weasel_words.map((w) => (
                            <span
                              key={w}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                            >
                              Ambiguous: &ldquo;{w}&rdquo;
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="p-2.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/50 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold text-emerald-900 dark:text-emerald-300 uppercase tracking-wider">
                            Proposed Counter-Clause
                          </span>
                          <div className="flex items-center gap-2.5">
                            <button
                              onClick={() =>
                                setMarkupView((m) => ({ ...m, [f.finding_id]: !m[f.finding_id] }))
                              }
                              className="text-[10px] font-semibold text-stone-600 dark:text-slate-300 hover:text-[#18181B] dark:hover:text-white underline"
                            >
                              {showMarkup ? "Clean View" : "Compare Markup"}
                            </button>
                            <button
                              onClick={() => copyText(f.finding_id, f.redline_suggestion)}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 hover:underline"
                            >
                              {copiedId === f.finding_id ? (
                                <>
                                  <Check className="w-3 h-3" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" /> Copy
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {showMarkup ? (
                          <div className="space-y-1.5 text-[11px] leading-relaxed">
                            <div className="p-1.5 rounded bg-rose-50/80 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 line-through">
                              {f.exact_verbatim_quote}
                            </div>
                            <div className="p-1.5 rounded bg-emerald-100/60 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200 font-medium">
                              {f.redline_suggestion}
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] text-stone-800 dark:text-slate-200 leading-relaxed">
                            {f.redline_suggestion}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {activeTab === "obligations" && (
              <div key="obligations" className="space-y-3 animate-fade-in">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1">
                    {["All", "Vendor", "Customer", "Both Parties"].map((own) => (
                      <button
                        key={own}
                        onClick={() => setOblOwnerFilter(own)}
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition-colors ${
                          oblOwnerFilter === own
                            ? "bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 border-[#18181B] dark:border-amber-500"
                            : "bg-[#F6F5F1] dark:bg-slate-900 text-stone-600 dark:text-slate-300 border-[#E7E5E0] dark:border-slate-700"
                        }`}
                      >
                        {own}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setOblSortAsc((s) => !s)}
                      className="text-[10px] font-semibold text-stone-600 dark:text-slate-300 hover:text-[#18181B] dark:hover:text-white px-1.5"
                    >
                      {oblSortAsc ? "↑ Soonest" : "↓ Latest"}
                    </button>
                    <a
                      href={api.getExportIcsUrl(docId)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-stone-800"
                    >
                      <Calendar className="w-3 h-3" />
                      .ics
                    </a>
                    <a
                      href={api.getExportCsvUrl(docId)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-white dark:bg-slate-900 border border-[#E7E5E0] dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:bg-[#F6F5F1]"
                    >
                      <Download className="w-3 h-3" />
                      CSV
                    </a>
                  </div>
                </div>

                <div className="space-y-2">
                  {sortedObligations.map((o, oIdx) => {
                    const done = Boolean(checkedObls[o.obligation_id]);
                    return (
                      <div
                        key={o.obligation_id}
                        className={`p-3 rounded-xl border transition-all duration-200 space-y-1.5 animate-fade-in-up ${
                          done
                            ? "bg-[#FAF9F6] dark:bg-slate-900/40 border-emerald-200 dark:border-emerald-900 opacity-75"
                            : "bg-white dark:bg-slate-900/60 border-[#E7E5E0] dark:border-slate-800 hover:border-amber-400/70 hover:shadow-xs"
                        }`}
                        style={{ animationDelay: `${Math.min(oIdx * 45, 270)}ms` }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={done}
                              onChange={() =>
                                setCheckedObls((prev) => ({
                                  ...prev,
                                  [o.obligation_id]: !prev[o.obligation_id],
                                }))
                              }
                              className="rounded border-stone-300 dark:border-slate-600 cursor-pointer"
                            />
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#F6F5F1] dark:bg-slate-800 text-[#18181B] dark:text-slate-200 border border-[#E7E5E0] dark:border-slate-700">
                              {o.owner}
                            </span>
                          </div>
                          <button
                            onClick={() =>
                              onJumpToClause({
                                page_number: o.page_number,
                                bboxes: o.bboxes || [],
                                label: `Sec ${o.section_number}`,
                                risk_level: "Medium",
                                pulseKey: Date.now(),
                              })
                            }
                            className="font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-400 hover:underline"
                          >
                            Sec {o.section_number} · p.{o.page_number} →
                          </button>
                        </div>
                        <p
                          className={`text-[11px] leading-snug ${
                            done ? "line-through text-stone-400" : "font-medium text-[#18181B] dark:text-slate-100"
                          }`}
                        >
                          {o.deliverable}
                        </p>
                        <div className="flex flex-wrap gap-2 text-[10px] text-stone-500 dark:text-slate-400">
                          <span>Trigger: {o.trigger_event}</span>
                          {o.deadline_days != null && (
                            <span className="font-mono font-semibold text-amber-800 dark:text-amber-400">
                              {o.deadline_days}d window
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === "chat" && (
              <div key="chat" className="flex flex-col h-full min-h-[420px] animate-fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-[#E7E5E0] dark:border-slate-800">
                  <div className="inline-flex rounded-lg bg-[#F6F5F1] dark:bg-slate-900 p-0.5 border border-[#E7E5E0] dark:border-slate-700">
                    <button
                      onClick={() => setChatMode("fact_lookup")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        chatMode === "fact_lookup"
                          ? "bg-white dark:bg-slate-800 text-[#18181B] dark:text-white shadow-xs"
                          : "text-stone-500 dark:text-slate-400 hover:text-[#18181B] dark:hover:text-white"
                      }`}
                    >
                      Fact Lookup
                    </button>
                    <button
                      onClick={() => setChatMode("what_if")}
                      title="Simulate outage, termination, or liability scenarios"
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        chatMode === "what_if"
                          ? "bg-amber-900 dark:bg-amber-500 text-amber-50 dark:text-slate-950 shadow-xs"
                          : "text-stone-500 dark:text-slate-400 hover:text-[#18181B] dark:hover:text-white"
                      }`}
                    >
                      <Wand2 className="w-3 h-3" />
                      Scenario
                    </button>
                  </div>

                  {messages.length > 0 && (
                    <button
                      onClick={() => setMessages([])}
                      className="inline-flex items-center gap-1 text-[10px] font-medium text-stone-500 dark:text-slate-400 hover:text-rose-700"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto space-y-3 mb-3 pr-1">
                  {messages.length === 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-stone-500 dark:text-slate-400 uppercase tracking-wider">
                        Suggested Counsel Queries
                      </div>
                      {starterPrompts.map((sp, i) => (
                        <button
                          key={i}
                          onClick={() => {
                            setChatMode(sp.mode);
                            sendChat(sp.label);
                          }}
                          className="w-full text-left p-2.5 rounded-xl border border-[#E7E5E0] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900/60 hover:bg-white dark:hover:bg-slate-800 hover:border-amber-400 hover:translate-x-0.5 text-[11px] font-medium text-[#18181B] dark:text-slate-100 transition-all duration-200 animate-fade-in-up"
                          style={{ animationDelay: `${i * 55}ms` }}
                        >
                          <span className="font-mono text-[10px] font-bold uppercase text-amber-800 dark:text-amber-400 mr-1.5">
                            [{sp.mode === "what_if" ? "What-If" : "Fact"}]
                          </span>
                          {sp.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {messages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl p-3 text-xs leading-relaxed animate-fade-in-up ${
                        m.role === "user"
                          ? "bg-[#18181B] dark:bg-amber-500 text-[#FAF9F6] dark:text-slate-950 ml-6 font-medium"
                          : "bg-[#FAF9F6] dark:bg-slate-900 border border-[#E7E5E0] dark:border-slate-800 text-[#18181B] dark:text-slate-100 mr-2"
                      }`}
                      style={{ animationDelay: `${Math.min(idx * 30, 180)}ms` }}
                    >
                      <div className="whitespace-pre-wrap">
                        {m.content || (streaming && idx === messages.length - 1 ? "" : "")}
                        {streaming && idx === messages.length - 1 && m.role === "assistant" && (
                          <span className="inline-block w-0.5 h-3.5 bg-current ml-0.5 align-middle animate-pulse" />
                        )}
                      </div>

                      {m.citations && m.citations.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-[#E7E5E0] dark:border-slate-800">
                          {m.citations.map((cit, cIdx) => (
                            <button
                              key={cIdx}
                              onClick={() =>
                                onJumpToClause({
                                  page_number: cit.page_number,
                                  bboxes: cit.bboxes || [],
                                  label: cit.label,
                                  risk_level: "Medium",
                                  pulseKey: Date.now(),
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold bg-white dark:bg-slate-800 text-[#18181B] dark:text-slate-100 border border-[#D6D3CD] dark:border-slate-700 hover:border-amber-500 transition-all duration-150 hover:scale-105"
                            >
                              {cit.verified && <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />}
                              {cit.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                  <div ref={chatBottomRef} />
                </div>

                <div className="flex gap-2 pt-2 border-t border-[#E7E5E0] dark:border-slate-800 shrink-0">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && sendChat()}
                    placeholder={
                      chatMode === "what_if"
                        ? "Simulate an outage, breach, or early exit..."
                        : "Ask a question grounded in the agreement..."
                    }
                    className="flex-1 px-3 py-2 text-xs bg-[#F6F5F1] dark:bg-slate-900 text-[#18181B] dark:text-slate-100 border border-[#E7E5E0] dark:border-slate-700 rounded-lg focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/40 transition-colors"
                  />
                  <button
                    onClick={() => sendChat()}
                    disabled={streaming || !chatInput.trim()}
                    className="px-3 py-2 rounded-lg bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-stone-800 disabled:opacity-50 transition-all duration-200 hover:scale-105 active:scale-95"
                  >
                    {streaming ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
