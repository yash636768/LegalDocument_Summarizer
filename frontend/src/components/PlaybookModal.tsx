"use client";

import React, { useEffect, useState } from "react";
import { X, Save, BookOpen, Loader2 } from "lucide-react";
import type { PlaybookSchema, RiskLevel } from "@/types/contract";
import { api } from "@/lib/api";

interface PlaybookModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export default function PlaybookModal({ open, onClose, onSaved }: PlaybookModalProps) {
  const [playbook, setPlaybook] = useState<PlaybookSchema | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.getActivePlaybook().then(setPlaybook).catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const handleSave = async () => {
    if (!playbook) return;
    setSaving(true);
    try {
      await api.updateActivePlaybook(playbook);
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in"
    >
      <div className="bg-white dark:bg-[#111827] border border-[#E7E5E0] dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden animate-scale-in origin-center">
        <div className="px-5 py-4 border-b border-[#E7E5E0] dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#18181B] dark:text-amber-400" />
            <div>
              <h3 className="font-serif text-base font-semibold text-[#18181B] dark:text-white">
                Company Legal Playbook Rules
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-slate-400">
                Customize standard &amp; fallback positions used by the 12-Pillar LangGraph Auditor.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={saving}
            className="p-1.5 rounded-lg hover:bg-[#F6F5F1] dark:hover:bg-slate-800 text-stone-500 transition-colors disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {!playbook ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-32 rounded-xl border border-[#E7E5E0] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900/60 overflow-hidden relative"
                >
                  <div className="absolute inset-0 skeleton-shimmer" />
                </div>
              ))}
            </div>
          ) : (
            playbook.rules.map((rule, idx) => (
              <div
                key={rule.rule_id}
                className="p-3.5 rounded-xl border border-[#E7E5E0] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900/60 space-y-2 animate-fade-in-up hover:border-stone-300 dark:hover:border-slate-700 transition-colors"
                style={{ animationDelay: `${Math.min(idx * 45, 270)}ms` }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-serif text-sm font-semibold text-[#18181B] dark:text-white">
                    {rule.pillar}
                  </span>
                  <select
                    value={rule.severity_on_breach}
                    onChange={(e) => {
                      const next = [...playbook.rules];
                      next[idx] = { ...rule, severity_on_breach: e.target.value as RiskLevel };
                      setPlaybook({ ...playbook, rules: next });
                    }}
                    className="text-[11px] font-semibold bg-white dark:bg-slate-900 text-[#18181B] dark:text-slate-100 border border-[#E7E5E0] dark:border-slate-700 rounded-md px-2 py-1"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-stone-500 dark:text-slate-400 mb-0.5">
                    Standard Position
                  </label>
                  <textarea
                    rows={2}
                    value={rule.standard_position}
                    onChange={(e) => {
                      const next = [...playbook.rules];
                      next[idx] = { ...rule, standard_position: e.target.value };
                      setPlaybook({ ...playbook, rules: next });
                    }}
                    className="w-full text-xs bg-white dark:bg-slate-950 text-[#18181B] dark:text-slate-100 border border-[#E7E5E0] dark:border-slate-700 rounded-lg p-2"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-stone-500 dark:text-slate-400 mb-0.5">
                    Fallback Position
                  </label>
                  <textarea
                    rows={2}
                    value={rule.fallback_position}
                    onChange={(e) => {
                      const next = [...playbook.rules];
                      next[idx] = { ...rule, fallback_position: e.target.value };
                      setPlaybook({ ...playbook, rules: next });
                    }}
                    className="w-full text-xs bg-white dark:bg-slate-950 text-[#18181B] dark:text-slate-100 border border-[#E7E5E0] dark:border-slate-700 rounded-lg p-2"
                  />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#E7E5E0] dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-900/50 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={saving}
            className="px-3.5 py-1.5 text-xs font-medium text-stone-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-[#E7E5E0] dark:border-slate-700 rounded-lg hover:bg-[#F6F5F1] dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !playbook}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#18181B] dark:bg-amber-500 text-white dark:text-slate-950 rounded-lg hover:bg-stone-800 dark:hover:bg-amber-400 disabled:opacity-50 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            {saving ? "Saving & Re-auditing..." : "Save Playbook"}
          </button>
        </div>
      </div>
    </div>
  );
}
