import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Play,
  Plus,
  Save,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import {
  ArchitectureRule,
  ChangeImpactAnalysisResult,
  ChangeTargetSpec,
  CodeGraph,
  CodeGraphNode,
  GraphProviderStatus,
  MergeReadinessVerdict,
  VerificationExecutionRun,
} from '../../types/graphTypes';
import { SprintFeature } from '../../types';

interface ChangeImpactStudioPanelProps {
  graph: CodeGraph;
  status: GraphProviderStatus;
  selectedNode: CodeGraphNode | null;
  target: ChangeTargetSpec;
  impact: ChangeImpactAnalysisResult;
  rules: ArchitectureRule[];
  sprintFeatures: SprintFeature[];
  latestRun: VerificationExecutionRun | null;
  isLoadingDiff: boolean;
  isRunningTests: boolean;
  diffError: string | null;
  includeDemoRules: boolean;
  onToggleDemoRules: (v: boolean) => void;
  onApproveRule: (ruleId: string) => void;
  onAddCustomRule: (rule: Omit<ArchitectureRule, 'id' | 'status' | 'humanApproved'>) => void;
  onSelectTargetNode: (nodeId: string) => void;
  onSelectFileTarget: (filePath: string) => void;
  onLoadWorkingTreeDiff: () => void;
  onLoadCommitDiff: (ref: string) => void;
  onLoadBranchCompare: (baseRef: string, headRef: string) => void;
  onLoadSprintPR: (pr: SprintFeature) => void;
  onRunVerificationTests: (scope: 'affected' | 'full', approved: boolean) => void;
  onCancelTests: () => void;
  onSaveImpactToMemory: () => void;
  onNavigateToSection: (section: string) => void;
  onInspectAffectedNode: (nodeId: string) => void;
}

type InputTab = 'file' | 'working' | 'commit' | 'branch';
type ImpactListTab = 'files' | 'work';

const VERDICT_STYLE: Record<
  MergeReadinessVerdict,
  { badge: string; border: string; icon: React.ReactNode; label: string }
> = {
  BLOCKED: {
    badge: 'bg-rose-700 text-white',
    border: 'border-rose-300 bg-rose-50/70',
    icon: <AlertOctagon className="h-5 w-5 text-rose-700 shrink-0" aria-hidden="true" />,
    label: 'Do not ship yet',
  },
  'REVIEW REQUIRED': {
    badge: 'bg-amber-700 text-white',
    border: 'border-amber-300 bg-amber-50/70',
    icon: <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0" aria-hidden="true" />,
    label: 'Needs checks first',
  },
  'CONDITIONAL PASS': {
    badge: 'bg-sky-700 text-white',
    border: 'border-sky-300 bg-sky-50/70',
    icon: <ShieldCheck className="h-5 w-5 text-sky-700 shrink-0" aria-hidden="true" />,
    label: 'Scoped checks passed',
  },
  'ENGINEERING CHECKS PASSED': {
    badge: 'bg-emerald-700 text-white',
    border: 'border-emerald-300 bg-emerald-50/70',
    icon: <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" aria-hidden="true" />,
    label: 'Ready for PR review',
  },
};

