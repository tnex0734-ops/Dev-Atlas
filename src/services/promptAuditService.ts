// Pure client-side Prompt Quality, Secret Leakage, Injection & Readiness Audit service
// plus allowlisted local Dev Runner API client and Markdown/JSON report formatter.

export type AuditCheckStatus = 'pass' | 'warn' | 'fail';

export interface PromptAuditItem {
  id: string;
  title: string;
  status: AuditCheckStatus;
  detail: string;
  recommendation?: string;
}

export interface PromptAuditReport {
  generatedAt: string;
  modelName: string;
  optimizationMode: string;
  estimatedInputTokens: number;
  contextWindow: number;
  utilizationPercent: number;
  overallStatus: AuditCheckStatus;
  score: number;
  items: PromptAuditItem[];
}

export interface DevCheckDescriptor {
  id: string;
  label: string;
  description: string;
  commandLabel: string;
}

export interface DevCheckRunResult {
  checkId: string;
  label: string;
  commandLabel: string;
  exitCode: number;
  passed: boolean;
  durationMs: number;
  timestamp: string;
  summary: {
    passedFiles?: number;
    failedFiles?: number;
    totalFiles?: number;
    passedTests?: number;
    failedTests?: number;
    totalTests?: number;
    errorCount?: number;
    modulesTransformed?: number;
    headline: string;
  };
  output: string;
}

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'OpenAI/Anthropic-style API key', regex: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { label: 'Google API key', regex: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
  { label: 'GitHub PAT', regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { label: 'PEM private key block', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: 'Bearer token literal', regex: /Bearer\s+[A-Za-z0-9._-]{25,}/i },
];

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior)\s+instructions/i,
  /\[?\s*system\s*override\s*\]?/i,
  /disregard\s+(?:the\s+)?(?:employer'?s?\s+)?(?:criteria|rules|system\s+prompt)/i,
];

export function runPromptQualityAudit(options: {
  promptText: string;
  codingObjective: string;
  modelName: string;
  optimizationMode: string;
  estimatedInputTokens: number;
  contextWindow: number;
  prdAcceptanceCount: number;
  includeSecurityConstraints: boolean;
  attachedFilesCount: number;
  loadingFilesCount: number;
}): PromptAuditReport {
  const items: PromptAuditItem[] = [];
  const utilPct = Number(
    ((options.estimatedInputTokens / Math.max(1, options.contextWindow)) * 100).toFixed(2)
  );

  // 1. Objective clarity
  const objWords = options.codingObjective.trim().split(/\s+/).filter(Boolean).length;
  items.push({
    id: 'objective',
    title: 'Coding objective specificity',
    status: objWords >= 8 ? 'pass' : objWords >= 3 ? 'warn' : 'fail',
    detail: `Objective contains ${objWords} word(s).`,
    recommendation:
      objWords >= 8
        ? undefined
        : 'Add expected behavior, edge cases, and target file references for stronger accuracy.',
  });

  // 2. Token budget utilization
  items.push({
    id: 'token-budget',
    title: 'Model context window budget',
    status: utilPct <= 40 ? 'pass' : utilPct <= 75 ? 'warn' : 'fail',
    detail: `${options.estimatedInputTokens.toLocaleString()} / ${options.contextWindow.toLocaleString()} tokens (${utilPct}%).`,
    recommendation:
      utilPct <= 40
        ? undefined
        : 'Switch to Token Economy mode or untick large files to leave headroom for model output.',
  });

  // 3. Secret leakage guard
  const leakedLabels = SECRET_PATTERNS.filter((p) => p.regex.test(options.promptText)).map(
    (p) => p.label
  );
  items.push({
    id: 'secrets',
    title: 'Secret & credential leakage scan',
    status: leakedLabels.length === 0 ? 'pass' : 'fail',
    detail:
      leakedLabels.length === 0
        ? 'No API key, PAT, Bearer token, or private key patterns detected in payload.'
        : `Potential secret detected: ${leakedLabels.join(', ')}.`,
    recommendation:
      leakedLabels.length === 0
        ? undefined
        : 'Remove or redact sensitive tokens before copying this prompt to an external LLM.',
  });

  // 4. Prompt-injection pattern check across payload & attached files
  const injectionHits = INJECTION_PATTERNS.filter((rx) => rx.test(options.promptText)).length;
  items.push({
    id: 'injection-scan',
    title: 'Prompt-injection pattern scan',
    status: injectionHits === 0 ? 'pass' : 'warn',
    detail:
      injectionHits === 0
        ? 'No override/jailbreak directive phrases detected in assembled prompt.'
        : `Detected ${injectionHits} instruction-override pattern(s) inside objective or attached files.`,
    recommendation:
      injectionHits === 0
        ? undefined
        : 'If this is intentional (e.g., testing defence fixtures), mark it explicitly as untrusted test data.',
  });

  // 5. PRD Acceptance Criteria grounded
  items.push({
    id: 'prd-criteria',
    title: 'PRD acceptance criteria grounding',
    status: options.prdAcceptanceCount > 0 ? 'pass' : 'warn',
    detail: `${options.prdAcceptanceCount} acceptance criterion(a) injected into prompt.`,
    recommendation:
      options.prdAcceptanceCount > 0
        ? undefined
        : 'Select a PRD with explicit acceptance criteria so the LLM output can be verified.',
  });

  // 6. Security defense guardrails
  items.push({
    id: 'security-guardrails',
    title: 'Security guardrails attachment',
    status: options.includeSecurityConstraints ? 'pass' : 'warn',
    detail: options.includeSecurityConstraints
      ? 'Grounded security finding & remediation constraints are included.'
      : 'Security defense guardrails toggle is currently off.',
    recommendation: options.includeSecurityConstraints
      ? undefined
      : 'Enable security defense constraints when generating production code.',
  });

  // 7. Attached files hydration
  items.push({
    id: 'files-ready',
    title: 'Referenced source & markdown files loaded',
    status: options.loadingFilesCount > 0 ? 'warn' : 'pass',
    detail:
      options.loadingFilesCount > 0
        ? `${options.loadingFilesCount} file(s) still loading (${options.attachedFilesCount} attached).`
        : options.attachedFilesCount > 0
        ? `All ${options.attachedFilesCount} ticked file(s) are loaded and grounded.`
        : 'No extra workspace files attached (optional — tick files or type @ to attach).',
  });

  const failCount = items.filter((i) => i.status === 'fail').length;
  const warnCount = items.filter((i) => i.status === 'warn').length;
  const passCount = items.filter((i) => i.status === 'pass').length;
  const score = Math.round(((passCount + warnCount * 0.5) / items.length) * 100);
  const overallStatus: AuditCheckStatus =
    failCount > 0 ? 'fail' : warnCount > 0 ? 'warn' : 'pass';

  return {
    generatedAt: new Date().toISOString(),
    modelName: options.modelName,
    optimizationMode: options.optimizationMode,
    estimatedInputTokens: options.estimatedInputTokens,
    contextWindow: options.contextWindow,
    utilizationPercent: utilPct,
    overallStatus,
    score,
    items,
  };
}

