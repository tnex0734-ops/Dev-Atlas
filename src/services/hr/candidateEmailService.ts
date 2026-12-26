// HR Candidate Communications & Outbox service:
// Individual per-candidate messages (no BCC cross-candidate exposure),
// idempotency keys, explicit human batch confirmation, and rejection safeguard.
// Demo mode strictly uses a local simulated outbox; never sends real emails.

import {
  CandidateEmailMessage,
  HRAuditEvent,
  HRCandidateRecord,
} from '../../types/expansionTypes';
import { EXPANSION_FEATURE_FLAGS } from '../../config/featureFlags';
import { isValidEmailAddress } from './hrIngestionService';

export interface EmailTemplateDef {
  id: string;
  name: string;
  isRejection: boolean;
  subjectTemplate: string;
  bodyTemplate: string;
}

export const HR_EMAIL_TEMPLATES: EmailTemplateDef[] = [
  {
    id: 'tpl-missing-docs',
    name: 'Request Missing Application Documents',
    isRejection: false,
    subjectTemplate: 'Action needed: Complete your DevAtlas Frontend Engineer application ({{candidateId}})',
    bodyTemplate:
      'Hello {{name}},\n\nThank you for applying for the Frontend Engineer role. Our HR team noticed missing required items: {{missingDocs}}.\n\nPlease upload these via your individual expiring portal link when ready.\n\nBest regards,\nSignals Lab HR Team',
  },
  {
    id: 'tpl-interview-invite',
    name: 'Shortlist & Interview Invitation',
    isRejection: false,
    subjectTemplate: 'Shortlisted — Interview Invitation for Frontend Engineer ({{candidateId}})',
    bodyTemplate:
      'Hello {{name}},\n\nCongratulations — after human review of your Frontend Engineer application, you have been shortlisted for a structured engineering conversation.\n\nPlease reply with your preferred time slots.\n\nBest regards,\nSignals Lab HR Team',
  },
  {
    id: 'tpl-respectful-closure',
    name: 'Human-Approved Application Closure (Rejection)',
    isRejection: true,
    subjectTemplate: 'Update on your DevAtlas application ({{candidateId}})',
    bodyTemplate:
      'Hello {{name}},\n\nThank you for taking the time to apply for the Frontend Engineer position. After human review against our role rubric, we will not be moving forward with your candidacy at this stage.\n\nWe wish you the best in your search.\n\nSignals Lab HR Team',
  },
];

export interface EmailBatchPreview {
  batchId: string;
  template: EmailTemplateDef;
  messages: CandidateEmailMessage[];
  excludedCandidates: Array<{ candidateId: string; name: string; reason: string }>;
}

export function buildCandidateEmailBatchPreview(options: {
  candidates: HRCandidateRecord[];
  template: EmailTemplateDef;
  existingOutbox: CandidateEmailMessage[];
  customSubject?: string;
  customBody?: string;
}): EmailBatchPreview {
  const batchId = `BATCH-${Date.now().toString(36).toUpperCase()}`;
  const messages: CandidateEmailMessage[] = [];
  const excludedCandidates: EmailBatchPreview['excludedCandidates'] = [];
  const seenEmails = new Set<string>();

  options.candidates.forEach((cand) => {
    if (!cand.email || !isValidEmailAddress(cand.email)) {
      excludedCandidates.push({
        candidateId: cand.candidateId,
        name: cand.name,
        reason: 'Missing or invalid email address',
      });
      return;
    }

    const emailKey = cand.email.toLowerCase();
    if (seenEmails.has(emailKey)) {
      excludedCandidates.push({
        candidateId: cand.candidateId,
        name: cand.name,
        reason: 'Duplicate recipient suppressed within batch',
      });
      return;
    }
    seenEmails.add(emailKey);

    const idempotencyKey = `idem-${cand.candidateId}-${options.template.id}`;
    const alreadySent = options.existingOutbox.some(
      (m) => m.idempotencyKey === idempotencyKey && m.status === 'sent'
    );
    if (alreadySent) {
      excludedCandidates.push({
        candidateId: cand.candidateId,
        name: cand.name,
        reason: `Idempotency guard: already sent template "${options.template.id}"`,
      });
      return;
    }

    const renderVars = (tpl: string) =>
      tpl
        .replace(/\{\{name\}\}/g, cand.name)
        .replace(/\{\{candidateId\}\}/g, cand.candidateId)
        .replace(
          /\{\{missingDocs\}\}/g,
          cand.missingDocuments.length > 0 ? cand.missingDocuments.join(', ') : 'none'
        );

    messages.push({
      id: `EML-${cand.candidateId}-${Date.now().toString(36)}-${messages.length}`,
      batchId,
      candidateId: cand.candidateId,
      candidateName: cand.name,
      toEmail: cand.email,
      templateId: options.template.id,
      isRejectionTemplate: options.template.isRejection,
      subject: renderVars(options.customSubject || options.template.subjectTemplate),
      body: renderVars(options.customBody || options.template.bodyTemplate),
      idempotencyKey,
      status: 'draft',
      provider: 'simulated-demo-outbox',
      updatedAt: new Date().toISOString(),
    });
  });

  return {
    batchId,
    template: options.template,
    messages,
    excludedCandidates,
  };
}

