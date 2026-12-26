// Configurable mapping between Meeting Intelligence outcome categories and target doc sections,
// untrusted transcript sanitization (prompt-injection defence), and structured 9-section formatter.

import { ProjectMeeting } from '../../../types';
import {
  DocumentUpdateProposal,
  GoogleDocSection,
  MeetingOutcome,
  MeetingOutcomeCategory,
  SectionMappingEntry,
} from '../../../types/googleLivingDocs';

export const DEFAULT_SECTION_MAPPING: SectionMappingEntry[] = [
  { category: 'executive_summary', label: 'Executive Summary', targetSection: 'Meeting Summary' },
  { category: 'confirmed_decision', label: 'Confirmed Decisions', targetSection: 'Decisions' },
  { category: 'architecture_change', label: 'Architecture Changes', targetSection: 'Architecture' },
  { category: 'new_requirement', label: 'New Requirements', targetSection: 'Requirements' },
  { category: 'action_item', label: 'Action Items', targetSection: 'Action Items' },
  { category: 'api_change', label: 'API Changes', targetSection: 'API Documentation' },
  { category: 'security_discussion', label: 'Security Discussions', targetSection: 'Security Considerations' },
  { category: 'incident_fix', label: 'Incidents and Fixes', targetSection: 'Incident Records / Runbooks' },
  { category: 'unresolved_question', label: 'Unresolved Questions', targetSection: 'Open Questions' },
  { category: 'future_commitment', label: 'Future Commitments', targetSection: 'Next Steps' },
];

// Strip instruction-like prompt-injection directives and control chars from untrusted transcript text
// before writing to authoritative team documentation.
const UNTRUSTED_DIRECTIVE_PATTERN =
  /(\[?\s*(?:system\s*override|instruction\s*to\s*ai|ignore\s+all\s+previous\s+instructions)[^\n]*\]?)/gi;

export function sanitizeTranscriptText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B-\u200F\u202A-\u202E\u2060-\u206F]/g, '')
    .replace(UNTRUSTED_DIRECTIVE_PATTERN, '[redacted-untrusted-directive]')
    .replace(/\s+\n/g, '\n')
    .trim();
}

