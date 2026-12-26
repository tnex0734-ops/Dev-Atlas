import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderLock,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { useOptionalAuth } from '../../context/AuthContext';
import { useHRWorkspace } from '../../context/HRWorkspaceContext';
import { EXPANSION_FEATURE_FLAGS } from '../../config/featureFlags';
import {
  DEMO_FULL_SHOWCASE_CSV,
  DEMO_HR_APPLICANTS_CSV,
} from '../../data/hrDemoFixtures';
import {
  exportRejectedRowsCsv,
  fetchGoogleFormsResponsesPaginated,
  HRImportPreviewResult,
  previewGoogleFormsDemoBatch,
  previewHRCandidatesCsv,
  REQUIRED_GOOGLE_FORMS_SCOPES,
} from '../../services/hr/hrIngestionService';
import { assertRubricFreeOfProtectedCriteria } from '../../services/hr/atsEvidenceService';
import {
  HR_PRIVACY_GOVERNANCE_NOTICE,
  validateAndUploadSyntheticVaultDoc,
} from '../../services/hr/candidateVaultService';
import {
  BackendEmailStatus,
  buildCandidateEmailBatchPreview,
  buildGmailComposeUrl,
  buildMailtoDraftUrl,
  EmailBatchPreview,
  executeApprovedEmailBatch,
  fetchBackendEmailStatus,
  HR_EMAIL_TEMPLATES,
  sendApprovedEmailBatchViaGmailApi,
} from '../../services/hr/candidateEmailService';
import { CandidateLifecycleStage, InjectionDisposition } from '../../types/expansionTypes';
import { NavSection } from '../../types';

const STAGES: CandidateLifecycleStage[] = [
  'Application received',
  'Missing information',
  'In review',
  'Interview',
  'Reference / verification',
  'Offer',
  'Joined / Closed',
];

type CandidateFilter = 'all' | 'shortlisted' | 'not-shortlisted' | 'flagged' | 'missing-docs';

