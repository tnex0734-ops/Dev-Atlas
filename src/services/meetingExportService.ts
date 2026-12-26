// Meeting Intelligence Report Export & Copy Utilities
// Zero extra dependencies: Markdown, Plain Text, JSON downloads + safe HTML-escaped printable PDF.

import { ProjectMeeting } from '../types';

export type ExportableReportSection =
  | 'executive-summary'
  | 'what-happened'
  | 'topics'
  | 'speakers'
  | 'decisions'
  | 'action-items'
  | 'unresolved'
  | 'risks'
  | 'next-steps'
  | 'transcript';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function formatSectionAsText(
  meeting: ProjectMeeting,
  section: ExportableReportSection
): string {
  const report = meeting.intelligenceReport;
  const lines: string[] = [];

  switch (section) {
    case 'executive-summary': {
      lines.push('EXECUTIVE SUMMARY');
      if (report) {
        lines.push(`Purpose: ${report.executiveSummary.purpose}`);
        lines.push(`What Was Discussed: ${report.executiveSummary.whatWasDiscussed}`);
        lines.push(`Purpose Achieved: ${report.executiveSummary.purposeAchieved.toUpperCase()} — ${report.executiveSummary.purposeNote}`);
        if (report.executiveSummary.majorOutcomes.length > 0) {
          lines.push('Major Outcomes:');
          report.executiveSummary.majorOutcomes.forEach((o) => lines.push(`- ${o}`));
        }
        lines.push('');
        lines.push(report.executiveSummary.overviewParagraph);
      } else {
        lines.push(meeting.summary);
      }
      break;
    }

    case 'what-happened': {
      lines.push('WHAT HAPPENED IN THE MEETING');
      if (report) {
        lines.push(report.whatHappened.overview);
        const addGroup = (title: string, items: string[]) => {
          if (items.length === 0) return;
          lines.push(`\n${title}:`);
          items.forEach((i) => lines.push(`- ${i}`));
        };
        addGroup('Problems Raised', report.whatHappened.problemsRaised);
        addGroup('Proposed Solutions', report.whatHappened.proposedSolutions);
        addGroup('Different Opinions', report.whatHappened.differentOpinions);
        addGroup('Agreements', report.whatHappened.agreements);
        addGroup('Disagreements', report.whatHappened.disagreements);
        addGroup('Final Outcomes', report.whatHappened.finalOutcomes);
      } else {
        meeting.discussionPoints.forEach((dp) => lines.push(`- ${dp.topic}: ${dp.summary}`));
      }
      break;
    }

    case 'topics': {
      lines.push('TOPIC-WISE DISCUSSION');
      const topics = report?.whatHappened.topics || [];
      if (topics.length === 0) {
        meeting.discussionPoints.forEach((dp) => lines.push(`- ${dp.topic}: ${dp.summary}`));
      } else {
        topics.forEach((t, i) => {
          lines.push(`\n${i + 1}. ${t.topic}${t.startTimestamp ? ` (${t.startTimestamp}${t.endTimestamp ? `–${t.endTimestamp}` : ''})` : ''}`);
          lines.push(`   Summary: ${t.summary}`);
          lines.push(`   Outcome: ${t.outcome}`);
          lines.push(`   Speakers: ${t.speakers.join(', ')}`);
        });
      }
      break;
    }

    case 'speakers': {
      lines.push('SPEAKER-WISE CONTRIBUTIONS');
      const speakers = report?.speakerContributions || [];
      if (speakers.length === 0) {
        lines.push('No speaker-attributed transcript segments available.');
      } else {
        speakers.forEach((sc) => {
          lines.push(`\n${sc.speakerName}${sc.speakerRole ? ` (${sc.speakerRole})` : ''} — ${sc.segmentCount} segments, ${sc.sharePercent}% share`);
          if (sc.discussed.length) lines.push(`  Discussed: ${sc.discussed.join(' | ')}`);
          if (sc.suggestions.length) lines.push(`  Suggestions: ${sc.suggestions.join(' | ')}`);
          if (sc.concerns.length) lines.push(`  Concerns: ${sc.concerns.join(' | ')}`);
          if (sc.supportedDecisions.length) lines.push(`  Decisions/Proposals: ${sc.supportedDecisions.join(' | ')}`);
          if (sc.acceptedResponsibilities.length) lines.push(`  Accepted Responsibilities: ${sc.acceptedResponsibilities.join(' | ')}`);
        });
      }
      break;
    }

    case 'decisions': {
      lines.push('KEY DECISIONS');
      if (meeting.decisions.length === 0) {
        lines.push('No decisions recorded.');
      } else {
        meeting.decisions.forEach((d, idx) => {
          const status = (d.decisionStatus || 'confirmed').toUpperCase();
          lines.push(`\n${idx + 1}. [${status}] ${d.title || d.text}`);
          lines.push(`   Description: ${d.text}`);
          if (d.whySelected) lines.push(`   Why selected: ${d.whySelected}`);
          if (d.peopleInvolved?.length) lines.push(`   People involved: ${d.peopleInvolved.join(', ')}`);
          if (d.timestamp) lines.push(`   Timestamp: ${d.timestamp}`);
        });
      }
      break;
    }

    case 'action-items': {
      lines.push('ACTION ITEMS & OWNERS');
      if (meeting.actionItems.length === 0) {
        lines.push('No action items recorded.');
      } else {
        meeting.actionItems.forEach((a, idx) => {
          const state = a.done ? 'DONE' : (a.status || 'open').toUpperCase();
          const cat = a.category ? ` | ${a.category}` : '';
          const due = a.dueDate ? ` | Due: ${a.dueDate}` : ' | Due: Not specified';
          const pri = a.priority ? ` | Priority: ${a.priority}` : '';
          lines.push(`${idx + 1}. [${state}${cat}] ${a.text} — Owner: ${a.owner}${due}${pri}${a.timestamp ? ` (${a.timestamp})` : ''}`);
        });
      }
      break;
    }

    case 'unresolved': {
      lines.push('UNRESOLVED QUESTIONS');
      const items = report?.unresolvedItems || [];
      if (items.length === 0 && meeting.unresolvedQuestions.length === 0) {
        lines.push('No unresolved questions recorded.');
      } else if (items.length > 0) {
        items.forEach((u) => {
          lines.push(`- [${u.kind.toUpperCase()}] ${u.text}${u.raisedBy ? ` (Raised by ${u.raisedBy}${u.timestamp ? `, ${u.timestamp}` : ''})` : ''}`);
        });
      } else {
        meeting.unresolvedQuestions.forEach((q) => lines.push(`- ${q}`));
      }
      break;
    }

    case 'risks': {
      lines.push('RISKS & BLOCKERS');
      const items = report?.risksAndBlockers || [];
      if (items.length === 0) {
        lines.push('No explicit risks or blockers detected in transcript.');
      } else {
        items.forEach((r) => {
          lines.push(`- [${r.kind.toUpperCase()}] ${r.text}${r.raisedBy ? ` (${r.raisedBy}${r.timestamp ? `, ${r.timestamp}` : ''})` : ''}`);
        });
      }
      break;
    }

    case 'next-steps': {
      lines.push('NEXT STEPS');
      const steps = report?.nextSteps || [];
      const confirmed = steps.filter((s) => s.kind === 'confirmed-commitment');
      const suggested = steps.filter((s) => s.kind === 'ai-suggestion');
      if (confirmed.length > 0) {
        lines.push('Confirmed Commitments:');
        confirmed.forEach((s) => lines.push(`- ${s.text}${s.owner ? ` (Owner: ${s.owner})` : ''}${s.dueDate ? ` — ${s.dueDate}` : ''}`));
      }
      if (suggested.length > 0) {
        lines.push('AI Suggestions / Follow-ups:');
        suggested.forEach((s) => lines.push(`- ${s.text}${s.owner ? ` (Owner: ${s.owner})` : ''}`));
      }
      if (confirmed.length === 0 && suggested.length === 0) {
        lines.push('No next steps recorded.');
      }
      break;
    }

    case 'transcript': {
      lines.push('ORIGINAL TRANSCRIPT');
      if (meeting.transcriptSegments && meeting.transcriptSegments.length > 0) {
        meeting.transcriptSegments.forEach((s) => {
          lines.push(`${s.timestamp} — ${s.speakerName}${s.speakerRole ? ` (${s.speakerRole})` : ''}: "${s.content}"`);
        });
      } else if (meeting.transcriptSource?.rawText) {
        lines.push(meeting.transcriptSource.rawText);
      } else {
        lines.push('No transcript available.');
      }
      break;
    }
  }

  return lines.join('\n');
}

