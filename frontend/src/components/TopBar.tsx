"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Scale,
  Upload,
  GitCompare,
  Briefcase,
  Download,
  BookOpen,
  Lock,
  Unlock,
  ChevronDown,
  FileText,
  Sun,
  Moon,
  LayoutDashboard,
} from "lucide-react";
import type { ContractSummary } from "@/types/contract";
import { api } from "@/lib/api";

interface TopBarProps {
  contracts: ContractSummary[];
  activeDocId: string;
  onSelectDoc: (docId: string) => void;
  onOpenUpload: () => void;
  onOpenPlaybook: () => void;
  homeMode: boolean;
  onToggleHome: () => void;
  diffMode: boolean;
  onToggleDiff: () => void;
  portfolioMode: boolean;
  onTogglePortfolio: () => void;
  privacyUnmask: boolean;
  onTogglePrivacyUnmask: () => void;
  activePiiMasked: boolean;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export default function TopBar({
  contracts,
  activeDocId,
  onSelectDoc,
  onOpenUpload,
  onOpenPlaybook,
  homeMode,
  onToggleHome,
  diffMode,
  onToggleDiff,
  portfolioMode,
  onTogglePortfolio,
  privacyUnmask,
  onTogglePrivacyUnmask,
  activePiiMasked,
  darkMode,
  onToggleDarkMode,
}: TopBarProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <header className="min-h-[56px] bg-white dark:bg-[#111827] border-b border-[#E7E5E0] dark:border-slate-800 px-4 lg:px-5 py-2 flex items-center justify-between gap-2.5 shrink-0 z-30">
      {/* Brand + Home/Workbench + Document Switcher */}
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
        <button
          onClick={onToggleHome}
          className="flex items-center gap-2.5 shrink-0 text-left group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
          title="Switch between Summarizer Home and 3-Pane Workbench"
        >
          <div className="w-8 h-8 rounded-lg bg-[#18181B] dark:bg-amber-500 text-[#FAF9F6] dark:text-slate-950 flex items-center justify-center shadow-2xs transition-transform duration-150 group-hover:scale-105">
            <Scale className="w-4 h-4 text-amber-300 dark:text-slate-950" />
          </div>
          <div className="leading-none">
            <div className="font-serif text-[17px] font-semibold tracking-tight text-[#18181B] dark:text-white group-hover:text-amber-800 dark:group-hover:text-amber-400 transition-colors">
              LexGuard
            </div>
            <div className="hidden lg:block text-[10px] text-stone-500 dark:text-slate-400 font-medium tracking-wide uppercase mt-0.5">
              Legal Summarizer
            </div>
          </div>
        </button>

        <div className="h-5 w-px bg-[#E7E5E0] dark:bg-slate-800 mx-0.5 shrink-0" />

        <div className="inline-flex items-center h-8 rounded-lg bg-[#F6F5F1] dark:bg-slate-900 border border-[#E7E5E0] dark:border-slate-700 p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!homeMode) onToggleHome();
            }}
            className={`inline-flex items-center gap-1.5 h-full px-2.5 rounded-md text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-500/60 ${
              homeMode
                ? "bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 shadow-2xs"
                : "text-stone-600 dark:text-slate-300 hover:text-[#18181B] dark:hover:text-white"
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            Home
          </button>
          <button
            type="button"
            onClick={() => {
              if (homeMode) onToggleHome();
            }}
            className={`inline-flex items-center gap-1.5 h-full px-2.5 rounded-md text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-500/60 ${
              !homeMode
                ? "bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 shadow-2xs"
                : "text-stone-600 dark:text-slate-300 hover:text-[#18181B] dark:hover:text-white"
            }`}
          >
            Workbench
          </button>
        </div>

        {!homeMode && (
          <div className="relative flex items-center min-w-0">
            <FileText className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 pointer-events-none" />
            <select
              value={activeDocId}
              onChange={(e) => onSelectDoc(e.target.value)}
              aria-label="Select active agreement"
              className="h-8 pl-8 pr-6 text-xs font-medium bg-[#F6F5F1] dark:bg-slate-900 border border-[#E7E5E0] dark:border-slate-700 rounded-lg text-[#18181B] dark:text-slate-100 hover:border-stone-300 dark:hover:border-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 max-w-[155px] lg:max-w-[200px] xl:max-w-[250px] truncate transition-colors cursor-pointer"
            >
              {contracts.map((c) => (
                <option key={c.doc_id} value={c.doc_id}>
                  {c.filename} {c.health_score != null ? `— ${c.health_score}/100` : ""}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Workspace Controls */}
      <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto no-scrollbar py-0.5">
        <button
          onClick={onTogglePortfolio}
          className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 ${
            portfolioMode && !homeMode
              ? "bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 border-[#18181B] dark:border-amber-500"
              : "bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-300 border-[#E7E5E0] dark:border-slate-700 hover:bg-[#F6F5F1] dark:hover:bg-slate-800"
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Portfolio</span>
        </button>

        <button
          onClick={onToggleDiff}
          className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 ${
            diffMode && !homeMode
              ? "bg-amber-900 dark:bg-amber-600 text-amber-50 border-amber-900 dark:border-amber-600"
              : "bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-300 border-[#E7E5E0] dark:border-slate-700 hover:bg-[#F6F5F1] dark:hover:bg-slate-800"
          }`}
        >
          <GitCompare className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Redline Diff</span>
        </button>

        <button
          onClick={onOpenPlaybook}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-300 border border-[#E7E5E0] dark:border-slate-700 hover:bg-[#F6F5F1] dark:hover:bg-slate-800 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Playbook</span>
        </button>

        {!homeMode && (
          <button
            onClick={onTogglePrivacyUnmask}
            title={
              activePiiMasked
                ? "Click to toggle PII re-hydration in responses"
                : "PII Masking can be enabled on upload"
            }
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 ${
              activePiiMasked
                ? privacyUnmask
                  ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                  : "bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                : "bg-[#F6F5F1] dark:bg-slate-900 text-stone-500 dark:text-slate-400 border-[#E7E5E0] dark:border-slate-700"
            }`}
          >
            {activePiiMasked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span className="hidden xl:inline">
              {activePiiMasked ? (privacyUnmask ? "PII: Unmasked" : "PII: Redacted") : "PII: Off"}
            </span>
          </button>
        )}

        <button
          onClick={onToggleDarkMode}
          aria-label={darkMode ? "Switch to Warm Paper Light Mode" : "Switch to Executive Dark Mode"}
          title={darkMode ? "Switch to Warm Paper Light Mode" : "Switch to Executive Dark Mode"}
          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#E7E5E0] dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-200 hover:bg-[#F6F5F1] dark:hover:bg-slate-800 transition-all duration-200 active:scale-95 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
        >
          <span key={darkMode ? "sun" : "moon"} className="block animate-scale-in">
            {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
          </span>
        </button>

        <div className="h-5 w-px bg-[#E7E5E0] dark:bg-slate-800 mx-0.5 shrink-0" />

        <button
          onClick={onOpenUpload}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-[#18181B] dark:bg-amber-500 text-[#FAF9F6] dark:text-slate-950 hover:bg-stone-800 dark:hover:bg-amber-400 transition-all duration-200 shadow-xs hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">New Agreement</span>
        </button>

        {!homeMode && (
          <div className="relative" ref={exportRef}>
            <button
              onClick={() => setExportOpen((o) => !o)}
              disabled={!activeDocId}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-300 border border-[#E7E5E0] dark:border-slate-700 hover:bg-[#F6F5F1] dark:hover:bg-slate-800 disabled:opacity-50 transition-all duration-200 active:scale-95 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Export</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-200 ${exportOpen ? "rotate-180" : ""}`}
              />
            </button>

            {exportOpen && activeDocId && (
              <div className="absolute right-0 mt-1.5 w-56 bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-700 rounded-xl shadow-lg py-1.5 z-50 animate-scale-in origin-top-right">
                <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                  Deliverables
                </div>
                <a
                  href={api.getExportBriefUrl(activeDocId)}
                  className="block px-3.5 py-2 text-xs text-stone-700 dark:text-slate-200 hover:bg-[#F6F5F1] dark:hover:bg-slate-800 font-medium"
                  onClick={() => setExportOpen(false)}
                >
                  Negotiation Brief (.md)
                </a>
                <a
                  href={api.getExportCsvUrl(activeDocId)}
                  className="block px-3.5 py-2 text-xs text-stone-700 dark:text-slate-200 hover:bg-[#F6F5F1] dark:hover:bg-slate-800 font-medium"
                  onClick={() => setExportOpen(false)}
                >
                  Obligation Matrix (.csv)
                </a>
                <a
                  href={api.getExportIcsUrl(activeDocId)}
                  className="block px-3.5 py-2 text-xs text-stone-700 dark:text-slate-200 hover:bg-[#F6F5F1] dark:hover:bg-slate-800 font-medium"
                  onClick={() => setExportOpen(false)}
                >
                  Calendar Reminders (.ics)
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
