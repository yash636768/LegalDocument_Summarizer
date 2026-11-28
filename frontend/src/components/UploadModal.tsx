"use client";

import React, { useState } from "react";
import { UploadCloud, X, ShieldAlert, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import type { ContractSummary } from "@/types/contract";

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onUploaded: (doc: ContractSummary) => void;
}

export default function UploadModal({ open, onClose, onUploaded }: UploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [piiMasking, setPiiMasking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const doc = await api.uploadContract(file, piiMasking);
      onUploaded(doc);
      setFile(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setLoading(false);
    }
  };

  const handleLoadSample = async () => {
    setLoading(true);
    setError(null);
    try {
      const doc = await api.loadSampleContract();
      onUploaded(doc);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sample load failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E7E5E0] dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-serif text-base font-semibold text-[#18181B] dark:text-white">
            Upload Legal Agreement
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-[#F6F5F1] dark:hover:bg-slate-800 text-stone-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) setFile(f);
            }}
            className={`flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-6 cursor-pointer transition-colors ${
              dragActive
                ? "border-amber-500 bg-amber-50/50 dark:bg-amber-950/20"
                : "border-stone-300 dark:border-slate-700 bg-[#FAF9F6] dark:bg-slate-900/60 hover:bg-stone-100/70 dark:hover:bg-slate-900"
            }`}
          >
            <UploadCloud className="w-8 h-8 text-stone-400 mb-2" />
            <span className="text-xs font-semibold text-[#18181B] dark:text-white">
              {file ? file.name : "Drop PDF, Scanned PDF, or DOCX here"}
            </span>
            <span className="text-[11px] text-stone-500 dark:text-slate-400 mt-1 text-center">
              Extracts AST hierarchy, bounding boxes, Track Changes &amp; Hybrid-RAG index
            </span>
            <input
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[#E7E5E0] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900/50 cursor-pointer">
            <input
              type="checkbox"
              checked={piiMasking}
              onChange={(e) => setPiiMasking(e.target.checked)}
              className="mt-0.5 rounded border-stone-300 dark:border-slate-600"
            />
            <div>
              <div className="text-xs font-semibold text-[#18181B] dark:text-white flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-emerald-600" />
                Enable Reversible PII Redaction Mode
              </div>
              <p className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">
                Scrubs PAN, Aadhaar, GSTIN, Bank Accounts, Emails &amp; Party Names into tokens before LLM calls.
              </p>
            </div>
          </label>

          {error && (
            <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg p-2.5">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              onClick={handleLoadSample}
              disabled={loading}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-400 hover:underline disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              1-Click Load Sample 8-Page SaaS MSA
            </button>

            <div className="flex gap-2">
              <button
                onClick={onClose}
                className="px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-slate-300 border border-[#E7E5E0] dark:border-slate-700 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleUpload}
                disabled={!file || loading}
                className="px-4 py-1.5 text-xs font-semibold bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 rounded-lg hover:bg-stone-800 dark:hover:bg-amber-400 disabled:opacity-50"
              >
                {loading ? "Parsing & Auditing..." : "Analyze Contract"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
