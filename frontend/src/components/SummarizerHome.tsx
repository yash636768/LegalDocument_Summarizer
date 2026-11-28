"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  GitCompare,
  Lock,
  Scale,
  ShieldAlert,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { api } from "@/lib/api";
import type { ContractSummary } from "@/types/contract";

interface SummarizerHomeProps {
  contracts: ContractSummary[];
  onOpenContract: (docId: string) => void;
  onUploaded: (doc: ContractSummary) => void;
  onDeleted: (docId: string) => void;
  onOpenDiff: () => void;
  summaryDepth: "concise" | "detailed" | "bulleted";
  onChangeDepth: (d: "concise" | "detailed" | "bulleted") => void;
  onNotify: (msg: string) => void;
}

export default function SummarizerHome({
  contracts,
  onOpenContract,
  onUploaded,
  onDeleted,
  onOpenDiff,
  summaryDepth,
  onChangeDepth,
  onNotify,
}: SummarizerHomeProps) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [piiMasking, setPiiMasking] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const handleSample = async () => {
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

  const handleDelete = async (e: React.MouseEvent, docId: string, filename: string) => {
    e.stopPropagation();
    try {
      await api.deleteContract(docId);
      onDeleted(docId);
      onNotify(`Removed ${filename}`);
    } catch {
      onNotify("Could not delete contract");
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F6F5F1] dark:bg-[#0B0F17] text-[#18181B] dark:text-slate-100">
      <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {/* Hero Banner + Upload Workbench Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Editorial Intro */}
          <div className="lg:col-span-5 flex flex-col justify-between bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-2xl p-6 shadow-xs">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-300 text-[11px] font-semibold">
                <Scale className="w-3.5 h-3.5" />
                AI Legal Document Summarizer &amp; Risk Auditor
              </div>

              <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#18181B] dark:text-white leading-tight">
                Turn dense legal PDFs into clear, cited briefs in seconds.
              </h1>

              <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed">
                Upload contracts, NDAs, SaaS MSAs, or DOCX redlines. LexGuard extracts every clause into a
                structural tree, flags Indian statutory traps &amp; playbook deviations, and anchors every insight
                to exact bounding-box citations.
              </p>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                {[
                  { icon: FileCheck2, label: "12-Pillar Playbook Audit" },
                  { icon: ShieldAlert, label: "ICA Sec 27/74 & DPDP Checks" },
                  { icon: Lock, label: "Reversible PII Masking" },
                  { icon: GitCompare, label: "Semantic v1 vs v2 Redlines" },
                ].map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div
                      key={feat.label}
                      className="flex items-center gap-2 p-2 rounded-lg bg-[#F6F5F1] dark:bg-slate-800/70 border border-[#E7E5E0] dark:border-slate-700/70 text-[11px] font-medium"
                    >
                      <Icon className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                      <span className="truncate">{feat.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-[#E7E5E0] dark:border-slate-800 flex items-center justify-between gap-2">
              <button
                onClick={handleSample}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-400 hover:underline disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Load Sample 8-Page SaaS MSA
              </button>

              {contracts.length >= 2 && (
                <button
                  onClick={onOpenDiff}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 dark:text-slate-300 hover:text-[#18181B] dark:hover:text-white"
                >
                  <GitCompare className="w-3.5 h-3.5" />
                  Compare v1 vs v2
                </button>
              )}
            </div>
          </div>

          {/* Right Drag & Drop Summarizer Box */}
          <div className="lg:col-span-7 bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-2xl p-6 shadow-xs flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#18181B] dark:text-white">
                  Upload &amp; Summarize Document
                </h2>
                <p className="text-[11px] text-stone-500 dark:text-slate-400">
                  Supports born-digital PDFs, scanned PDFs (OCR), and DOCX with Track Changes.
                </p>
              </div>

              {/* Summary Depth Config (LexiSummarize-style) */}
              <div className="flex items-center gap-1.5 bg-[#F6F5F1] dark:bg-slate-800 p-1 rounded-lg border border-[#E7E5E0] dark:border-slate-700">
                <span className="text-[10px] font-semibold text-stone-500 dark:text-slate-400 px-1.5">
                  Depth:
                </span>
                {(["concise", "detailed", "bulleted"] as const).map((d) => (
                  <button
                    key={d}
                    onClick={() => onChangeDepth(d)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold capitalize transition-all ${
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

            {/* Interactive Dropzone */}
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
              className={`flex-1 min-h-[175px] flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-6 cursor-pointer transition-all ${
                dragActive
                  ? "border-amber-600 bg-amber-50/60 dark:bg-amber-950/20"
                  : selectedFile
                  ? "border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20"
                  : "border-stone-300 dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900/50 hover:border-stone-400 dark:hover:border-slate-600"
              }`}
            >
              <UploadCloud
                className={`w-9 h-9 mb-2.5 ${
                  selectedFile ? "text-emerald-600" : "text-stone-400 dark:text-slate-500"
                }`}
              />
              <span className="text-sm font-semibold text-[#18181B] dark:text-white text-center">
                {selectedFile ? selectedFile.name : "Drag & drop your legal PDF or DOCX here"}
              </span>
              <span className="text-[11px] text-stone-500 dark:text-slate-400 mt-1">
                {selectedFile
                  ? `${(selectedFile.size / 1024).toFixed(1)} KB ready for AST parsing & audit`
                  : "or click to browse files from your computer"}
              </span>
              <input
                type="file"
                accept=".pdf,.docx"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0] || null)}
              />
            </label>

            {error && (
              <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-stone-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={piiMasking}
                  onChange={(e) => setPiiMasking(e.target.checked)}
                  className="rounded border-stone-300 dark:border-slate-600"
                />
                <Lock className="w-3.5 h-3.5 text-emerald-600" />
                <span>Reversible PII Masking (PAN, Aadhaar, GSTIN, Bank Accts)</span>
              </label>

              <button
                onClick={handleAnalyze}
                disabled={!selectedFile || uploading}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-stone-800 dark:hover:bg-amber-400 disabled:opacity-40 transition-all shadow-xs"
              >
                {uploading ? "Parsing & Auditing..." : "Generate Summary & Audit"}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Document History Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-stone-500 dark:text-slate-400" />
              <h2 className="font-serif text-lg font-semibold text-[#18181B] dark:text-white">
                Document History ({contracts.length})
              </h2>
            </div>
            <span className="text-[11px] text-stone-500 dark:text-slate-400">
              Click any agreement to launch the 3-Pane Counsel Workbench
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {contracts.map((c) => {
              const score = c.health_score ?? 0;
              const scoreTone =
                score >= 75
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                  : score >= 50
                  ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800"
                  : "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800";

              return (
                <div
                  key={c.doc_id}
                  onClick={() => onOpenContract(c.doc_id)}
                  className="group bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 hover:border-amber-500 dark:hover:border-amber-500 rounded-2xl p-4 cursor-pointer transition-all shadow-xs flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[#F6F5F1] dark:bg-slate-800 border border-[#E7E5E0] dark:border-slate-700 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4 text-stone-700 dark:text-slate-300" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#18181B] dark:text-white truncate">
                            {c.filename}
                          </div>
                          <div className="text-[10px] text-stone-500 dark:text-slate-400 truncate">
                            {c.contract_type} · {c.page_count} pages
                          </div>
                        </div>
                      </div>

                      {c.health_score != null && (
                        <span
                          className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${scoreTone}`}
                        >
                          {c.health_score}/100
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-stone-600 dark:text-slate-300 line-clamp-2">
                      {c.parties.length > 0 ? c.parties.join(" ↔ ") : "Parsed structural AST ready"}
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      {c.governing_law && (
                        <span className="px-2 py-0.5 rounded bg-[#F6F5F1] dark:bg-slate-800 text-stone-600 dark:text-slate-300">
                          {c.governing_law}
                        </span>
                      )}
                      {c.auto_renewal && (
                        <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300">
                          Auto-Renew ({c.notice_period_days ?? 30}d)
                        </span>
                      )}
                      {c.pii_masked && (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                          PII Masked
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[#E7E5E0] dark:border-slate-800 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-400 group-hover:translate-x-0.5 transition-transform">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Open Workbench →
                    </span>

                    <button
                      onClick={(e) => handleDelete(e, c.doc_id, c.filename)}
                      title="Delete agreement"
                      className="p-1 rounded-md text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