export function formatReportAsMarkdown(meeting: ProjectMeeting): string {
  const report = meeting.intelligenceReport;
  const demoNotice = meeting.isDemoData ? '> **DEMO DATA** — This meeting record contains synthetic illustrative content.\n\n' : '';
  const md: string[] = [
    `# ${meeting.title} (${meeting.meetingCode})`,
    '',
    demoNotice.trimEnd(),
    '## 1. Meeting Information',
    `- **Date:** ${meeting.date}${meeting.time ? ` at ${meeting.time}` : ''}`,
    `- **Duration:** ${meeting.durationMinutes} minutes`,
    `- **Type:** ${meeting.meetingType || 'General'}`,
    `- **Project / Team:** ${meeting.projectOrTeam || 'Workspace Default'}`,
    `- **Status:** ${meeting.processingStatus || meeting.status}`,
    `- **Participants (${meeting.attendees.length}):** ${meeting.attendees.map((a) => `${a.name} (${a.role})`).join(', ')}`,
    report ? `- **Analysis Engine:** ${report.providerLabel}` : '',
    report?.humanReviewed ? `- **Human Review:** Reviewed` : '',
    '',
    '## 2. Executive Summary',
    formatSectionAsText(meeting, 'executive-summary').replace(/^EXECUTIVE SUMMARY\n/, ''),
    '',
    '## 3. What Happened in the Meeting',
    formatSectionAsText(meeting, 'what-happened').replace(/^WHAT HAPPENED IN THE MEETING\n/, ''),
    '',
    '## 4. Topic-wise Discussion',
    formatSectionAsText(meeting, 'topics').replace(/^TOPIC-WISE DISCUSSION\n/, ''),
    '',
    '## 5. Speaker-wise Contributions',
    formatSectionAsText(meeting, 'speakers').replace(/^SPEAKER-WISE CONTRIBUTIONS\n/, ''),
    '',
    '## 6. Key Decisions',
    formatSectionAsText(meeting, 'decisions').replace(/^KEY DECISIONS\n/, ''),
    '',
    '## 7. Action Items and Owners',
    formatSectionAsText(meeting, 'action-items').replace(/^ACTION ITEMS & OWNERS\n/, ''),
    '',
    '## 8. Unresolved Questions',
    formatSectionAsText(meeting, 'unresolved').replace(/^UNRESOLVED QUESTIONS\n/, ''),
    '',
    '## 9. Risks and Blockers',
    formatSectionAsText(meeting, 'risks').replace(/^RISKS & BLOCKERS\n/, ''),
    '',
    '## 10. Next Steps',
    formatSectionAsText(meeting, 'next-steps').replace(/^NEXT STEPS\n/, ''),
  ];

  return md.filter((line) => line !== undefined).join('\n').replace(/\n{3,}/g, '\n\n');
}

