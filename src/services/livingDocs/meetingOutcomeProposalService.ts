// Extracts evidence-grounded Living Docs change proposals from Meeting Intelligence outcomes
// and manages human review edits, approvals, and rejections.

import { ProjectMeeting } from '../../types';
import {
  DocumentChangeProposal,
  DocumentPatchOperation,
  LivingDocument,
  TranscriptEvidenceRef,
} from '../../types/livingDocs';
import {
  DEMO_LIVING_DOCS_MEETING_ID,
  MTG_SIGN_024_PROPOSAL_BLUEPRINTS,
} from '../../data/livingDocsDemoData';
import { computeNormalizedTextHash, normalizeText } from './docxBinaryUtils';

function mapSegmentsToEvidence(
  meeting: ProjectMeeting,
  segmentIds: string[] = []
): TranscriptEvidenceRef[] {
  const segments = meeting.transcriptSegments || [];
  const refs: TranscriptEvidenceRef[] = [];

  for (const segId of segmentIds) {
    const seg = segments.find((s) => s.id === segId);
    if (seg) {
      refs.push({
        segmentId: seg.id,
        speaker: seg.speakerName,
        timestamp: seg.timestamp,
        quote: seg.content.length > 220 ? `${seg.content.slice(0, 217)}...` : seg.content,
      });
    }
  }
  return refs;
}

