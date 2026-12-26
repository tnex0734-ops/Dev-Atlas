import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  GitCommit,
  Layers,
  Network,
  Play,
  Sparkles,
} from 'lucide-react';
import {
  ChangeImpactAnalysisResult,
  CodeGraph,
  CodeGraphNode,
  ImpactedProjectEntity,
  NodeHistory,
} from '../../types/graphTypes';
import {
  buildNodeExplanation,
  formatCompleteDeveloperHandoff,
  formatNodeArchitectureCopy,
  formatNodeImplementationCopy,
  formatNodeSummaryCopy,
} from '../../services/graph/changeImpactEngine';

interface NodeIntelligenceInspectorProps {
  graph: CodeGraph;
  node: CodeGraphNode | null;
  history: NodeHistory | null;
  historyLoading: boolean;
  onSelectNode: (nodeId: string) => void;
  onAnalyseImpact: (node: CodeGraphNode) => void;
  onAskDevAtlas: (promptText: string) => void;
  projectEntitiesForNode: ImpactedProjectEntity[];
  activeImpact?: ChangeImpactAnalysisResult | null;
  onNavigateToSection: (section: string) => void;
  onCopySuccess: (label: string) => void;
}

export const NodeIntelligenceInspector: React.FC<NodeIntelligenceInspectorProps> = ({
  graph,
  node,
  history,
  historyLoading,
  onSelectNode,
  onAnalyseImpact,
  onAskDevAtlas,
  projectEntitiesForNode,
  activeImpact,
  onNavigateToSection,
  onCopySuccess,
}) => {
  const [expandedCommitSha, setExpandedCommitSha] = useState<string | null>(null);
  const [showSourceSnippet, setShowSourceSnippet] = useState(false);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewMarkdown, setPreviewMarkdown] = useState<string | null>(null);

  const explanation = useMemo(() => {
    if (!node) return null;
    return buildNodeExplanation({ graph, node, history });
  }, [graph, node, history]);

  const copyText = async (id: string, label: string, content: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
      }
      setCopiedId(id);
      setPreviewMarkdown(content);
      onCopySuccess(label);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
    } catch {
      setPreviewMarkdown(content);
      onCopySuccess(`${label} (opened below for manual copy)`);
    }
  };

  if (!node || !explanation) {
    return (
      <aside
        aria-label="Details Inspector"
        className="rounded-xl border border-surface-border bg-white p-8 text-center text-sm text-ink-secondary shadow-xs"
      >
        Pick any circle on the graph or any item from the file list to inspect what it does, recent commits, and what depends on it.
      </aside>
    );
  }

  return (
    <aside
      aria-label="Node Details Inspector"
      className="rounded-xl border border-surface-border bg-white flex flex-col max-h-[650px] overflow-y-auto divide-y divide-surface-border shadow-xs"
    >
      {/* SECTION 1: Overview */}
      <section className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-ink-secondary mb-1">
              <span className="rounded bg-[#FAF7F2] border border-surface-border px-2 py-0.5 font-mono text-[11px] uppercase text-ink-primary">
                {node.type}
              </span>
              <span className="truncate">{node.communityName || 'Core'}</span>
            </div>
            <h2 className="type-section-title text-ink-primary break-words">{node.label}</h2>
          </div>

          <button
            type="button"
            onClick={() => onAnalyseImpact(node)}
            className="btn-primary-orange text-xs shrink-0"
          >
            <Play className="h-3.5 w-3.5 text-[#161616]" aria-hidden="true" />
            <span>Analyse change impact</span>
          </button>
        </div>

        <dl className="grid grid-cols-1 gap-1.5 text-xs bg-[#FAF7F2] rounded-lg border border-surface-border p-3">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-secondary shrink-0">Location</dt>
            <dd className="font-mono text-ink-primary truncate">
              {node.sourcePath || 'External'}
              {node.lineStart ? `:${node.lineStart}` : ''}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-secondary shrink-0">Last changed</dt>
            <dd className="font-mono text-ink-primary tabular-nums">
              {history?.commits?.[0]?.date
                ? `${history.commits[0].date.slice(0, 10)} (${history.commits[0].shortSha})`
                : 'No commit history'}
            </dd>
          </div>
        </dl>
      </section>

      {/* SECTION 2: Previous Changes (Git History) */}
      <section className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <GitCommit className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            <h3 className="text-xs font-semibold text-ink-primary">
              Previous Changes (Git History)
            </h3>
          </div>
          {history?.sourceSnippet && (
            <button
              type="button"
              onClick={() => setShowSourceSnippet((s) => !s)}
              className="text-xs font-semibold text-[#C2410C] hover:underline cursor-pointer"
            >
              {showSourceSnippet ? 'Hide code' : 'Preview code'}
            </button>
          )}
        </div>

        {historyLoading ? (
          <p className="text-xs text-ink-secondary">Checking commit history...</p>
        ) : !history?.available ? (
          <p className="text-xs text-ink-secondary rounded-lg bg-[#FAF7F2] px-3 py-2">
            No verified Git history is available for this item.
          </p>
        ) : (
          <div className="space-y-2">
            {history.hasUncommittedChanges && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 font-medium">
                Has local uncommitted edits
              </div>
            )}

            {history.commits.length === 0 ? (
              <p className="text-xs text-ink-secondary">No committed history recorded yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {history.commits.slice(0, 4).map((c) => {
                  const isOpen = expandedCommitSha === c.sha;
                  return (
                    <li key={c.sha} className="rounded-lg border border-surface-border bg-white text-xs">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setExpandedCommitSha(isOpen ? null : c.sha)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#FAF7F2] cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          {isOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                          )}
                          <span className="font-mono text-[11px] text-[#C2410C] shrink-0">
                            {c.shortSha}
                          </span>
                          <span className="truncate font-medium text-ink-primary">{c.subject}</span>
                        </span>
                        <span className="font-mono text-[11px] text-ink-secondary shrink-0 tabular-nums">
                          {c.date.slice(0, 10)}
                        </span>
                      </button>
                      {isOpen && (
                        <div className="border-t border-surface-border bg-[#FAF7F2] px-3 py-2 text-[11px] font-mono text-ink-secondary">
                          {c.author} · {c.date.slice(0, 19).replace('T', ' ')}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {showSourceSnippet && history.sourceSnippet && (
              <pre className="max-h-48 overflow-auto rounded-lg border border-surface-border bg-[#18181b] text-[#FAF7F2] p-3 font-mono text-[11px] leading-relaxed">
                {history.sourceSnippet}
              </pre>
            )}
          </div>
        )}
      </section>

      {/* SECTION 3: How This Functionality Works */}
      <section className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <FileCode2 className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            <h3 className="text-xs font-semibold text-ink-primary">
              How This Functionality Works
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowTechnicalDetails((v) => !v)}
            className="text-xs font-medium text-ink-secondary hover:text-ink-primary cursor-pointer"
          >
            {showTechnicalDetails ? 'Less detail' : 'More detail'}
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <div className="border-l-2 border-emerald-600 pl-3 py-0.5 space-y-1">
            <div className="font-semibold text-ink-primary">Confirmed in code</div>
            <ul className="space-y-1 text-ink-secondary">
              {explanation.verifiedFacts.map((f, i) => (
                <li key={i}>{f.claim}</li>
              ))}
            </ul>
          </div>

          {explanation.inferredInsights.length > 0 && (
            <div className="border-l-2 border-amber-500 pl-3 py-0.5 space-y-1">
              <div className="font-semibold text-ink-primary">Likely role (inferred)</div>
              <p className="text-ink-secondary">{explanation.inferredInsights[0].claim}</p>
            </div>
          )}

          {showTechnicalDetails && (
            <div className="rounded-lg bg-[#FAF7F2] border border-surface-border p-3 space-y-1.5 text-ink-secondary">
              <div>
                <strong className="text-ink-primary">Inputs: </strong>
                {explanation.inputsSummary}
              </div>
              <div>
                <strong className="text-ink-primary">Error handling: </strong>
                {explanation.failureBehaviorNote}
              </div>
              <div>
                <strong className="text-ink-primary">Limits: </strong>
                {explanation.unknownGaps[0]}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 4: Architecture Used by This Node */}
      <section className="p-4 space-y-2">
        <div className="flex items-center gap-1.5">
          <Layers className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
          <h3 className="text-xs font-semibold text-ink-primary">Architecture & Imports</h3>
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          <span className="rounded-md border border-surface-border bg-[#FAF7F2] px-2.5 py-1 font-medium text-ink-primary">
            {explanation.architecturalLayer}
          </span>
          {explanation.dataAndApiBoundaries.map((b) => (
            <span
              key={b.id}
              className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-amber-950 font-medium"
            >
              {b.label}
            </span>
          ))}
        </div>
        {explanation.callees.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {explanation.callees.slice(0, 8).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectNode(c.id)}
                className="rounded-md border border-surface-border bg-white hover:border-[#C2410C] px-2 py-1 text-xs text-ink-primary cursor-pointer"
              >
                Uses {c.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* SECTION 5: What Depends On This Node? */}
      <section className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Network className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            <h3 className="text-xs font-semibold text-ink-primary">What Depends On This Node?</h3>
          </div>
          <span className="font-mono text-xs text-ink-secondary tabular-nums">
            {explanation.directDependants.length} direct · {explanation.relatedTests.length} tests
          </span>
        </div>

        {explanation.directDependants.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {explanation.directDependants.slice(0, 10).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onSelectNode(d.id)}
                className="rounded-md border border-surface-border bg-[#FAF7F2] hover:border-[#C2410C] px-2 py-1 text-xs font-medium text-ink-primary cursor-pointer"
              >
                {d.label}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-ink-secondary">Nothing else imports this directly.</p>
        )}

        {explanation.relatedTests.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {explanation.relatedTests.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectNode(t.id)}
                className="rounded-md border border-emerald-700/25 bg-emerald-50 hover:border-emerald-700 px-2 py-1 text-xs font-medium text-emerald-950 cursor-pointer"
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {projectEntitiesForNode.length > 0 && (
          <ul className="space-y-1 pt-1">
            {projectEntitiesForNode.slice(0, 4).map((ent) => (
              <li
                key={`${ent.entityType}:${ent.id}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-surface-border bg-[#FAF7F2] px-2.5 py-1.5 text-xs"
              >
                <span className="truncate text-ink-primary">
                  <strong className="font-mono text-[#C2410C] mr-1">[{ent.code}]</strong>
                  {ent.title}
                </span>
                {ent.routeSection && (
                  <button
                    type="button"
                    onClick={() => onNavigateToSection(ent.routeSection!)}
                    className="font-semibold text-[#C2410C] hover:underline shrink-0 cursor-pointer"
                  >
                    Open
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* SECTION 6: Copy Context & Ask AI */}
      <section className="p-4 space-y-2.5 bg-[#FAF7F2]">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => copyText('summary', 'Node Summary', formatNodeSummaryCopy(explanation))}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-surface-border bg-white px-2.5 py-2 text-xs font-semibold text-ink-primary hover:border-[#C2410C] cursor-pointer"
          >
            {copiedId === 'summary' ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-ink-muted" />
            )}
            <span>Copy node summary</span>
          </button>

          <button
            type="button"
            onClick={() =>
              copyText('arch', 'Architecture Context', formatNodeArchitectureCopy(explanation))
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-surface-border bg-white px-2.5 py-2 text-xs font-semibold text-ink-primary hover:border-[#C2410C] cursor-pointer"
          >
            {copiedId === 'arch' ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-ink-muted" />
            )}
            <span>Copy architecture</span>
          </button>

          <button
            type="button"
            onClick={() =>
              copyText(
                'impl',
                'Implementation Context',
                formatNodeImplementationCopy(explanation, history)
              )
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-surface-border bg-white px-2.5 py-2 text-xs font-semibold text-ink-primary hover:border-[#C2410C] cursor-pointer"
          >
            {copiedId === 'impl' ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-ink-muted" />
            )}
            <span>Copy code context</span>
          </button>

          <button
            type="button"
            onClick={() =>
              copyText(
                'handoff',
                'Full Handoff Markdown',
                formatCompleteDeveloperHandoff({
                  explanation,
                  history,
                  impact: activeImpact,
                  projectEntities: projectEntitiesForNode,
                })
              )
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-surface-border bg-[#18181b] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#27272a] cursor-pointer"
          >
            {copiedId === 'handoff' ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#FF6039]" />
            )}
            <span>Copy full handoff</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            onAskDevAtlas(
              `Prepare a clean developer handoff for "${node.label}" (${node.sourcePath || node.id}):\n\n${formatCompleteDeveloperHandoff(
                {
                  explanation,
                  history,
                  impact: activeImpact,
                  projectEntities: projectEntitiesForNode,
                }
              )}`
            )
          }
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#C2410C]/40 bg-white px-3 py-2 text-xs font-semibold text-[#C2410C] hover:bg-orange-50 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ask DevAtlas about this file</span>
        </button>

        {previewMarkdown && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-ink-secondary">
              <span>Copied Markdown Preview</span>
              <button
                type="button"
                onClick={() => setPreviewMarkdown(null)}
                className="underline cursor-pointer"
              >
                Close
              </button>
            </div>
            <pre className="max-h-32 overflow-auto rounded-lg border border-surface-border bg-white p-2.5 font-mono text-[10px] text-ink-secondary whitespace-pre-wrap">
              {previewMarkdown}
            </pre>
          </div>
        )}
      </section>
    </aside>
  );
};