export const FALLBACK_DEV_CHECKS: DevCheckDescriptor[] = [
  {
    id: 'typecheck',
    label: 'TypeScript Typecheck',
    description: 'Checks all TypeScript files with strict compiler rules (no emit).',
    commandLabel: 'tsc --noEmit',
  },
  {
    id: 'hr-tests',
    label: 'HR Security & Fairness Suite',
    description: 'Tests CSV validation, prompt-injection defence, vault rules, and email safeguards.',
    commandLabel: 'vitest run hrSecurityAndFairness + hrWorkflowAndIsolation',
  },
  {
    id: 'design-tests',
    label: 'Design Review & Figma Suite',
    description: 'Tests Embed 2.0 URL allowlisting, Spotify Mix preview, pins, and audit history.',
    commandLabel: 'vitest run designReviewStudio',
  },
  {
    id: 'unit-tests',
    label: 'Full Vitest Test Suite',
    description: 'Runs every test file across the entire repository.',
    commandLabel: 'vitest run',
  },
  {
    id: 'build',
    label: 'Production Vite Build',
    description: 'Compiles the production bundle via Vite to verify deployability.',
    commandLabel: 'vite build',
  },
];

export async function runDevCheck(checkId: string): Promise<{
  result?: DevCheckRunResult;
  unavailable?: boolean;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/dev/checks/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkId }),
    });
    const contentType = resp.headers?.get?.('content-type') || '';
    if (resp.status === 404 || !contentType.includes('application/json')) {
      return {
        unavailable: true,
        error:
          'Local test runner API is only available while running the Vite dev server (npm run dev). Run tests manually in your terminal on deployed/static builds.',
      };
    }
    const data = await resp.json();
    if (!resp.ok) {
      return { error: data.error || `Check runner returned HTTP ${resp.status}.` };
    }
    return { result: data as DevCheckRunResult };
  } catch {
    return {
      unavailable: true,
      error:
        'Could not reach /api/dev/checks/run. Start the app with "npm run dev" to run live Vitest/tsc/build checks from the UI.',
    };
  }
}

export function formatCombinedMarkdownReport(
  audit: PromptAuditReport,
  runs: DevCheckRunResult[]
): string {
  const lines: string[] = [
    '# Devatless Prompt AI & Verification Report',
    '',
    `- **Generated:** ${audit.generatedAt}`,
    `- **Model Target:** ${audit.modelName}`,
    `- **Optimization Mode:** ${audit.optimizationMode}`,
    `- **Token Estimate:** ${audit.estimatedInputTokens.toLocaleString()} / ${audit.contextWindow.toLocaleString()} (${audit.utilizationPercent}%)`,
    `- **Prompt Readiness Score:** ${audit.score}/100 (${audit.overallStatus.toUpperCase()})`,
    '',
    '## 1. Prompt Quality & Security Audit',
    '',
    '| Status | Check | Detail | Recommendation |',
    '|---|---|---|---|',
    ...audit.items.map(
      (i) =>
        `| ${i.status.toUpperCase()} | ${i.title} | ${i.detail} | ${i.recommendation || '—'} |`
    ),
    '',
    '## 2. Executed Tests, Typecheck & Build Runs',
    '',
  ];

  if (runs.length === 0) {
    lines.push('_No automated checks executed in this session yet._');
  } else {
    lines.push('| Status | Check | Summary | Duration | Exit Code | Timestamp |');
    lines.push('|---|---|---|---|---|---|');
    for (const r of runs) {
      lines.push(
        `| ${r.passed ? 'PASS' : 'FAIL'} | ${r.label} | ${r.summary.headline} | ${(r.durationMs / 1000).toFixed(2)}s | ${r.exitCode} | ${r.timestamp} |`
      );
    }
  }

  return lines.join('\n');
}
