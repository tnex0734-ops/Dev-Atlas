// HR Candidate Intake: CSV parser with explicit column mapping, email/missing validation,
// duplicate conflict handling (never silent overwrite), reversible import batch report,
// and Google Forms API (forms.responses.list) paginated adapter.

import {
  CandidateChecklistItem,
  HRCandidateRecord,
} from '../../types/expansionTypes';
import {
  DEMO_GOOGLE_FORM_RESPONSES,
  DEMO_SYNTHETIC_RESUMES,
  HR_DEMO_TENANT_ID,
} from '../../data/hrDemoFixtures';
import { parseCsvLine } from '../marketIntel/feedbackIngestionService';

export interface HRIntakeRowError {
  rowNumber: number;
  candidateId?: string;
  email?: string;
  reason: string;
  raw: string;
}

export interface HRImportPreviewResult {
  batchId: string;
  sourceLabel: string;
  columnMapping: Record<string, string>;
  parsedCandidates: HRCandidateRecord[];
  duplicates: Array<{ incoming: HRCandidateRecord; existingId: string; matchedOn: 'candidateId' | 'email' | 'responseId' }>;
  rejectedRows: HRIntakeRowError[];
  isDemoData: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmailAddress(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

export function previewHRCandidatesCsv(
  csvText: string,
  existing: HRCandidateRecord[],
  options?: { isDemoData?: boolean; tenantId?: string; columnOverrides?: Record<string, string> }
): HRImportPreviewResult {
  const tenantId = options?.tenantId || HR_DEMO_TENANT_ID;
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return {
      batchId: `HRB-${Date.now()}`,
      sourceLabel: 'CSV Upload',
      columnMapping: {},
      parsedCandidates: [],
      duplicates: [],
      rejectedRows: [{ rowNumber: 1, reason: 'CSV must have a header row and at least one candidate row.', raw: csvText.slice(0, 60) }],
      isDemoData: Boolean(options?.isDemoData),
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const ov = options?.columnOverrides || {};
  const col = {
    id: headers.indexOf((ov.candidate_id || 'candidate_id').toLowerCase()),
    name: headers.indexOf((ov.full_name || 'full_name').toLowerCase()),
    email: headers.indexOf((ov.email || 'email').toLowerCase()),
    jobId: headers.indexOf((ov.job_id || 'job_id').toLowerCase()),
    exp: headers.indexOf('experience_years'),
    skills: headers.indexOf('skills'),
    portfolio: headers.indexOf('portfolio'),
    idDoc: headers.indexOf('identity_document'),
    eduDoc: headers.indexOf('education_proof'),
    resume: headers.indexOf('resume_file'),
  };

  const columnMapping: Record<string, string> = {
    candidateId: col.id >= 0 ? headers[col.id] : '(auto)',
    name: col.name >= 0 ? headers[col.name] : '(missing)',
    email: col.email >= 0 ? headers[col.email] : '(missing)',
    jobId: col.jobId >= 0 ? headers[col.jobId] : 'JOB-FE-01',
    identity_document: col.idDoc >= 0 ? headers[col.idDoc] : '(checklist)',
    education_proof: col.eduDoc >= 0 ? headers[col.eduDoc] : '(checklist)',
  };

  const parsedCandidates: HRCandidateRecord[] = [];
  const duplicates: HRImportPreviewResult['duplicates'] = [];
  const rejectedRows: HRIntakeRowError[] = [];

  const seenIds = new Set(existing.map((c) => c.candidateId.toLowerCase()));
  const seenEmails = new Set(existing.map((c) => c.email.toLowerCase()));

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const rawId = (col.id >= 0 && cells[col.id]) || `CAND-IMP-${i}`;
    const name = col.name >= 0 ? cells[col.name] : '';
    const email = col.email >= 0 ? cells[col.email] : '';
    const jobId = (col.jobId >= 0 && cells[col.jobId]) || 'JOB-FE-01';

    if (!name.trim()) {
      rejectedRows.push({ rowNumber: i + 1, candidateId: rawId, email, reason: 'Missing candidate name', raw: lines[i] });
      continue;
    }
    if (!email.trim() || !isValidEmailAddress(email)) {
      rejectedRows.push({ rowNumber: i + 1, candidateId: rawId, email, reason: 'Invalid or missing email address', raw: lines[i] });
      continue;
    }

    const portfolio = col.portfolio >= 0 ? cells[col.portfolio] : '';
    const idDocVal = col.idDoc >= 0 ? cells[col.idDoc] : '';
    const eduDocVal = col.eduDoc >= 0 ? cells[col.eduDoc] : '';
    const resumeFile = col.resume >= 0 ? cells[col.resume] : '';

    const missingFields: string[] = [];
    const missingDocuments: string[] = [];
    if (!portfolio.trim()) missingFields.push('portfolio');
    if (!idDocVal.trim()) {
      missingFields.push('identity_document');
      missingDocuments.push('Identity document');
    }
    if (!eduDocVal.trim()) {
      missingFields.push('education_proof');
      missingDocuments.push('Education proof');
    }

    const checklist: CandidateChecklistItem[] = [
      { docType: 'identity_document', label: 'Identity document', required: true, status: idDocVal.trim() ? 'Complete' : 'Missing' },
      { docType: 'education_proof', label: 'Education proof', required: true, status: eduDocVal.trim() ? 'Complete' : 'Missing' },
    ];

    const demoResume = DEMO_SYNTHETIC_RESUMES[rawId]?.content;

    const record: HRCandidateRecord = {
      candidateId: rawId,
      tenantId,
      name: name.trim(),
      email: email.trim(),
      jobId,
      source: options?.isDemoData ? 'CSV demo upload' : 'CSV intake upload',
      submittedAt: new Date().toISOString(),
      stage: missingFields.length > 0 ? 'Missing information' : 'Application received',
      status: missingFields.length > 0 ? 'incomplete' : 'needs-review',
      missingFields,
      missingDocuments,
      checklist,
      answers: {
        experience_years: col.exp >= 0 ? cells[col.exp] || '' : '',
        skills: col.skills >= 0 ? cells[col.skills] || '' : '',
        portfolio,
      },
      resumeFile: resumeFile || undefined,
      resumeText: demoResume,
      hrNotes: [],
      demoOnly: Boolean(options?.isDemoData),
    };

    const dupById = seenIds.has(rawId.toLowerCase());
    const dupByEmail = seenEmails.has(email.toLowerCase());
    if (dupById || dupByEmail) {
      duplicates.push({
        incoming: record,
        existingId: rawId,
        matchedOn: dupById ? 'candidateId' : 'email',
      });
    } else {
      seenIds.add(rawId.toLowerCase());
      seenEmails.add(email.toLowerCase());
      parsedCandidates.push(record);
    }
  }

  return {
    batchId: `HRB-${Date.now().toString(36).toUpperCase()}`,
    sourceLabel: options?.isDemoData ? 'HR Synthetic Applicants CSV' : 'HR CSV Import',
    columnMapping,
    parsedCandidates,
    duplicates,
    rejectedRows,
    isDemoData: Boolean(options?.isDemoData),
  };
}

export function exportRejectedRowsCsv(errors: HRIntakeRowError[]): string {
  const header = 'row_number,candidate_id,email,reason,raw_row';
  const rows = errors.map(
    (e) =>
      `${e.rowNumber},"${e.candidateId || ''}","${e.email || ''}","${e.reason.replace(/"/g, '""')}","${e.raw.replace(/"/g, '""')}"`
  );
  return [header, ...rows].join('\n');
}

export interface GoogleFormsSyncConfig {
  formId: string;
  oauthAccessToken?: string;
}

export const REQUIRED_GOOGLE_FORMS_SCOPES = [
  'https://www.googleapis.com/auth/forms.responses.readonly',
  'https://www.googleapis.com/auth/forms.body.readonly',
];

export async function fetchGoogleFormsResponsesPaginated(
  config: GoogleFormsSyncConfig,
  existing: HRCandidateRecord[],
  fetcher: typeof fetch = globalThis.fetch
): Promise<{
  connected: boolean;
  pagesFetched: number;
  preview?: HRImportPreviewResult;
  error?: string;
}> {
  if (!config.oauthAccessToken?.trim()) {
    return {
      connected: false,
      pagesFetched: 0,
      error:
        'A pasted Google Forms URL alone does not grant access. Configure Google OAuth with scope https://www.googleapis.com/auth/forms.responses.readonly (or use CSV import / Demo Form Adapter).',
    };
  }

  const allRawResponses: Array<{
    responseId: string;
    submittedAt?: string;
    createTime?: string;
    answers?: Record<string, string>;
  }> = [];

  let pageToken: string | undefined;
  let pagesFetched = 0;

  do {
    const url = new URL(
      `https://forms.googleapis.com/v1/forms/${encodeURIComponent(config.formId)}/responses`
    );
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const resp = await fetcher(url.toString(), {
      headers: { Authorization: `Bearer ${config.oauthAccessToken}` },
    });
    if (!resp.ok) {
      return {
        connected: false,
        pagesFetched,
        error: `Google Forms API rejected request (HTTP ${resp.status}). Check OAuth scopes and form permissions.`,
      };
    }
    const json = (await resp.json()) as {
      responses?: typeof allRawResponses;
      nextPageToken?: string;
    };
    if (Array.isArray(json.responses)) {
      allRawResponses.push(...json.responses);
    }
    pageToken = json.nextPageToken;
    pagesFetched += 1;
  } while (pageToken && pagesFetched < 25);

  const preview = mapGoogleFormPayloadToPreview(allRawResponses, existing, false);
  return { connected: true, pagesFetched, preview };
}

export function previewGoogleFormsDemoBatch(existing: HRCandidateRecord[]): HRImportPreviewResult {
  return mapGoogleFormPayloadToPreview(DEMO_GOOGLE_FORM_RESPONSES.responses, existing, true);
}

function mapGoogleFormPayloadToPreview(
  responses: Array<{ responseId: string; submittedAt?: string; createTime?: string; answers?: Record<string, string> }>,
  existing: HRCandidateRecord[],
  isDemoData: boolean
): HRImportPreviewResult {
  const seenResponseIds = new Set(
    existing.map((c) => c.sourceResponseId?.toLowerCase()).filter(Boolean)
  );
  const seenEmails = new Set(existing.map((c) => c.email.toLowerCase()));

  const parsedCandidates: HRCandidateRecord[] = [];
  const duplicates: HRImportPreviewResult['duplicates'] = [];
  const rejectedRows: HRIntakeRowError[] = [];

  responses.forEach((r, idx) => {
    const ans = r.answers || {};
    const name = ans.full_name || '';
    const email = ans.email || '';
    if (!name.trim() || !isValidEmailAddress(email)) {
      rejectedRows.push({
        rowNumber: idx + 1,
        email,
        reason: 'Google Form response missing valid full_name or email',
        raw: JSON.stringify(ans),
      });
      return;
    }

    const candidateId = `CAND-GF-${r.responseId.replace(/[^A-Za-z0-9]/g, '').slice(-6) || idx + 1}`;
    const missingFields: string[] = [];
    const missingDocuments: string[] = [];
    if (!ans.portfolio) missingFields.push('portfolio');
    if (!ans.identity_document) {
      missingFields.push('identity_document');
      missingDocuments.push('Identity document');
    }
    if (!ans.education_proof) {
      missingFields.push('education_proof');
      missingDocuments.push('Education proof');
    }

    const mappedDemoKey = Object.keys(DEMO_SYNTHETIC_RESUMES).find(
      (k) => DEMO_SYNTHETIC_RESUMES[k].fileName === ans.resume_file
    );

    const rec: HRCandidateRecord = {
      candidateId,
      tenantId: HR_DEMO_TENANT_ID,
      name,
      email,
      jobId: 'JOB-FE-01',
      source: isDemoData ? `Google Forms demo (${r.responseId})` : `Google Forms API (${r.responseId})`,
      sourceResponseId: r.responseId,
      submittedAt: r.submittedAt || r.createTime || new Date().toISOString(),
      stage: missingFields.length > 0 ? 'Missing information' : 'Application received',
      status: missingFields.length > 0 ? 'incomplete' : 'needs-review',
      missingFields,
      missingDocuments,
      checklist: [
        { docType: 'identity_document', label: 'Identity document', required: true, status: ans.identity_document ? 'Complete' : 'Missing' },
        { docType: 'education_proof', label: 'Education proof', required: true, status: ans.education_proof ? 'Complete' : 'Missing' },
      ],
      answers: ans,
      resumeFile: ans.resume_file,
      resumeText: mappedDemoKey ? DEMO_SYNTHETIC_RESUMES[mappedDemoKey].content : undefined,
      hrNotes: [],
      demoOnly: isDemoData,
    };

    if (seenResponseIds.has(r.responseId.toLowerCase())) {
      duplicates.push({ incoming: rec, existingId: r.responseId, matchedOn: 'responseId' });
    } else if (seenEmails.has(email.toLowerCase())) {
      duplicates.push({ incoming: rec, existingId: email, matchedOn: 'email' });
    } else {
      seenResponseIds.add(r.responseId.toLowerCase());
      seenEmails.add(email.toLowerCase());
      parsedCandidates.push(rec);
    }
  });

  return {
    batchId: `HRGF-${Date.now().toString(36).toUpperCase()}`,
    sourceLabel: isDemoData ? 'Google Forms Demo Adapter' : 'Google Forms API Sync',
    columnMapping: {
      responseId: 'responseId',
      name: 'answers.full_name',
      email: 'answers.email',
      skills: 'answers.skills',
      documents: 'identity_document, education_proof',
    },
    parsedCandidates,
    duplicates,
    rejectedRows,
    isDemoData,
  };
}
