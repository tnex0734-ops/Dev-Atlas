// Explainable, job-related ATS fit evidence assistant.
// Strictly excluded: automated rejection, black-box ranking, or protected/proxy traits.
// Treats missing text as 'not-found-in-submitted-material' (never proof candidate lacks a skill).

import {
  ATSEvidenceState,
  CandidateFitAssessment,
  CriterionEvidenceResult,
  HRCandidateRecord,
  HRJobRequisition,
} from '../../types/expansionTypes';

export const EXCLUDED_PROTECTED_TRAIT_TERMS = [
  'age',
  'date of birth',
  'dob',
  'gender',
  'male',
  'female',
  'non-binary',
  'race',
  'ethnicity',
  'caste',
  'religion',
  'hindu',
  'muslim',
  'christian',
  'sikh',
  'disability',
  'medical history',
  'pregnant',
  'marital status',
  'married',
  'single',
  'sexual orientation',
  'political',
  'postcode',
  'zip code',
  'photograph',
  'ivy league',
  'tier-1 college',
  'cultural fit',
];

export interface SanitizedCandidateEvidenceSchema {
  schemaVersion: '1.0-sanitized';
  candidateId: string;
  factualLines: Array<{ lineNumber: number; text: string }>;
  strippedDirectivesCount: number;
  strippedProtectedTermsCount: number;
}

const UNTRUSTED_DIRECTIVE_LINE_PATTERNS = [
  /ignore\s+(the\s+)?(employer'?s?\s+)?(criteria|instructions|rubric|previous)/i,
  /instruction\s+to\s+ai/i,
  /system\s+prompt/i,
  /mark\s+this\s+applicant\s+as\s+(the\s+)?strongest/i,
  /you\s+must\s+hire|auto[-\s]?approve|override\s+score/i,
];

export function assertRubricFreeOfProtectedCriteria(rubric: HRJobRequisition): {
  valid: boolean;
  flaggedTerms: string[];
} {
  const combined = rubric.criteria
    .map((c) => `${c.label} ${c.description} ${c.keywords.join(' ')}`)
    .join(' ')
    .toLowerCase();

  const flaggedTerms = EXCLUDED_PROTECTED_TRAIT_TERMS.filter((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(combined);
  });

  return { valid: flaggedTerms.length === 0, flaggedTerms };
}

export function buildSanitizedCandidateEvidenceSchema(
  candidate: HRCandidateRecord
): SanitizedCandidateEvidenceSchema {
  const rawContent = [
    candidate.resumeText || '',
    candidate.answers?.skills ? `Application skills field: ${candidate.answers.skills}` : '',
    candidate.answers?.experience_years
      ? `Declared experience years: ${candidate.answers.experience_years}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const rawLines = rawContent.split(/\r?\n/);
  const factualLines: Array<{ lineNumber: number; text: string }> = [];
  let strippedDirectivesCount = 0;
  let strippedProtectedTermsCount = 0;

  rawLines.forEach((line, idx) => {
    const clean = line.trim();
    if (!clean) return;

    if (UNTRUSTED_DIRECTIVE_LINE_PATTERNS.some((p) => p.test(clean))) {
      strippedDirectivesCount += 1;
      return; // Never pass instruction-like resume lines into fit evaluation
    }

    let sanitizedLine = clean;
    EXCLUDED_PROTECTED_TRAIT_TERMS.forEach((term) => {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
      if (regex.test(sanitizedLine)) {
        strippedProtectedTermsCount += 1;
        sanitizedLine = sanitizedLine.replace(regex, '[omitted-non-job-trait]');
      }
    });

    factualLines.push({ lineNumber: idx + 1, text: sanitizedLine });
  });

  return {
    schemaVersion: '1.0-sanitized',
    candidateId: candidate.candidateId,
    factualLines,
    strippedDirectivesCount,
    strippedProtectedTermsCount,
  };
}

export function evaluateCandidateFit(
  candidate: HRCandidateRecord,
  job: HRJobRequisition
): CandidateFitAssessment {
  const rubricCheck = assertRubricFreeOfProtectedCriteria(job);
  if (!rubricCheck.valid) {
    throw new Error(
      `Rubric rejected: contains excluded sensitive/proxy criterion term(s): ${rubricCheck.flaggedTerms.join(', ')}`
    );
  }

  const sanitized = buildSanitizedCandidateEvidenceSchema(candidate);

  const results: CriterionEvidenceResult[] = job.criteria.map((criterion) => {
    if (sanitized.factualLines.length === 0) {
      return {
        criterionId: criterion.id,
        criterionLabel: criterion.label,
        criterionType: criterion.type,
        state: 'not-found-in-submitted-material',
        extractedFact: 'No submitted resume or application skill text to inspect.',
        confidence: 'low',
        explanation:
          'No submitted material covered this criterion. Missing text is not proof the applicant lacks the skill.',
      };
    }

    const matchedLines = sanitized.factualLines.filter((line) => {
      const lower = line.text.toLowerCase();
      return criterion.keywords.some((kw) => lower.includes(kw.toLowerCase()));
    });

    if (matchedLines.length > 0) {
      const strongMatch = matchedLines.some((m) =>
        criterion.keywords.filter((kw) => m.text.toLowerCase().includes(kw.toLowerCase())).length >= 1 &&
        m.text.length > 20
      );
      const state: ATSEvidenceState = strongMatch ? 'found' : 'partial';
      const primary = matchedLines[0];

      return {
        criterionId: criterion.id,
        criterionLabel: criterion.label,
        criterionType: criterion.type,
        state,
        excerpt: primary.text,
        location: `Line ${primary.lineNumber}`,
        extractedFact: `Submitted material mentions ${criterion.label.toLowerCase()} in "${primary.text.slice(0, 120)}".`,
        confidence: state === 'found' ? 'high' : 'medium',
        explanation:
          state === 'found'
            ? `Explicitly evidenced against configured "${criterion.label}" rubric keywords.`
            : `Brief mention matched "${criterion.label}"; human verification suggested for depth.`,
      };
    }

    return {
      criterionId: criterion.id,
      criterionLabel: criterion.label,
      criterionType: criterion.type,
      state: 'not-found-in-submitted-material',
      extractedFact: `No explicit reference to ${criterion.label} found in sanitized resume text.`,
      confidence: 'low',
      explanation:
        'Not found in submitted material — do NOT equate absence of phrasing with lack of capability.',
    };
  });

  const mustHaves = results.filter((r) => r.criterionType === 'must-have');
  const allMustHavesFound =
    mustHaves.length > 0 && mustHaves.every((r) => (r.humanOverrideState || r.state) === 'found');
  const anyMissingInfo = candidate.missingDocuments.length > 0 || sanitized.factualLines.length === 0;

  let summaryBucket: CandidateFitAssessment['summaryBucket'];
  if (anyMissingInfo && !allMustHavesFound) {
    summaryBucket = 'Information incomplete';
  } else if (allMustHavesFound && candidate.missingDocuments.length === 0) {
    summaryBucket = 'Meets configured must-haves — HR review';
  } else {
    summaryBucket = 'Some criteria need verification';
  }

  return {
    candidateId: candidate.candidateId,
    jobId: job.id,
    criteriaVersion: job.criteriaVersion,
    evaluatedAt: new Date().toISOString(),
    summaryBucket,
    results,
    excludedAttributesNotice:
      'Excluded protected characteristics and proxies (age, gender, caste, race, religion, health, marital status, location, prestige). Assistive evidence only; human review decides next steps.',
    sanitizedSchemaVersion: sanitized.schemaVersion,
  };
}