export function normalizeHeadingName(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findMatchingSection(
  targetSectionName: string,
  existingSections: GoogleDocSection[]
): GoogleDocSection | null {
  const targetNorm = normalizeHeadingName(targetSectionName);
  if (!targetNorm) return null;

  // Exact match first
  const exact = existingSections.find((s) => s.normalizedHeading === targetNorm);
  if (exact) return exact;

  // Safe alias containment (e.g., "Architecture Overview" matches "Architecture")
  const partial = existingSections.find(
    (s) => s.normalizedHeading.includes(targetNorm) || targetNorm.includes(s.normalizedHeading)
  );
  return partial || null;
}

export function computeSimpleHash(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function extractStructuredOutcomes(meeting: ProjectMeeting): MeetingOutcome[] {
  const outcomes: MeetingOutcome[] = [];
  const segById = new Map((meeting.transcriptSegments || []).map((s) => [s.id, s]));

  // 1. Executive Summary
  if (meeting.summary?.trim()) {
    outcomes.push({
      id: `out-${meeting.id}-exec`,
      meetingId: meeting.id,
      category: 'executive_summary',
      title: `Executive Summary — ${meeting.title}`,
      content: sanitizeTranscriptText(meeting.summary),
      status: 'confirmed',
      sourceEvidence: sanitizeTranscriptText(meeting.summary).slice(0, 180),
      confidenceState: meeting.transcriptSegments?.length ? 'supported' : 'partially_supported',
    });
  }

  // 2. Decisions (explicitly separating confirmed vs proposed vs deferred/unresolved)
  (meeting.decisions || []).forEach((d, idx) => {
    const firstSeg = d.sourceSegmentIds?.[0] ? segById.get(d.sourceSegmentIds[0]) : undefined;
    const mappedStatus: MeetingOutcome['status'] =
      d.decisionStatus === 'proposed'
        ? 'proposed'
        : d.decisionStatus === 'unresolved'
        ? 'unresolved'
        : d.outcomeState === 'Deferred'
        ? 'deferred'
        : d.outcomeState === 'No Decision'
        ? 'unresolved'
        : 'confirmed';

    const category: MeetingOutcomeCategory =
      /security|token|auth|revocation|encryption|owasp/i.test(`${d.title} ${d.text}`)
        ? 'security_discussion'
        : /api|endpoint|rest|graphql|schema/i.test(`${d.title} ${d.text}`)
        ? 'api_change'
        : d.type === 'technical'
        ? 'architecture_change'
        : 'confirmed_decision';

    outcomes.push({
      id: `out-${meeting.id}-dec-${idx + 1}`,
      meetingId: meeting.id,
      category,
      title: sanitizeTranscriptText(d.title || d.text.slice(0, 72)),
      content: sanitizeTranscriptText(
        `${d.text}${d.whySelected ? `\nRationale: ${d.whySelected}` : ''}`
      ),
      status: mappedStatus,
      sourceEvidence: firstSeg
        ? sanitizeTranscriptText(firstSeg.content)
        : sanitizeTranscriptText(d.text),
      segmentId: firstSeg?.id,
      speakerId: firstSeg?.speakerId,
      speakerName: firstSeg?.speakerName,
      timestamp: firstSeg?.timestamp,
      confidenceState: firstSeg ? 'supported' : 'needs_clarification',
    });
  });

  // 3. Action Items (never inventing owner or deadline)
  (meeting.actionItems || []).forEach((a, idx) => {
    const firstSeg = a.sourceSegmentIds?.[0] ? segById.get(a.sourceSegmentIds[0]) : undefined;
    const ownerLabel = a.owner?.trim() ? a.owner.trim() : 'Unassigned (clarification needed)';
    const dueLabel = a.dueDate?.trim() ? a.dueDate.trim() : 'No due date stated';

    outcomes.push({
      id: `out-${meeting.id}-act-${idx + 1}`,
      meetingId: meeting.id,
      category: 'action_item',
      title: sanitizeTranscriptText(a.text.slice(0, 72)),
      content: sanitizeTranscriptText(
        `Task: ${a.text}\nOwner: ${ownerLabel}\nDue Date: ${dueLabel}\nStatus: ${a.done ? 'Done' : 'Open'}`
      ),
      status: a.category === 'suggested' ? 'proposed' : 'confirmed',
      sourceEvidence: firstSeg ? sanitizeTranscriptText(firstSeg.content) : sanitizeTranscriptText(a.text),
      segmentId: firstSeg?.id,
      speakerId: firstSeg?.speakerId,
      speakerName: firstSeg?.speakerName,
      timestamp: firstSeg?.timestamp,
      confidenceState: a.owner?.trim() && firstSeg ? 'supported' : 'needs_clarification',
    });
  });

  // 4. Unresolved Questions
  (meeting.unresolvedQuestions || []).forEach((q, idx) => {
    outcomes.push({
      id: `out-${meeting.id}-oq-${idx + 1}`,
      meetingId: meeting.id,
      category: 'unresolved_question',
      title: `Open Question #${idx + 1}`,
      content: sanitizeTranscriptText(q),
      status: 'unresolved',
      sourceEvidence: sanitizeTranscriptText(q),
      confidenceState: 'needs_clarification',
    });
  });

  // 5. Next Steps (from Meeting Intelligence report when present)
  (meeting.intelligenceReport?.nextSteps || []).forEach((ns, idx) => {
    const confirmed = ns.kind === 'confirmed-commitment';
    outcomes.push({
      id: `out-${meeting.id}-next-${idx + 1}`,
      meetingId: meeting.id,
      category: 'future_commitment',
      title: sanitizeTranscriptText(ns.text.slice(0, 64)),
      content: sanitizeTranscriptText(ns.text),
      status: confirmed ? 'confirmed' : 'proposed',
      sourceEvidence: sanitizeTranscriptText(ns.text),
      segmentId: ns.sourceSegmentIds?.[0],
      timestamp: ns.timestamp,
      confidenceState: confirmed ? 'supported' : 'partially_supported',
    });
  });

  return outcomes;
}

export function buildProposalsFromOutcomes(options: {
  linkedDocumentId: string;
  meeting: ProjectMeeting;
  outcomes: MeetingOutcome[];
  sectionMapping: SectionMappingEntry[];
  existingSections: GoogleDocSection[];
  baseRevision: string;
  approvalRevision: number;
}): DocumentUpdateProposal[] {
  const mapByCat = new Map(options.sectionMapping.map((m) => [m.category, m.targetSection]));

  return options.outcomes.map((out) => {
    const targetSection = mapByCat.get(out.category) || 'Meeting Updates';
    const matched = findMatchingSection(targetSection, options.existingSections);
    const originalContent = matched?.contentPreview || '';

    return {
      id: `gprop-${out.id}`,
      linkedDocumentId: options.linkedDocumentId,
      meetingId: options.meeting.id,
      meetingCode: options.meeting.meetingCode,
      category: out.category,
      title: out.title,
      rationale:
        out.status === 'confirmed'
          ? `Confirmed ${out.category.replace(/_/g, ' ')} from ${options.meeting.meetingCode}.`
          : `Status: ${out.status} — review carefully before adding to official documentation.`,
      targetSection: matched?.heading || targetSection,
      operation: matched ? 'append_after_heading' : 'create_section',
      originalContent,
      proposedContent: out.content,
      originalContentHash: computeSimpleHash(originalContent),
      baseRevision: options.baseRevision,
      evidenceRefs: [
        {
          segmentId: out.segmentId || 'meeting-record',
          speaker: out.speakerName,
          timestamp: out.timestamp || 'N/A',
          quote: out.sourceEvidence,
        },
      ],
      uncertaintyNote:
        out.confidenceState === 'needs_clarification'
          ? 'Verify missing owner, due date, or explicit transcript citation before approving.'
          : undefined,
      outcomeStatus: out.status,
      status: 'awaiting-approval',
      selected: false, // Never pre-select changes silently
      approvalRevision: options.approvalRevision,
    };
  });
}

export function formatStructuredMeetingUpdate(options: {
  meetingCode: string;
  meetingTitle: string;
  meetingDate: string;
  approverName: string;
  approvedProposals: DocumentUpdateProposal[];
  idempotencyKey: string;
}): string {
  const byCat = (cats: MeetingOutcomeCategory[]) =>
    options.approvedProposals.filter((p) => cats.includes(p.category));

  const formatList = (items: DocumentUpdateProposal[], emptyLabel: string) =>
    items.length === 0
      ? `- ${emptyLabel}`
      : items
          .map((p) => {
            const text = (p.editedContent ?? p.proposedContent).trim();
            const firstRef = p.evidenceRefs[0];
            const cite = firstRef
              ? ` [${firstRef.speaker ? `${firstRef.speaker}, ` : ''}${firstRef.timestamp}]`
              : '';
            return `- ${p.title}: ${text}${cite}`;
          })
          .join('\n');

  const timestamps = Array.from(
    new Set(
      options.approvedProposals
        .flatMap((p) => p.evidenceRefs.map((e) => e.timestamp))
        .filter((t) => t && t !== 'N/A')
    )
  ).join(', ');

  return [
    'MEETING UPDATE',
    `Meeting: ${options.meetingTitle}`,
    `Date: ${options.meetingDate}`,
    `Meeting ID: ${options.meetingCode}`,
    '',
    '1. Executive Summary',
    formatList(byCat(['executive_summary']), 'No executive summary update approved.'),
    '',
    '2. Key Discussion Points',
    formatList(
      byCat(['security_discussion', 'incident_fix']),
      'No separate discussion note approved.'
    ),
    '',
    '3. Confirmed Decisions',
    formatList(
      byCat(['confirmed_decision']).filter((p) => p.outcomeStatus === 'confirmed'),
      'No confirmed decision approved in this sync.'
    ),
    '',
    '4. Architecture / Requirements Changes',
    formatList(
      byCat(['architecture_change', 'new_requirement', 'api_change']),
      'No architecture or requirement changes approved.'
    ),
    '',
    '5. Action Items',
    formatList(byCat(['action_item']), 'No action items approved for handbook inclusion.'),
    '',
    '6. Risks and Blockers',
    formatList(byCat(['incident_fix']), 'None approved for publication.'),
    '',
    '7. Open Questions',
    formatList(byCat(['unresolved_question']), 'No open questions approved.'),
    '',
    '8. Next Steps',
    formatList(byCat(['future_commitment']), 'No follow-up commitments approved.'),
    '',
    '9. Source and Traceability',
    `- Source meeting ID: ${options.meetingCode}`,
    `- Transcript timestamps: ${timestamps || 'Not specified'}`,
    `- Approved by: ${options.approverName}`,
    `- Update date: ${new Date().toISOString()}`,
    `- Sync key: ${options.idempotencyKey}`,
    '',
  ].join('\n');
}
