import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Zap,
  Copy,
  Check,
  BrainCircuit,
  BookOpen,
  FileText,
  Layers,
  Code2,
  Cpu,
  Coins,
  ShieldAlert,
  Gauge,
  SlidersHorizontal,
  Scale,
  RefreshCw,
  Info,
  CheckCircle2,
  TestTube,
  Flame,
  Minimize2,
  ShieldCheck,
  Undo2,
  AtSign,
  FileCode2,
  Search,
  X,
  Play,
  ClipboardList,
  Download,
  AlertTriangle,
  Terminal,
} from 'lucide-react';
import {
  DevCheckRunResult,
  FALLBACK_DEV_CHECKS,
  formatCombinedMarkdownReport,
  PromptAuditReport,
  runDevCheck,
  runPromptQualityAudit,
} from '../../services/promptAuditService';
import { useProject } from '../../context/ProjectContext';
import { useAI } from '../../context/AIContext';
import { LLMModelTarget, PromptOptimizationMode } from '../../types';
import {
  RepoFileCategory,
  WorkspaceFileEntry,
  filterWorkspaceFiles,
  getCachedFileContent,
  getFenceLanguage,
  listWorkspaceFiles,
  loadWorkspaceFileContent,
  truncateForPrompt,
} from '../../services/workspaceFilesService';

const DevAIChatBtn: React.FC = () => {
  const { openStudio } = useAI();
  return (
    <button
      onClick={() => openStudio('dev')}
      className="flex items-center gap-1.5 rounded-full bg-[#FF6039] px-3.5 py-2 text-xs font-bold text-[#161616] hover:bg-[#E54D26] active:scale-[0.98] transition-all shadow-[0px_2px_8px_rgba(255,96,57,0.25)] touch-target cursor-pointer"
    >
      <BrainCircuit className="h-3.5 w-3.5 text-[#161616]" />
      <span>Open Dev AI Chat</span>
    </button>
  );
};

