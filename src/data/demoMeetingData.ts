// Illustrative DEMO DATA for DevAtlas Meeting Intelligence.
// All records in this file are synthetic and explicitly labelled DEMO DATA.

import { MeetingParticipant, ProjectMeeting } from '../types';
import { analyzeMeetingTranscript } from '../services/meetingIntelligenceService';

export const DEMO_ONBOARDING_PARTICIPANTS: MeetingParticipant[] = [
  { name: 'Sarah', role: 'Product Manager', affiliation: 'Product' },
  { name: 'Rahul', role: 'Engineering Lead', affiliation: 'Engineering' },
  { name: 'Ananya', role: 'UX Designer', affiliation: 'Design' },
  { name: 'Kiran', role: 'QA Engineer', affiliation: 'Quality' },
];

export const DEMO_ONBOARDING_TRANSCRIPT = `10:00 — Sarah (Product Manager)
"Thanks everyone for joining the onboarding review. Our activation telemetry shows a 41% drop-off at step 3, so new users are struggling to complete the initial setup. Our goal today is to agree on a simpler onboarding flow we can ship this sprint."

10:02 — Sarah (Product Manager)
"We need to prioritise the onboarding experience because new users are struggling to complete the initial setup. If we cannot lower friction before launch, activation targets for Q4 are at risk."

10:04 — Rahul (Engineering Lead)
"We can simplify the process by reducing the number of required steps from six down to three. Optional integrations like Slack and webhooks can move into a post-setup checklist, and we can persist step progress in the database so users never lose state on refresh."

10:06 — Ananya (UX Designer)
"I suggest introducing a guided setup with contextual instructions and a clear step-progress bar so users immediately understand what is required at each stage."

10:08 — Ananya (UX Designer)
"As another option, we might want to add celebratory micro-animations after step 3 completion, though that is just a suggestion for later if we have capacity."

10:09 — Kiran (QA Engineer)
"We should also validate the experience across different screen sizes — mobile, tablet, and desktop viewports. I have concerns about keyboard focus traps inside the guided tooltips and retry behavior when a user submits step 2 on a flaky 3G network."

10:11 — Rahul (Engineering Lead)
"Good catch Kiran. On the technical side, our tooltip helper can use native portal focus management, and our API endpoint already supports idempotency keys for retries."

10:13 — Sarah (Product Manager)
"Decision: Confirmed — we will simplify initial onboarding from six required steps down to three core steps and defer optional integrations to the post-setup checklist, because reducing mandatory steps directly addresses the step 3 drop-off."

10:15 — Rahul (Engineering Lead)
"Agreed. I'll implement the 3-step progressive schema and idempotent step-save endpoint by Wednesday. This is high priority (P1) so QA has a testable build."

10:16 — Sarah (Product Manager)
"Decision: Agreed to introduce the guided setup with contextual inline instructions and a persistent progress bar across desktop, tablet, and mobile viewports."

10:18 — Ananya (UX Designer)
"I'll update the Figma frames for the 3-step guided setup, inline contextual copy, and mobile viewport layouts by Thursday."

10:19 — Kiran (QA Engineer)
"I'll write the responsive cross-screen Playwright test matrix covering mobile, tablet, desktop, keyboard navigation, and 3G retry edge cases by Friday."

10:20 — Sarah (Product Manager)
"I'll share the revised activation goals with leadership by Monday. One unresolved item: should enterprise SSO/SAML configuration stay in step 2 or move to post-onboarding settings? That is still pending approval from Enterprise Security."

10:21 — Kiran (QA Engineer)
"That SSO dependency is a potential blocker for enterprise accounts if security review takes longer than expected."

10:22 — Rahul (Engineering Lead)
"Action: Someone should audit the analytics event names across the new 3-step flow before release to make sure dashboards do not break."`;

export function buildDemoOnboardingMeeting(): ProjectMeeting {
  const analysis = analyzeMeetingTranscript({
    title: '[DEMO] Onboarding Flow Simplification & Responsive Validation',
    description:
      'Review the 41% onboarding drop-off, evaluate technical and UX proposals to simplify initial setup, confirm sprint decisions, and align on QA coverage across viewports.',
    meetingType: 'Product Planning',
    projectOrTeam: 'Growth & Core Experience (DEMO)',
    date: 'Sep 25, 2026',
    durationMinutes: 25,
    participants: DEMO_ONBOARDING_PARTICIPANTS,
    rawTranscript: DEMO_ONBOARDING_TRANSCRIPT,
    useExternalAI: false,
  });

  return {
    id: 'meet-demo-onboarding-01',
    meetingCode: 'MTG-DEMO-01',
    title: 'Onboarding Flow Simplification & Responsive Validation',
    date: 'Sep 25, 2026',
    time: '10:00 AM',
    description:
      'Review the 41% onboarding drop-off, evaluate technical and UX proposals to simplify initial setup, confirm sprint decisions, and align on QA coverage across viewports.',
    durationMinutes: 25,
    meetingType: 'Product Planning',
    projectOrTeam: 'Growth & Core Experience',
    attendees: analysis.participants,
    summary: analysis.summary,
    discussionPoints: analysis.discussionPoints,
    decisions: analysis.decisions,
    actionItems: analysis.actionItems,
    unresolvedQuestions: analysis.unresolvedQuestions,
    status: 'Action Required',
    processingStatus: 'Analyzed',
    roleTag: 'pm',
    roles: ['all', 'pm', 'designer', 'dev', 'qa', 'memory'],
    relatedFeature: 'Guided User Onboarding',
    outcomes: {
      agreedPoints: analysis.report.whatHappened.agreements,
      concernsRaised: analysis.report.whatHappened.problemsRaised,
      resolvedDisagreements: [],
      unresolvedQuestions: analysis.unresolvedQuestions,
    },
    transcriptSource: {
      inputMethod: 'demo',
      platform: 'Illustrative Transcript',
      importedAt: '2026-09-25T10:30:00.000Z',
      rawText: DEMO_ONBOARDING_TRANSCRIPT,
      speakerLabelsRetained: true,
      diarizationAvailable: false,
      audioTranscriptionNote:
        'Synthetic text transcript provided for demonstration. Live audio transcription and automatic diarization are not configured.',
    },
    transcriptSegments: analysis.segments,
    intelligenceReport: analysis.report,
    isDemoData: true,
    demoLabel: 'DEMO DATA',
    provenanceLabel: 'DEMO DATA — fictional sample meeting',
  };
}
