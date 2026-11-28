"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BookMarked,
  ChevronDown,
  ChevronRight,
  FolderTree,
  Search,
  Scale,
  ChevronsUpDown,
} from "lucide-react";
import type {
  ClauseAuditFinding,
  ClauseNode,
  DefinedTerm,
  HighlightTarget,
  RiskLevel,
  SilentTrapAlert,
} from "@/types/contract";

interface LeftPaneNavigatorProps {
  widthPct: number;
  astTree: ClauseNode[];
  findings: ClauseAuditFinding[];
  silentTraps: SilentTrapAlert[];
  glossary: DefinedTerm[];
  onJumpToClause: (target: HighlightTarget) => void;
}

const RISK_DOT_COLOR: Record<RiskLevel, string> = {
  Critical: "bg-rose-600",
  High: "bg-orange-500",
  Medium: "bg-amber-500",
  Low: "bg-emerald-600",
};

export default function LeftPaneNavigator({
  widthPct,
  astTree,
  findings,
  silentTraps,
  glossary,
  onJumpToClause,
}: LeftPaneNavigatorProps) {
  const [activeTab, setActiveTab] = useState<"outline" | "traps" | "glossary">("outline");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [allExpanded, setAllExpanded] = useState(true);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [glossarySearch, setGlossarySearch] = useState("");
  const [outlineSearch, setOutlineSearch] = useState("");

  const nodeRiskMap = useMemo(() => {
    const map: Record<string, RiskLevel> = {};
    const rank: Record<RiskLevel, number> = { Critical: 4, High: 3, Medium: 2, Low: 1 };
    for (const f of findings) {
      if (!f.node_id) continue;
      const cur = map[f.node_id];
      if (!cur || rank[f.risk_level] > rank[cur]) {
        map[f.node_id] = f.risk_level;
      }
    }
    return map;
  }, [findings]);

  const filteredGlossary = useMemo(() => {
    const q = glossarySearch.trim().toLowerCase();
    if (!q) return glossary;
    return glossary.filter(
      (g) => g.term.toLowerCase().includes(q) || g.definition.toLowerCase().includes(q)
    );
  }, [glossary, glossarySearch]);

  const toggleExpand = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: prev[id] === false ? true : false }));
  };

  const toggleAll = () => {
    const nextState = !allExpanded;
    setAllExpanded(nextState);
    const map: Record<string, boolean> = {};
    const walk = (nodes: ClauseNode[]) => {
      for (const n of nodes) {
        map[n.node_id] = nextState;
        if (n.children?.length) walk(n.children);
      }
    };
    walk(astTree);
    setExpanded(map);
  };

  const renderTreeNode = (node: ClauseNode, depth = 0) => {
    const hasChildren = node.children && node.children.length > 0;
    const isExpanded = expanded[node.node_id] !== false;
    const risk = nodeRiskMap[node.node_id] || node.risk_level;
    const isActive = activeNodeId === node.node_id;

    if (outlineSearch.trim()) {
      const q = outlineSearch.toLowerCase();
      const selfMatch =
        node.heading.toLowerCase().includes(q) ||
        node.section_number.toLowerCase().includes(q) ||
        node.article_title.toLowerCase().includes(q);
      const childMatch = node.children?.some(
        (c) =>
          c.heading.toLowerCase().includes(q) ||
          c.section_number.toLowerCase().includes(q)
      );
      if (!selfMatch && !childMatch) return null;
    }

    return (
      <div key={node.node_id} className="select-none">
        <div
          onClick={() => {
            setActiveNodeId(node.node_id);
            onJumpToClause({
              page_number: node.page_number,
              bboxes: node.bboxes || [],
              label: `Sec ${node.section_number}`,
              risk_level: risk || undefined,
              pulseKey: Date.now(),
            });
          }}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
          className={`group flex items-start gap-1.5 py-1.5 pr-2 rounded-lg cursor-pointer transition-all duration-200 border-l-2 ${
            isActive
              ? "bg-[#F6F5F1] dark:bg-slate-800 border-[#18181B] dark:border-amber-400 scale-[1.01]"
              : "border-transparent hover:bg-[#F6F5F1]/70 dark:hover:bg-slate-800/50"
          }`}
        >
          {hasChildren ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand(node.node_id);
              }}
              className="mt-0.5 text-stone-400 hover:text-stone-800 dark:hover:text-white shrink-0"
            >
              {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          ) : (
            <span className="w-3.5 shrink-0" />
          )}

          <span
            className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
              risk ? RISK_DOT_COLOR[risk] : "bg-stone-300 dark:bg-slate-600"
            }`}
            title={risk ? `${risk} Risk` : "Standard"}
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span
                className={`text-xs truncate ${
                  isActive
                    ? "font-bold text-[#18181B] dark:text-white"
                    : "font-medium text-stone-800 dark:text-slate-200"
                }`}
              >
                {node.section_number ? (
                  <span className="font-mono text-[11px] text-stone-500 dark:text-slate-400 mr-1">
                    {node.section_number}
                  </span>
                ) : null}
                {node.heading || node.article_title}
              </span>
              <span className="font-mono text-[10px] text-stone-400 dark:text-slate-500 shrink-0">
                p.{node.page_number}
              </span>
            </div>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="animate-fade-in">{node.children.map((child) => renderTreeNode(child, depth + 1))}</div>
        )}
      </div>
    );
  };

  return (
    <aside
      style={{ width: `${widthPct}%` }}
      className="min-w-[220px] bg-white dark:bg-[#111827] border-r border-[#E7E5E0] dark:border-slate-800 flex flex-col h-full overflow-hidden shrink-0"
    >
      <div className="grid grid-cols-3 border-b border-[#E7E5E0] dark:border-slate-800 bg-[#F6F5F1] dark:bg-slate-900 p-1 gap-1 shrink-0">
        <button
          onClick={() => setActiveTab("outline")}
          className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-semibold transition-all ${
            activeTab === "outline"
              ? "bg-white dark:bg-slate-800 text-[#18181B] dark:text-white shadow-xs border border-[#E7E5E0] dark:border-slate-700"
              : "text-stone-500 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white"
          }`}
        >
          <FolderTree className="w-3 h-3" />
          Outline
        </button>
        <button
          onClick={() => setActiveTab("traps")}
          className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-semibold transition-all ${
            activeTab === "traps"
              ? "bg-white dark:bg-slate-800 text-rose-800 dark:text-rose-400 shadow-xs border border-[#E7E5E0] dark:border-slate-700"
              : "text-stone-500 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white"
          }`}
        >
          <AlertTriangle className="w-3 h-3" />
          Traps ({silentTraps.length})
        </button>
        <button
          onClick={() => setActiveTab("glossary")}
          className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-semibold transition-all ${
            activeTab === "glossary"
              ? "bg-white dark:bg-slate-800 text-[#18181B] dark:text-white shadow-xs border border-[#E7E5E0] dark:border-slate-700"
              : "text-stone-500 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white"
          }`}
        >
          <BookMarked className="w-3 h-3" />
          Glossary
        </button>
      </div>

      <div key={activeTab} className="flex-1 overflow-y-auto p-2.5 animate-fade-in">
        {activeTab === "outline" && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3 h-3 text-stone-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={outlineSearch}
                  onChange={(e) => setOutlineSearch(e.target.value)}
                  placeholder="Filter sections..."
                  className="w-full pl-7 pr-2 py-1 text-[11px] bg-[#F6F5F1] dark:bg-slate-900 text-[#18181B] dark:text-slate-100 border border-[#E7E5E0] dark:border-slate-700 rounded-md focus:outline-none focus:ring-1 focus:ring-stone-400"
                />
              </div>
              <button
                onClick={toggleAll}
                title={allExpanded ? "Collapse All" : "Expand All"}
                className="p-1.5 rounded-md border border-[#E7E5E0] dark:border-slate-700 bg-[#F6F5F1] dark:bg-slate-900 text-stone-600 dark:text-slate-300 hover:text-[#18181B] dark:hover:text-white"
              >
                <ChevronsUpDown className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-0.5">
              {astTree.length === 0 ? (
                <p className="text-xs text-stone-400 p-4 text-center">No structural outline parsed.</p>
              ) : (
                astTree.map((node) => renderTreeNode(node))
              )}
            </div>
          </div>
        )}

        {activeTab === "traps" && (
          <div className="space-y-2.5">
            {silentTraps.length === 0 ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 p-4 text-center font-medium">
                No silent traps or statutory issues detected.
              </p>
            ) : (
              silentTraps.map((trap, tIdx) => (
                <div
                  key={trap.trap_id}
                  onClick={() => {
                    if (trap.page_number) {
                      onJumpToClause({
                        page_number: trap.page_number,
                        bboxes: trap.bboxes || [],
                        label: trap.section_number ? `Sec ${trap.section_number}` : trap.title,
                        risk_level: trap.severity,
                        pulseKey: Date.now(),
                      });
                    }
                  }}
                  className={`p-3 rounded-xl border transition-all duration-200 animate-fade-in-up ${
                    trap.page_number ? "cursor-pointer hover:shadow-sm hover:scale-[1.01]" : ""
                  } ${
                    trap.severity === "Critical" || trap.severity === "High"
                      ? "bg-rose-50/60 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-900/60"
                      : "bg-amber-50/60 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-900/60"
                  }`}
                  style={{ animationDelay: `${tIdx * 60}ms` }}
                >
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300">
                      <Scale className="w-2.5 h-2.5" />
                      {trap.category}
                    </span>
                    {trap.page_number && (
                      <span className="font-mono text-[10px] font-medium text-stone-500 dark:text-slate-400">
                        Sec {trap.section_number} · p.{trap.page_number}
                      </span>
                    )}
                  </div>
                  <div className="font-serif text-[13px] font-semibold text-[#18181B] dark:text-white mb-1 leading-snug">
                    {trap.title}
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-slate-300 leading-relaxed mb-2">
                    {trap.description}
                  </p>
                  {trap.statutory_reference && (
                    <div className="font-mono text-[10px] font-semibold text-rose-800 dark:text-rose-300 mb-1.5">
                      {trap.statutory_reference}
                    </div>
                  )}
                  <div className="text-[11px] bg-white dark:bg-slate-900 border border-[#E7E5E0] dark:border-slate-800 rounded-lg p-2 text-stone-700 dark:text-slate-200">
                    <span className="font-semibold text-[#18181B] dark:text-white">Recommended: </span>
                    {trap.recommended_clause}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "glossary" && (
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={glossarySearch}
                onChange={(e) => setGlossarySearch(e.target.value)}
                placeholder="Search defined terms..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#F6F5F1] dark:bg-slate-900 text-[#18181B] dark:text-slate-100 border border-[#E7E5E0] dark:border-slate-700 rounded-lg focus:outline-none"
              />
            </div>

            {filteredGlossary.length === 0 ? (
              <p className="text-xs text-stone-400 p-4 text-center">No defined terms found.</p>
            ) : (
              filteredGlossary.map((g, gIdx) => (
                <div
                  key={g.term}
                  onClick={() =>
                    onJumpToClause({
                      page_number: g.page_number,
                      bboxes: g.bboxes || [],
                      label: g.term,
                      risk_level: "Low",
                      pulseKey: Date.now(),
                    })
                  }
                  className="p-2.5 rounded-xl border border-[#E7E5E0] dark:border-slate-800 bg-[#F6F5F1]/60 dark:bg-slate-900/60 hover:bg-white dark:hover:bg-slate-800 hover:border-amber-400/80 dark:hover:border-amber-600/70 hover:scale-[1.01] cursor-pointer transition-all duration-200 animate-fade-in-up"
                  style={{ animationDelay: `${Math.min(gIdx * 40, 280)}ms` }}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-serif text-[13px] font-semibold text-[#18181B] dark:text-white">
                      &ldquo;{g.term}&rdquo;
                    </span>
                    <span className="font-mono text-[10px] text-stone-500 dark:text-slate-400">
                      Sec {g.section_number} · p.{g.page_number}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-slate-300 leading-relaxed">
                    {g.definition}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
