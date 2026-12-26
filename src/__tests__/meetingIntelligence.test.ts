import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  analyzeMeetingTranscript,
  analyzeMeetingWithAI,
  normalizeTimestamp,
  parseTranscriptToSegments,
  validateMeetingIntelligenceReport,
} from '../services/meetingIntelligenceService';
import {
  formatReportAsMarkdown,
  formatReportAsPlainText,
  formatSectionAsText,
} from '../services/meetingExportService';
import { buildDemoOnboardingMeeting } from '../data/demoMeetingData';

describe('Meeting Intelligence — Timestamp & Transcript Normalization', () => {
  it('parses valid timestamps and rejects malformed ones as Unstamped', () => {
    expect(normalizeTimestamp('10:02')).toEqual({ label: '10:02', seconds: 602, isValid: true });
    expect(normalizeTimestamp('[00:02:15]')).toEqual({ label: '02:15', seconds: 135, isValid: true });
    expect(normalizeTimestamp('09:30 AM')).toEqual({ label: '09:30', seconds: 34200, isValid: true });
    expect(normalizeTimestamp('99:99')).toEqual({ label: 'Unstamped', seconds: null, isValid: false });
    expect(normalizeTimestamp('')).toEqual({ label: 'Unstamped', seconds: null, isValid: true });
  });

  it('parses multi-line em-dash transcript with speaker names, roles, and quoted speech', () => {
    const raw = `10:02 — Sarah (Product Manager)
"We need to prioritise the onboarding experience because new users are struggling to complete the initial setup."

10:04 — Rahul (Engineering)
"We can simplify the process by reducing the number of required steps."`;

    const { segments, warnings } = parseTranscriptToSegments(raw);
    expect(segments).toHaveLength(2);
    expect(segments[0]).toMatchObject({
      timestamp: '10:02',
      speakerName: 'Sarah',
      speakerRole: 'Product Manager',
      speakerConfidence: 'explicit',
    });
    expect(segments[0].content).toContain('prioritise the onboarding experience');
    expect(segments[1].speakerName).toBe('Rahul');
    expect(segments[1].speakerRole).toBe('Engineering');
    expect(warnings).toHaveLength(0);
  });

  it('parses WebVTT subtitles with voice tags', () => {
    const vtt = `WEBVTT

00:00:10.000 --> 00:00:16.000
<v Ananya (Design)>I suggest introducing a guided setup with contextual instructions.

00:00:17.000 --> 00:00:22.000
<v Kiran (QA)>We should also validate the experience across different screen sizes.`;

    const { segments } = parseTranscriptToSegments(vtt, [], 'sync.vtt');
    expect(segments).toHaveLength(2);
    expect(segments[0].speakerName).toBe('Ananya');
    expect(segments[0].speakerRole).toBe('Design');
    expect(segments[0].timestamp).toBe('00:10');
    expect(segments[1].speakerName).toBe('Kiran');
  });

  it('parses JSON transcript arrays cleanly', () => {
    const json = JSON.stringify([
      { speaker: 'Maya', role: 'Designer', timestamp: '01:05', text: 'Let us tighten card padding.' },
      { speaker: 'Speaker 1', text: 'Agreed to tighten card padding.' },
    ]);
    const { segments } = parseTranscriptToSegments(json, [], 'meeting.json');
    expect(segments).toHaveLength(2);
    expect(segments[0].speakerName).toBe('Maya');
    expect(segments[0].speakerConfidence).toBe('explicit');
    expect(segments[1].speakerName).toBe('Speaker 1');
    expect(segments[1].speakerConfidence).toBe('unknown');
  });

  it('does not invent speaker names or timestamps when missing', () => {
    const raw = `We need to fix checkout timeouts before next release.
Someone should double-check retry behavior.`;

    const { segments, warnings } = parseTranscriptToSegments(raw);
    expect(segments.length).toBeGreaterThanOrEqual(1);
    segments.forEach((seg) => {
      expect(seg.speakerName).toBe('Unknown Speaker');
      expect(seg.speakerConfidence).toBe('unknown');
      expect(seg.timestamp).toBe('Unstamped');
    });
    expect(warnings.some((w) => w.toLowerCase().includes('unknown speaker'))).toBe(true);
    expect(warnings.some((w) => w.toLowerCase().includes('no timestamps'))).toBe(true);
  });

  it('handles invalid timestamps without crashing and logs a warning', () => {
    const raw = `99:85 — Sarah (PM): "Invalid timestamp sample."`;
    const { segments, invalidTimestamps, warnings } = parseTranscriptToSegments(raw);
    expect(segments).toHaveLength(1);
    expect(segments[0].timestamp).toBe('Unstamped');
    expect(invalidTimestamps).toBe(1);
    expect(warnings.some((w) => w.includes('invalid timestamp'))).toBe(true);
  });
});