export function extractProposalsFromMeeting(
  meeting: ProjectMeeting,
  document: LivingDocument,
  projectId: string
): DocumentChangeProposal[] {
  const anchors = document.anchors || [];
  const headings = anchors.filter((a) => a.kind === 'heading');

  // Deterministic demo fixture path for MTG-SIGN-024
  if (meeting.id === DEMO_LIVING_DOCS_MEETING_ID || meeting.meetingCode === 'MTG-SIGN-024') {
    return MTG_SIGN_024_PROPOSAL_BLUEPRINTS.map((bp) => {
      const targetAnchor = headings.find(
        (h) => h.normalizedLabel === normalizeText(bp.targetHeading).toLowerCase()
      );
      const baselineText = bp.expectedCurrentText || targetAnchor?.sampleParagraphText;
      const expectedParagraphHash = baselineText
        ? computeNormalizedTextHash(baselineText)
        : targetAnchor?.sampleParagraphHash;

      return {
        id: bp.id,
        projectId,
        meetingId: meeting.id,
        meetingCode: meeting.meetingCode,
        documentId: document.id,
        documentFileName: document.fileName,
        kind: bp.kind,
        title: bp.title,
        rationale: bp.rationale,
        targetHeading: bp.targetHeading,
        targetAnchorId: targetAnchor?.id,
        operation: bp.operation,
        expectedDocumentRevision: document.currentRevision,
        expectedDocumentSha256: document.currentSha256,
        expectedCurrentText: baselineText,
        expectedParagraphHash,
        proposedText: bp.proposedText,
        selectedForSync: false, // Never default-select all proposals
        evidence: bp.evidence,
        evidenceState: bp.evidence.length > 0 ? 'supported' : 'no_evidence',
        status: 'needs_review',
        syncId: bp.syncId,
      };
    });
  }

  // Generic grounded extraction for any other meeting
  const proposals: DocumentChangeProposal[] = [];

  const defaultUpdatesHeading =
    headings.find((h) => h.normalizedLabel.includes('meeting updates'))?.label ||
    headings.find((h) => h.normalizedLabel.includes('architecture decision'))?.label ||
    headings[0]?.label ||
    'Devatless Meeting Updates';

  // Only confirmed decisions with explicit segment evidence can propose policy updates
  const confirmedDecisions = (meeting.decisions || []).filter(
    (d) => (!d.decisionStatus || d.decisionStatus === 'confirmed') && d.outcomeState !== 'Deferred' && d.outcomeState !== 'No Decision'
  );

  confirmedDecisions.forEach((dec, idx) => {
    const evidence = mapSegmentsToEvidence(meeting, dec.sourceSegmentIds);
    const hasConflict = Boolean(dec.decisionStatus === 'unresolved');
    const evidenceState =
      evidence.length === 0
        ? 'no_evidence'
        : hasConflict
        ? 'conflicting'
        : 'supported';

    // Choose target heading cleanly (do not auto-guess replace on arbitrary docs)
    const targetHeadingLabel =
      headings.find((h) => h.normalizedLabel.includes('architecture decision'))?.label ||
      defaultUpdatesHeading;
    const anchor = headings.find((h) => h.label === targetHeadingLabel);

    const operation: DocumentPatchOperation = 'append_after_heading';

    proposals.push({
      id: `PROP-${meeting.id}-DEC-${idx + 1}`,
      projectId,
      meetingId: meeting.id,
      meetingCode: meeting.meetingCode,
      documentId: document.id,
      documentFileName: document.fileName,
      kind: dec.type === 'technical' ? 'confirmed_decision' : 'requirement',
      title: dec.title || dec.text.slice(0, 72),
      rationale: dec.whySelected || 'Confirmed decision grounded in transcript discussion.',
      targetHeading: targetHeadingLabel,
      targetAnchorId: anchor?.id,
      operation,
      expectedDocumentRevision: document.currentRevision,
      expectedDocumentSha256: document.currentSha256,
      proposedText: `${dec.text}${dec.whySelected ? ` Rationale: ${dec.whySelected}` : ''}`,
      selectedForSync: false,
      evidence,
      evidenceState,
      status: evidenceState === 'no_evidence' ? 'draft' : 'needs_review',
      syncId: `sync-${meeting.meetingCode.toLowerCase()}-dec-${idx + 1}`,
    });
  });

  // Grounded summary meeting record proposal (includes open questions explicitly labeled as Open / Unresolved)
  const allSpeakersEvidence = (meeting.transcriptSegments || [])
    .filter((s) => s.isHighlighted)
    .slice(0, 3);
  const summaryEvidence: TranscriptEvidenceRef[] = allSpeakersEvidence.map((s) => ({
    segmentId: s.id,
    speaker: s.speakerName,
    timestamp: s.timestamp,
    quote: s.content.length > 220 ? `${s.content.slice(0, 217)}...` : s.content,
  }));

  const meetingRecordText = [
    `${meeting.meetingCode} — ${meeting.title} (${meeting.date}).`,
    meeting.summary,
    meeting.unresolvedQuestions.length > 0
      ? `Open / unresolved items (not yet settled policy): ${meeting.unresolvedQuestions.join(' | ')}`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  proposals.push({
    id: `PROP-${meeting.id}-RECORD`,
    projectId,
    meetingId: meeting.id,
    meetingCode: meeting.meetingCode,
    documentId: document.id,
    documentFileName: document.fileName,
    kind: 'meeting_record',
    title: 'Record meeting summary and open dependencies',
    rationale: 'Preserve dated meeting summary and explicit open questions under Meeting Updates.',
    targetHeading: defaultUpdatesHeading,
    targetAnchorId: headings.find((h) => h.label === defaultUpdatesHeading)?.id,
    operation: 'append_meeting_record',
    expectedDocumentRevision: document.currentRevision,
    expectedDocumentSha256: document.currentSha256,
    proposedText: meetingRecordText,
    selectedForSync: false,
    evidence: summaryEvidence,
    evidenceState: summaryEvidence.length > 0 ? 'supported' : 'no_evidence',
    status: summaryEvidence.length > 0 ? 'needs_review' : 'draft',
    syncId: `sync-${meeting.meetingCode.toLowerCase()}-record`,
  });

  return proposals;
}

export function canApproveProposal(proposal: DocumentChangeProposal): {
  allowed: boolean;
  reason?: string;
} {
  if (proposal.evidenceState === 'no_evidence' || proposal.evidence.length === 0) {
    return {
      allowed: false,
      reason: 'Missing transcript evidence. Unsupported changes cannot be approved for official DOCX sync.',
    };
  }
  if (proposal.status === 'stale') {
    return {
      allowed: false,
      reason: 'Baseline document changed since this proposal was generated. Refresh against the latest revision.',
    };
  }
  return { allowed: true };
}