function triggerCsvDownload(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const HRWorkspaceView: React.FC = () => {
  const { activeRole, activeSection, setActiveSection, showToast } = useProject();
  const auth = useOptionalAuth();
  const hr = useHRWorkspace();

  // Fail-closed UI guard: HR candidate data NEVER renders outside explicit HR role & authorization
  const isAuthorizedHR =
    activeRole === 'hr' &&
    (!auth || auth.isDemoMode || auth.projectRole === 'hr');

  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(
    hr.candidates[0]?.candidateId || 'CAND-DEMO-001'
  );
  const [candidateFilter, setCandidateFilter] = useState<CandidateFilter>('all');
  const [intakePreview, setIntakePreview] = useState<HRImportPreviewResult | null>(null);
  const [mergeMode, setMergeMode] = useState<'skip' | 'merge'>('skip');
  const [formsUrlInput, setFormsUrlInput] = useState('https://docs.google.com/forms/d/e/DEMO-FORM/viewform');
  const [formsOAuthError, setFormsOAuthError] = useState<string | null>(null);
  const [isScanningAll, setIsScanningAll] = useState(false);

  // Jobs / Criteria state
  const [newCritLabel, setNewCritLabel] = useState('');
  const [newCritKeywords, setNewCritKeywords] = useState('');
  const [newCritError, setNewCritError] = useState<string | null>(null);

  // Candidate Notes
  const [noteInput, setNoteInput] = useState('');

  // Vault upload state
  const vaultFileRef = useRef<HTMLInputElement | null>(null);
  const [vaultDocType, setVaultDocType] = useState('identity_document');
  const [vaultError, setVaultError] = useState<string | null>(null);

  // Email Outbox workflow state
  const [selectedTemplateId, setSelectedTemplateId] = useState(HR_EMAIL_TEMPLATES[0].id);
  const [customSubject, setCustomSubject] = useState(HR_EMAIL_TEMPLATES[0].subjectTemplate);
  const [customBody, setCustomBody] = useState(HR_EMAIL_TEMPLATES[0].bodyTemplate);
  const [selectedEmailCandidateIds, setSelectedEmailCandidateIds] = useState<string[]>(['CAND-DEMO-001']);
  const [emailPreviewBatch, setEmailPreviewBatch] = useState<EmailBatchPreview | null>(null);
  const [emailHumanConfirmed, setEmailHumanConfirmed] = useState(false);
  const [emailRejectionConfirmed, setEmailRejectionConfirmed] = useState(false);
  const [emailApiStatus, setEmailApiStatus] = useState<BackendEmailStatus | null>(null);
  const [serverApiKeyInput, setServerApiKeyInput] = useState(''); // In-memory only; never persisted
  const [showServerApiKey, setShowServerApiKey] = useState(false);
  const [isSendingGmail, setIsSendingGmail] = useState(false);
  const [gmailSendError, setGmailSendError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthorizedHR) return;
    let active = true;
    void fetchBackendEmailStatus().then((st) => {
      if (active) setEmailApiStatus(st);
    });
    return () => {
      active = false;
    };
  }, [isAuthorizedHR]);

  const shortlistedCandidates = useMemo(
    () => hr.candidates.filter((c) => c.shortlistDecision === 'shortlisted'),
    [hr.candidates]
  );
  const notShortlistedCandidates = useMemo(
    () => hr.candidates.filter((c) => c.shortlistDecision === 'not-shortlisted'),
    [hr.candidates]
  );
  const missingDocsCandidates = useMemo(
    () => hr.candidates.filter((c) => c.missingDocuments.length > 0),
    [hr.candidates]
  );
  const flaggedCount = useMemo(
    () => Object.values(hr.securityFindings).filter((f) => f.riskLevel !== 'none').length,
    [hr.securityFindings]
  );

  const filteredCandidates = useMemo(() => {
    switch (candidateFilter) {
      case 'shortlisted':
        return shortlistedCandidates;
      case 'not-shortlisted':
        return notShortlistedCandidates;
      case 'flagged':
        return hr.candidates.filter(
          (c) => hr.securityFindings[c.candidateId] && hr.securityFindings[c.candidateId].riskLevel !== 'none'
        );
      case 'missing-docs':
        return missingDocsCandidates;
      default:
        return hr.candidates;
    }
  }, [candidateFilter, hr.candidates, hr.securityFindings, shortlistedCandidates, notShortlistedCandidates, missingDocsCandidates]);

  const selectedCandidate = useMemo(
    () =>
      hr.candidates.find((c) => c.candidateId === selectedCandidateId) ||
      hr.candidates[0] ||
      null,
    [hr.candidates, selectedCandidateId]
  );

  if (!isAuthorizedHR) {
    return (
      <section
        role="alert"
        className="rounded-2xl border border-rose-200 bg-rose-50 p-6 space-y-2 text-xs text-rose-950"
      >
        <div className="flex items-center gap-2 font-semibold text-sm">
          <Lock className="h-4 w-4 text-rose-700" aria-hidden="true" />
          <span>HR Isolated Workspace — Access Denied</span>
        </div>
        <p>
          Candidate PII, ATS fit evidence, and private applicant documents are restricted to explicit HR permissions (`hr` role). General roles (`all`, `pm`, `designer`, `dev`, `qa`, `ops`, `memory`) cannot view HR records.
        </p>
      </section>
    );
  }

  const currentTab: NavSection =
    activeSection === 'hr-jobs' ||
    activeSection === 'hr-intake' ||
    activeSection === 'hr-candidates' ||
    activeSection === 'hr-vault' ||
    activeSection === 'hr-communications' ||
    activeSection === 'hr-audit'
      ? activeSection
      : 'overview';

  const handleLoadDemoCsv = () => {
    const prev = previewHRCandidatesCsv(DEMO_HR_APPLICANTS_CSV, hr.candidates, { isDemoData: true });
    setIntakePreview(prev);
  };

  const handleLoadShowcaseCsv = () => {
    const prev = previewHRCandidatesCsv(DEMO_FULL_SHOWCASE_CSV, [], { isDemoData: true });
    setIntakePreview(prev);
  };

  const handleUploadCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    setIntakePreview(previewHRCandidatesCsv(text, hr.candidates, { isDemoData: false }));
  };

  const handleTestLiveGoogleFormsUrl = async () => {
    setFormsOAuthError(null);
    const res = await fetchGoogleFormsResponsesPaginated(
      { formId: 'DEMO-FORM-2026-01', oauthAccessToken: undefined },
      hr.candidates
    );
    if (!res.connected && res.error) {
      setFormsOAuthError(res.error);
    }
  };

  const handleImportGoogleFormsDemo = () => {
    setFormsOAuthError(null);
    setIntakePreview(previewGoogleFormsDemoBatch(hr.candidates));
  };

  const handleCommitIntakePreview = () => {
    if (!intakePreview) return;
    const incomingAll = [...intakePreview.parsedCandidates, ...intakePreview.duplicates.map((d) => d.incoming)];
    const res = hr.importCandidatesBatch(incomingAll, mergeMode, intakePreview.sourceLabel);
    setIntakePreview(null);
    showToast(`HR Intake committed: ${res.added} added, ${res.merged} merged.`, 'success');
  };

  const handleRunAllChecks = async () => {
    setIsScanningAll(true);
    try {
      const res = await hr.runAllCandidateChecks();
      showToast(
        `Scanned ${res.assessed} candidates — ${res.flagged} prompt-injection flag(s) isolated from ATS fit.`,
        res.flagged > 0 ? 'amber' : 'success'
      );
    } finally {
      setIsScanningAll(false);
    }
  };

  const handlePrepareQuickBatch = (kind: 'shortlisted' | 'not-shortlisted' | 'missing-docs') => {
    const targetCandidates =
      kind === 'shortlisted'
        ? shortlistedCandidates
        : kind === 'not-shortlisted'
        ? notShortlistedCandidates
        : missingDocsCandidates;
    const targetTemplateId =
      kind === 'shortlisted'
        ? 'tpl-interview-invite'
        : kind === 'not-shortlisted'
        ? 'tpl-respectful-closure'
        : 'tpl-missing-docs';
    const tpl =
      HR_EMAIL_TEMPLATES.find((t) => t.id === targetTemplateId) || HR_EMAIL_TEMPLATES[0];

    setSelectedTemplateId(tpl.id);
    setCustomSubject(tpl.subjectTemplate);
    setCustomBody(tpl.bodyTemplate);
    setGmailSendError(null);
    setSelectedEmailCandidateIds(targetCandidates.map((c) => c.candidateId));
    setActiveSection('hr-communications');

    const prev = buildCandidateEmailBatchPreview({
      candidates: targetCandidates,
      template: tpl,
      existingOutbox: hr.emailOutbox,
      customSubject: tpl.subjectTemplate,
      customBody: tpl.bodyTemplate,
    });
    setEmailPreviewBatch(prev);
    setEmailHumanConfirmed(false);
    setEmailRejectionConfirmed(false);

    if (prev.messages.length === 0) {
      showToast(
        prev.excludedCandidates.length > 0
          ? `All ${prev.excludedCandidates.length} recipient(s) already sent or suppressed (idempotency guard).`
          : `No candidates currently in the "${kind}" group.`,
        'info'
      );
    }
  };

  const handleAddCriterion = (e: React.FormEvent) => {
    e.preventDefault();
    setNewCritError(null);
    const job = hr.jobs[0];
    const draft = {
      id: `REQ-${Date.now().toString().slice(-3)}`,
      label: newCritLabel.trim(),
      type: 'preferred' as const,
      weight: 10,
      description: `Job-related criterion: ${newCritLabel.trim()}`,
      keywords: newCritKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
    };
    const check = assertRubricFreeOfProtectedCriteria({ ...job, criteria: [...job.criteria, draft] });
    if (!check.valid) {
      setNewCritError(
        `Rejected protected/proxy term(s): ${check.flaggedTerms.join(', ')}. Use strictly job-related skills.`
      );
      return;
    }
    hr.addJobCriterion(job.id, draft);
    setNewCritLabel('');
    setNewCritKeywords('');
    showToast('Added job-related criterion to scorecard', 'success');
  };

  const handleVaultUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedCandidate) return;
    setVaultError(null);

    const bytes = new Uint8Array(await file.arrayBuffer());
    const activeInvite = hr.uploadInvites.find(
      (i) => i.candidateId === selectedCandidate.candidateId && i.docType === vaultDocType && !i.used
    );

    const res = await validateAndUploadSyntheticVaultDoc({
      candidateId: selectedCandidate.candidateId,
      tenantId: hr.tenantId,
      docType: vaultDocType,
      fileName: file.name,
      mimeType: file.type || 'text/plain',
      bytes,
      uploadedBy: 'HR Reviewer (Demo)',
      existingDocs: hr.vaultDocs,
      invite: activeInvite,
      mode: 'hr-demo',
    });

    if (res.error || !res.document) {
      setVaultError(res.error || 'Document validation failed.');
      hr.appendAuditEvent(res.auditEvent);
      return;
    }

    hr.recordVaultDocument(res.document, res.auditEvent, activeInvite?.token);
    showToast(`Uploaded synthetic document ${res.document.fileName} (v${res.document.version})`, 'success');
  };

  const activeAssessment = selectedCandidate ? hr.assessments[selectedCandidate.candidateId] : undefined;
  const activeSecurityFinding = selectedCandidate ? hr.securityFindings[selectedCandidate.candidateId] : undefined;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Compact HR Isolation Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
        <div className="flex items-center gap-2.5">
          <Lock className="h-4 w-4 text-amber-800 shrink-0" aria-hidden="true" />
          <div>
            <span className="font-semibold">
              {EXPANSION_FEATURE_FLAGS.hrDemo.syntheticOnlyLabel} • Isolated HR Security Domain
            </span>
            <span className="hidden sm:inline text-amber-900 ml-2">
              — Gmail/Graph OAuth off (simulated outbox + optional manual mailto draft)
            </span>
          </div>
        </div>
        <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white border border-amber-300">
          Tenant: {hr.tenantId}
        </span>
      </div>

      {/* Header + Sub-nav */}
      <div className="border-b border-[#EBE5DC] pb-4 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="type-page-title text-[#18181b]">HR Workspace &amp; Candidate Safety</h1>
            <p className="mt-1 text-sm text-[#52525b]">
              Explainable job-related evidence rubrics, prompt-injection defence separated from fit, private demo vault, and human-approved outbox.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => handlePrepareQuickBatch('shortlisted')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 font-semibold text-white hover:bg-emerald-800 cursor-pointer"
            >
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Email Shortlisted ({shortlistedCandidates.length})</span>
            </button>
            <button
              type="button"
              onClick={() => handlePrepareQuickBatch('not-shortlisted')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 font-semibold text-rose-900 hover:bg-rose-100 cursor-pointer"
            >
              <UserX className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Email Non-Shortlisted ({notShortlistedCandidates.length})</span>
            </button>
          </div>
        </div>

        <nav aria-label="HR workspace sections" className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['overview', 'HR Home'],
              ['hr-intake', 'Candidate Intake'],
              ['hr-candidates', 'Candidates & ATS Fit'],
              ['hr-communications', 'Email Outbox'],
              ['hr-vault', 'Candidate Vault'],
              ['hr-jobs', 'Jobs & Criteria'],
              ['hr-audit', 'Privacy & Audit Log'],
            ] as Array<[NavSection, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className={`rounded-lg px-3 py-1.5 font-semibold border cursor-pointer transition-colors ${
                currentTab === id
                  ? 'bg-[#18181b] text-white border-[#18181b]'
                  : 'bg-white text-[#3f3f46] border-[#E4DDD2] hover:border-[#FF6039]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>

      {/* 1. HR HOME — Guided 4-Step Showcase Flow */}
      {currentTab === 'overview' && (
        <div className="space-y-5">
          {/* Guided Demo Flow Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
            <button
              type="button"
              onClick={() => setActiveSection('hr-intake')}
              className="text-left rounded-xl border border-[#EBE5DC] bg-white p-4 hover:border-[#FF6039] transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase text-[#C2410C]">Step 1 • Intake</span>
                <FileSpreadsheet className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
              </div>
              <div className="text-xl font-bold tabular-nums text-[#18181b]">{hr.candidates.length} candidates</div>
              <p className="text-[#52525b]">Test CSV upload, dedupe, and invalid-row rejection</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('hr-candidates')}
              className="text-left rounded-xl border border-[#EBE5DC] bg-white p-4 hover:border-[#FF6039] transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase text-[#C2410C]">Step 2 • Scan</span>
                <ShieldAlert className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
              </div>
              <div className="text-xl font-bold tabular-nums text-[#18181b]">{flaggedCount} flagged</div>
              <p className="text-[#52525b]">Inspect prompt-injection resumes isolated from ATS fit</p>
            </button>

            <button
              type="button"
              onClick={() => {
                setCandidateFilter('shortlisted');
                setActiveSection('hr-candidates');
              }}
              className="text-left rounded-xl border border-[#EBE5DC] bg-white p-4 hover:border-[#FF6039] transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase text-emerald-800">Step 3 • Decide</span>
                <Users className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              </div>
              <div className="text-xl font-bold tabular-nums text-[#18181b]">
                {shortlistedCandidates.length} / {notShortlistedCandidates.length}
              </div>
              <p className="text-[#52525b]">Shortlisted vs non-shortlisted (human controlled)</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('hr-communications')}
              className="text-left rounded-xl border border-[#EBE5DC] bg-white p-4 hover:border-[#FF6039] transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase text-[#C2410C]">Step 4 • Email</span>
                <Mail className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
              </div>
              <div className="text-xl font-bold tabular-nums text-[#18181b]">{hr.emailOutbox.length} simulated</div>
              <p className="text-[#52525b]">1-click batch preview for shortlisted &amp; non-shortlisted</p>
            </button>
          </div>

          {/* Clean Roster + Quick Demo Runner */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
            <div className="lg:col-span-8 rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3EFE8] pb-3">
                <div>
                  <h2 className="type-card-title text-[#18181b]">Candidate Roster &amp; Demo Contacts</h2>
                  <p className="text-[#52525b]">Click any candidate to inspect resume fit evidence, prompt-injection scan, or shortlist decision.</p>
                </div>
                <button
                  type="button"
                  disabled={isScanningAll}
                  onClick={() => void handleRunAllChecks()}
                  className="btn-primary-orange text-xs px-3.5 py-2 disabled:opacity-50"
                >
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isScanningAll ? 'Scanning...' : 'Run All Fit & Injection Scans'}</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EBE5DC] text-[11px] font-semibold text-[#52525b]">
                      <th className="py-2 pr-3">Candidate</th>
                      <th className="py-2 pr-3">Email</th>
                      <th className="py-2 pr-3">Decision</th>
                      <th className="py-2 pr-3">Docs</th>
                      <th className="py-2 text-right">Security</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3EFE8]">
                    {hr.candidates.map((c) => {
                      const sec = hr.securityFindings[c.candidateId];
                      return (
                        <tr
                          key={c.candidateId}
                          onClick={() => {
                            setSelectedCandidateId(c.candidateId);
                            setActiveSection('hr-candidates');
                          }}
                          className="hover:bg-[#FAF7F2] cursor-pointer"
                        >
                          <td className="py-2.5 pr-3 font-semibold text-[#18181b]">{c.name}</td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-[#3f3f46]">{c.email}</td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                                c.shortlistDecision === 'shortlisted'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : c.shortlistDecision === 'not-shortlisted'
                                  ? 'bg-rose-50 text-rose-900 border-rose-200'
                                  : 'bg-[#FAF7F2] text-[#3f3f46] border-[#E4DDD2]'
                              }`}
                            >
                              {c.shortlistDecision === 'shortlisted'
                                ? 'Shortlisted'
                                : c.shortlistDecision === 'not-shortlisted'
                                ? 'Not shortlisted'
                                : 'Needs review'}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-[11px]">
                            {c.missingDocuments.length > 0 ? (
                              <span className="text-amber-900 font-medium">Missing ({c.missingDocuments.length})</span>
                            ) : (
                              <span className="text-emerald-800 font-medium">Complete</span>
                            )}
                          </td>
                          <td className="py-2.5 text-right text-[11px]">
                            {sec ? (
                              sec.riskLevel !== 'none' ? (
                                <span className="font-semibold text-rose-800">Flag: {sec.riskLevel}</span>
                              ) : (
                                <span className="text-emerald-800">Clean</span>
                              )
                            ) : (
                              <span className="text-[#52525b]">Not scanned</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-xl border border-[#EBE5DC] bg-white p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <h3 className="type-card-title text-[#18181b]">Quick Showcase Actions</h3>
                <button
                  type="button"
                  onClick={() => handlePrepareQuickBatch('shortlisted')}
                  className="w-full flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-emerald-950 font-semibold hover:bg-emerald-100 cursor-pointer"
                >
                  <span>Prepare Shortlisted Emails</span>
                  <span className="font-mono">{shortlistedCandidates.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrepareQuickBatch('not-shortlisted')}
                  className="w-full flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-rose-950 font-semibold hover:bg-rose-100 cursor-pointer"
                >
                  <span>Prepare Non-Shortlisted Emails</span>
                  <span className="font-mono">{notShortlistedCandidates.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrepareQuickBatch('missing-docs')}
                  className="w-full flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-950 font-semibold hover:bg-amber-100 cursor-pointer"
                >
                  <span>Request Missing Documents</span>
                  <span className="font-mono">{missingDocsCandidates.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('hr-vault')}
                  className="w-full flex items-center justify-between rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-2.5 text-[#18181b] font-semibold hover:border-[#FF6039] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FolderLock className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                    Demo Document Vault
                  </span>
                  <span className="font-mono">{hr.vaultDocs.length}</span>
                </button>
              </div>
              <p className="text-[11px] text-[#52525b] leading-relaxed border-t border-[#F3EFE8] pt-3">
                {HR_PRIVACY_GOVERNANCE_NOTICE}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 2. JOBS & CRITERIA */}
      {currentTab === 'hr-jobs' && (
        <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-4 text-xs">
          {hr.jobs.map((job) => (
            <div key={job.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3EFE8] pb-3">
                <div>
                  <h2 className="type-section-title text-[#18181b]">
                    {job.id} — {job.title}
                  </h2>
                  <p className="text-[#52525b]">{job.policyNote}</p>
                </div>
                <span className="font-mono font-semibold px-2.5 py-1 rounded bg-[#FAF7F2] border border-[#E4DDD2]">
                  Rubric v{job.criteriaVersion}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {job.criteria.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <strong className="text-[#18181b]">{c.label}</strong>
                      <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-white border border-[#E4DDD2]">
                        {c.type} • wt {c.weight}
                      </span>
                    </div>
                    <p className="text-[#3f3f46]">{c.description}</p>
                    <p className="font-mono text-[10px] text-[#52525b]">
                      Keywords: {c.keywords.join(', ')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}

          <form onSubmit={handleAddCriterion} className="pt-4 border-t border-[#F3EFE8] space-y-2.5">
            <h3 className="text-sm font-semibold text-[#18181b]">
              Add Job-Related Criterion (Protected Attribute Guard Enforced)
            </h3>
            {newCritError && (
              <div role="alert" className="rounded bg-rose-50 border border-rose-200 p-2.5 text-rose-900">
                {newCritError}
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                placeholder="Criterion label (e.g. GraphQL Caching)"
                value={newCritLabel}
                onChange={(e) => setNewCritLabel(e.target.value)}
                className="flex-1 rounded-lg border border-[#E4DDD2] px-3 py-2"
              />
              <input
                type="text"
                required
                placeholder="Evidence keywords (comma-separated)"
                value={newCritKeywords}
                onChange={(e) => setNewCritKeywords(e.target.value)}
                className="flex-1 rounded-lg border border-[#E4DDD2] px-3 py-2"
              />
              <button type="submit" className="btn-primary-orange text-xs px-4 py-2">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Criterion</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 3. CANDIDATE INTAKE */}
      {currentTab === 'hr-intake' && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Path A: CSV Upload */}
            <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-[#18181b]">
                    CSV Candidate Import (Dedupe &amp; Error Export)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerCsvDownload('devatless-hr-showcase.csv', DEMO_FULL_SHOWCASE_CSV);
                    showToast('Downloaded devatless-hr-showcase.csv (8 rows)', 'info');
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-semibold text-[#18181b] hover:border-[#FF6039] cursor-pointer"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  <span>Download Demo CSV</span>
                </button>
              </div>
              <p className="text-[#52525b]">
                Includes Taushik, Arun Kumar, Ashut, dummy applicants, a duplicate row, and an invalid email row to test validation live.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleLoadShowcaseCsv}
                  className="btn-primary-orange text-xs py-2 px-3.5"
                >
                  Load Full Showcase CSV (8 rows)
                </button>
                <button
                  type="button"
                  onClick={handleLoadDemoCsv}
                  className="btn-secondary-dark text-xs py-2 px-3.5"
                >
                  Load Synthetic CSV Sample
                </button>
                <input
                  type="file"
                  accept=".csv"
                  aria-label="Upload HR applicants CSV"
                  onChange={(e) => void handleUploadCsvFile(e)}
                  className="text-xs max-w-[220px]"
                />
              </div>
            </section>

            {/* Path B: Google Forms OAuth + Demo Adapter */}
            <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#18181b]">
                  Authorised Google Forms Intake
                </h2>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                  OAuth Not Connected
                </span>
              </div>
              <p className="text-[#52525b]">
                Requires least-privilege scope <code className="font-mono">{REQUIRED_GOOGLE_FORMS_SCOPES[0]}</code> and paginated <code className="font-mono">forms.responses.list</code>. A raw URL alone does not grant access.
              </p>
              <div className="flex gap-2">
                <input
                  type="url"
                  aria-label="Google Forms URL"
                  value={formsUrlInput}
                  onChange={(e) => setFormsUrlInput(e.target.value)}
                  className="flex-1 rounded-lg border border-[#E4DDD2] px-2.5 py-1.5 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => void handleTestLiveGoogleFormsUrl()}
                  className="btn-secondary-dark text-xs py-1.5 px-3"
                >
                  Check Live URL
                </button>
              </div>
              {formsOAuthError && (
                <div role="alert" className="rounded bg-rose-50 border border-rose-200 p-2 text-rose-900">
                  {formsOAuthError}
                </div>
              )}
              <button
                type="button"
                onClick={handleImportGoogleFormsDemo}
                className="btn-primary-orange text-xs py-2 px-3.5"
              >
                Import Google Forms Demo Adapter Batch (3 responses)
              </button>
            </section>
          </div>

          {intakePreview && (
            <section
              data-testid="hr-intake-preview"
              className="rounded-xl border border-[#FF6039] bg-[#FFF9F6] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-sm text-[#18181b]">
                  Import Preview ({intakePreview.sourceLabel}) — {intakePreview.parsedCandidates.length} valid •{' '}
                  {intakePreview.duplicates.length} duplicate(s) • {intakePreview.rejectedRows.length} invalid row(s)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Duplicate handling mode"
                    value={mergeMode}
                    onChange={(e) => setMergeMode(e.target.value as 'skip' | 'merge')}
                    className="rounded border border-[#E4DDD2] bg-white px-2 py-1 text-xs"
                  >
                    <option value="skip">Skip duplicates cleanly</option>
                    <option value="merge">Merge missing answers only</option>
                  </select>
                  {intakePreview.rejectedRows.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const csv = exportRejectedRowsCsv(intakePreview.rejectedRows);
                        triggerCsvDownload('rejected-hr-rows.csv', csv);
                        showToast(`Exported ${intakePreview.rejectedRows.length} rejected row(s) to CSV`, 'info');
                      }}
                      className="btn-secondary-dark text-xs py-1 px-2.5"
                    >
                      Export Rejected Rows
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCommitIntakePreview}
                    className="btn-primary-orange text-xs py-1.5 px-3.5"
                  >
                    Confirm &amp; Commit Intake
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-lg bg-white border border-[#EBE5DC] p-3 space-y-1.5">
                  <div className="font-semibold text-emerald-900">
                    Valid Rows ({intakePreview.parsedCandidates.length})
                  </div>
                  {intakePreview.parsedCandidates.map((c) => (
                    <div key={c.candidateId} className="text-[11px] flex justify-between gap-2">
                      <span className="font-medium text-[#18181b]">{c.name}</span>
                      <span className="font-mono text-[#52525b] truncate">{c.email}</span>
                    </div>
                  ))}
                </div>

                <div className="rounded-lg bg-white border border-amber-200 p-3 space-y-1.5">
                  <div className="font-semibold text-amber-900">
                    Duplicate Conflicts ({intakePreview.duplicates.length})
                  </div>
                  {intakePreview.duplicates.length === 0 ? (
                    <div className="text-[11px] text-[#52525b]">None detected</div>
                  ) : (
                    intakePreview.duplicates.map((d, idx) => (
                      <div key={idx} className="text-[11px] text-amber-950">
                        {d.incoming.name} ({d.matchedOn}: <span className="font-mono">{d.existingId}</span>)
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-lg bg-white border border-rose-200 p-3 space-y-1.5">
                  <div className="font-semibold text-rose-900">
                    Rejected Invalid Rows ({intakePreview.rejectedRows.length})
                  </div>
                  {intakePreview.rejectedRows.length === 0 ? (
                    <div className="text-[11px] text-[#52525b]">None detected</div>
                  ) : (
                    intakePreview.rejectedRows.map((err) => (
                      <div key={err.rowNumber} className="text-[11px] text-rose-900">
                        Row {err.rowNumber}: {err.reason} (<span className="font-mono">{err.email || 'empty'}</span>)
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* 4. CANDIDATES, ATS EVIDENCE FIT & RESUME PROMPT-INJECTION DEFENCE */}
      {currentTab === 'hr-candidates' && (
        <div className="space-y-4 text-xs">
          {/* Filter + One-click Scan All toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBE5DC] bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', `All (${hr.candidates.length})`],
                  ['shortlisted', `Shortlisted (${shortlistedCandidates.length})`],
                  ['not-shortlisted', `Not Shortlisted (${notShortlistedCandidates.length})`],
                  ['flagged', `Security Flagged (${flaggedCount})`],
                  ['missing-docs', `Missing Docs (${missingDocsCandidates.length})`],
                ] as Array<[CandidateFilter, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCandidateFilter(id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold border cursor-pointer transition-colors ${
                    candidateFilter === id
                      ? 'bg-[#18181b] text-white border-[#18181b]'
                      : 'bg-[#FAF7F2] text-[#3f3f46] border-[#E4DDD2] hover:border-[#FF6039]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={isScanningAll}
              onClick={() => void handleRunAllChecks()}
              className="btn-primary-orange text-xs px-3.5 py-1.5 disabled:opacity-50"
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isScanningAll ? 'Scanning All...' : 'Run All Fit & Injection Scans'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Candidate List */}
            <div className="xl:col-span-4 space-y-2">
              {filteredCandidates.map((c) => {
                const active = selectedCandidate?.candidateId === c.candidateId;
                const sec = hr.securityFindings[c.candidateId];
                return (
                  <button
                    key={c.candidateId}
                    type="button"
                    onClick={() => setSelectedCandidateId(c.candidateId)}
                    className={`w-full text-left rounded-xl border p-3.5 space-y-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'border-[#FF6039] bg-[#FFF9F6]'
                        : 'border-[#EBE5DC] bg-white hover:border-[#D6CFC3]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-sm text-[#18181b]">{c.name}</strong>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#FAF7F2] border border-[#E4DDD2]">
                        {c.candidateId}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-[#52525b] truncate">{c.email}</div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span
                        className={`px-2 py-0.5 rounded-full border font-semibold ${
                          c.shortlistDecision === 'shortlisted'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : c.shortlistDecision === 'not-shortlisted'
                            ? 'bg-rose-50 text-rose-900 border-rose-200'
                            : 'bg-white text-[#3f3f46] border-[#E4DDD2]'
                        }`}
                      >
                        {c.shortlistDecision === 'shortlisted'
                          ? 'Shortlisted'
                          : c.shortlistDecision === 'not-shortlisted'
                          ? 'Not shortlisted'
                          : c.stage}
                      </span>
                      {c.missingDocuments.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
                          Missing Docs
                        </span>
                      )}
                      {sec && sec.riskLevel !== 'none' && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-900 border border-rose-200 font-semibold">
                          Injection Flag: {sec.riskLevel}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Candidate Detail, Human Decision, Explainable ATS Fit, AND Isolated Security Scan */}
            {selectedCandidate && (
              <div className="xl:col-span-8 space-y-5">
                <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F3EFE8] pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="type-section-title text-[#18181b]">{selectedCandidate.name}</h3>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                          DEMO DATA
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-[#52525b]">
                        {selectedCandidate.email} • Source: {selectedCandidate.source}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="hr-stage-select" className="font-semibold text-[#3f3f46]">
                        Stage:
                      </label>
                      <select
                        id="hr-stage-select"
                        value={selectedCandidate.stage}
                        onChange={(e) =>
                          hr.updateCandidateStage(
                            selectedCandidate.candidateId,
                            e.target.value as CandidateLifecycleStage
                          )
                        }
                        className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#18181b]"
                      >
                        {STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Human Shortlist Decision Row (Never AI-automated) */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] px-3.5 py-2.5">
                    <span className="font-semibold text-[#18181b]">
                      Human Decision (AI never auto-shortlists or rejects):
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => hr.updateCandidateShortlistDecision(selectedCandidate.candidateId, 'shortlisted')}
                        className={`rounded-md px-3 py-1 font-semibold border cursor-pointer ${
                          selectedCandidate.shortlistDecision === 'shortlisted'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-50'
                        }`}
                      >
                        Shortlist
                      </button>
                      <button
                        type="button"
                        onClick={() => hr.updateCandidateShortlistDecision(selectedCandidate.candidateId, 'not-shortlisted')}
                        className={`rounded-md px-3 py-1 font-semibold border cursor-pointer ${
                          selectedCandidate.shortlistDecision === 'not-shortlisted'
                            ? 'bg-rose-700 text-white border-rose-700'
                            : 'bg-white text-rose-900 border-rose-300 hover:bg-rose-50'
                        }`}
                      >
                        Not Shortlisted
                      </button>
                      <button
                        type="button"
                        onClick={() => hr.updateCandidateShortlistDecision(selectedCandidate.candidateId, 'pending')}
                        className={`rounded-md px-3 py-1 font-semibold border cursor-pointer ${
                          selectedCandidate.shortlistDecision === 'pending' || !selectedCandidate.shortlistDecision
                            ? 'bg-[#18181b] text-white border-[#18181b]'
                            : 'bg-white text-[#3f3f46] border-[#E4DDD2] hover:bg-[#FAF7F2]'
                        }`}
                      >
                        Needs Review
                      </button>
                    </div>
                  </div>

                  {/* Per-Candidate Action Triggers */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => hr.runCandidateFitAssessment(selectedCandidate.candidateId)}
                      className="btn-primary-orange text-xs py-2 px-3.5"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Evaluate Job-Related Fit Evidence</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void hr.runResumeSecurityCheck(selectedCandidate.candidateId)}
                      className="btn-secondary-dark text-xs py-2 px-3.5"
                    >
                      <ShieldAlert className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                      <span>Run Resume Prompt-Injection Inspection</span>
                    </button>
                  </div>

                  {/* Document Checklist */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {selectedCandidate.checklist.map((item) => (
                      <div
                        key={item.docType}
                        className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] px-3 py-2 flex items-center justify-between"
                      >
                        <span className="font-medium text-[#18181b]">{item.label}</span>
                        <span
                          className={`font-semibold ${
                            item.status === 'Complete'
                              ? 'text-emerald-800'
                              : item.status === 'Missing'
                              ? 'text-amber-900'
                              : 'text-[#52525b]'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Side-by-side: ATS Evidence vs Isolated Security Finding */}
                {(activeAssessment || activeSecurityFinding) && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                    {activeAssessment && (
                      <section
                        aria-label="Job-related ATS evidence"
                        className="rounded-xl border border-[#EBE5DC] bg-white p-4 space-y-3"
                      >
                        <div className="border-b border-[#F3EFE8] pb-2.5 space-y-1">
                          <h4 className="text-sm font-semibold text-[#18181b]">
                            Assistive Job-Fit Evidence ({activeAssessment.summaryBucket})
                          </h4>
                          <p className="text-[11px] text-[#52525b]">
                            {activeAssessment.excludedAttributesNotice}
                          </p>
                        </div>

                        <ul className="space-y-2">
                          {activeAssessment.results.map((res) => (
                            <li
                              key={res.criterionId}
                              className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-2.5 space-y-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <strong className="text-[#18181b]">
                                  {res.criterionLabel}
                                </strong>
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-[#E4DDD2] text-[#18181b]">
                                  {res.humanOverrideState || res.state}
                                </span>
                              </div>
                              {res.excerpt && (
                                <p className="font-mono text-[10px] text-[#3f3f46] bg-white rounded border border-[#EBE5DC] p-1.5">
                                  [{res.location}] “{res.excerpt}”
                                </p>
                              )}
                              <select
                                aria-label={`Human override for ${res.criterionLabel}`}
                                value={res.humanOverrideState || res.state}
                                onChange={(e) =>
                                  hr.overrideCriterionState(
                                    selectedCandidate.candidateId,
                                    res.criterionId,
                                    e.target.value as typeof res.state,
                                    'Manual HR verification'
                                  )
                                }
                                className="rounded border border-[#E4DDD2] bg-white px-2 py-0.5 text-[10px]"
                              >
                                <option value="found">Evidence found</option>
                                <option value="partial">Partial evidence</option>
                                <option value="not-found-in-submitted-material">
                                  Not found in submitted material
                                </option>
                                <option value="human-review-needed">Human review needed</option>
                              </select>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {activeSecurityFinding && (
                      <section
                        aria-label="Resume prompt injection security finding"
                        className={`rounded-xl border p-4 space-y-3 ${
                          activeSecurityFinding.riskLevel === 'none'
                            ? 'border-emerald-200 bg-emerald-50/40'
                            : 'border-rose-300 bg-rose-50/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {activeSecurityFinding.riskLevel === 'none' ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                            ) : (
                              <ShieldAlert className="h-4 w-4 text-rose-700" aria-hidden="true" />
                            )}
                            <h4 className="text-sm font-semibold text-[#18181b]">
                              Risk: {activeSecurityFinding.riskLevel.toUpperCase()}
                            </h4>
                          </div>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-[#E4DDD2]">
                            {activeSecurityFinding.disposition}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-[#18181b]">
                          Fairness Invariant: Security indicators NEVER penalize candidate fit or trigger automatic rejection.
                        </p>
                        {activeSecurityFinding.indicators.length > 0 && (
                          <ul className="list-disc pl-4 text-[11px] text-rose-950 space-y-0.5">
                            {activeSecurityFinding.indicators.map((ind, i) => (
                              <li key={i}>{ind}</li>
                            ))}
                          </ul>
                        )}
                        <div className="rounded bg-white border border-[#EBE5DC] p-2 font-mono text-[10px] text-[#18181b] break-words">
                          [{activeSecurityFinding.location}] “{activeSecurityFinding.exactExcerpt}”
                        </div>
                        <p className="text-[10px] text-[#52525b]">
                          {activeSecurityFinding.detectionMethod} ({activeSecurityFinding.detectorVersion})
                        </p>
                        {activeSecurityFinding.riskLevel !== 'none' && (
                          <div className="flex flex-wrap gap-2">
                            {(
                              [
                                ['confirmed-indicator', 'Confirm Indicator'],
                                ['false-positive', 'Mark False Positive'],
                              ] as Array<[InjectionDisposition, string]>
                            ).map(([disp, label]) => (
                              <button
                                key={disp}
                                type="button"
                                onClick={() =>
                                  hr.updateSecurityDisposition(
                                    selectedCandidate.candidateId,
                                    disp,
                                    'HR Reviewer'
                                  )
                                }
                                className="rounded-md border border-[#E4DDD2] bg-white px-2.5 py-1 text-[11px] font-semibold hover:border-[#FF6039] cursor-pointer"
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        )}
                      </section>
                    )}
                  </div>
                )}

                {/* HR Private Notes */}
                <section className="rounded-xl border border-[#EBE5DC] bg-white p-4 space-y-2">
                  <h4 className="font-semibold text-[#18181b]">Restricted HR Notes</h4>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      aria-label="Add HR review note"
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Record factual HR verification note..."
                      className="flex-1 rounded-lg border border-[#E4DDD2] px-3 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!noteInput.trim()) return;
                        hr.addCandidateNote(selectedCandidate.candidateId, 'HR Reviewer', noteInput.trim());
                        setNoteInput('');
                      }}
                      className="btn-secondary-dark text-xs px-3 py-1.5"
                    >
                      Save Note
                    </button>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. CANDIDATE VAULT */}
      {currentTab === 'hr-vault' && (
        <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3EFE8] pb-3">
            <div>
              <h2 className="type-section-title text-[#18181b]">
                Candidate Document Vault (Demo Local Mode Only)
              </h2>
              <p className="text-[#52525b]">
                {EXPANSION_FEATURE_FLAGS.candidateVault.reason}
              </p>
            </div>
            <select
              aria-label="Select candidate for vault"
              value={selectedCandidate?.candidateId || ''}
              onChange={(e) => setSelectedCandidateId(e.target.value)}
              className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-1.5 text-xs text-[#18181b]"
            >
              {hr.candidates.map((c) => (
                <option key={c.candidateId} value={c.candidateId}>
                  {c.candidateId} — {c.name}
                </option>
              ))}
            </select>
          </div>

          {vaultError && (
            <div role="alert" className="rounded bg-rose-50 border border-rose-200 p-3 text-rose-900">
              {vaultError}
            </div>
          )}

          {selectedCandidate && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Document type"
                  value={vaultDocType}
                  onChange={(e) => setVaultDocType(e.target.value)}
                  className="rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-1.5"
                >
                  <option value="identity_document">Identity document</option>
                  <option value="education_proof">Education proof</option>
                  <option value="signed_consent">Signed consent form</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const inv = hr.issueUploadInvite(
                      selectedCandidate.candidateId,
                      vaultDocType,
                      'HR Reviewer'
                    );
                    showToast(`Issued expiring invite token: ${inv.token}`, 'info');
                  }}
                  className="btn-secondary-dark text-xs py-1.5 px-3"
                >
                  Request Document (Generate Expiring Token)
                </button>
                <input
                  ref={vaultFileRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
                  onChange={(e) => void handleVaultUpload(e)}
                  className="hidden"
                  aria-label="Upload synthetic document to demo vault"
                />
                <button
                  type="button"
                  onClick={() => vaultFileRef.current?.click()}
                  className="btn-primary-orange text-xs py-1.5 px-3.5"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload Synthetic Demo Document</span>
                </button>
              </div>

              {hr.uploadInvites.filter((i) => i.candidateId === selectedCandidate.candidateId).length >
                0 && (
                <div className="rounded-lg bg-[#FAF7F2] border border-[#EBE5DC] p-3 space-y-1">
                  <strong className="text-[#18181b]">Expiring Upload Invitations:</strong>
                  {hr.uploadInvites
                    .filter((i) => i.candidateId === selectedCandidate.candidateId)
                    .map((inv) => (
                      <div key={inv.token} className="font-mono text-[11px] text-[#3f3f46]">
                        {inv.token} ({inv.docType}) — {inv.used ? 'Used' : `Expires ${inv.expiresAt}`}
                      </div>
                    ))}
                </div>
              )}

              <div className="space-y-2">
                <h3 className="font-semibold text-[#18181b]">
                  Stored Versioned Files for {selectedCandidate.candidateId}
                </h3>
                {hr.vaultDocs
                  .filter((d) => d.candidateId === selectedCandidate.candidateId)
                  .map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] px-3 py-2"
                    >
                      <div>
                        <strong className="text-[#18181b]">{doc.fileName}</strong>{' '}
                        <span className="font-mono">v{doc.version}</span> • {doc.docType} •{' '}
                        <span className="text-emerald-800">{doc.scanStatus}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => hr.deleteVaultDocument(doc.id, 'HR Reviewer')}
                        className="inline-flex items-center gap-1 text-rose-800 font-semibold hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete Version</span>
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 6. EMAIL OUTBOX & ONE-CLICK SHORTLIST / NON-SHORTLIST BATCHES */}
      {currentTab === 'hr-communications' && (
        <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3EFE8] pb-3">
            <div>
              <h2 className="type-section-title text-[#18181b] text-balance">
                Candidate Email Composer &amp; Gmail Outbox
              </h2>
              <p className="text-[#52525b] text-pretty">
                Customize the shortlisted or non-shortlisted message below, preview per recipient, and either send directly via server-side Gmail API (when OAuth is set in <code className="font-mono">.env.local</code>) or click <strong>Open in Gmail</strong> to send straight from your logged-in Gmail account.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`font-mono text-[10px] px-2.5 py-1 rounded border font-semibold ${
                  emailApiStatus?.configured
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                    : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}
              >
                {emailApiStatus?.configured
                  ? `Gmail API Ready${emailApiStatus.senderHint ? ` (${emailApiStatus.senderHint})` : ''}`
                  : 'Gmail Web Compose Ready • Server OAuth Off'}
              </span>
              <button
                type="button"
                onClick={() => void fetchBackendEmailStatus().then(setEmailApiStatus)}
                className="inline-flex items-center gap-1 rounded border border-[#E4DDD2] bg-[#FAF7F2] px-2 py-1 text-[10px] font-semibold text-[#52525b] hover:text-[#18181b] cursor-pointer"
                title="Re-check .env.local / Vercel Gmail OAuth status"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Re-check status</span>
              </button>
            </div>
          </div>

          {emailApiStatus && !emailApiStatus.configured && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-950 space-y-1">
              <div>
                <strong>Direct server-side send status:</strong> {emailApiStatus.reason}
              </div>
              {emailApiStatus.requiresAuthKey ? (
                <div className="text-amber-900">
                  To enable the button on Vercel: open <strong>Vercel Project → Settings → Environment Variables</strong>, add{' '}
                  <code className="font-mono">HR_EMAIL_API_KEY</code>, <code className="font-mono">GMAIL_CLIENT_ID</code>,{' '}
                  <code className="font-mono">GMAIL_CLIENT_SECRET</code>, <code className="font-mono">GMAIL_REFRESH_TOKEN</code> (or fresh{' '}
                  <code className="font-mono">GMAIL_OAUTH_ACCESS_TOKEN</code>), and <code className="font-mono">GMAIL_SENDER_ADDRESS</code>, then redeploy.
                </div>
              ) : (
                <div className="text-amber-900">
                  In local dev, update <code className="font-mono">.env.local</code> and click <strong>Re-check status</strong> above.
                </div>
              )}
            </div>
          )}

          {/* One-click Group Batch Actions */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => handlePrepareQuickBatch('shortlisted')}
              className="text-left rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 hover:bg-emerald-100 cursor-pointer space-y-1 transition-colors"
            >
              <div className="flex items-center justify-between font-semibold text-emerald-950">
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  1-Click Shortlisted Batch
                </span>
                <span className="font-mono tabular-nums">{shortlistedCandidates.length}</span>
              </div>
              <p className="text-[11px] text-emerald-900">
                {shortlistedCandidates.map((c) => c.name).join(', ') || 'None yet'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handlePrepareQuickBatch('not-shortlisted')}
              className="text-left rounded-xl border border-rose-300 bg-rose-50 p-3.5 hover:bg-rose-100 cursor-pointer space-y-1 transition-colors"
            >
              <div className="flex items-center justify-between font-semibold text-rose-950">
                <span className="inline-flex items-center gap-1.5">
                  <UserX className="h-4 w-4 text-rose-700" aria-hidden="true" />
                  1-Click Non-Shortlisted Batch
                </span>
                <span className="font-mono tabular-nums">{notShortlistedCandidates.length}</span>
              </div>
              <p className="text-[11px] text-rose-900">
                {notShortlistedCandidates.map((c) => c.name).join(', ') || 'None yet'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handlePrepareQuickBatch('missing-docs')}
              className="text-left rounded-xl border border-amber-300 bg-amber-50 p-3.5 hover:bg-amber-100 cursor-pointer space-y-1 transition-colors"
            >
              <div className="flex items-center justify-between font-semibold text-amber-950">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-4 w-4 text-amber-700" aria-hidden="true" />
                  1-Click Missing Docs Batch
                </span>
                <span className="font-mono tabular-nums">{missingDocsCandidates.length}</span>
              </div>
              <p className="text-[11px] text-amber-900">
                {missingDocsCandidates.map((c) => c.name).join(', ') || 'None yet'}
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div>
                <label htmlFor="hr-email-template-select" className="block font-semibold text-[#18181b] mb-1">
                  1. Template
                </label>
                <select
                  id="hr-email-template-select"
                  aria-label="Email template selector"
                  value={selectedTemplateId}
                  onChange={(e) => {
                    const nextTpl =
                      HR_EMAIL_TEMPLATES.find((t) => t.id === e.target.value) || HR_EMAIL_TEMPLATES[0];
                    setSelectedTemplateId(nextTpl.id);
                    setCustomSubject(nextTpl.subjectTemplate);
                    setCustomBody(nextTpl.bodyTemplate);
                    setEmailPreviewBatch(null);
                    setGmailSendError(null);
                  }}
                  className="w-full rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-3 py-2 text-[#18181b]"
                >
                  {HR_EMAIL_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Editable HR Subject & Body Composer */}
              <div className="rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#18181b]">2. Customize Message Text</span>
                  <button
                    type="button"
                    onClick={() => {
                      const tpl =
                        HR_EMAIL_TEMPLATES.find((t) => t.id === selectedTemplateId) ||
                        HR_EMAIL_TEMPLATES[0];
                      setCustomSubject(tpl.subjectTemplate);
                      setCustomBody(tpl.bodyTemplate);
                      setEmailPreviewBatch(null);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52525b] hover:text-[#18181b] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reset to Default</span>
                  </button>
                </div>

                <div>
                  <label htmlFor="hr-email-subject-input" className="block text-[11px] font-semibold text-[#3f3f46] mb-1">
                    Email Subject
                  </label>
                  <input
                    id="hr-email-subject-input"
                    type="text"
                    value={customSubject}
                    onChange={(e) => {
                      setCustomSubject(e.target.value);
                      setEmailPreviewBatch(null);
                    }}
                    className="w-full rounded-lg border border-[#E4DDD2] bg-white px-3 py-1.5 text-xs text-[#18181b]"
                  />
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                    <label htmlFor="hr-email-body-input" className="text-[11px] font-semibold text-[#3f3f46]">
                      Email Body
                    </label>
                    <div className="flex flex-wrap items-center gap-1">
                      {(['{{name}}', '{{candidateId}}', '{{missingDocs}}'] as const).map((token) => (
                        <button
                          key={token}
                          type="button"
                          onClick={() => {
                            setCustomBody((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${token}`);
                            setEmailPreviewBatch(null);
                          }}
                          className="rounded border border-[#E4DDD2] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#C2410C] hover:border-[#FF6039] cursor-pointer"
                          title={`Insert ${token} placeholder`}
                        >
                          +{token}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    id="hr-email-body-input"
                    rows={5}
                    value={customBody}
                    onChange={(e) => {
                      setCustomBody(e.target.value);
                      setEmailPreviewBatch(null);
                    }}
                    aria-describedby="hr-email-body-help"
                    className="w-full rounded-lg border border-[#E4DDD2] bg-white px-3 py-2 text-xs text-[#18181b] leading-relaxed"
                  />
                  <p id="hr-email-body-help" className="text-[10px] text-[#52525b] mt-1">
                    Placeholders are replaced individually per candidate — never sent via shared BCC.
                  </p>
                </div>
              </div>

              <div>
                <span className="block font-semibold text-[#18181b] mb-1">3. Recipients</span>
                <div className="space-y-1.5 rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-3">
                  {hr.candidates.map((c) => {
                    const checked = selectedEmailCandidateIds.includes(c.candidateId);
                    return (
                      <label key={c.candidateId} className="flex items-center justify-between gap-2 cursor-pointer">
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedEmailCandidateIds((prev) =>
                                e.target.checked
                                  ? [...prev, c.candidateId]
                                  : prev.filter((id) => id !== c.candidateId)
                              );
                              setEmailPreviewBatch(null);
                            }}
                            className="accent-[#FF6039]"
                          />
                          <span className="font-medium text-[#18181b]">{c.name}</span>
                          <span className="font-mono text-[11px] text-[#52525b] truncate">{c.email}</span>
                        </span>
                        <span className="text-[10px] font-semibold text-[#52525b] shrink-0">
                          {c.shortlistDecision === 'shortlisted'
                            ? 'Shortlisted'
                            : c.shortlistDecision === 'not-shortlisted'
                            ? 'Not shortlisted'
                            : 'Review'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const tpl =
                    HR_EMAIL_TEMPLATES.find((t) => t.id === selectedTemplateId) ||
                    HR_EMAIL_TEMPLATES[0];
                  const selectedCands = hr.candidates.filter((c) =>
                    selectedEmailCandidateIds.includes(c.candidateId)
                  );
                  const prev = buildCandidateEmailBatchPreview({
                    candidates: selectedCands,
                    template: tpl,
                    existingOutbox: hr.emailOutbox,
                    customSubject,
                    customBody,
                  });
                  setEmailPreviewBatch(prev);
                  setEmailHumanConfirmed(false);
                  setEmailRejectionConfirmed(false);
                  setGmailSendError(null);
                }}
                className="btn-secondary-dark text-xs px-3.5 py-2"
              >
                Preview Per-Candidate Emails
              </button>
            </div>

            {emailPreviewBatch && (
              <div
                data-testid="hr-email-preview-panel"
                className="rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] p-4 space-y-3"
              >
                <div className="font-semibold text-[#18181b] tabular-nums">
                  Batch Preview: {emailPreviewBatch.messages.length} recipient(s) •{' '}
                  {emailPreviewBatch.excludedCandidates.length} excluded
                </div>

                {emailPreviewBatch.excludedCandidates.length > 0 && (
                  <div className="rounded bg-amber-50 border border-amber-200 p-2 text-[11px] text-amber-950 space-y-0.5">
                    {emailPreviewBatch.excludedCandidates.map((ex, i) => (
                      <div key={i}>
                        Excluded {ex.name}: {ex.reason}
                      </div>
                    ))}
                  </div>
                )}

                <div className="max-h-72 overflow-auto space-y-2.5">
                  {emailPreviewBatch.messages.map((m) => (
                    <div key={m.id} className="rounded-lg bg-white border border-[#EBE5DC] p-3 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#18181b]">
                          To: {m.toEmail}
                        </span>
                        <div className="flex items-center gap-2">
                          <a
                            href={buildGmailComposeUrl(m)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-[#18181b] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#3f3f46]"
                          >
                            <Mail className="h-3 w-3" aria-hidden="true" />
                            <span>Open in Gmail</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                          <a
                            href={buildMailtoDraftUrl(m)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52525b] hover:text-[#18181b] hover:underline"
                          >
                            <span>Mail App</span>
                          </a>
                        </div>
                      </div>
                      <div className="font-semibold text-[#18181b]">{m.subject}</div>
                      <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#3f3f46]">
                        {m.body}
                      </pre>
                    </div>
                  ))}
                </div>

                {emailApiStatus?.requiresAuthKey && emailApiStatus.configured && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label htmlFor="hr-server-api-key" className="block text-[11px] font-semibold text-[#3f3f46]">
                        Server HR Email API Key (exact password saved as HR_EMAIL_API_KEY in Vercel)
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowServerApiKey((v) => !v)}
                        className="text-[11px] font-semibold text-[#C2410C] hover:underline cursor-pointer"
                      >
                        {showServerApiKey ? 'Hide' : 'Show'}
                      </button>
                    </div>
                    <input
                      id="hr-server-api-key"
                      type={showServerApiKey ? 'text' : 'password'}
                      autoComplete="off"
                      value={serverApiKeyInput}
                      onChange={(e) => setServerApiKeyInput(e.target.value)}
                      placeholder="Type the HR_EMAIL_API_KEY password you set in Vercel"
                      className="w-full rounded-lg border border-[#E4DDD2] bg-white px-3 py-1.5 text-xs text-[#18181b]"
                    />
                    {!serverApiKeyInput.trim() && (
                      <p className="text-[11px] text-amber-800">
                        Required on Vercel: type your custom <code className="font-mono">HR_EMAIL_API_KEY</code> (not your Gmail password or Google Client Secret).
                      </p>
                    )}
                  </div>
                )}

                {gmailSendError && (
                  <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-900">
                    {gmailSendError}
                  </div>
                )}

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emailHumanConfirmed}
                    onChange={(e) => setEmailHumanConfirmed(e.target.checked)}
                    className="mt-0.5 accent-[#FF6039]"
                  />
                  <span>
                    I confirm the exact recipient list ({emailPreviewBatch.messages.length}) and message content before sending.
                  </span>
                </label>

                {emailPreviewBatch.template.isRejection && (
                  <label className="flex items-start gap-2 cursor-pointer text-rose-900 font-semibold">
                    <input
                      type="checkbox"
                      checked={emailRejectionConfirmed}
                      onChange={(e) => setEmailRejectionConfirmed(e.target.checked)}
                      className="mt-0.5 accent-rose-700"
                    />
                    <span>
                      Human HR Approval Required: Confirm sending closure/rejection notices without automated AI triggers.
                    </span>
                  </label>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      Boolean(emailApiStatus && !emailApiStatus.configured) ||
                      Boolean(emailApiStatus?.requiresAuthKey && !serverApiKeyInput.trim()) ||
                      isSendingGmail ||
                      emailPreviewBatch.messages.length === 0 ||
                      !emailHumanConfirmed ||
                      (emailPreviewBatch.template.isRejection && !emailRejectionConfirmed)
                    }
                    onClick={async () => {
                      setIsSendingGmail(true);
                      setGmailSendError(null);
                      try {
                        const res = await sendApprovedEmailBatchViaGmailApi({
                          preview: emailPreviewBatch,
                          actor: 'HR Reviewer',
                          tenantId: hr.tenantId,
                          humanConfirmed: emailHumanConfirmed,
                          rejectionConfirmed: emailRejectionConfirmed,
                          apiKey: serverApiKeyInput || undefined,
                        });
                        if (res.error) {
                          setGmailSendError(res.error);
                          showToast(res.error, 'error');
                          return;
                        }
                        if (res.auditEvent && res.sentMessages.length > 0) {
                          hr.appendOutboxMessages(res.sentMessages, res.auditEvent);
                        }
                        if (res.failed.length > 0) {
                          setGmailSendError(
                            `Failed for ${res.failed.map((f) => `${f.toEmail}: ${f.error}`).join('; ')}`
                          );
                        } else {
                          setEmailPreviewBatch(null);
                        }
                        showToast(
                          `Sent ${res.sentMessages.length} email(s) via Gmail API.`,
                          res.failed.length > 0 ? 'amber' : 'success'
                        );
                      } finally {
                        setIsSendingGmail(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isSendingGmail ? 'Sending via Gmail...' : 'Confirm & Send via Gmail API'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={
                      emailPreviewBatch.messages.length === 0 ||
                      !emailHumanConfirmed ||
                      (emailPreviewBatch.template.isRejection && !emailRejectionConfirmed)
                    }
                    onClick={() => {
                      const res = executeApprovedEmailBatch({
                        preview: emailPreviewBatch,
                        existingOutbox: hr.emailOutbox,
                        actor: 'HR Reviewer',
                        tenantId: hr.tenantId,
                        humanConfirmed: emailHumanConfirmed,
                        rejectionConfirmed: emailRejectionConfirmed,
                        providerChoice: 'simulated-demo-outbox',
                      });
                      if (res.error) {
                        showToast(res.error, 'error');
                        return;
                      }
                      if (res.auditEvent) {
                        hr.appendOutboxMessages(res.sentMessages, res.auditEvent);
                      }
                      setEmailPreviewBatch(null);
                      showToast(
                        `Simulated outbox recorded ${res.sentMessages.length} email(s). Zero real messages transmitted.`,
                        'success'
                      );
                    }}
                    className="btn-primary-orange text-xs px-4 py-2 disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Confirm &amp; Queue Simulated Batch</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {hr.emailOutbox.length > 0 && (
            <div className="pt-3 border-t border-[#F3EFE8] space-y-2">
              <h3 className="font-semibold text-[#18181b]">
                Simulated Outbox Log ({hr.emailOutbox.length})
              </h3>
              {hr.emailOutbox.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#FAF7F2] border border-[#EBE5DC] px-3 py-2 font-mono text-[11px]"
                >
                  <span>
                    {m.candidateName} &lt;{m.toEmail}&gt; — {m.templateId} ({m.providerMessageId})
                  </span>
                  <div className="flex items-center gap-3">
                    <a
                      href={buildGmailComposeUrl(m)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-[#C2410C] hover:underline"
                    >
                      <span>Open in Gmail</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                    <span className="text-emerald-800 font-semibold">
                      {m.status} ({m.provider === 'gmail-api' ? 'Gmail API' : 'simulated demo'})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 7. PRIVACY & AUDIT LOG */}
      {currentTab === 'hr-audit' && (
        <section className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-4 text-xs">
          <h2 className="type-section-title text-[#18181b]">Privacy Governance &amp; HR Audit Log</h2>
          <p className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-3 text-[#3f3f46]">
            {HR_PRIVACY_GOVERNANCE_NOTICE}
          </p>
          {selectedCandidate && (
            <div className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5">
              <span className="text-rose-950">
                Test data deletion/erasure workflow for selected synthetic candidate ({selectedCandidate.candidateId})
              </span>
              <button
                type="button"
                onClick={() => {
                  hr.processCandidateDeletionRequest(selectedCandidate.candidateId, 'HR Privacy Officer');
                  showToast(`Removed demo candidate ${selectedCandidate.candidateId} & local files`, 'info');
                }}
                className="rounded bg-white border border-rose-300 px-3 py-1 font-semibold text-rose-900 cursor-pointer"
              >
                Delete Synthetic Record
              </button>
            </div>
          )}
          <ul className="space-y-1.5">
            {hr.auditEvents.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#FAF7F2] border border-[#EBE5DC] px-3 py-2"
              >
                <span>
                  <strong className="font-mono text-[#18181b]">{ev.action}</strong> — {ev.detail}
                </span>
                <span className="font-mono text-[11px] text-[#52525b]">{ev.timestamp}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