export const ChangeImpactStudioPanel: React.FC<ChangeImpactStudioPanelProps> = ({
  graph,
  status,
  selectedNode,
  target,
  impact,
  rules,
  sprintFeatures,
  latestRun,
  isLoadingDiff,
  isRunningTests,
  diffError,
  includeDemoRules,
  onToggleDemoRules,
  onApproveRule,
  onAddCustomRule,
  onSelectTargetNode,
  onSelectFileTarget,
  onLoadWorkingTreeDiff,
  onLoadCommitDiff,
  onLoadBranchCompare,
  onLoadSprintPR,
  onRunVerificationTests,
  onCancelTests,
  onSaveImpactToMemory,
  onNavigateToSection,
  onInspectAffectedNode,
}) => {
  const [inputTab, setInputTab] = useState<InputTab>('file');
  const [impactListTab, setImpactListTab] = useState<ImpactListTab>('files');
  const [commitInput, setCommitInput] = useState('HEAD');
  const [baseBranchInput, setBaseBranchInput] = useState('main');
  const [headBranchInput, setHeadBranchInput] = useState(
    status.branch !== 'unavailable' ? status.branch : 'HEAD'
  );
  const [runApproved, setRunApproved] = useState(false);

  // Human Go / No-Go review sign-off checkboxes
  const [reviewedCallersCheck, setReviewedCallersCheck] = useState(false);
  const [confirmReadyCheck, setConfirmReadyCheck] = useState(false);

  const [showThresholds, setShowThresholds] = useState(false);
  const [showRawLogs, setShowRawLogs] = useState(false);
  const [showNewRuleForm, setShowNewRuleForm] = useState(false);
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleSource, setNewRuleSource] = useState('src/components/views/');
  const [newRuleTarget, setNewRuleTarget] = useState('ext:firebase/firestore');

  const fileNodes = graph.nodes
    .filter((n) => (n.type === 'file' || n.type === 'test') && n.sourcePath)
    .sort((a, b) => (a.sourcePath || '').localeCompare(b.sourcePath || ''));

  const verdictStyle = VERDICT_STYLE[impact.mergeReadiness.verdict];
  const productionAffected = impact.allAffectedNodes.filter((a) => a.node.type !== 'test');
  const confirmedBlockers = impact.architectureFindings.filter(
    (f) => f.status === 'confirmed_violation' && f.rule.severity === 'blocker'
  );
  const testsPassingForCommit = Boolean(
    latestRun &&
      latestRun.passed &&
      (status.commitSha === 'unavailable' || latestRun.commitSha === status.commitSha)
  );

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleTitle.trim()) return;
    onAddCustomRule({
      title: newRuleTitle.trim(),
      description: `Rule: ${newRuleSource.trim()} must not import ${newRuleTarget.trim()}`,
      ruleType: 'layer_boundary',
      forbiddenSourcePrefix: newRuleSource.trim(),
      forbiddenTargetPrefixOrId: newRuleTarget.trim(),
      severity: 'blocker',
    });
    setNewRuleTitle('');
    setShowNewRuleForm(false);
  };

  return (
    <div className="space-y-4">
      {/* 1. Clean Single-Focus Target Selector */}
      <section className="rounded-xl border border-surface-border bg-white p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="type-section-title text-ink-primary">Change Impact Studio</h2>
            <p className="text-xs text-ink-secondary">
              Pick what you plan to change, see who relies on it, check architecture rules, and run only relevant tests.
            </p>
          </div>
          <button
            type="button"
            onClick={onSaveImpactToMemory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-ink-primary hover:border-[#C2410C] cursor-pointer shrink-0"
          >
            <Save className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
            <span>Save Summary to Memory</span>
          </button>
        </div>

        {/* Clean 4-Mode Segmented Control */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 pt-1 border-t border-surface-border">
          <div className="inline-flex rounded-lg border border-surface-border bg-[#FAF7F2] p-0.5 text-xs shrink-0">
            {(
              [
                ['file', 'File or Node'],
                ['working', 'Local Edits'],
                ['commit', 'Commit'],
                ['branch', 'Branch / PR'],
              ] as Array<[InputTab, string]>
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setInputTab(tabId)}
                className={`rounded-md px-3 py-1.5 font-semibold cursor-pointer ${
                  inputTab === tabId
                    ? 'bg-[#18181b] text-white'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 flex flex-wrap items-center gap-2 text-xs">
            {inputTab === 'file' && (
              <>
                <select
                  id="impact-file-select"
                  aria-label="Choose file to analyze"
                  value={target.files[0]?.path || selectedNode?.sourcePath || ''}
                  onChange={(e) => {
                    if (e.target.value) onSelectFileTarget(e.target.value);
                  }}
                  className="flex-1 min-w-[220px] rounded-lg border border-surface-border bg-[#FAF7F2] px-3 py-1.5 font-mono text-xs text-ink-primary"
                >
                  <option value="">Select a file...</option>
                  {fileNodes.map((fn) => (
                    <option key={fn.id} value={fn.sourcePath}>
                      {fn.sourcePath}
                    </option>
                  ))}
                </select>
                {selectedNode && (
                  <button
                    type="button"
                    onClick={() => onSelectTargetNode(selectedNode.id)}
                    className="rounded-lg border border-surface-border bg-white px-3 py-1.5 font-semibold text-[#C2410C] hover:border-[#C2410C] cursor-pointer"
                  >
                    Use focused circle ({selectedNode.label})
                  </button>
                )}
              </>
            )}

            {inputTab === 'working' && (
              <button
                type="button"
                onClick={onLoadWorkingTreeDiff}
                disabled={isLoadingDiff || !status.available}
                className="btn-secondary-dark text-xs disabled:opacity-50"
              >
                <span>{isLoadingDiff ? 'Checking Git...' : 'Analyze uncommitted local edits'}</span>
              </button>
            )}

            {inputTab === 'commit' && (
              <>
                <input
                  type="text"
                  value={commitInput}
                  onChange={(e) => setCommitInput(e.target.value)}
                  aria-label="Commit SHA"
                  placeholder="HEAD or SHA"
                  className="w-44 rounded-lg border border-surface-border bg-[#FAF7F2] px-3 py-1.5 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => onLoadCommitDiff(commitInput)}
                  disabled={isLoadingDiff || !status.available}
                  className="btn-secondary-dark text-xs disabled:opacity-50"
                >
                  Load commit diff
                </button>
              </>
            )}

            {inputTab === 'branch' && (
              <>
                <input
                  type="text"
                  value={baseBranchInput}
                  onChange={(e) => setBaseBranchInput(e.target.value)}
                  aria-label="Base branch"
                  className="w-28 rounded-lg border border-surface-border bg-[#FAF7F2] px-2.5 py-1.5 font-mono text-xs"
                />
                <span className="text-ink-muted">...</span>
                <input
                  type="text"
                  value={headBranchInput}
                  onChange={(e) => setHeadBranchInput(e.target.value)}
                  aria-label="Head branch"
                  className="w-40 rounded-lg border border-surface-border bg-[#FAF7F2] px-2.5 py-1.5 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => onLoadBranchCompare(baseBranchInput, headBranchInput)}
                  disabled={isLoadingDiff || !status.available}
                  className="btn-secondary-dark text-xs disabled:opacity-50"
                >
                  Compare branches
                </button>
                <select
                  aria-label="Select tracked Sprint PR"
                  defaultValue=""
                  onChange={(e) => {
                    const found = sprintFeatures.find((s) => s.id === e.target.value);
                    if (found) onLoadSprintPR(found);
                  }}
                  className="rounded-lg border border-surface-border bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-ink-primary"
                >
                  <option value="">Or pick sprint PR...</option>
                  {sprintFeatures.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      PR #{sp.prNumber} — {sp.title}
                    </option>
                  ))}
                </select>
              </>
            )}

            <span className="ml-auto font-mono text-[11px] text-ink-secondary">
              Target: <strong className="text-ink-primary">{target.label}</strong>
            </span>
          </div>
        </div>

        {diffError && (
          <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900">
            {diffError}
          </div>
        )}
      </section>

      {/* 2. Decision Banner + "Should This Change Go In?" Checkboxes + Blast Radius KPIs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className={`lg:col-span-7 rounded-xl border p-4 space-y-3.5 ${verdictStyle.border}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {verdictStyle.icon}
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
                  Deterministic Merge Assessment · {verdictStyle.label}
                </div>
                <h3 className="text-base font-bold text-ink-primary">{impact.mergeReadiness.headline}</h3>
              </div>
            </div>
            <span className={`rounded-md px-2.5 py-1 text-xs font-bold tracking-wide ${verdictStyle.badge}`}>
              {impact.mergeReadiness.verdict}
            </span>
          </div>

          {/* Human Go / No-Go Checkboxes */}
          <div className="rounded-xl border border-surface-border bg-white p-3.5 space-y-2.5 text-xs">
            <div className="font-semibold text-ink-primary">
              Should this change go in? (Go / No-Go Checklist)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="flex items-start gap-2 rounded-lg border border-surface-border bg-[#FAF7F2] px-3 py-2">
                {confirmedBlockers.length === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-semibold text-ink-primary">Follows architecture rules</div>
                  <div className="text-[11px] text-ink-secondary">
                    {confirmedBlockers.length === 0
                      ? 'Zero blocking violations found'
                      : `${confirmedBlockers.length} blocking violation(s)`}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-surface-border bg-[#FAF7F2] px-3 py-2">
                {testsPassingForCommit ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-semibold text-ink-primary">Impacted tests verified</div>
                  <div className="text-[11px] text-ink-secondary">
                    {testsPassingForCommit
                      ? `${latestRun?.passedTests} tests passed on commit`
                      : `${impact.testPlan.selectedTests.length} suite(s) ready below`}
                  </div>
                </div>
              </div>

              <label className="flex items-start gap-2 rounded-lg border border-surface-border bg-white px-3 py-2 cursor-pointer hover:border-[#C2410C]">
                <input
                  type="checkbox"
                  checked={reviewedCallersCheck}
                  onChange={(e) => setReviewedCallersCheck(e.target.checked)}
                  className="mt-0.5 accent-[#18181b]"
                />
                <span>
                  <strong className="block text-ink-primary">Reviewed who relies on this</strong>
                  <span className="text-[11px] text-ink-secondary">
                    Checked {impact.directImpacts.length} direct & {impact.transitiveImpacts.length} indirect files
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2 rounded-lg border border-surface-border bg-white px-3 py-2 cursor-pointer hover:border-[#C2410C]">
                <input
                  type="checkbox"
                  checked={confirmReadyCheck}
                  onChange={(e) => setConfirmReadyCheck(e.target.checked)}
                  className="mt-0.5 accent-[#C2410C]"
                />
                <span>
                  <strong className="block text-ink-primary">Ready to include in PR</strong>
                  <span className="text-[11px] text-ink-secondary">
                    Reviewer sign-off for {target.files[0]?.path || target.label}
                  </span>
                </span>
              </label>
            </div>

            <p className="text-[11px] text-ink-secondary pt-0.5">
              Note: GitHub branch protection and PR peer approvals remain outside local checks.
            </p>
          </div>
        </section>

        {/* Clean Blast Radius KPIs & Risk */}
        <section className="lg:col-span-5 rounded-xl border border-surface-border bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink-primary">Blast Radius & Risk</h3>
            <span
              className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${
                impact.riskClassification.level === 'HIGH'
                  ? 'bg-rose-100 text-rose-800 border border-rose-300'
                  : impact.riskClassification.level === 'MEDIUM'
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
              }`}
            >
              {impact.riskClassification.level} RISK
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-surface-border bg-[#FAF7F2] py-2.5 px-2">
              <div className="font-mono text-lg font-bold text-ink-primary tabular-nums">
                {impact.directImpacts.length}
              </div>
              <div className="text-[11px] text-ink-secondary">Direct Callers</div>
            </div>
            <div className="rounded-lg border border-surface-border bg-[#FAF7F2] py-2.5 px-2">
              <div className="font-mono text-lg font-bold text-[#C2410C] tabular-nums">
                {productionAffected.length}
              </div>
              <div className="text-[11px] text-ink-secondary">Total Affected</div>
            </div>
            <div className="rounded-lg border border-surface-border bg-[#FAF7F2] py-2.5 px-2">
              <div className="font-mono text-lg font-bold text-ink-primary tabular-nums">
                {impact.impactedModules.length}
              </div>
              <div className="text-[11px] text-ink-secondary">Areas Touched</div>
            </div>
          </div>

          <ul className="space-y-1.5 text-xs">
            {impact.riskClassification.factors.slice(0, 3).map((f) => (
              <li
                key={f.id}
                className="flex items-start justify-between gap-2 rounded-lg bg-[#FAF7F2] px-3 py-2"
              >
                <span className="font-medium text-ink-primary">{f.label}</span>
                {f.metric && (
                  <span className="font-mono text-[11px] text-[#C2410C] shrink-0">{f.metric}</span>
                )}
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={() => setShowThresholds((v) => !v)}
            className="text-[11px] text-ink-secondary hover:text-ink-primary underline cursor-pointer"
          >
            {showThresholds ? 'Hide scoring criteria' : 'How risk is scored'}
          </button>
          {showThresholds && (
            <p className="text-[11px] text-ink-secondary bg-[#FAF7F2] p-2.5 rounded-lg border border-surface-border">
              {impact.riskClassification.thresholdsSummary}
            </p>
          )}
        </section>
      </div>

      {/* 3. Affected Files & Project Connections (Clean Single-Surface Switcher) */}
      <section className="rounded-xl border border-surface-border bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-surface-border bg-[#FAF7F2] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setImpactListTab('files')}
              className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                impactListTab === 'files' ? 'bg-[#18181b] text-white' : 'text-ink-secondary'
              }`}
            >
              What Could Break ({productionAffected.length})
            </button>
            <button
              type="button"
              onClick={() => setImpactListTab('work')}
              className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                impactListTab === 'work' ? 'bg-[#18181b] text-white' : 'text-ink-secondary'
              }`}
            >
              Linked Features, Bugs & Decisions ({impact.impactedProjectEntities.length})
            </button>
          </div>

          {impact.unmappedFiles.length > 0 && (
            <span className="text-xs font-medium text-amber-800">
              {impact.unmappedFiles.length} unmapped file(s) outside scan
            </span>
          )}
        </div>

        {impactListTab === 'files' ? (
          productionAffected.length === 0 ? (
            <p className="text-xs text-ink-secondary py-4 text-center rounded-lg border border-dashed border-surface-border">
              No downstream production files depend on this target.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-surface-border text-ink-secondary">
                    <th className="py-2 pr-3 font-semibold">Affected File / Item</th>
                    <th className="py-2 pr-3 font-semibold">Distance</th>
                    <th className="py-2 pr-3 font-semibold">Area</th>
                    <th className="py-2 font-semibold">Connection Path</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border/60">
                  {productionAffected.slice(0, 25).map((item) => (
                    <tr key={item.node.id} className="hover:bg-[#FAF7F2]">
                      <td className="py-2 pr-3 font-medium">
                        <button
                          type="button"
                          onClick={() => onInspectAffectedNode(item.node.id)}
                          className="font-mono text-xs text-[#C2410C] hover:underline cursor-pointer text-left"
                        >
                          {item.node.label}
                        </button>
                      </td>
                      <td className="py-2 pr-3 text-ink-secondary">
                        {item.distance === 1 ? 'Direct caller' : `${item.distance} steps away`}
                      </td>
                      <td className="py-2 pr-3 text-ink-secondary">{item.moduleName}</td>
                      <td className="py-2 font-mono text-[11px] text-ink-secondary">
                        {item.causeChain.map((h) => `${h.fromLabel} → ${h.targetLabel}`).join(' → ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : impact.impactedProjectEntities.length === 0 ? (
          <p className="text-xs text-ink-secondary py-4 text-center rounded-lg border border-dashed border-surface-border">
            No verified project or feature mapping is available for this code change.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {impact.impactedProjectEntities.map((ent) => (
              <div
                key={`${ent.entityType}:${ent.id}`}
                className="rounded-lg border border-surface-border bg-[#FAF7F2] p-3 text-xs flex items-start justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-ink-primary truncate">
                    <span className="font-mono text-[#C2410C] mr-1.5">[{ent.code}]</span>
                    {ent.title}
                  </div>
                  <div className="text-[11px] text-ink-secondary">{ent.evidence}</div>
                </div>
                {ent.routeSection && (
                  <button
                    type="button"
                    onClick={() => onNavigateToSection(ent.routeSection!)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] hover:underline shrink-0 cursor-pointer"
                  >
                    <span>Open</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Architecture Guard + Simple Test Execution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <section className="xl:col-span-5 rounded-xl border border-surface-border bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink-primary">Architecture Rules</h3>
            <button
              type="button"
              onClick={() => setShowNewRuleForm((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-[#FAF7F2] px-2.5 py-1 text-xs font-semibold text-ink-primary hover:border-[#C2410C] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add rule</span>
            </button>
          </div>

          {showNewRuleForm && (
            <form
              onSubmit={handleCreateRule}
              className="rounded-lg border border-surface-border bg-[#FAF7F2] p-3 space-y-2 text-xs"
            >
              <input
                type="text"
                value={newRuleTitle}
                onChange={(e) => setNewRuleTitle(e.target.value)}
                placeholder="Rule name (requires approval before enforcing)"
                className="w-full rounded border border-surface-border bg-white px-2.5 py-1.5"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newRuleSource}
                  onChange={(e) => setNewRuleSource(e.target.value)}
                  className="rounded border border-surface-border bg-white px-2 py-1.5 font-mono text-[11px]"
                />
                <input
                  type="text"
                  value={newRuleTarget}
                  onChange={(e) => setNewRuleTarget(e.target.value)}
                  className="rounded border border-surface-border bg-white px-2 py-1.5 font-mono text-[11px]"
                />
              </div>
              <button type="submit" className="btn-primary-orange text-xs">
                Save draft rule
              </button>
            </form>
          )}

          {impact.architectureFindings.length === 0 ? (
            <p className="rounded-lg border border-emerald-700/20 bg-emerald-50/50 p-3 text-xs text-emerald-950">
              All {rules.filter((r) => r.status !== 'deprecated').length} checked rule(s) passed cleanly.
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {impact.architectureFindings.map((f, idx) => (
                <li
                  key={`${f.rule.id}-${idx}`}
                  className="rounded-lg border border-surface-border bg-[#FAF7F2] p-2.5 space-y-1"
                >
                  <div className="font-semibold text-ink-primary">{f.rule.title}</div>
                  <div className="font-mono text-[11px] text-[#C2410C]">{f.evidencePath}</div>
                </li>
              ))}
            </ul>
          )}

          <ul className="space-y-1.5 text-xs pt-1">
            {rules.map((r) => (
              <li
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-surface-border px-3 py-2"
              >
                <span className="truncate font-medium text-ink-primary">
                  {r.isDemo && <span className="font-mono text-[#C2410C] mr-1">[DEMO]</span>}
                  {r.title}
                </span>
                {r.humanApproved ? (
                  <span className="rounded bg-emerald-50 border border-emerald-700/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 shrink-0">
                    Active
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onApproveRule(r.id)}
                    className="rounded border border-[#C2410C] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#C2410C] hover:bg-orange-50 cursor-pointer shrink-0"
                  >
                    Approve Rule
                  </button>
                )}
              </li>
            ))}
          </ul>

          <label className="inline-flex items-center gap-1.5 text-[11px] text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={includeDemoRules}
              onChange={(e) => onToggleDemoRules(e.target.checked)}
            />
            <span>Include sample demo rule</span>
          </label>
        </section>

        {/* Simple Executable Test Plan */}
        <section className="xl:col-span-7 rounded-xl border border-surface-border bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Terminal className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-ink-primary">
                Tests to Run ({impact.testPlan.selectedTests.length})
              </h3>
            </div>
            {impact.testPlan.fullSuiteFallbackRequired && (
              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                Full suite safer here
              </span>
            )}
          </div>

          {impact.testPlan.selectedTests.length > 0 && (
            <div className="flex flex-wrap gap-1.5 text-xs">
              {impact.testPlan.selectedTests.map((t) => (
                <span
                  key={t.testFilePath}
                  className="rounded-md border border-emerald-700/20 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] text-emerald-950"
                >
                  {t.testFilePath.replace('src/__tests__/', '')}
                </span>
              ))}
            </div>
          )}

          {impact.testPlan.fullSuiteFallbackRequired && (
            <p className="text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {impact.testPlan.fallbackReasons[0]}
            </p>
          )}

          <div className="rounded-lg border border-surface-border bg-[#FAF7F2] p-3 space-y-2.5 text-xs">
            <label className="flex items-start gap-2 cursor-pointer text-ink-primary font-medium">
              <input
                type="checkbox"
                checked={runApproved}
                onChange={(e) => setRunApproved(e.target.checked)}
                className="mt-0.5 accent-[#18181b]"
              />
              <span>
                I approve executing the allowlisted local Vitest suite for commit{' '}
                <code className="font-mono">{status.shortSha}</code>
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={
                  !runApproved ||
                  !status.available ||
                  isRunningTests ||
                  impact.testPlan.selectedTests.length === 0
                }
                onClick={() => onRunVerificationTests('affected', runApproved)}
                className="btn-primary-orange text-xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Play className="h-3.5 w-3.5 text-[#161616]" aria-hidden="true" />
                <span>{isRunningTests ? 'Running tests...' : 'Run Affected Tests'}</span>
              </button>

              <button
                type="button"
                disabled={!runApproved || !status.available || isRunningTests}
                onClick={() => onRunVerificationTests('full', runApproved)}
                className="btn-secondary-dark text-xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>Run Full Suite</span>
              </button>

              {isRunningTests && (
                <button
                  type="button"
                  onClick={onCancelTests}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              )}
            </div>
          </div>

          {latestRun && (
            <div className="rounded-lg border border-surface-border bg-white p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    latestRun.passed ? 'text-emerald-800' : 'text-rose-800'
                  }`}
                >
                  {latestRun.passed ? (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                  )}
                  {latestRun.passed ? 'Verification Passed' : 'Verification Failed'} (exit{' '}
                  {latestRun.exitCode})
                </span>
                <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                  {latestRun.passedFiles} file(s) passed, {latestRun.failedFiles} failed ·{' '}
                  {latestRun.passedTests} test(s) passed ({(latestRun.durationMs / 1000).toFixed(1)}s)
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowRawLogs((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-secondary hover:text-ink-primary cursor-pointer"
              >
                {showRawLogs ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                <span>{showRawLogs ? 'Hide test output' : 'Show terminal output'}</span>
              </button>

              {showRawLogs && (
                <pre className="max-h-40 overflow-auto rounded bg-[#18181b] text-[#FAF7F2] p-2.5 font-mono text-[10px] leading-relaxed">
                  {latestRun.output}
                </pre>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