export const PromptGeneratorView: React.FC = () => {
  const {
    contextBlocks,
    prds,
    securityFindings,
    fileVault,
    showToast,
    activeWorkspace,
    llmModels,
    activeLLMModel,
    setActiveLLMModel,
    promptOptimizationMode,
    setPromptOptimizationMode,
  } = useProject();

  const defaultObjective =
    'Implement resilient payment handshake with idempotent state machine recovery loop and zero unhandled promise rejections.';
  const [selectedPRDId, setSelectedPRDId] = useState<string>(prds[1]?.id || prds[0]?.id || '');
  const [selectedSecurityFindingId, setSelectedSecurityFindingId] = useState<string>(
    securityFindings[0]?.id || ''
  );
  const [includeSecurityConstraints, setIncludeSecurityConstraints] = useState(true);
  const [selectedBlockIds, setSelectedBlockIds] = useState<string[]>([
    contextBlocks[1]?.id || '',
    contextBlocks[3]?.id || '',
  ].filter(Boolean));
  const [codingObjective, setCodingObjective] = useState(defaultObjective);
  const [selectedFilePaths, setSelectedFilePaths] = useState<string[]>([]);
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [loadingFilePaths, setLoadingFilePaths] = useState<Record<string, boolean>>({});
  const [fileSearchQuery, setFileSearchQuery] = useState('');
  const [fileCategory, setFileCategory] = useState<RepoFileCategory>('all');
  const [showCheckedOnly, setShowCheckedOnly] = useState(false);

  // @ mention autocomplete state inside Coding Objective
  const objectiveRef = useRef<HTMLTextAreaElement>(null);
  const [mentionTriggerStart, setMentionTriggerStart] = useState<number | null>(null);
  const [mentionCaretEnd, setMentionCaretEnd] = useState<number>(0);
  const [mentionQuery, setMentionQuery] = useState('');
  const [isMentionOpen, setIsMentionOpen] = useState(false);
  const [mentionHighlightIndex, setMentionHighlightIndex] = useState(0);

  const [isCopied, setIsCopied] = useState(false);
  const [showComparisonMatrix, setShowComparisonMatrix] = useState(false);
  const [rightPaneTab, setRightPaneTab] = useState<'prompt' | 'tests' | 'report'>('prompt');
  const [runningCheckId, setRunningCheckId] = useState<string | null>(null);
  const [checkRuns, setCheckRuns] = useState<DevCheckRunResult[]>([]);
  const [runnerError, setRunnerError] = useState<string | null>(null);
  const [manualAuditSnapshot, setManualAuditSnapshot] = useState<PromptAuditReport | null>(null);

  const allWorkspaceFiles = useMemo(
    () => listWorkspaceFiles(fileVault),
    [fileVault]
  );

  const fileCategoryCounts = useMemo(() => {
    let markdown = 0;
    let code = 0;
    let stylesConfig = 0;
    for (const f of allWorkspaceFiles) {
      if (f.category === 'markdown') markdown++;
      else if (f.category === 'code') code++;
      else if (f.category === 'styles-config') stylesConfig++;
    }
    return {
      all: allWorkspaceFiles.length,
      markdown,
      code,
      stylesConfig,
    };
  }, [allWorkspaceFiles]);

  const filteredFiles = useMemo(() => {
    const base = showCheckedOnly
      ? allWorkspaceFiles.filter((f) => selectedFilePaths.includes(f.path))
      : allWorkspaceFiles;
    return filterWorkspaceFiles(base, fileSearchQuery, fileCategory);
  }, [allWorkspaceFiles, showCheckedOnly, selectedFilePaths, fileSearchQuery, fileCategory]);

  const mentionCandidates = useMemo(
    () => filterWorkspaceFiles(allWorkspaceFiles, mentionQuery, 'all').slice(0, 12),
    [allWorkspaceFiles, mentionQuery]
  );

  useEffect(() => {
    if (mentionHighlightIndex >= mentionCandidates.length) {
      setMentionHighlightIndex(0);
    }
  }, [mentionCandidates.length, mentionHighlightIndex]);

  const ensureFilesLoaded = useCallback(
    (paths: string[]) => {
      paths.forEach((filePath) => {
        const cached = getCachedFileContent(filePath);
        if (cached !== undefined) {
          setFileContents((prev) => (prev[filePath] !== undefined ? prev : { ...prev, [filePath]: cached }));
          return;
        }
        setLoadingFilePaths((prev) => ({ ...prev, [filePath]: true }));
        loadWorkspaceFileContent(filePath, fileVault)
          .then((content) => {
            setFileContents((prev) => ({ ...prev, [filePath]: content }));
          })
          .finally(() => {
            setLoadingFilePaths((prev) => {
              const next = { ...prev };
              delete next[filePath];
              return next;
            });
          });
      });
    },
    [fileVault]
  );

  useEffect(() => {
    if (selectedFilePaths.length > 0) {
      ensureFilesLoaded(selectedFilePaths);
    }
  }, [selectedFilePaths, ensureFilesLoaded]);

  interface PromptSnapshot {
    selectedPRDId: string;
    selectedSecurityFindingId: string;
    includeSecurityConstraints: boolean;
    selectedBlockIds: string[];
    selectedFilePaths: string[];
    codingObjective: string;
    modelId: string;
    optimizationMode: PromptOptimizationMode;
  }

  const [undoStack, setUndoStack] = useState<PromptSnapshot[]>([]);
  const undoStackRef = useRef<PromptSnapshot[]>([]);
  undoStackRef.current = undoStack;
  const objectiveSnapshotActiveRef = useRef(false);

  const captureSnapshot = useCallback((): PromptSnapshot => ({
    selectedPRDId,
    selectedSecurityFindingId,
    includeSecurityConstraints,
    selectedBlockIds: [...selectedBlockIds],
    selectedFilePaths: [...selectedFilePaths],
    codingObjective,
    modelId: activeLLMModel.id,
    optimizationMode: promptOptimizationMode,
  }), [
    selectedPRDId,
    selectedSecurityFindingId,
    includeSecurityConstraints,
    selectedBlockIds,
    selectedFilePaths,
    codingObjective,
    activeLLMModel.id,
    promptOptimizationMode,
  ]);

  const applySnapshot = useCallback((snap: PromptSnapshot) => {
    setSelectedPRDId(snap.selectedPRDId);
    setSelectedSecurityFindingId(snap.selectedSecurityFindingId);
    setIncludeSecurityConstraints(snap.includeSecurityConstraints);
    setSelectedBlockIds(snap.selectedBlockIds);
    setSelectedFilePaths(snap.selectedFilePaths);
    setCodingObjective(snap.codingObjective);
    const restoredModel = llmModels.find((m) => m.id === snap.modelId);
    if (restoredModel && restoredModel.id !== activeLLMModel.id) {
      setActiveLLMModel(restoredModel);
    }
    if (snap.optimizationMode !== promptOptimizationMode) {
      setPromptOptimizationMode(snap.optimizationMode);
    }
    objectiveSnapshotActiveRef.current = false;
  }, [llmModels, activeLLMModel.id, promptOptimizationMode, setActiveLLMModel, setPromptOptimizationMode]);

  const handleUndo = useCallback(() => {
    const currentStack = undoStackRef.current;
    if (currentStack.length === 0) return;
    const last = currentStack[currentStack.length - 1];
    const nextStack = currentStack.slice(0, -1);
    undoStackRef.current = nextStack;
    setUndoStack(nextStack);
    applySnapshot(last);
    showToast('Undid last prompt configuration change', 'info');
  }, [applySnapshot, showToast]);

  const pushUndoSnapshot = useCallback((label?: string) => {
    const snap = captureSnapshot();
    const nextStack = [...undoStackRef.current.slice(-19), snap];
    undoStackRef.current = nextStack;
    setUndoStack(nextStack);
    objectiveSnapshotActiveRef.current = false;
    if (label) {
      showToast(label, 'info', {
        label: 'Undo',
        onClick: handleUndo,
      });
    }
  }, [captureSnapshot, handleUndo, showToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextField =
        target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !isTextField) {
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, undoStack.length]);

  const activePRD = prds.find((p) => p.id === selectedPRDId) || prds[0];
  const activeSecurityFinding = securityFindings.find((f) => f.id === selectedSecurityFindingId);

  const toggleFileSelection = (filePath: string) => {
    const isAlreadyChecked = selectedFilePaths.includes(filePath);
    const fileName = filePath.split('/').pop() || filePath;
    pushUndoSnapshot(isAlreadyChecked ? `Unticked ${fileName}` : `Ticked ${fileName}`);
    setSelectedFilePaths((prev) =>
      prev.includes(filePath) ? prev.filter((p) => p !== filePath) : [...prev, filePath]
    );
  };

  const handleTickVisibleFiles = () => {
    const candidates = filteredFiles.slice(0, 15).map((f) => f.path);
    const toAdd = candidates.filter((p) => !selectedFilePaths.includes(p));
    if (toAdd.length === 0) return;
    pushUndoSnapshot(`Ticked ${toAdd.length} file${toAdd.length === 1 ? '' : 's'}`);
    setSelectedFilePaths((prev) => Array.from(new Set([...prev, ...toAdd])));
  };

  const handleClearTickedFiles = () => {
    if (selectedFilePaths.length === 0) return;
    const count = selectedFilePaths.length;
    pushUndoSnapshot(`Cleared ${count} ticked file${count === 1 ? '' : 's'}`);
    setSelectedFilePaths([]);
  };

  const detectAtMention = (text: string, cursorPos: number) => {
    const beforeCursor = text.slice(0, cursorPos);
    const match = beforeCursor.match(/(^|\s)@([^\s@]*)$/);
    if (match) {
      const atOffset = beforeCursor.lastIndexOf('@');
      setMentionTriggerStart(atOffset);
      setMentionCaretEnd(cursorPos);
      setMentionQuery(match[2] || '');
      setIsMentionOpen(true);
      setMentionHighlightIndex(0);
    } else {
      setIsMentionOpen(false);
      setMentionTriggerStart(null);
    }
  };

  const insertAtMentionFile = (file: WorkspaceFileEntry) => {
    pushUndoSnapshot(`Referenced @${file.name}`);
    const refToken = `@${file.path} `;
    let nextText = codingObjective;
    let nextCursor = codingObjective.length;

    if (mentionTriggerStart !== null) {
      const before = codingObjective.slice(0, mentionTriggerStart);
      const after = codingObjective.slice(mentionCaretEnd);
      nextText = `${before}${refToken}${after}`;
      nextCursor = before.length + refToken.length;
    } else {
      const separator = codingObjective.trimEnd().length === 0 ? '' : codingObjective.endsWith(' ') ? '' : ' ';
      nextText = `${codingObjective}${separator}${refToken}`;
      nextCursor = nextText.length;
    }

    setCodingObjective(nextText);
    setSelectedFilePaths((prev) => (prev.includes(file.path) ? prev : [...prev, file.path]));
    setIsMentionOpen(false);
    setMentionTriggerStart(null);
    setMentionQuery('');

    setTimeout(() => {
      if (objectiveRef.current) {
        objectiveRef.current.focus();
        try {
          objectiveRef.current.setSelectionRange(nextCursor, nextCursor);
        } catch {}
      }
    }, 0);
  };

  const openManualAtPicker = () => {
    if (isMentionOpen) {
      setIsMentionOpen(false);
      return;
    }
    const cursor = objectiveRef.current?.selectionStart ?? codingObjective.length;
    setMentionTriggerStart(null);
    setMentionCaretEnd(cursor);
    setMentionQuery('');
    setMentionHighlightIndex(0);
    setIsMentionOpen(true);
  };

  const toggleBlockSelection = (id: string) => {
    pushUndoSnapshot('Updated context blocks selection');
    setSelectedBlockIds((prev) =>
      prev.includes(id) ? prev.filter((bId) => bId !== id) : [...prev, id]
    );
  };

  const handleModelChange = (model: LLMModelTarget) => {
    if (model.id === activeLLMModel.id) return;
    pushUndoSnapshot();
    setActiveLLMModel(model);
  };

  const handleModeChange = (mode: PromptOptimizationMode) => {
    if (mode === promptOptimizationMode) return;
    pushUndoSnapshot();
    setPromptOptimizationMode(mode);
    const labels: Record<PromptOptimizationMode, string> = {
      'full-context': 'Full Lifecycle Context',
      'token-economy': 'Token Economy (~52% Compressed)',
      'security-hardened': 'Strict Security Defense & Invariants',
      'tdd-verification': 'TDD Test Assertions Matrix',
    };
    showToast(`Optimization mode switched to: ${labels[mode]}`, 'info', {
      label: 'Undo',
      onClick: () => handleUndo(),
    });
  };

  // Generate model-optimized AI prompt payload
  const generatedPrompt = useMemo(() => {
    const includedBlocks = contextBlocks.filter((b) => selectedBlockIds.includes(b.id));
    const includedFiles = selectedFilePaths
      .map((path) => allWorkspaceFiles.find((f) => f.path === path))
      .filter((f): f is WorkspaceFileEntry => Boolean(f));
    const isEconomy = promptOptimizationMode === 'token-economy';
    const isSecurityHardened = promptOptimizationMode === 'security-hardened';
    const isTDD = promptOptimizationMode === 'tdd-verification';
    const isFull = promptOptimizationMode === 'full-context';

    const buildAttachedFilesAppendix = (format: 'xml' | 'markdown'): string => {
      if (includedFiles.length === 0) return '';
      if (format === 'xml') {
        const items = includedFiles
          .map((file) => {
            const raw = fileContents[file.path] ?? `// Loading ${file.path}...`;
            const { body } = truncateForPrompt(raw, isEconomy, file.path);
            const lang = getFenceLanguage(file.extension);
            return `  <file path="${file.path}" category="${file.category}" ext="${file.extension || 'file'}">\n\`\`\`${lang}\n${body}\n\`\`\`\n  </file>`;
          })
          .join('\n');
        return `\n\n<attached_files total="${includedFiles.length}">\n${items}\n</attached_files>`;
      }
      const mdItems = includedFiles
        .map((file) => {
          const raw = fileContents[file.path] ?? `// Loading ${file.path}...`;
          const { body } = truncateForPrompt(raw, isEconomy, file.path);
          const lang = getFenceLanguage(file.extension);
          return `### File: @${file.path} (${file.category})\n\`\`\`${lang}\n${body}\n\`\`\``;
        })
        .join('\n\n');
      return `\n\n## Attached Source Code & Markdown Files (${includedFiles.length})\n${mdItems}`;
    };

    const rawBasePrompt = (() => {
    // 1. ANTHROPIC CLAUDE 3.7 / 3.5 (XML Tag Hierarchy)
    if (activeLLMModel.formatStyle === 'xml-claude') {
      if (isEconomy) {
        return `<!-- CLAUDE 3.7 OPTIMIZATION: TOKEN ECONOMY COMPRESSED (~52% SAVINGS) -->
<prompt_spec model="${activeLLMModel.name}" workspace="${activeWorkspace.code}" compression="compact_ast">
  <objective>${codingObjective}</objective>
  <prd code="${activePRD?.reqCode}">
    ${activePRD?.acceptanceCriteria.map((c, i) => `<c${i + 1}>${c}</c${i + 1}>`).join('\n    ')}
  </prd>
  <security_invariants finding="${activeSecurityFinding?.findingCode}">
    <rule>${activeSecurityFinding?.remediation.substring(0, 180)}</rule>
  </security_invariants>
  <ast_signatures>
${includedBlocks.map((b) => `    <sig cat="${b.category}" title="${b.title}">${b.content.replace(/\n\s*\n/g, '\n').substring(0, 220)}...</sig>`).join('\n')}
  </ast_signatures>
  <instructions>
    1. Output production TypeScript code satisfying all <c> criteria.
    2. Zero boilerplate fluff; adhere to #171717 / #FAFAFA tokens.
  </instructions>
</prompt_spec>`;
      }

      if (isSecurityHardened) {
        return `<!-- CLAUDE 3.7 OPTIMIZATION: STRICT SECURITY HARDENED & VULNERABILITY DEFENSE -->
<security_hardened_task_context priority="P0_MANDATORY_GATE">
  <threat_model_profile>
    <workspace>${activeWorkspace.name} (${activeWorkspace.code} ${activeWorkspace.version})</workspace>
    <target_vulnerability>${activeSecurityFinding?.findingCode}: ${activeSecurityFinding?.title}</target_vulnerability>
    <severity_classification cvss="${activeSecurityFinding?.cvss || '9.1'}">${activeSecurityFinding?.severity.toUpperCase()}</severity_classification>
    <owasp_cwe_mapping>${activeSecurityFinding?.owasp || 'OWASP API1:2023'} | ${activeSecurityFinding?.cwe || 'CWE-639'}</owasp_cwe_mapping>
    <affected_target>${activeSecurityFinding?.affectedEndpoint || activeSecurityFinding?.affectedFile || activeSecurityFinding?.affectedTarget}</affected_target>
    <mandatory_defense_remediation>
      ${activeSecurityFinding?.remediation}
    </mandatory_defense_remediation>
    <invariant_security_rule>
      Under NO circumstance allow unauthorized resource access or unverified user tokens. Every mutation must enforce tenant ownership checks.
    </invariant_security_rule>
  </threat_model_profile>

  <functional_requirements prd="${activePRD?.reqCode}">
    <objective>${codingObjective}</objective>
    <acceptance_criteria>
${activePRD?.acceptanceCriteria.map((c, i) => `      <assert id="${i + 1}">${c}</assert>`).join('\n')}
    </acceptance_criteria>
  </functional_requirements>

  <system_architectural_context>
${includedBlocks
  .map(
    (b) => `    <block name="${b.title}" category="${b.category}">
\`\`\`typescript
${b.content}
\`\`\`
    </block>`
  )
  .join('\n')}
  </system_architectural_context>

  <security_audit_instructions_for_claude>
    1. Think step-by-step to prove that the proposed code cannot be bypassed via IDOR, tampering, or race conditions.
    2. Implement defensive boundary assertions and strict authorization middleware.
    3. Output complete, hardened TypeScript implementation with zero vulnerability exposure.
  </security_audit_instructions_for_claude>
</security_hardened_task_context>`;
      }

      if (isTDD) {
        return `<!-- CLAUDE 3.7 OPTIMIZATION: TDD VERIFICATION & TEST ASSERTION MATRIX -->
<tdd_test_specification_suite framework="Vitest + React Testing Library + MSW">
  <workspace>${activeWorkspace.name} (${activeWorkspace.code})</workspace>
  <feature_under_test prd="${activePRD?.reqCode}">
    <objective>${codingObjective}</objective>
  </feature_under_test>

  <acceptance_test_matrix total_tests="${activePRD?.acceptanceCriteria.length}">
${activePRD?.acceptanceCriteria
  .map(
    (c, i) => `    <test_case id="TEST-${i + 1}" target="Criterion ${i + 1}">
      <description>${c}</description>
      <expected_behavior>Must pass synchronously and asynchronously without state leaks.</expected_behavior>
      <mock_fixtures>Define MSW mock handlers and isolated session state.</mock_fixtures>
    </test_case>`
  )
  .join('\n')}
  </acceptance_test_matrix>

  <security_regression_tests finding="${activeSecurityFinding?.findingCode}">
    <test_case id="SEC-TEST-01">
      <description>Verify that unauthorized request returns 403 Forbidden and emits security telemetry event.</description>
      <remediation_assertion>${activeSecurityFinding?.remediation}</remediation_assertion>
    </test_case>
  </security_regression_tests>

  <architecture_contracts_under_test>
${includedBlocks
  .map(
    (b) => `    <contract name="${b.title}">
\`\`\`typescript
${b.content}
\`\`\`
    </contract>`
  )
  .join('\n')}
  </architecture_contracts_under_test>

  <tdd_workflow_directives>
    1. FIRST: Generate the comprehensive unit and integration test file with 100% assertion coverage.
    2. SECOND: Implement the production code that turns every single test from red to green.
    3. Assert all edge cases: network timeout, biometric cancellation, and token expiry.
  </tdd_workflow_directives>
</tdd_test_specification_suite>`;
      }

      // Default: full-context
      return `<!-- CLAUDE 3.7 OPTIMIZATION: FULL LIFECYCLE CONTEXT SPECIFICATION -->
<task_context>
  <project_workspace name="${activeWorkspace.name}" code="${activeWorkspace.code}" version="${activeWorkspace.version}">
    <platform>${activeWorkspace.platform}</platform>
    <tagline>${activeWorkspace.tagline}</tagline>
    <tech_stack>${activeWorkspace.techStack.join(', ')}</tech_stack>
  </project_workspace>

  <target_objective>
    ${codingObjective}
  </target_objective>
</task_context>

<prd_specification code="${activePRD?.reqCode || 'PRD-105'}" priority="${activePRD?.priority || 'P0'}">
  <title>${activePRD?.title || 'Payment Resilience'}</title>
  <problem_statement>${activePRD?.problemStatement || 'Payment challenge timeout during checkout.'}</problem_statement>
  <business_impact>${activePRD?.businessImpact || 'Impacts daily checkout velocity.'}</business_impact>
  <acceptance_criteria>
${activePRD?.acceptanceCriteria.map((c, i) => `    <criterion id="${i + 1}">${c}</criterion>`).join('\n') || '    <criterion id="1">Zero unhandled rejections</criterion>'}
  </acceptance_criteria>
</prd_specification>

<security_defense_guardrails finding_code="${activeSecurityFinding?.findingCode || 'SEC-014'}" severity="${activeSecurityFinding?.severity.toUpperCase() || 'CRITICAL'}">
  <category>${activeSecurityFinding?.category || 'Security Gating'} (${activeSecurityFinding?.owasp || 'OWASP Top 10'})</category>
  <affected_target>${activeSecurityFinding?.affectedEndpoint || activeSecurityFinding?.affectedFile || activeSecurityFinding?.affectedTarget || 'api/v2'}</affected_target>
  <mandatory_remediation>
    ${activeSecurityFinding?.remediation || 'Enforce hardware-backed token authorization'}
  </mandatory_remediation>
</security_defense_guardrails>

<architectural_context_blocks total="${includedBlocks.length}">
${includedBlocks
  .map(
    (b) => `  <block category="${b.category}" title="${b.title}" author="${b.author}">
\`\`\`typescript
${b.content}
\`\`\`
  </block>`
  )
  .join('\n')}
</architectural_context_blocks>

<design_system_constraints>
  <palette background="#FAF7F2" surface="#FFFFFF" hairline="#EBE5DC" primary="#18181b" accent="#FF6039" />
  <typography display="EB Garamond" ui="Figtree" telemetry="ui-monospace" />
  <touch_target min_height="36px" />
</design_system_constraints>

<instructions_for_claude>
  1. Parse the <task_context> and fulfill all criteria in <prd_specification>.
  2. Implement defense rules in <security_defense_guardrails>.
  3. Comply with the architectural state machine in <architectural_context_blocks>.
  4. Output complete, production-ready TypeScript code without omitting boilerplate.
</instructions_for_claude>`;
    }

    // 2. OPENAI GPT-4o / o3-mini (Structured Markdown & Assertions)
    if (activeLLMModel.formatStyle === 'json-schema-openai') {
      if (isEconomy) {
        return `# OPENAI COMPACT PROMPT [TOKEN ECONOMY: ~55% SAVINGS]
**Target:** ${activeWorkspace.name} (${activeWorkspace.code}) | Model: ${activeLLMModel.name}
**Objective:** ${codingObjective}

## Spec Criteria (${activePRD?.reqCode}):
${activePRD?.acceptanceCriteria.map((c, i) => `${i + 1}. [ASSERT] ${c}`).join('\n')}

## Security Rule:
- ${activeSecurityFinding?.findingCode}: ${activeSecurityFinding?.remediation.substring(0, 160)}

## Signatures:
${includedBlocks.map((b) => `// [${b.category}] ${b.title}\n${b.content.substring(0, 180)}...`).join('\n\n')}

## Directives:
Generate concise TypeScript code implementing all assertions. Zero commentary.`;
      }

      if (isSecurityHardened) {
        return `# OPENAI SYSTEM PROMPT: MANDATORY SECURITY HARDENED ENGINE
You are a Principal Security Architect executing a critical remediation for **${activeWorkspace.name}**.

## 1. CRITICAL VULNERABILITY DEFENSE (P0 BLOCKER)
- **Vulnerability:** ${activeSecurityFinding?.findingCode} - ${activeSecurityFinding?.title}
- **Threat Vector:** ${activeSecurityFinding?.category} (CVSS ${activeSecurityFinding?.cvss || '9.1'})
- **Affected Surface:** ${activeSecurityFinding?.affectedEndpoint || activeSecurityFinding?.affectedTarget}
- **Mandatory Invariant Rule:** ${activeSecurityFinding?.remediation}

## 2. FUNCTIONAL SPECIFICATION (${activePRD?.reqCode})
- **Objective:** ${codingObjective}
- **Acceptance Criteria:**
${activePRD?.acceptanceCriteria.map((c, i) => `  ${i + 1}. [ASSERT] ${c}`).join('\n')}

## 3. ARCHITECTURAL CONTRACTS
${includedBlocks.map((b) => `### [${b.category}] ${b.title}\n\`\`\`typescript\n${b.content}\n\`\`\``).join('\n\n')}

## 4. STRICT SECURITY ENFORCEMENT DIRECTIVES
1. Enforce cryptographically verified tenant ownership assertions before any state mutation.
2. Neutralize all OWASP Top 10 attack vectors identified in Section 1.
3. Deliver complete, production-hardened TypeScript implementation.`;
      }

      if (isTDD) {
        return `# OPENAI TDD TEST HARNESS & IMPLEMENTATION MATRIX
**Project:** ${activeWorkspace.name} (${activeWorkspace.code})
**Target:** ${codingObjective}

## 1. TDD ACCEPTANCE TEST SUITE TO GENERATE FIRST
Write a comprehensive test suite (Vitest + React Testing Library) asserting:
${activePRD?.acceptanceCriteria.map((c, i) => `### Test Case ${i + 1}: ${c}\n- Assert expected state transitions\n- Assert error recovery on failure`).join('\n\n')}

## 2. SECURITY INVARIANT TEST CASE (${activeSecurityFinding?.findingCode})
- Assert that unauthorized requests fail with 403 Forbidden.
- Assert defense: ${activeSecurityFinding?.remediation}

## 3. SYSTEM ARCHITECTURAL CONTRACTS
${includedBlocks.map((b) => `### [${b.category}] ${b.title}\n\`\`\`typescript\n${b.content}\n\`\`\``).join('\n\n')}

## 4. EXECUTION DIRECTIVES
1. Generate test file with 100% branch and error state coverage.
2. Generate production code that turns every test green.`;
      }

      // Default full-context for OpenAI
      return `# OPENAI SPECIFICATION MATRIX: ${activeLLMModel.name.toUpperCase()}
You are a Principal Engineer for **${activeWorkspace.name} (${activeWorkspace.code} ${activeWorkspace.version})**.

## 1. PRIMARY OBJECTIVE
${codingObjective}

## 2. SPECIFICATION MATRIX (${activePRD?.reqCode}: ${activePRD?.title})
- **Problem Statement:** ${activePRD?.problemStatement}
- **Business Impact:** ${activePRD?.businessImpact}
- **Acceptance Criteria:**
${activePRD?.acceptanceCriteria.map((c, i) => `  ${i + 1}. [ASSERT] ${c}`).join('\n')}

## 3. SECURITY GUARDRAILS (${activeSecurityFinding?.findingCode})
- **Category:** ${activeSecurityFinding?.category} (CVSS ${activeSecurityFinding?.cvss || '9.1'})
- **Remediation:** ${activeSecurityFinding?.remediation}

## 4. ARCHITECTURAL CONTEXT (${includedBlocks.length} Blocks Injected)
${includedBlocks.map((b) => `### [${b.category}] ${b.title}\n\`\`\`typescript\n${b.content}\n\`\`\``).join('\n\n')}

## 5. EXECUTION DIRECTIVES
1. Fulfill all acceptance assertions in Section 2.
2. Adhere strictly to Geist Design System tokens (#FAFAFA, #171717, #EBEBEB).
3. Deliver complete, production-ready TypeScript implementation.`;
    }

    // 3. DEEPSEEK R1 (Reasoning Chain-of-Thought)
    if (activeLLMModel.formatStyle === 'cot-deepseek') {
      return `<thought>
Analyze the formal AST state transitions for ${activeWorkspace.name} (${activeWorkspace.code}).
Optimization Mode: ${promptOptimizationMode.toUpperCase()}
1. Deconstruct Objective: "${codingObjective}"
2. Evaluate Requirements: ${activePRD?.reqCode} (${activePRD?.acceptanceCriteria.length} acceptance assertions).
3. Evaluate Security: Neutralize ${activeSecurityFinding?.findingCode} (${activeSecurityFinding?.category}).
4. Verify mathematical invariants and absence of race conditions.
</thought>

# DEEPSEEK R1 [MODE: ${promptOptimizationMode.toUpperCase()}]
**Workspace:** ${activeWorkspace.name} (${activeWorkspace.platform})
**Objective:** ${codingObjective}

## Requirements:
${activePRD?.acceptanceCriteria.map((c, i) => `[CRIT-${i + 1}] ${c}`).join('\n')}

## Security Invariants:
[DEFENSE-${activeSecurityFinding?.findingCode}] ${activeSecurityFinding?.remediation}

## Architecture Contract:
${
  isEconomy
    ? includedBlocks.map((b) => `// [${b.category}] ${b.title}: ${b.content.substring(0, 150)}...`).join('\n')
    : includedBlocks.map((b) => `// [${b.category}] ${b.title}\n${b.content}`).join('\n\n')
}

## Output Requirements:
Synthesize formal, verified, production-ready TypeScript code.`;
    }

    // 4. GOOGLE GEMINI 2.0 FLASH (Grounded Multimodal Context)
    if (activeLLMModel.formatStyle === 'system-gemini') {
      return `--- SYSTEM INSTRUCTION: GEMINI 2.0 CODE ENGINE [MODE: ${promptOptimizationMode.toUpperCase()}] ---
PROJECT: ${activeWorkspace.name} [${activeWorkspace.code} ${activeWorkspace.version}]
PLATFORM: ${activeWorkspace.platform}
OBJECTIVE: ${codingObjective}

[GROUNDING: PRD SPECIFICATION ${activePRD?.reqCode}]
Title: ${activePRD?.title}
${activePRD?.acceptanceCriteria.map((c, i) => `* [CRITERION-${i + 1}] ${c}`).join('\n')}

[GROUNDING: SECURITY INVARIANTS ${activeSecurityFinding?.findingCode}]
Threat: ${activeSecurityFinding?.category} (CVSS ${activeSecurityFinding?.cvss})
Defense Rule: ${activeSecurityFinding?.remediation}

[GROUNDING: SOURCE ARCHITECTURE]
${
  isEconomy
    ? includedBlocks.map((b) => `--- ${b.title} ---\n${b.content.substring(0, 160)}...`).join('\n\n')
    : includedBlocks.map((b) => `--- ${b.title} (${b.category}) ---\n${b.content}`).join('\n\n')
}

[OUTPUT DIRECTIVE]
Generate high-performance, idiomatically typed code satisfying all grounding rules.`;
    }

    // 5. DEFAULT / COMPACT LLAMA 3.3
    return `### DEV ATLAS CONTEXT INJECTION PAYLOAD [MODE: ${promptOptimizationMode.toUpperCase()}]
**Workspace:** ${activeWorkspace.name} (${activeWorkspace.code} ${activeWorkspace.version})
**Model Target:** ${activeLLMModel.name}
**Objective:** ${codingObjective}

### PRD Acceptance Criteria (${activePRD?.reqCode}):
${activePRD?.acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join('\n')}

### Security Constraints (${activeSecurityFinding?.findingCode}):
- ${activeSecurityFinding?.remediation}

### Architectural Context:
${
  isEconomy
    ? includedBlocks.map((b) => `// ${b.title}: ${b.content.substring(0, 140)}...`).join('\n')
    : includedBlocks.map((b) => `#### [${b.category}] ${b.title}\n\`\`\`typescript\n${b.content}\n\`\`\``).join('\n\n')
}

### Directives:
Implement complete, verified TypeScript code meeting all criteria above.`;
    })();

    const appendix = buildAttachedFilesAppendix(
      activeLLMModel.formatStyle === 'xml-claude' ? 'xml' : 'markdown'
    );
    return `${rawBasePrompt}${appendix}`;
  }, [
    activeLLMModel,
    activeWorkspace,
    codingObjective,
    activePRD,
    activeSecurityFinding,
    includeSecurityConstraints,
    contextBlocks,
    selectedBlockIds,
    selectedFilePaths,
    allWorkspaceFiles,
    fileContents,
    promptOptimizationMode,
  ]);

  // Real-time Token & Cost Calculations
  const tokenStats = useMemo(() => {
    const charCount = generatedPrompt.length;
    const wordCount = generatedPrompt.split(/\s+/).filter(Boolean).length;
    // Standard industry heuristic: ~1 token per 3.75 characters
    const estimatedInputTokens = Math.max(120, Math.round(charCount / 3.75));
    const estimatedOutputTokens = 1500;
    const totalTokens = estimatedInputTokens + estimatedOutputTokens;

    // Cost calculations
    const inputCostUSD = (estimatedInputTokens / 1_000_000) * activeLLMModel.inputCostPerMillionUSD;
    const outputCostUSD = (estimatedOutputTokens / 1_000_000) * activeLLMModel.outputCostPerMillionUSD;
    const totalCostUSD = inputCostUSD + outputCostUSD;

    const inputCostINR = (estimatedInputTokens / 1_000_000) * activeLLMModel.inputCostPerMillionINR;
    const outputCostINR = (estimatedOutputTokens / 1_000_000) * activeLLMModel.outputCostPerMillionINR;
    const totalCostINR = inputCostINR + outputCostINR;

    const contextWindowUtilization = (
      (estimatedInputTokens / activeLLMModel.contextWindow) *
      100
    ).toFixed(2);

    return {
      charCount,
      wordCount,
      estimatedInputTokens,
      estimatedOutputTokens,
      totalTokens,
      totalCostUSD: totalCostUSD.toFixed(4),
      totalCostINR: totalCostINR.toFixed(3),
      inputCostINR: inputCostINR.toFixed(3),
      outputCostINR: outputCostINR.toFixed(3),
      contextWindowUtilization,
    };
  }, [generatedPrompt, activeLLMModel]);

  const liveAuditReport = useMemo(
    () =>
      runPromptQualityAudit({
        promptText: generatedPrompt,
        codingObjective,
        modelName: activeLLMModel.name,
        optimizationMode: promptOptimizationMode,
        estimatedInputTokens: tokenStats.estimatedInputTokens,
        contextWindow: activeLLMModel.contextWindow,
        prdAcceptanceCount: activePRD?.acceptanceCriteria.length || 0,
        includeSecurityConstraints,
        attachedFilesCount: selectedFilePaths.length,
        loadingFilesCount: Object.keys(loadingFilePaths).length,
      }),
    [
      generatedPrompt,
      codingObjective,
      activeLLMModel,
      promptOptimizationMode,
      tokenStats.estimatedInputTokens,
      activePRD,
      includeSecurityConstraints,
      selectedFilePaths.length,
      loadingFilePaths,
    ]
  );

  const displayedAudit = manualAuditSnapshot || liveAuditReport;

  const handleRunPromptAudit = () => {
    setManualAuditSnapshot(liveAuditReport);
    setRightPaneTab('report');
    showToast(
      `Prompt quality audit complete: ${liveAuditReport.score}/100 (${liveAuditReport.overallStatus.toUpperCase()})`,
      liveAuditReport.overallStatus === 'pass' ? 'success' : liveAuditReport.overallStatus === 'warn' ? 'amber' : 'error'
    );
  };

  const handleExecuteCheck = async (checkId: string) => {
    setRunningCheckId(checkId);
    setRunnerError(null);
    try {
      const res = await runDevCheck(checkId);
      if (res.error) {
        setRunnerError(res.error);
        showToast(res.error, 'error');
        return;
      }
      if (res.result) {
        setCheckRuns((prev) => [res.result!, ...prev]);
        showToast(
          `${res.result.label}: ${res.result.passed ? 'PASS' : 'FAIL'} (${res.result.summary.headline})`,
          res.result.passed ? 'success' : 'error'
        );
      }
    } finally {
      setRunningCheckId(null);
    }
  };

  const handleDownloadReport = () => {
    const md = formatCombinedMarkdownReport(displayedAudit, checkRuns);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'devatless-prompt-report.md';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Downloaded devatless-prompt-report.md', 'success');
  };

  const handleCopyReport = () => {
    const md = formatCombinedMarkdownReport(displayedAudit, checkRuns);
    navigator.clipboard?.writeText(md);
    showToast('Copied Markdown report to clipboard', 'success');
  };

  const handleCopyPrompt = () => {
    navigator.clipboard.writeText(generatedPrompt);
    setIsCopied(true);
    showToast(`Prompt copied for ${activeLLMModel.name}!`, 'amber');
    setTimeout(() => setIsCopied(false), 2500);
  };

  const optimizationModes: Array<{
    id: PromptOptimizationMode;
    label: string;
    description: string;
    icon: React.ReactNode;
    badge?: string;
  }> = [
    {
      id: 'full-context',
      label: 'Full Context',
      description: 'Comprehensive PRD, full architectural blocks & design specs',
      icon: <Layers className="h-3.5 w-3.5" />,
    },
    {
      id: 'token-economy',
      label: 'Token Economy',
      description: 'Compressed AST signatures (saves ~52% tokens & costs)',
      icon: <Minimize2 className="h-3.5 w-3.5" />,
      badge: '-52% Tokens',
    },
    {
      id: 'security-hardened',
      label: 'Security Focus',
      description: 'Elevates OWASP/CWE threat invariants & VulnClaw proof defenses',
      icon: <ShieldCheck className="h-3.5 w-3.5" />,
      badge: 'OWASP Invariants',
    },
    {
      id: 'tdd-verification',
      label: 'TDD Tests',
      description: 'Generates executable unit/integration test assertion matrix',
      icon: <TestTube className="h-3.5 w-3.5" />,
      badge: '100% Test Spec',
    },
  ];

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header with Active Workspace Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#ebebeb] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#171717] text-white">
              <Zap className="h-4 w-4 text-[#f5a623]" />
            </div>
            <h1 className="type-page-title text-[#18181b]">
              AI Prompt & Multi-LLM Token Engine
            </h1>
            <span className="font-mono text-xs font-semibold bg-[#fafafa] border border-[#ebebeb] px-2 py-0.5 rounded-[4px] text-[#171717]">
              {activeWorkspace.code}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#4d4d4d]">
            Package PRDs, architectural context, and security guardrails into model-optimized prompts with real-time token and INR (₹) cost calculations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="flex items-center gap-1.5 rounded-[6px] border border-[#EBE5DC] bg-white px-3 py-2 text-xs font-semibold text-[#18181b] hover:bg-[#FAF7F2] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            title="Undo last prompt change (Ctrl+Z)"
            aria-label="Undo last prompt change"
          >
            <Undo2 className="h-3.5 w-3.5 text-[#52525b]" />
            <span>Undo{undoStack.length > 0 ? ` (${undoStack.length})` : ''}</span>
          </button>
          <DevAIChatBtn />
          <button
            onClick={() => setShowComparisonMatrix(!showComparisonMatrix)}
            className="flex items-center gap-1.5 rounded-[6px] border border-[#ebebeb] bg-white px-3 py-2 text-xs font-mono text-[#171717] hover:bg-[#fafafa] transition-all cursor-pointer"
          >
            <Scale className="h-3.5 w-3.5 text-[#0369a1]" />
            <span>{showComparisonMatrix ? 'Hide LLM Matrix' : 'Compare LLM Costs'}</span>
          </button>

          <button
            onClick={handleCopyPrompt}
            className="flex items-center gap-2 rounded-[6px] bg-[#171717] px-4 py-2 text-xs sm:text-sm font-mono font-medium text-white hover:bg-[#333333] transition-all shadow-[0px_1px_2px_rgba(0,0,0,0.08)]"
          >
            {isCopied ? (
              <>
                <Check className="h-4 w-4 text-white" />
                <span>Prompt Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 text-white" />
                <span>Copy {activeLLMModel.name.split(' ')[0]} Prompt</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Optimization Mode Selector Bar (High Visibility) */}
      <div className="rounded-[12px] border border-[#ebebeb] bg-white p-4 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#171717]" />
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#171717]">
              Prompt Optimization Mode
            </span>
          </div>
          <span className="text-xs font-mono text-[#52525b]">
            Active Mode: <strong className="text-[#171717] capitalize">{promptOptimizationMode.replace('-', ' ')}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {optimizationModes.map((mode) => {
            const isSelected = promptOptimizationMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => handleModeChange(mode.id)}
                className={`flex flex-col justify-between rounded-[8px] p-3 text-left transition-all border ${
                  isSelected
                    ? 'border-[#171717] bg-[#171717] text-white shadow-sm ring-1 ring-[#171717]'
                    : 'border-[#ebebeb] bg-[#fafafa] text-[#171717] hover:border-[#171717] hover:bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5">
                      <span className={isSelected ? 'text-white' : 'text-[#52525b]'}>
                        {mode.icon}
                      </span>
                      <span className={`text-xs font-semibold ${isSelected ? 'text-white' : 'text-[#171717]'}`}>
                        {mode.label}
                      </span>
                    </div>
                    {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-white shrink-0" />}
                  </div>
                  <p className={`text-[11px] leading-snug line-clamp-2 ${isSelected ? 'text-white/80' : 'text-[#52525b]'}`}>
                    {mode.description}
                  </p>
                </div>

                {mode.badge && (
                  <div className="mt-2 pt-1.5 border-t border-current/10">
                    <span
                      className={`text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : mode.id === 'token-economy'
                          ? 'bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0]'
                          : mode.id === 'security-hardened'
                          ? 'bg-[#fef2f2] text-[#ee0000] border border-[#fecaca]'
                          : 'bg-[#ffefcf] text-[#ab570a] border border-[#fcd34d]'
                      }`}
                    >
                      {mode.badge}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* LLM Model Target Selection Carousel / Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#171717]" />
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#171717]">
              Target AI Model ({llmModels.length} Optimized Profiles)
            </span>
          </div>
          <span className="text-xs font-mono text-[#52525b]">
            Active: <strong className="text-[#171717]">{activeLLMModel.name}</strong>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
          {llmModels.map((model) => {
            const isSelected = model.id === activeLLMModel.id;
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => handleModelChange(model)}
                className={`flex flex-col justify-between rounded-[8px] p-3 text-left transition-all border ${
                  isSelected
                    ? 'border-[#171717] bg-[#171717] text-white shadow-sm ring-1 ring-[#171717]'
                    : 'border-[#ebebeb] bg-white hover:border-[#171717] text-[#171717] hover:bg-[#fafafa]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <span
                      className={`text-[9px] font-mono uppercase px-1 py-0.2 rounded font-semibold ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-[#f5f5f5] text-[#52525b] border border-[#ebebeb]'
                      }`}
                    >
                      {model.provider}
                    </span>
                    {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-white shrink-0" />}
                  </div>
                  <h4 className={`text-xs font-semibold leading-tight ${isSelected ? 'text-white' : 'text-[#171717]'}`}>
                    {model.name}
                  </h4>
                </div>

                <div className="mt-3 pt-2 border-t border-current/10 flex items-center justify-between text-[10px] font-mono">
                  <span className={isSelected ? 'text-white/80' : 'text-[#52525b]'}>
                    ₹{(model.inputCostPerMillionINR).toFixed(0)}/M
                  </span>
                  <span
                    className={`font-semibold ${
                      isSelected
                        ? 'text-amber-300'
                        : model.tag === 'Recommended'
                        ? 'text-[#0070f3]'
                        : model.tag === 'Reasoning'
                        ? 'text-[#7928ca]'
                        : 'text-[#047857]'
                    }`}
                  >
                    {model.tag}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Real-time Token & Cost Intelligence Card Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Token Count */}
        <div className="rounded-[10px] border border-[#ebebeb] bg-white p-4 shadow-[0px_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-xs font-mono text-[#52525b]">
            <span>Estimated Tokens</span>
            <Gauge className="h-3.5 w-3.5 text-[#0070f3]" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-[#171717]">
              {tokenStats.estimatedInputTokens.toLocaleString()}
            </span>
            <span className="text-xs text-[#52525b] font-mono">+ {tokenStats.estimatedOutputTokens} output</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#52525b]">
            <span>Context Limit</span>
            <span>{(activeLLMModel.contextWindow / 1000).toFixed(0)}k tokens</span>
          </div>
          <div className="mt-1.5 w-full bg-[#f5f5f5] rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-[#0070f3] h-1.5 rounded-full"
              style={{ width: `${Math.min(100, parseFloat(tokenStats.contextWindowUtilization) * 5)}%` }}
            />
          </div>
        </div>

        {/* Prompt Cost in INR */}
        <div className="rounded-[10px] border border-[#ebebeb] bg-white p-4 shadow-[0px_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-xs font-mono text-[#52525b]">
            <span>Cost Per Execution (INR)</span>
            <Coins className="h-3.5 w-3.5 text-[#047857]" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-[#047857]">
              ₹{tokenStats.totalCostINR}
            </span>
            <span className="text-xs text-[#52525b] font-mono">/ run</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#52525b]">
            <span>Input: ₹{tokenStats.inputCostINR}</span>
            <span>Output: ₹{tokenStats.outputCostINR}</span>
          </div>
        </div>

        {/* Cost in USD & 1M Tokens */}
        <div className="rounded-[10px] border border-[#ebebeb] bg-white p-4 shadow-[0px_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-xs font-mono text-[#52525b]">
            <span>USD Conversion & Rate</span>
            <span className="font-mono text-[10px] text-[#52525b]">$1 = ₹85</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-[#171717]">
              ${tokenStats.totalCostUSD}
            </span>
            <span className="text-xs text-[#52525b] font-mono">USD</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#52525b]">
            <span>Input Rate</span>
            <span>${activeLLMModel.inputCostPerMillionUSD.toFixed(2)}/M tokens</span>
          </div>
        </div>

        {/* Token Savings & Mode Summary */}
        <div className="rounded-[10px] border border-[#ebebeb] bg-white p-4 shadow-[0px_1px_2px_rgba(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-xs font-mono text-[#52525b]">
            <span>Token Efficiency</span>
            <Zap className="h-3.5 w-3.5 text-[#f5a623]" />
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-[#171717]">
              {promptOptimizationMode === 'token-economy' ? '52% Saved' : '100% Grounded'}
            </span>
          </div>
          <div className="mt-2 text-[11px] font-mono text-[#52525b] truncate">
            {promptOptimizationMode === 'token-economy' && '⚡ Compact AST signatures enabled'}
            {promptOptimizationMode === 'security-hardened' && '🔒 OWASP Top 10 invariants active'}
            {promptOptimizationMode === 'tdd-verification' && '🧪 Acceptance test matrix injected'}
            {promptOptimizationMode === 'full-context' && '📦 Full architecture contracts injected'}
          </div>
        </div>
      </div>

      {/* Model Cost & Feature Comparison Matrix Table */}
      {showComparisonMatrix && (
        <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 shadow-sm space-y-3 animate-scale-in">
          <div className="flex items-center justify-between">
            <h3 className="font-sans text-sm font-semibold text-[#171717]">
              Multi-LLM Cost & Capability Comparison (Calculated for {tokenStats.estimatedInputTokens.toLocaleString()} tokens prompt)
            </h3>
            <span className="text-xs font-mono text-[#52525b]">Live Model Registry</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-[#ebebeb] text-[#52525b] bg-[#fafafa]">
                  <th className="p-2.5">Model</th>
                  <th className="p-2.5">Provider</th>
                  <th className="p-2.5">Context Window</th>
                  <th className="p-2.5">Input Cost / 1M</th>
                  <th className="p-2.5">Est. Cost / Run (INR)</th>
                  <th className="p-2.5">Reasoning</th>
                  <th className="p-2.5">Key Strength</th>
                  <th className="p-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ebebeb]">
                {llmModels.map((m) => {
                  const mCostINR = (
                    (tokenStats.estimatedInputTokens / 1_000_000) * m.inputCostPerMillionINR +
                    (tokenStats.estimatedOutputTokens / 1_000_000) * m.outputCostPerMillionINR
                  ).toFixed(3);
                  const isCurrent = m.id === activeLLMModel.id;

                  return (
                    <tr
                      key={m.id}
                      className={`hover:bg-[#fafafa] ${isCurrent ? 'bg-[#f5f5f5] font-semibold' : ''}`}
                    >
                      <td className="p-2.5 flex items-center gap-1.5">
                        <span className="text-[#171717]">{m.name}</span>
                        {isCurrent && (
                          <span className="rounded bg-[#171717] px-1.5 py-0.2 text-[9px] text-white">
                            Selected
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 text-[#4d4d4d]">{m.providerName}</td>
                      <td className="p-2.5 text-[#4d4d4d]">{(m.contextWindow / 1000).toFixed(0)}k</td>
                      <td className="p-2.5 text-[#4d4d4d]">₹{m.inputCostPerMillionINR.toFixed(0)}</td>
                      <td className="p-2.5 font-bold text-[#047857]">₹{mCostINR}</td>
                      <td className="p-2.5">
                        {m.supportsReasoning ? (
                          <span className="text-[#7928ca] font-semibold">Native CoT</span>
                        ) : (
                          <span className="text-[#52525b]">Standard</span>
                        )}
                      </td>
                      <td className="p-2.5 text-[#52525b] max-w-xs truncate">{m.strengths}</td>
                      <td className="p-2.5">
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => handleModelChange(m)}
                            className="rounded border border-[#ebebeb] bg-white px-2 py-1 text-[10px] text-[#171717] hover:border-[#171717]"
                          >
                            Switch
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2-Column Interface: Configuration Controls on Left, Live Prompt on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Context Configuration Controls */}
        <div className="lg:col-span-5 space-y-6">
          {/* Coding Objective Input with @ File Mention Picker */}
          <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] space-y-3 relative">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#9a3412]">
                1. Define Coding Objective
              </span>
              <button
                type="button"
                onClick={openManualAtPicker}
                className="inline-flex items-center gap-1 rounded-md border border-[#EBE5DC] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-semibold text-[#18181b] hover:border-[#FF6039] hover:text-[#C2410C] transition-colors cursor-pointer"
                title="Insert @file reference (or type @ inside the editor)"
                aria-label="Open @ file mention picker"
              >
                <AtSign className="h-3.5 w-3.5 text-[#C2410C]" />
                <span>Mention @file</span>
              </button>
            </div>

            <textarea
              ref={objectiveRef}
              rows={3}
              value={codingObjective}
              onChange={(e) => {
                if (!objectiveSnapshotActiveRef.current) {
                  const snap = captureSnapshot();
                  const next = [...undoStackRef.current.slice(-19), snap];
                  undoStackRef.current = next;
                  setUndoStack(next);
                  objectiveSnapshotActiveRef.current = true;
                }
                const nextVal = e.target.value;
                const cursor = e.target.selectionStart ?? nextVal.length;
                setCodingObjective(nextVal);
                detectAtMention(nextVal, cursor);
              }}
              onKeyDown={(e) => {
                if (!isMentionOpen || mentionCandidates.length === 0) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setMentionHighlightIndex((prev) => (prev + 1) % mentionCandidates.length);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setMentionHighlightIndex((prev) =>
                    (prev - 1 + mentionCandidates.length) % mentionCandidates.length
                  );
                } else if (e.key === 'Enter' || e.key === 'Tab') {
                  e.preventDefault();
                  insertAtMentionFile(mentionCandidates[mentionHighlightIndex]);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setIsMentionOpen(false);
                }
              }}
              onBlur={() => {
                objectiveSnapshotActiveRef.current = false;
              }}
              placeholder="Describe what you want to build... Type @ to search & attach source code or .md files"
              className="w-full rounded-[6px] border border-[#ebebeb] bg-[#fafafa] p-3 text-xs sm:text-sm text-[#171717] focus:border-[#171717] focus:bg-white focus:outline-none leading-relaxed font-sans"
            />
            <p className="text-[11px] text-[#52525b]">
              Tip: Type <code className="font-mono font-semibold text-[#C2410C]">@</code> followed by a file name (e.g. <code className="font-mono">@DESIGN.md</code> or <code className="font-mono">@Header.tsx</code>) to reference and auto-tick it.
            </p>

            {isMentionOpen && (
              <div
                role="listbox"
                aria-label="@ file mention suggestions"
                className="rounded-xl border border-[#E4DDD2] bg-white shadow-lg overflow-hidden z-20"
              >
                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#FAF7F2] border-b border-[#EBE5DC]">
                  <span className="text-[11px] font-mono font-semibold text-[#52525b]">
                    @ Mention File {mentionQuery ? `matching "${mentionQuery}"` : `(${allWorkspaceFiles.length} indexed)`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={mentionQuery}
                      onChange={(e) => setMentionQuery(e.target.value)}
                      placeholder="Filter files or .md..."
                      aria-label="Filter @ mention files"
                      className="w-36 rounded border border-[#EBE5DC] bg-white px-2 py-1 text-[11px] text-[#18181b] focus:border-[#FF6039] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setIsMentionOpen(false)}
                      aria-label="Close @ file picker"
                      className="p-1 text-[#52525b] hover:text-[#18181b] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="max-h-52 overflow-y-auto divide-y divide-[#f3efe8]">
                  {mentionCandidates.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-[#52525b]">
                      No matching files for &ldquo;{mentionQuery}&rdquo;.
                    </div>
                  ) : (
                    mentionCandidates.map((file, idx) => {
                      const isActiveItem = idx === mentionHighlightIndex;
                      const isTicked = selectedFilePaths.includes(file.path);
                      return (
                        <button
                          key={file.path}
                          type="button"
                          role="option"
                          aria-selected={isActiveItem}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            insertAtMentionFile(file);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                            isActiveItem ? 'bg-[#FFF0EC]' : 'hover:bg-[#FAF7F2]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#18181b] truncate flex items-center gap-1.5">
                              <span>{file.name}</span>
                              {isTicked && (
                                <span className="text-[10px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 rounded">
                                  ticked
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[10px] text-[#52525b] truncate">{file.path}</div>
                          </div>
                          <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-[#EBE5DC] text-[#52525b] shrink-0">
                            {file.extension || file.category}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Searchable Source Code & Markdown (.md) File Selector (Tick / Untick) */}
          <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#171717] flex items-center gap-1.5">
                <FileCode2 className="h-3.5 w-3.5 text-[#C2410C]" />
                <span>2. Source Code &amp; Markdown (.md) Files</span>
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#C2410C] tabular-nums">
                {selectedFilePaths.length} ticked / {allWorkspaceFiles.length} total
              </span>
            </div>

            {/* Search bar */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#52525b]" />
              <input
                type="text"
                value={fileSearchQuery}
                onChange={(e) => setFileSearchQuery(e.target.value)}
                placeholder="Search source files (.ts, .tsx, .css) or .md docs..."
                aria-label="Search source code and markdown files"
                className="w-full rounded-[6px] border border-[#EBE5DC] bg-[#FAF7F2] pl-8 pr-8 py-2 text-xs text-[#18181b] placeholder-[#52525b] focus:border-[#FF6039] focus:bg-white focus:outline-none"
              />
              {fileSearchQuery && (
                <button
                  type="button"
                  onClick={() => setFileSearchQuery('')}
                  aria-label="Clear file search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#52525b] hover:text-[#18181b] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Category filter tabs + Tick/Untick bulk controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'all', label: `All (${fileCategoryCounts.all})` },
                    { id: 'code', label: `Code (${fileCategoryCounts.code})` },
                    { id: 'markdown', label: `.md (${fileCategoryCounts.markdown})` },
                    { id: 'styles-config', label: `Config/CSS (${fileCategoryCounts.stylesConfig})` },
                  ] as Array<{ id: RepoFileCategory; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setShowCheckedOnly(false);
                      setFileCategory(tab.id);
                    }}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      !showCheckedOnly && fileCategory === tab.id
                        ? 'bg-[#18181b] text-white'
                        : 'bg-[#FAF7F2] text-[#52525b] border border-[#EBE5DC] hover:text-[#18181b]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowCheckedOnly((v) => !v)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    showCheckedOnly
                      ? 'bg-[#C2410C] text-white'
                      : 'bg-[#FAF7F2] text-[#52525b] border border-[#EBE5DC] hover:text-[#18181b]'
                  }`}
                >
                  Ticked ({selectedFilePaths.length})
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] font-semibold">
                {filteredFiles.length > 0 && (
                  <button
                    type="button"
                    onClick={handleTickVisibleFiles}
                    className="text-[#C2410C] hover:underline cursor-pointer"
                  >
                    Tick top {Math.min(filteredFiles.length, 15)}
                  </button>
                )}
                {selectedFilePaths.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearTickedFiles}
                    className="text-[#52525b] hover:text-rose-700 hover:underline cursor-pointer"
                  >
                    Untick all
                  </button>
                )}
              </div>
            </div>

            {/* Selected file chips with quick untick */}
            {selectedFilePaths.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedFilePaths.map((filePath) => {
                  const shortName = filePath.split('/').pop() || filePath;
                  const isLoading = Boolean(loadingFilePaths[filePath]);
                  return (
                    <span
                      key={`chip-${filePath}`}
                      className="inline-flex items-center gap-1 rounded-md border border-[#FFD6CC] bg-[#FFF0EC] px-2 py-0.5 text-[11px] font-mono text-[#18181b]"
                      title={filePath}
                    >
                      <span>{shortName}</span>
                      {isLoading && <span className="text-[10px] text-[#52525b]">...</span>}
                      <button
                        type="button"
                        onClick={() => toggleFileSelection(filePath)}
                        aria-label={`Untick ${filePath}`}
                        className="text-[#52525b] hover:text-rose-700 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Scrollable Tick / Untick File Checklist */}
            <div className="max-h-60 overflow-y-auto rounded-lg border border-[#EBE5DC] divide-y divide-[#f3efe8]">
              {filteredFiles.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#52525b] space-y-2">
                  <p>No workspace files match current filters.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setFileSearchQuery('');
                      setFileCategory('all');
                      setShowCheckedOnly(false);
                    }}
                    className="text-[#C2410C] font-semibold hover:underline cursor-pointer"
                  >
                    Reset file filters
                  </button>
                </div>
              ) : (
                filteredFiles.map((file) => {
                  const isChecked = selectedFilePaths.includes(file.path);
                  const loadedLen = fileContents[file.path]?.length;
                  return (
                    <label
                      key={file.path}
                      className={`flex items-center justify-between gap-2.5 px-3 py-2 cursor-pointer transition-colors ${
                        isChecked ? 'bg-[#FFF8F5]' : 'bg-white hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleFileSelection(file.path)}
                          aria-label={`Select file ${file.path}`}
                          className="h-4 w-4 rounded border-[#D6CFC3] text-[#18181b] accent-[#FF6039] shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#18181b] truncate">{file.name}</div>
                          <div className="text-[10px] font-mono text-[#52525b] truncate">{file.path}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {loadedLen !== undefined && isChecked && (
                          <span className="font-mono text-[10px] text-emerald-800 tabular-nums">
                            {Math.max(1, Math.round(loadedLen / 100) / 10)}k chars
                          </span>
                        )}
                        <span
                          className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                            file.category === 'markdown'
                              ? 'bg-[#FFF0EC] text-[#C2410C] border-[#FFD6CC]'
                              : 'bg-[#FAF7F2] text-[#52525b] border-[#EBE5DC]'
                          }`}
                        >
                          {file.extension || file.category}
                        </span>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Active PRD Selector */}
          <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] space-y-3">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#171717] block">
              3. Inject PRD Acceptance Criteria
            </span>
            <select
              value={selectedPRDId}
              onChange={(e) => {
                pushUndoSnapshot('Switched PRD criteria');
                setSelectedPRDId(e.target.value);
              }}
              className="w-full rounded-[6px] border border-[#ebebeb] bg-[#fafafa] p-2.5 text-xs text-[#171717] font-mono focus:border-[#171717] focus:bg-white focus:outline-none"
            >
              {prds.map((prd) => (
                <option key={prd.id} value={prd.id}>
                  {prd.reqCode}: {prd.title} ({prd.priority})
                </option>
              ))}
            </select>

            {activePRD && (
              <div className="rounded-[6px] bg-[#fafafa] p-3 border border-[#ebebeb] text-xs space-y-1.5 font-mono">
                <span className="text-[10px] text-[#047857] font-semibold uppercase">
                  Injecting {activePRD.acceptanceCriteria.length} Acceptance Criteria:
                </span>
                <ul className="list-disc list-inside text-[#4d4d4d] text-[11px] space-y-0.5">
                  {activePRD.acceptanceCriteria.slice(0, 3).map((c, idx) => (
                    <li key={idx} className="truncate">{c}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Security Finding Remediation Selector */}
          <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#b91c1c] flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-[#b91c1c]" />
                <span>4. Inject Grounded Security Defense</span>
              </span>
              <input
                type="checkbox"
                id="sec-toggle"
                checked={includeSecurityConstraints}
                onChange={(e) => {
                  pushUndoSnapshot('Toggled security defense guardrails');
                  setIncludeSecurityConstraints(e.target.checked);
                }}
                className="h-4 w-4 rounded border-[#ebebeb] text-[#171717] focus:ring-[#171717]"
              />
            </div>

            {includeSecurityConstraints && (
              <>
                <select
                  value={selectedSecurityFindingId}
                  onChange={(e) => {
                    pushUndoSnapshot('Switched security finding');
                    setSelectedSecurityFindingId(e.target.value);
                  }}
                  className="w-full rounded-[6px] border border-[#ebebeb] bg-[#fafafa] p-2.5 text-xs text-[#171717] font-mono focus:border-[#171717] focus:bg-white focus:outline-none"
                >
                  {securityFindings.map((finding) => (
                    <option key={finding.id} value={finding.id}>
                      {finding.findingCode}: {finding.title} ({finding.severity.toUpperCase()})
                    </option>
                  ))}
                </select>

                {activeSecurityFinding && (
                  <div className="rounded-[6px] bg-[#fff1f2] p-3 border border-[#fecdd3] text-xs space-y-1 font-mono">
                    <span className="text-[10px] text-[#e11d48] font-semibold uppercase">
                      Rule: {activeSecurityFinding.category} (CVSS {activeSecurityFinding.cvss})
                    </span>
                    <p className="text-[11px] text-[#9f1239] line-clamp-2">
                      {activeSecurityFinding.remediation}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Context Blocks Selector */}
          <div className="rounded-[12px] border border-[#ebebeb] bg-white p-5 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] space-y-3">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#171717] block">
              5. Injected Architectural Context Blocks
            </span>
            <div className="space-y-2">
              {contextBlocks.map((block) => {
                const isSelected = selectedBlockIds.includes(block.id);
                return (
                  <div
                    key={block.id}
                    onClick={() => toggleBlockSelection(block.id)}
                    className={`cursor-pointer rounded-[8px] p-3 border transition-all flex items-start justify-between ${
                      isSelected
                        ? 'bg-[#fafafa] border-[#171717] shadow-xs'
                        : 'bg-white border-[#ebebeb] hover:border-[#a1a1a1]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-[#0070f3] font-semibold uppercase">
                          {block.category}
                        </span>
                        <span className="text-[10px] font-mono text-[#52525b]">by {block.author}</span>
                      </div>
                      <h4 className="mt-1 text-xs font-medium text-[#171717]">
                        {block.title}
                      </h4>
                    </div>

                    <div
                      className={`h-4 w-4 rounded-[4px] flex items-center justify-center border shrink-0 mt-1 ${
                        isSelected
                          ? 'bg-[#171717] border-[#171717] text-white'
                          : 'border-[#ebebeb] bg-[#fafafa]'
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Live Context Payload, Tests & Checks Runner, and Combined Report */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#ebebeb] bg-white p-3 shadow-[0px_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Prompt Engine output views">
              <button
                type="button"
                role="tab"
                aria-selected={rightPaneTab === 'prompt'}
                onClick={() => setRightPaneTab('prompt')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  rightPaneTab === 'prompt'
                    ? 'bg-[#18181b] text-white'
                    : 'text-[#52525b] hover:bg-[#FAF7F2] hover:text-[#18181b]'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Prompt Payload</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightPaneTab === 'tests'}
                onClick={() => setRightPaneTab('tests')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  rightPaneTab === 'tests'
                    ? 'bg-[#18181b] text-white'
                    : 'text-[#52525b] hover:bg-[#FAF7F2] hover:text-[#18181b]'
                }`}
              >
                <TestTube className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tests &amp; Checks ({checkRuns.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightPaneTab === 'report'}
                onClick={() => setRightPaneTab('report')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  rightPaneTab === 'report'
                    ? 'bg-[#18181b] text-white'
                    : 'text-[#52525b] hover:bg-[#FAF7F2] hover:text-[#18181b]'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Report ({displayedAudit.score}/100)</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5 text-[11px] font-mono">
              <span className="text-[#52525b] tabular-nums">
                ~{tokenStats.estimatedInputTokens.toLocaleString()} tok
              </span>
              <span className="text-[#047857] font-semibold tabular-nums">
                ₹{tokenStats.totalCostINR}
              </span>
              <button
                type="button"
                onClick={handleRunPromptAudit}
                className="inline-flex items-center gap-1 rounded-md border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-sans font-semibold text-[#18181b] hover:border-[#FF6039] cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                <span>Run Audit</span>
              </button>
            </div>
          </div>

          {rightPaneTab === 'prompt' && (
            <div className="rounded-[12px] border border-[#ebebeb] bg-[#fafafa] p-5 shadow-[0px_1px_2px_rgba(0,0,0,0.04)] relative space-y-3">
              <div className="flex items-center justify-between border-b border-[#ebebeb] pb-2.5 text-xs font-mono">
                <span className="font-semibold text-[#171717]">
                  {activeLLMModel.name} • {promptOptimizationMode.replace('-', ' ')}
                </span>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1 text-xs font-mono font-medium text-[#171717] hover:underline cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </button>
              </div>
              <pre className="font-mono text-xs text-[#171717] whitespace-pre-wrap leading-relaxed max-h-[680px] overflow-y-auto pr-2">
                {generatedPrompt}
              </pre>
            </div>
          )}

          {rightPaneTab === 'tests' && (
            <section
              aria-label="Run tests, typecheck, and build checks"
              className="rounded-[12px] border border-[#EBE5DC] bg-white p-5 space-y-4 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#F3EFE8] pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#18181b] text-balance">
                    Real Test, Typecheck &amp; Build Runner
                  </h3>
                  <p className="text-[#52525b] mt-0.5 text-pretty">
                    Executes strictly allowlisted local checks (Vitest, TypeScript, Vite Build) via the dev server API — zero shell injection and real exit codes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRunPromptAudit}
                  className="btn-secondary-dark text-xs px-3 py-1.5"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Run Prompt Quality Audit</span>
                </button>
              </div>

              {runnerError && (
                <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-900 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{runnerError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {FALLBACK_DEV_CHECKS.map((chk) => {
                  const isRunning = runningCheckId === chk.id;
                  const latest = checkRuns.find((r) => r.checkId === chk.id);
                  return (
                    <div
                      key={chk.id}
                      className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-[#18181b]">{chk.label}</strong>
                          {latest && (
                            <span
                              className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                latest.passed
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-rose-50 text-rose-900 border-rose-200'
                              }`}
                            >
                              {latest.passed ? 'PASS' : 'FAIL'}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#52525b] text-pretty">{chk.description}</p>
                        <code className="block font-mono text-[10px] text-[#3f3f46] truncate">
                          {chk.commandLabel}
                        </code>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={runningCheckId !== null}
                          aria-busy={isRunning}
                          onClick={() => void handleExecuteCheck(chk.id)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#18181b] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#3f3f46] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Play className="h-3 w-3" aria-hidden="true" />
                          <span>{isRunning ? 'Running...' : 'Run Check'}</span>
                        </button>
                        {latest && (
                          <span className="font-mono text-[10px] text-[#52525b] tabular-nums">
                            {(latest.durationMs / 1000).toFixed(1)}s
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {checkRuns.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-[#F3EFE8]">
                  <h4 className="font-semibold text-[#18181b] inline-flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                    <span>Latest Run Output ({checkRuns.length})</span>
                  </h4>
                  {checkRuns.map((run, idx) => (
                    <details
                      key={`${run.checkId}-${run.timestamp}-${idx}`}
                      open={idx === 0}
                      className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] overflow-hidden"
                    >
                      <summary className="px-3 py-2 cursor-pointer flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="flex items-center gap-2">
                          <span
                            className={`font-bold px-1.5 py-0.5 rounded text-[10px] ${
                              run.passed ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-900'
                            }`}
                          >
                            {run.passed ? 'PASS' : `EXIT ${run.exitCode}`}
                          </span>
                          <strong className="font-sans text-[#18181b]">{run.label}</strong>
                          <span className="text-[#52525b]">{run.summary.headline}</span>
                        </span>
                        <span className="text-[#52525b] tabular-nums">
                          {(run.durationMs / 1000).toFixed(2)}s
                        </span>
                      </summary>
                      <pre className="p-3 bg-[#18181b] text-[#F4F4F5] font-mono text-[11px] leading-relaxed overflow-auto max-h-64 whitespace-pre-wrap">
                        {run.output}
                      </pre>
                    </details>
                  ))}
                </div>
              )}
            </section>
          )}

          {rightPaneTab === 'report' && (
            <section
              aria-label="Prompt AI quality and test report"
              className="rounded-[12px] border border-[#EBE5DC] bg-white p-5 space-y-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3EFE8] pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#18181b] text-balance">
                      Prompt Readiness &amp; Verification Report
                    </h3>
                    <span
                      className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                        displayedAudit.overallStatus === 'pass'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : displayedAudit.overallStatus === 'warn'
                          ? 'bg-amber-50 text-amber-900 border-amber-200'
                          : 'bg-rose-50 text-rose-900 border-rose-200'
                      }`}
                    >
                      {displayedAudit.overallStatus} • {displayedAudit.score}/100
                    </span>
                  </div>
                  <p className="text-[11px] text-[#52525b] mt-0.5 tabular-nums">
                    {displayedAudit.modelName} • {displayedAudit.estimatedInputTokens.toLocaleString()} / {displayedAudit.contextWindow.toLocaleString()} tokens ({displayedAudit.utilizationPercent}%)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyReport}
                    className="btn-secondary-dark text-xs px-3 py-1.5"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadReport}
                    className="btn-primary-orange text-xs px-3 py-1.5"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Export .md</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EBE5DC] text-[11px] font-semibold text-[#52525b]">
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Check</th>
                      <th className="py-2">Detail &amp; Guidance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3EFE8]">
                    {displayedAudit.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 pr-3 align-top">
                          <span
                            className={`font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                              item.status === 'pass'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : item.status === 'warn'
                                ? 'bg-amber-50 text-amber-900 border-amber-200'
                                : 'bg-rose-50 text-rose-900 border-rose-200'
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="py-2 pr-3 font-semibold text-[#18181b] align-top">
                          {item.title}
                        </td>
                        <td className="py-2 text-[#3f3f46] align-top">
                          <div>{item.detail}</div>
                          {item.recommendation && (
                            <div className="text-[11px] text-[#52525b] mt-0.5">
                              Recommendation: {item.recommendation}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-3 border-t border-[#F3EFE8] space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-[#18181b]">
                    Executed Automated Checks ({checkRuns.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => setRightPaneTab('tests')}
                    className="text-[11px] font-semibold text-[#C2410C] hover:underline cursor-pointer"
                  >
                    Open Tests &amp; Checks →
                  </button>
                </div>
                {checkRuns.length === 0 ? (
                  <p className="text-[11px] text-[#52525b]">
                    No automated test, typecheck, or build runs executed in this session yet. Switch to <strong>Tests &amp; Checks</strong> to run one now.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {checkRuns.map((r, i) => (
                      <li
                        key={`${r.checkId}-rep-${i}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#FAF7F2] border border-[#EBE5DC] px-3 py-2 font-mono text-[11px]"
                      >
                        <span>
                          <strong className={r.passed ? 'text-emerald-800' : 'text-rose-900'}>
                            {r.passed ? 'PASS' : 'FAIL'}
                          </strong>{' '}
                          • {r.label} — {r.summary.headline}
                        </span>
                        <span className="text-[#52525b] tabular-nums">
                          {(r.durationMs / 1000).toFixed(2)}s
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