describe('Meeting Intelligence — Missing & Insufficient Evidence', () => {
  it('returns insufficient evidence status for empty transcripts without fabricating content', () => {
    const res = analyzeMeetingTranscript({
      title: 'Empty Sync',
      rawTranscript: '   ',
    });

    expect(res.segments).toHaveLength(0);
    expect(res.decisions).toHaveLength(0);
    expect(res.actionItems).toHaveLength(0);
    expect(res.report.evidenceStatus).toBe('insufficient');
    expect(res.report.executiveSummary.purposeAchieved).toBe('unclear');
    expect(res.report.executiveSummary.overviewParagraph.toLowerCase()).toContain('insufficient');
  });
});

describe('Meeting Intelligence — Decisions, Actions, Speakers & Reliability', () => {
  it('strictly separates confirmed decisions from suggestions and unresolved items', () => {
    const raw = `10:00 — Ananya (Design): "I suggest adding animated tooltips for step 2."
10:03 — Rahul (Engineering): "Decision: Confirmed — we will adopt server-side schema persistence because it prevents state loss on reload."
10:06 — Sarah (PM): "Whether to include SAML inside step 2 is pending approval from Enterprise Security."`;

    const res = analyzeMeetingTranscript({
      title: 'Design & Architecture Alignment',
      rawTranscript: raw,
    });

    const confirmed = res.decisions.filter((d) => d.decisionStatus === 'confirmed');
    const proposed = res.decisions.filter((d) => d.decisionStatus === 'proposed');
    const unresolved = res.decisions.filter((d) => d.decisionStatus === 'unresolved');

    expect(confirmed).toHaveLength(1);
    expect(confirmed[0].text).toContain('server-side schema persistence');
    expect(proposed).toHaveLength(1);
    expect(proposed[0].text).toContain('animated tooltips');
    expect(unresolved).toHaveLength(1);
    expect(unresolved[0].text).toContain('SAML');
  });

  it('never invents action item owners or due dates, and deduplicates duplicates', () => {
    const raw = `10:00 — Rahul (Engineering): "I'll implement the idempotent save endpoint by Wednesday."
10:02 — Rahul (Engineering): "Action: Rahul will implement the idempotent save endpoint by Wednesday."
10:05 — Sarah (PM): "Action: Someone should audit analytics event names before release."
10:08 — Kiran (QA): "I'll write the responsive test matrix."`;

    const res = analyzeMeetingTranscript({
      title: 'Action Extraction Check',
      rawTranscript: raw,
      participants: [
        { name: 'Rahul', role: 'Engineering' },
        { name: 'Sarah', role: 'PM' },
        { name: 'Kiran', role: 'QA' },
      ],
    });

    expect(res.report.warnings.some((w) => w.includes('duplicate'))).toBe(true);

    const rahulAction = res.actionItems.find((a) => a.text.toLowerCase().includes('idempotent save'));
    expect(rahulAction?.owner).toBe('Rahul');
    expect(rahulAction?.ownerExplicit).toBe(true);
    expect(rahulAction?.dueDate?.toLowerCase()).toContain('wednesday');

    const auditAction = res.actionItems.find((a) => a.text.toLowerCase().includes('analytics event'));
    expect(auditAction?.owner).toBe('Unassigned');
    expect(auditAction?.ownerExplicit).toBe(false);
    expect(auditAction?.category).toBe('needs-clarification');

    const kiranAction = res.actionItems.find((a) => a.text.toLowerCase().includes('responsive test matrix'));
    expect(kiranAction?.owner).toBe('Kiran');
    expect(kiranAction?.dueDate).toBeUndefined();
    expect(kiranAction?.priority).toBeUndefined();
  });

  it('flags potentially conflicting decision statements for human review', () => {
    const raw = `10:00 — Sarah (PM): "Decision: We will keep SSO configuration inside onboarding step two."
10:04 — Rahul (Engineering): "Decision: We will not keep SSO configuration inside onboarding step two."`;

    const res = analyzeMeetingTranscript({
      title: 'Conflict Detection',
      rawTranscript: raw,
    });

    expect(res.report.unresolvedItems.some((u) => u.kind === 'conflict')).toBe(true);
    expect(res.report.warnings.some((w) => w.toLowerCase().includes('conflicting'))).toBe(true);
  });

  it('validates structured report output and removes hallucinated references, owners, and deadlines', () => {
    const base = analyzeMeetingTranscript({
      title: 'Validation Check',
      rawTranscript: `10:00 — Sarah (PM): "I'll share notes after this sync."`,
    });

    const poisonedReport = {
      ...base.report,
      executiveSummary: {
        ...base.report.executiveSummary,
        purposeAchieved: 'totally-made-up' as any,
      },
      nextSteps: [
        {
          id: 'ns-1',
          text: 'Ship feature',
          kind: 'confirmed-commitment' as const,
          owner: 'GhostPerson',
          dueDate: 'by Dec 31, 2099',
          sourceSegmentIds: ['seg-001', 'seg-999'],
        },
      ],
    };

    const { report, validationWarnings } = validateMeetingIntelligenceReport(
      poisonedReport,
      new Set(['seg-001']),
      new Set(['sarah']),
      'i\'ll share notes after this sync.'
    );

    expect(report.executiveSummary.purposeAchieved).toBe('unclear');
    expect(report.nextSteps[0].owner).toBeUndefined();
    expect(report.nextSteps[0].dueDate).toBeUndefined();
    expect(report.nextSteps[0].sourceSegmentIds).toEqual(['seg-001']);
    expect(validationWarnings.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Meeting Intelligence — DEMO DATA Onboarding Meeting & Export', () => {
  it('builds the labelled 4-role DEMO DATA meeting with confirmed decisions, proposal, actions, and unresolved issue', () => {
    const demo = buildDemoOnboardingMeeting();

    expect(demo.isDemoData).toBe(true);
    expect(demo.demoLabel).toBe('DEMO DATA');
    expect(demo.attendees.map((a) => a.name)).toEqual(['Sarah', 'Rahul', 'Ananya', 'Kiran']);
    expect(demo.transcriptSegments?.length).toBeGreaterThanOrEqual(10);

    const confirmed = demo.decisions.filter((d) => d.decisionStatus === 'confirmed');
    const proposed = demo.decisions.filter((d) => d.decisionStatus === 'proposed');
    expect(confirmed.length).toBeGreaterThanOrEqual(2);
    expect(proposed.length).toBeGreaterThanOrEqual(1);

    expect(demo.actionItems.some((a) => a.owner === 'Rahul' && a.priority === 'P1')).toBe(true);
    expect(demo.actionItems.some((a) => a.owner === 'Ananya')).toBe(true);
    expect(demo.actionItems.some((a) => a.owner === 'Kiran')).toBe(true);
    expect(demo.actionItems.some((a) => a.owner === 'Unassigned')).toBe(true);

    expect(demo.intelligenceReport?.unresolvedItems.length).toBeGreaterThanOrEqual(1);
    expect(demo.intelligenceReport?.speakerContributions).toHaveLength(4);
    expect(demo.intelligenceReport?.externalTransferPerformed).toBe(false);

    // Every cited decision segment ID must exist in transcriptSegments
    const segIds = new Set(demo.transcriptSegments?.map((s) => s.id));
    demo.decisions.forEach((d) => {
      (d.sourceSegmentIds || []).forEach((id) => expect(segIds.has(id)).toBe(true));
    });
  });

  it('exports all 10 sections cleanly in Markdown, plain text, and individual section copies', () => {
    const demo = buildDemoOnboardingMeeting();
    const md = formatReportAsMarkdown(demo);
    expect(md).toContain('DEMO DATA');
    expect(md).toContain('## 1. Meeting Information');
    expect(md).toContain('## 2. Executive Summary');
    expect(md).toContain('## 3. What Happened in the Meeting');
    expect(md).toContain('## 4. Topic-wise Discussion');
    expect(md).toContain('## 5. Speaker-wise Contributions');
    expect(md).toContain('## 6. Key Decisions');
    expect(md).toContain('## 7. Action Items and Owners');
    expect(md).toContain('## 8. Unresolved Questions');
    expect(md).toContain('## 9. Risks and Blockers');
    expect(md).toContain('## 10. Next Steps');

    const txt = formatReportAsPlainText(demo);
    expect(txt).not.toContain('## 1.');
    expect(txt).toContain('Sarah');

    const speakersOnly = formatSectionAsText(demo, 'speakers');
    expect(speakersOnly).toContain('SPEAKER-WISE CONTRIBUTIONS');
    expect(speakersOnly).toContain('Rahul');
  });
});

describe('Meeting Intelligence — External AI Failure Fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('falls back safely to deterministic local pipeline when external LLM fails or returns malformed JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [{ message: { content: 'NOT VALID JSON AT ALL' } }],
        }),
      })
    );

    const res = await analyzeMeetingWithAI({
      title: 'Fallback Test Sync',
      rawTranscript: `10:00 — Sarah (PM): "Decision: Approved to ship v2 beta."`,
      useExternalAI: true,
      providerConfig: {
        provider: 'openrouter',
        apiKey: 'sk-test-fake-key',
        model: 'anthropic/claude-3.5-haiku',
      },
    });

    expect(res.report.executionMode).toBe('hybrid-fallback');
    expect(res.report.externalTransferPerformed).toBe(true);
    expect(res.decisions.length).toBeGreaterThanOrEqual(1);
    expect(res.report.warnings.some((w) => w.toLowerCase().includes('fallback') || w.toLowerCase().includes('deterministic local'))).toBe(true);
  });
});