export function executeApprovedEmailBatch(options: {
  preview: EmailBatchPreview;
  existingOutbox: CandidateEmailMessage[];
  actor: string;
  tenantId: string;
  humanConfirmed: boolean;
  rejectionConfirmed: boolean;
  providerChoice?: 'simulated-demo-outbox' | 'gmail-api' | 'microsoft-graph';
}): {
  sentMessages: CandidateEmailMessage[];
  skippedDuplicates: number;
  auditEvent?: HRAuditEvent;
  error?: string;
} {
  if (!options.humanConfirmed) {
    return {
      sentMessages: [],
      skippedDuplicates: 0,
      error: 'Explicit human confirmation is required before queuing or sending candidate messages.',
    };
  }

  if (options.preview.template.isRejection && !options.rejectionConfirmed) {
    return {
      sentMessages: [],
      skippedDuplicates: 0,
      error:
        'Rejection communications require explicit HR human confirmation checkbox verifying recipient set and rationale.',
    };
  }

  const chosenProvider = options.providerChoice || 'simulated-demo-outbox';
  if (chosenProvider === 'gmail-api' && !EXPANSION_FEATURE_FLAGS.emailSending.gmailConfigured) {
    return {
      sentMessages: [],
      skippedDuplicates: 0,
      error: 'Gmail API delegated OAuth is not configured on backend. Use Simulated Demo Outbox.',
    };
  }
  if (
    chosenProvider === 'microsoft-graph' &&
    !EXPANSION_FEATURE_FLAGS.emailSending.microsoftGraphConfigured
  ) {
    return {
      sentMessages: [],
      skippedDuplicates: 0,
      error: 'Microsoft Graph OAuth is not configured on backend. Use Simulated Demo Outbox.',
    };
  }

  const existingIdemKeys = new Set(
    options.existingOutbox.filter((m) => m.status === 'sent').map((m) => m.idempotencyKey)
  );

  const sentMessages: CandidateEmailMessage[] = [];
  let skippedDuplicates = 0;

  options.preview.messages.forEach((msg, idx) => {
    if (existingIdemKeys.has(msg.idempotencyKey)) {
      skippedDuplicates += 1;
      return;
    }
    existingIdemKeys.add(msg.idempotencyKey);
    sentMessages.push({
      ...msg,
      status: 'sent',
      provider: 'simulated-demo-outbox',
      providerMessageId: `sim-demo-msg-${msg.batchId}-${idx + 1}`,
      updatedAt: new Date().toISOString(),
    });
  });

  const auditEvent: HRAuditEvent = {
    id: `hr-aud-${Date.now()}`,
    tenantId: options.tenantId,
    actor: options.actor,
    actorRole: 'hr',
    category: 'email',
    action: options.preview.template.isRejection ? 'rejection_batch_simulated' : 'email_batch_simulated',
    targetId: options.preview.batchId,
    detail: `Simulated individual outbox delivery for ${sentMessages.length} candidate(s) (${skippedDuplicates} idempotent skip(s)). Zero external emails transmitted.`,
    timestamp: new Date().toISOString(),
  };

  return {
    sentMessages,
    skippedDuplicates,
    auditEvent,
  };
}

// Single-recipient manual mailto handoff so the presenter can open an individual
// pre-filled draft in their own email client without Devatless pretending OAuth sent it.
export function buildMailtoDraftUrl(message: CandidateEmailMessage): string {
  const params = new URLSearchParams({
    subject: message.subject,
    body: message.body,
  });
  return `mailto:${encodeURIComponent(message.toEmail)}?${params.toString().replace(/\+/g, '%20')}`;
}

// Opens Gmail Web Compose directly in a browser tab with recipient, subject, and body pre-filled
// so HR can send straight from their logged-in Gmail account even without server OAuth.
export function buildGmailComposeUrl(message: CandidateEmailMessage): string {
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: message.toEmail,
    su: message.subject,
    body: message.body,
  });
  return `https://mail.google.com/mail/?${params.toString().replace(/\+/g, '%20')}`;
}

export interface BackendEmailStatus {
  configured: boolean;
  requiresAuthKey?: boolean;
  autoRefreshEnabled?: boolean;
  provider: 'gmail-api' | 'unconfigured';
  senderHint: string | null;
  reason: string;
}

