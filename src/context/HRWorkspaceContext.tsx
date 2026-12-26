// Dedicated, tenant-isolated React Context for the HR Workspace.
// Strictly never writes candidate PII or documents into ProjectContext, localStorage['devatlas_ws_*'],
// general contextRetriever, AI Studio project memory, or CommandPalette global search.

import React, { createContext, useContext, useState } from 'react';
import {
  CandidateEmailMessage,
  CandidateFitAssessment,
  CandidateLifecycleStage,
  CandidateUploadInvite,
  CandidateVaultDocument,
  HRAuditEvent,
  HRCandidateRecord,
  HRJobRequisition,
  InjectionDisposition,
  ResumeSecurityFinding,
} from '../types/expansionTypes';
import {
  DEMO_FRONTEND_JOB_SCORECARD,
  DEMO_INITIAL_CANDIDATES,
  HR_DEMO_TENANT_ID,
} from '../data/hrDemoFixtures';
import { evaluateCandidateFit } from '../services/hr/atsEvidenceService';
import { inspectResumeForPromptInjection } from '../services/hr/resumeInjectionDetector';
import { createCandidateUploadInvite } from '../services/hr/candidateVaultService';

interface HRWorkspaceContextType {
  tenantId: string;
  jobs: HRJobRequisition[];
  candidates: HRCandidateRecord[];
  assessments: Record<string, CandidateFitAssessment>;
  securityFindings: Record<string, ResumeSecurityFinding>;
  vaultDocs: CandidateVaultDocument[];
  uploadInvites: CandidateUploadInvite[];
  emailOutbox: CandidateEmailMessage[];
  auditEvents: HRAuditEvent[];
  addJobCriterion: (jobId: string, criterion: HRJobRequisition['criteria'][0]) => void;
  importCandidatesBatch: (incoming: HRCandidateRecord[], mode: 'skip' | 'merge', batchSource: string) => {
    added: number;
    merged: number;
  };
  updateCandidateStage: (candidateId: string, stage: CandidateLifecycleStage) => void;
  updateCandidateShortlistDecision: (
    candidateId: string,
    decision: 'pending' | 'shortlisted' | 'not-shortlisted'
  ) => void;
  addCandidateNote: (candidateId: string, author: string, text: string) => void;
  runCandidateFitAssessment: (candidateId: string) => CandidateFitAssessment | null;
  runAllCandidateChecks: () => Promise<{ assessed: number; flagged: number }>;
  overrideCriterionState: (
    candidateId: string,
    criterionId: string,
    state: CandidateFitAssessment['results'][0]['state'],
    note: string
  ) => void;
  runResumeSecurityCheck: (
    candidateId: string,
    overridePayload?: { fileName: string; textContent?: string; binaryBytes?: Uint8Array }
  ) => Promise<ResumeSecurityFinding | null>;
  updateSecurityDisposition: (
    candidateId: string,
    disposition: InjectionDisposition,
    reviewer: string,
    note?: string
  ) => void;
  issueUploadInvite: (candidateId: string, docType: string, actor: string) => CandidateUploadInvite;
  recordVaultDocument: (doc: CandidateVaultDocument, auditEvent: HRAuditEvent, inviteToken?: string) => void;
  deleteVaultDocument: (docId: string, actor: string) => void;
  appendOutboxMessages: (messages: CandidateEmailMessage[], auditEvent: HRAuditEvent) => void;
  processCandidateDeletionRequest: (candidateId: string, actor: string) => void;
  appendAuditEvent: (event: HRAuditEvent) => void;
}

const HRWorkspaceContext = createContext<HRWorkspaceContextType | undefined>(undefined);