export function formatReportAsPlainText(meeting: ProjectMeeting): string {
  return formatReportAsMarkdown(meeting)
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*/g, '')
    .replace(/^>\s*/gm, '');
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportReportAsPrintablePDF(meeting: ProjectMeeting): boolean {
  if (typeof window === 'undefined') return false;
  const printWindow = window.open('', '_blank', 'width=900,height=720');
  if (!printWindow) return false;

  const sections: Array<{ num: string; title: string; body: string }> = [
    { num: '2', title: 'Executive Summary', body: formatSectionAsText(meeting, 'executive-summary').replace(/^EXECUTIVE SUMMARY\n/, '') },
    { num: '3', title: 'What Happened in the Meeting', body: formatSectionAsText(meeting, 'what-happened').replace(/^WHAT HAPPENED IN THE MEETING\n/, '') },
    { num: '4', title: 'Topic-wise Discussion', body: formatSectionAsText(meeting, 'topics').replace(/^TOPIC-WISE DISCUSSION\n/, '') },
    { num: '5', title: 'Speaker-wise Contributions', body: formatSectionAsText(meeting, 'speakers').replace(/^SPEAKER-WISE CONTRIBUTIONS\n/, '') },
    { num: '6', title: 'Key Decisions', body: formatSectionAsText(meeting, 'decisions').replace(/^KEY DECISIONS\n/, '') },
    { num: '7', title: 'Action Items and Owners', body: formatSectionAsText(meeting, 'action-items').replace(/^ACTION ITEMS & OWNERS\n/, '') },
    { num: '8', title: 'Unresolved Questions', body: formatSectionAsText(meeting, 'unresolved').replace(/^UNRESOLVED QUESTIONS\n/, '') },
    { num: '9', title: 'Risks and Blockers', body: formatSectionAsText(meeting, 'risks').replace(/^RISKS & BLOCKERS\n/, '') },
    { num: '10', title: 'Next Steps', body: formatSectionAsText(meeting, 'next-steps').replace(/^NEXT STEPS\n/, '') },
  ];

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(meeting.meetingCode)} — ${escapeHtml(meeting.title)} | DevAtlas Meeting Report</title>
  <style>
    body { font-family: 'Figtree', -apple-system, BlinkMacSystemFont, system-ui, sans-serif; color: #18181b; max-width: 820px; margin: 32px auto; padding: 0 24px; line-height: 1.5; }
    header { border-bottom: 2px solid #FF6039; padding-bottom: 16px; margin-bottom: 24px; }
    .meta { font-size: 13px; color: #52525b; margin-top: 8px; font-variant-numeric: tabular-nums; }
    .demo-banner { background: #FFF8F5; border: 1px solid #FFD6CC; color: #9a3412; padding: 8px 12px; border-radius: 6px; font-size: 12px; font-weight: 600; margin-bottom: 16px; }
    h1 { font-family: 'EB Garamond', Georgia, serif; font-weight: 400; font-size: 32px; line-height: 1.15; margin: 0; letter-spacing: -0.02em; }
    h2 { font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; color: #18181b; border-bottom: 1px solid #EBE5DC; padding-bottom: 4px; margin-top: 24px; }
    pre { white-space: pre-wrap; font-family: inherit; font-size: 14px; color: #27272a; margin: 8px 0 0; }
    footer { margin-top: 32px; border-top: 1px solid #EBE5DC; padding-top: 12px; font-size: 12px; color: #52525b; }
    @media print { body { margin: 0; padding: 16px; } }
  </style>
</head>
<body>
  ${meeting.isDemoData ? '<div class="demo-banner">DEMO DATA — Synthetic illustrative meeting report generated for demonstration purposes.</div>' : ''}
  <header>
    <div style="font-size:12px;font-weight:600;color:#C2410C;letter-spacing:0.04em;">DEVATLAS MEETING INTELLIGENCE • ${escapeHtml(meeting.meetingCode)}</div>
    <h1>${escapeHtml(meeting.title)}</h1>
    <div class="meta">
      <strong>Date:</strong> ${escapeHtml(meeting.date)}${meeting.time ? ` at ${escapeHtml(meeting.time)}` : ''} &nbsp;|&nbsp;
      <strong>Duration:</strong> ${meeting.durationMinutes} min &nbsp;|&nbsp;
      <strong>Type:</strong> ${escapeHtml(meeting.meetingType || 'General')} &nbsp;|&nbsp;
      <strong>Participants (${meeting.attendees.length}):</strong> ${escapeHtml(meeting.attendees.map((a) => `${a.name} (${a.role})`).join(', '))}
    </div>
  </header>
  ${sections
    .map(
      (s) => `<section><h2>${s.num}. ${escapeHtml(s.title)}</h2><pre>${escapeHtml(s.body)}</pre></section>`
    )
    .join('')}
  <footer>Generated by DevAtlas Meeting Intelligence • Engine: ${escapeHtml(meeting.intelligenceReport?.providerLabel || 'Local record')}</footer>
</body>
</html>`;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 250);
  return true;
}