export async function fetchBackendEmailStatus(): Promise<BackendEmailStatus> {
  try {
    const resp = await fetch('/api/hr/email/status');
    const contentType = resp.headers?.get?.('content-type') || '';
    if (!resp.ok || !contentType.includes('application/json')) {
      return {
        configured: false,
        requiresAuthKey: false,
        provider: 'unconfigured',
        senderHint: null,
        reason: 'Backend Gmail API endpoint is unavailable on this static host. Use "Open in Gmail" to send directly from your browser.',
      };
    }
    return (await resp.json()) as BackendEmailStatus;
  } catch {
    return {
      configured: false,
      requiresAuthKey: false,
      provider: 'unconfigured',
      senderHint: null,
      reason: 'Server email API unreachable. Use "Open in Gmail" to send directly from your browser.',
    };
  }
}

export async function sendApprovedEmailBatchViaGmailApi(options: {
  preview: EmailBatchPreview;
  actor: string;
  tenantId: string;
  humanConfirmed: boolean;
  rejectionConfirmed: boolean;
  apiKey?: string;
}): Promise<{
  sentMessages: CandidateEmailMessage[];
  failed: Array<{ toEmail: string; error: string }>;
  skippedDuplicates: number;
  auditEvent?: HRAuditEvent;
  error?: string;
}> {
  if (!options.humanConfirmed) {
    return {
      sentMessages: [],
      failed: [],
      skippedDuplicates: 0,
      error: 'Explicit human confirmation is required before sending candidate emails.',
    };
  }
  if (options.preview.template.isRejection && !options.rejectionConfirmed) {
    return {
      sentMessages: [],
      failed: [],
      skippedDuplicates: 0,
      error: 'Non-shortlisted / rejection emails require explicit HR approval confirmation.',
    };
  }

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options.apiKey?.trim()) {
      headers.Authorization = `Bearer ${options.apiKey.trim()}`;
    }
    const resp = await fetch('/api/hr/email/send', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        humanConfirmed: options.humanConfirmed,
        rejectionConfirmed: options.rejectionConfirmed,
        isRejection: options.preview.template.isRejection,
        messages: options.preview.messages.map((m) => ({
          toEmail: m.toEmail,
          subject: m.subject,
          body: m.body,
          idempotencyKey: m.idempotencyKey,
        })),
      }),
    });
    const contentType = resp.headers?.get?.('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        sentMessages: [],
        failed: [],
        skippedDuplicates: 0,
        error:
          'Backend /api/hr/email/send is not active on this host (returned non-JSON). Deploy on Vercel with server env vars, or use "Open in Gmail".',
      };
    }
    const data = (await resp.json()) as {
      sent?: Array<{ idempotencyKey: string; toEmail: string; providerMessageId: string }>;
      failed?: Array<{ toEmail: string; error: string }>;
      skippedDuplicates?: number;
      error?: string;
    };

    if (!resp.ok && (!data.sent || data.sent.length === 0)) {
      return {
        sentMessages: [],
        failed: data.failed || [],
        skippedDuplicates: data.skippedDuplicates || 0,
        error: data.error || `Gmail API request failed (HTTP ${resp.status}).`,
      };
    }

    const sentByKey = new Map((data.sent || []).map((s) => [s.idempotencyKey, s]));
    const sentMessages: CandidateEmailMessage[] = [];
    for (const msg of options.preview.messages) {
      const hit = sentByKey.get(msg.idempotencyKey);
      if (!hit) continue;
      sentMessages.push({
        ...msg,
        status: 'sent',
        provider: 'gmail-api',
        providerMessageId: hit.providerMessageId,
        updatedAt: new Date().toISOString(),
      });
    }

    const auditEvent: HRAuditEvent = {
      id: `hr-aud-${Date.now()}`,
      tenantId: options.tenantId,
      actor: options.actor,
      actorRole: 'hr',
      category: 'email',
      action: options.preview.template.isRejection ? 'rejection_batch_gmail_sent' : 'email_batch_gmail_sent',
      targetId: options.preview.batchId,
      detail: `Sent ${sentMessages.length} email(s) via server-side Gmail REST API (${data.skippedDuplicates || 0} skipped, ${(data.failed || []).length} failed).`,
      timestamp: new Date().toISOString(),
    };

    return {
      sentMessages,
      failed: data.failed || [],
      skippedDuplicates: data.skippedDuplicates || 0,
      auditEvent,
    };
  } catch (err) {
    return {
      sentMessages: [],
      failed: [],
      skippedDuplicates: 0,
      error: err instanceof Error ? err.message : 'Unable to reach /api/hr/email/send.',
    };
  }
}