export const HRWorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [jobs, setJobs] = useState<HRJobRequisition[]>([DEMO_FRONTEND_JOB_SCORECARD]);
  const [candidates, setCandidates] = useState<HRCandidateRecord[]>(DEMO_INITIAL_CANDIDATES);
  const [assessments, setAssessments] = useState<Record<string, CandidateFitAssessment>>({});
  const [securityFindings, setSecurityFindings] = useState<Record<string, ResumeSecurityFinding>>({});
  const [vaultDocs, setVaultDocs] = useState<CandidateVaultDocument[]>([]);
  const [uploadInvites, setUploadInvites] = useState<CandidateUploadInvite[]>([]);
  const [emailOutbox, setEmailOutbox] = useState<CandidateEmailMessage[]>([]);
  const [auditEvents, setAuditEvents] = useState<HRAuditEvent[]>([
    {
      id: 'hr-aud-init-01',
      tenantId: HR_DEMO_TENANT_ID,
      actor: 'System Demo Seed',
      actorRole: 'system',
      category: 'privacy',
      action: 'hr_demo_sandbox_initialized',
      detail: 'Initialized isolated HR demo tenant with synthetic candidates only (non-HR roles excluded).',
      timestamp: '2026-12-26T06:30:00Z',
    },
  ]);

  const appendAuditEvent = (ev: HRAuditEvent) => {
    setAuditEvents((prev) => [ev, ...prev]);
  };

  const addJobCriterion = (jobId: string, criterion: HRJobRequisition['criteria'][0]) => {
    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              criteriaVersion: `${parseFloat(j.criteriaVersion) + 0.1}`,
              criteria: [...j.criteria, criterion],
            }
          : j
      )
    );
  };

  const importCandidatesBatch = (
    incoming: HRCandidateRecord[],
    mode: 'skip' | 'merge',
    batchSource: string
  ) => {
    let added = 0;
    let merged = 0;
    setCandidates((prev) => {
      const next = [...prev];
      incoming.forEach((cand) => {
        const idx = next.findIndex(
          (e) =>
            e.candidateId.toLowerCase() === cand.candidateId.toLowerCase() ||
            e.email.toLowerCase() === cand.email.toLowerCase()
        );
        if (idx >= 0) {
          if (mode === 'merge') {
            next[idx] = {
              ...next[idx],
              answers: { ...next[idx].answers, ...cand.answers },
              resumeFile: cand.resumeFile || next[idx].resumeFile,
              resumeText: cand.resumeText || next[idx].resumeText,
            };
            merged += 1;
          }
        } else {
          next.unshift(cand);
          added += 1;
        }
      });
      return next;
    });
    appendAuditEvent({
      id: `hr-aud-${Date.now()}`,
      tenantId: HR_DEMO_TENANT_ID,
      actor: 'HR Reviewer',
      actorRole: 'hr',
      category: 'intake',
      action: 'candidate_batch_imported',
      detail: `${batchSource}: imported ${added} candidate(s), merged ${merged} (mode: ${mode}).`,
      timestamp: new Date().toISOString(),
    });
    return { added, merged };
  };

  const updateCandidateStage = (candidateId: string, stage: CandidateLifecycleStage) => {
    setCandidates((prev) =>
      prev.map((c) => (c.candidateId === candidateId ? { ...c, stage } : c))
    );
    appendAuditEvent({
      id: `hr-aud-${Date.now()}`,
      tenantId: HR_DEMO_TENANT_ID,
      actor: 'HR Reviewer',
      actorRole: 'hr',
      category: 'intake',
      action: 'candidate_stage_updated',
      targetId: candidateId,
      detail: `Updated lifecycle stage for ${candidateId} to "${stage}".`,
      timestamp: new Date().toISOString(),
    });
  };

  const updateCandidateShortlistDecision = (
    candidateId: string,
    decision: 'pending' | 'shortlisted' | 'not-shortlisted'
  ) => {
    const mappedStage: CandidateLifecycleStage =
      decision === 'shortlisted'
        ? 'Interview'
        : decision === 'not-shortlisted'
        ? 'Joined / Closed'
        : 'In review';
    setCandidates((prev) =>
      prev.map((c) =>
        c.candidateId === candidateId
          ? { ...c, shortlistDecision: decision, stage: mappedStage }
          : c
      )
    );
    appendAuditEvent({
      id: `hr-aud-${Date.now()}`,
      tenantId: HR_DEMO_TENANT_ID,
      actor: 'HR Reviewer',
      actorRole: 'hr',
      category: 'ats-fit',
      action: 'human_shortlist_decision_updated',
      targetId: candidateId,
      detail: `Human reviewer marked ${candidateId} as "${decision}" (stage: "${mappedStage}").`,
      timestamp: new Date().toISOString(),
    });
  };

  const addCandidateNote = (candidateId: string, author: string, text: string) => {
    setCandidates((prev) =>
      prev.map((c) =>
        c.candidateId === candidateId
          ? {
              ...c,
              hrNotes: [
                ...c.hrNotes,
                { id: `note-${Date.now()}`, author, timestamp: new Date().toISOString(), text },
              ],
            }
          : c
      )
    );
  };

  const runCandidateFitAssessment = (candidateId: string) => {
    const cand = candidates.find((c) => c.candidateId === candidateId);
    if (!cand) return null;
    const job = jobs.find((j) => j.id === cand.jobId) || jobs[0];
    const result = evaluateCandidateFit(cand, job);
    setAssessments((prev) => ({ ...prev, [candidateId]: result }));
    appendAuditEvent({
      id: `hr-aud-${Date.now()}`,
      tenantId: HR_DEMO_TENANT_ID,
      actor: 'HR Reviewer',
      actorRole: 'hr',
      category: 'ats-fit',
      action: 'ats_evidence_assessed',
      targetId: candidateId,
      detail: `Evaluated ${candidateId} against ${job.id} rubric v${job.criteriaVersion} -> "${result.summaryBucket}".`,
      timestamp: new Date().toISOString(),
    });
    return result;
  };

  const runAllCandidateChecks = async () => {
    const job = jobs[0];
    const nextAssessments: Record<string, CandidateFitAssessment> = {};
    const nextFindings: Record<string, ResumeSecurityFinding> = {};
    let flagged = 0;

    for (const cand of candidates) {
      nextAssessments[cand.candidateId] = evaluateCandidateFit(cand, job);
      const finding = await inspectResumeForPromptInjection({
        candidateId: cand.candidateId,
        fileName: cand.resumeFile || 'resume.txt',
        textContent: cand.resumeText,
      });
      nextFindings[cand.candidateId] = finding;
      if (finding.riskLevel !== 'none') flagged += 1;
    }

    setAssessments((prev) => ({ ...prev, ...nextAssessments }));
    setSecurityFindings((prev) => ({ ...prev, ...nextFindings }));
    appendAuditEvent({
      id: `hr-aud-${Date.now()}`,
      tenantId: HR_DEMO_TENANT_ID,
      actor: 'HR Reviewer',
      actorRole: 'hr',
      category: 'security-scan',
      action: 'batch_fit_and_injection_scan',
      detail: `Evaluated ${candidates.length} candidate(s) for job-related evidence and prompt-injection signals (${flagged} security flag(s); zero auto-rejections).`,
      timestamp: new Date().toISOString(),
    });
    return { assessed: candidates.length, flagged };
  };

  const overrideCriterionState = (
    candidateId: string,
    criterionId: string,
    state: CandidateFitAssessment['results'][0]['state'],
    note: string
  ) => {
    setAssessments((prev) => {
      const existing = prev[candidateId];
      if (!existing) return prev;
      return {
        ...prev,
        [candidateId]: {
          ...existing,
          results: existing.results.map((r) =>
            r.criterionId === criterionId
              ? { ...r, humanOverrideState: state, humanOverrideNote: note }
              : r
          ),
        },
      };
    });
  };

  const runResumeSecurityCheck = async (
    candidateId: string,
    overridePayload?: { fileName: string; textContent?: string; binaryBytes?: Uint8Array }
  ) => {
    const cand = candidates.find((c) => c.candidateId === candidateId);
    if (!cand && !overridePayload) return null;
    const finding = await inspectResumeForPromptInjection({
      candidateId,
      fileName: overridePayload?.fileName || cand?.resumeFile || 'resume.txt',
      textContent: overridePayload?.textContent ?? cand?.resumeText,
      binaryBytes: overridePayload?.binaryBytes,
    });
    setSecurityFindings((prev) => ({ ...prev, [candidateId]: finding }));
    appendAuditEvent({
      id: `hr-aud-${Date.now()}`,
      tenantId: HR_DEMO_TENANT_ID,
      actor: 'Resume Security Pipeline',
      actorRole: 'hr',
      category: 'security-scan',
      action: 'resume_injection_inspected',
      targetId: candidateId,
      detail: `Scanned ${finding.fileName} -> risk "${finding.riskLevel}", disposition "${finding.disposition}".`,
      timestamp: new Date().toISOString(),
    });
    return finding;
  };

  const updateSecurityDisposition = (
    candidateId: string,
    disposition: InjectionDisposition,
    reviewer: string,
    note?: string
  ) => {
    setSecurityFindings((prev) => {
      const existing = prev[candidateId];
      if (!existing) return prev;
      return {
        ...prev,
        [candidateId]: {
          ...existing,
          disposition,
          reviewedBy: reviewer,
          reviewedAt: new Date().toISOString(),
          reviewerNote: note,
        },
      };
    });
    appendAuditEvent({
      id: `hr-aud-${Date.now()}`,
      tenantId: HR_DEMO_TENANT_ID,
      actor: reviewer,
      actorRole: 'hr',
      category: 'security-scan',
      action: 'security_disposition_updated',
      targetId: candidateId,
      detail: `Marked prompt-injection finding for ${candidateId} as "${disposition}".`,
      timestamp: new Date().toISOString(),
    });
  };

  const issueUploadInvite = (candidateId: string, docType: string, actor: string) => {
    const invite = createCandidateUploadInvite({
      candidateId,
      tenantId: HR_DEMO_TENANT_ID,
      docType,
      createdBy: actor,
    });
    setUploadInvites((prev) => [invite, ...prev]);
    appendAuditEvent({
      id: `hr-aud-${Date.now()}`,
      tenantId: HR_DEMO_TENANT_ID,
      actor,
      actorRole: 'hr',
      category: 'vault',
      action: 'vault_invite_created',
      targetId: candidateId,
      detail: `Generated expiring upload invite (${docType}) for ${candidateId}.`,
      timestamp: new Date().toISOString(),
    });
    return invite;
  };

  const recordVaultDocument = (
    doc: CandidateVaultDocument,
    auditEvent: HRAuditEvent,
    inviteToken?: string
  ) => {
    setVaultDocs((prev) => [doc, ...prev]);
    if (inviteToken) {
      setUploadInvites((prev) =>
        prev.map((inv) => (inv.token === inviteToken ? { ...inv, used: true } : inv))
      );
    }
    setCandidates((prev) =>
      prev.map((c) => {
        if (c.candidateId !== doc.candidateId) return c;
        const nextChecklist = c.checklist.map((item) =>
          item.docType === doc.docType ? { ...item, status: 'Complete' as const } : item
        );
        const remainingMissing = nextChecklist
          .filter((item) => item.required && item.status !== 'Complete')
          .map((item) => item.label);
        return {
          ...c,
          checklist: nextChecklist,
          missingDocuments: remainingMissing,
        };
      })
    );
    appendAuditEvent(auditEvent);
  };

  const deleteVaultDocument = (docId: string, actor: string) => {
    const target = vaultDocs.find((d) => d.id === docId);
    setVaultDocs((prev) => prev.filter((d) => d.id !== docId));
    if (target) {
      appendAuditEvent({
        id: `hr-aud-${Date.now()}`,
        tenantId: HR_DEMO_TENANT_ID,
        actor,
        actorRole: 'hr',
        category: 'vault',
        action: 'vault_document_deleted',
        targetId: target.candidateId,
        detail: `Deleted vault artifact ${target.fileName} (v${target.version}).`,
        timestamp: new Date().toISOString(),
      });
    }
  };

  const appendOutboxMessages = (messages: CandidateEmailMessage[], auditEvent: HRAuditEvent) => {
    setEmailOutbox((prev) => [...messages, ...prev]);
    appendAuditEvent(auditEvent);
  };

  const processCandidateDeletionRequest = (candidateId: string, actor: string) => {
    setCandidates((prev) => prev.filter((c) => c.candidateId !== candidateId));
    setVaultDocs((prev) => prev.filter((d) => d.candidateId !== candidateId));
    appendAuditEvent({
      id: `hr-aud-${Date.now()}`,
      tenantId: HR_DEMO_TENANT_ID,
      actor,
      actorRole: 'hr',
      category: 'privacy',
      action: 'candidate_erasure_processed',
      targetId: candidateId,
      detail: `Removed demo candidate record ${candidateId} and local vault files under privacy deletion workflow.`,
      timestamp: new Date().toISOString(),
    });
  };

  return (
    <HRWorkspaceContext.Provider
      value={{
        tenantId: HR_DEMO_TENANT_ID,
        jobs,
        candidates,
        assessments,
        securityFindings,
        vaultDocs,
        uploadInvites,
        emailOutbox,
        auditEvents,
        addJobCriterion,
        importCandidatesBatch,
        updateCandidateStage,
        updateCandidateShortlistDecision,
        addCandidateNote,
        runCandidateFitAssessment,
        runAllCandidateChecks,
        overrideCriterionState,
        runResumeSecurityCheck,
        updateSecurityDisposition,
        issueUploadInvite,
        recordVaultDocument,
        deleteVaultDocument,
        appendOutboxMessages,
        processCandidateDeletionRequest,
        appendAuditEvent,
      }}
    >
      {children}
    </HRWorkspaceContext.Provider>
  );
};

export function useHRWorkspace() {
  const ctx = useContext(HRWorkspaceContext);
  if (!ctx) {
    throw new Error('useHRWorkspace must be used within HRWorkspaceProvider');
  }
  return ctx;
}
