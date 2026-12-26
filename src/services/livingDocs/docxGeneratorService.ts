// Real OOXML (.docx) Meeting Intelligence Document Generator.
// Uses JSZip + strict XML DOM creation (no HTML hacks or unescaped XML concatenation),
// builds structured tables, headings, provenance, decisions, speakers, and action items,
// and validates every generated archive with inspectDocxPackage before returning.

import JSZip from 'jszip';
import { ProjectMeeting } from '../../types';
import {
  DOCX_MIME,
  W_NS,
  XML_NS,
  computeNormalizedTextHash,
  computeSha256,
  parseXmlString,
  sanitizeDocxFileName,
  serializeXmlDocument,
  uint8ArrayToBlob,
} from './docxBinaryUtils';
import { inspectDocxPackage } from './docxInspectionService';

const CONTENT_TYPES_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';
const RELS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';

function createW(doc: Document, localName: string): Element {
  return doc.createElementNS(W_NS, `w:${localName}`);
}

function setW(el: Element, attr: string, value: string): void {
  el.setAttributeNS(W_NS, `w:${attr}`, value);
}

function appendTextParagraph(
  doc: Document,
  parent: Element,
  text: string,
  options?: {
    styleId?: string;
    bold?: boolean;
    italic?: boolean;
    colorHex?: string;
    sizeHalfPts?: string;
    spaceBeforeTwips?: string;
    spaceAfterTwips?: string;
    bullet?: boolean;
  }
): Element {
  const p = createW(doc, 'p');

  if (options?.styleId || options?.spaceBeforeTwips || options?.spaceAfterTwips || options?.bullet) {
    const pPr = createW(doc, 'pPr');
    if (options.styleId) {
      const pStyle = createW(doc, 'pStyle');
      setW(pStyle, 'val', options.styleId);
      pPr.appendChild(pStyle);
    }
    if (options.bullet) {
      const ind = createW(doc, 'ind');
      setW(ind, 'left', '360');
      setW(ind, 'hanging', '180');
      pPr.appendChild(ind);
    }
    const spacing = createW(doc, 'spacing');
    if (options.spaceBeforeTwips) setW(spacing, 'before', options.spaceBeforeTwips);
    setW(spacing, 'after', options.spaceAfterTwips || '100');
    pPr.appendChild(spacing);
    p.appendChild(pPr);
  }

  const r = createW(doc, 'r');
  if (options?.bold || options?.italic || options?.colorHex || options?.sizeHalfPts) {
    const rPr = createW(doc, 'rPr');
    if (options.bold) rPr.appendChild(createW(doc, 'b'));
    if (options.italic) rPr.appendChild(createW(doc, 'i'));
    if (options.colorHex) {
      const c = createW(doc, 'color');
      setW(c, 'val', options.colorHex);
      rPr.appendChild(c);
    }
    if (options.sizeHalfPts) {
      const sz = createW(doc, 'sz');
      setW(sz, 'val', options.sizeHalfPts);
      const szCs = createW(doc, 'szCs');
      setW(szCs, 'val', options.sizeHalfPts);
      rPr.appendChild(sz);
      rPr.appendChild(szCs);
    }
    r.appendChild(rPr);
  }

  const t = createW(doc, 't');
  t.setAttributeNS(XML_NS, 'xml:space', 'preserve');
  t.appendChild(doc.createTextNode(options?.bullet ? `•  ${text}` : text));
  r.appendChild(t);
  p.appendChild(r);
  parent.appendChild(p);
  return p;
}

function appendLabeledRunParagraph(
  doc: Document,
  parent: Element,
  label: string,
  value: string,
  options?: { labelColor?: string; spaceAfterTwips?: string }
): void {
  const p = createW(doc, 'p');
  const pPr = createW(doc, 'pPr');
  const spacing = createW(doc, 'spacing');
  setW(spacing, 'after', options?.spaceAfterTwips || '90');
  pPr.appendChild(spacing);
  p.appendChild(pPr);

  const r1 = createW(doc, 'r');
  const rPr1 = createW(doc, 'rPr');
  rPr1.appendChild(createW(doc, 'b'));
  if (options?.labelColor) {
    const c = createW(doc, 'color');
    setW(c, 'val', options.labelColor);
    rPr1.appendChild(c);
  }
  const sz1 = createW(doc, 'sz');
  setW(sz1, 'val', '20');
  rPr1.appendChild(sz1);
  r1.appendChild(rPr1);
  const t1 = createW(doc, 't');
  t1.setAttributeNS(XML_NS, 'xml:space', 'preserve');
  t1.appendChild(doc.createTextNode(`${label}: `));
  r1.appendChild(t1);
  p.appendChild(r1);

  const r2 = createW(doc, 'r');
  const rPr2 = createW(doc, 'rPr');
  const sz2 = createW(doc, 'sz');
  setW(sz2, 'val', '20');
  rPr2.appendChild(sz2);
  r2.appendChild(rPr2);
  const t2 = createW(doc, 't');
  t2.setAttributeNS(XML_NS, 'xml:space', 'preserve');
  t2.appendChild(doc.createTextNode(value));
  r2.appendChild(t2);
  p.appendChild(r2);

  parent.appendChild(p);
}

function appendSimpleTable(
  doc: Document,
  parent: Element,
  headers: string[],
  rows: string[][],
  colWidthsTwips: number[]
): void {
  const tbl = createW(doc, 'tbl');
  const tblPr = createW(doc, 'tblPr');

  const tblW = createW(doc, 'tblW');
  setW(tblW, 'w', '9360');
  setW(tblW, 'type', 'dxa');
  tblPr.appendChild(tblW);

  const borders = createW(doc, 'tblBorders');
  for (const edge of ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']) {
    const b = createW(doc, edge);
    setW(b, 'val', 'single');
    setW(b, 'sz', '4');
    setW(b, 'space', '0');
    setW(b, 'color', 'D6CFC2');
    borders.appendChild(b);
  }
  tblPr.appendChild(borders);
  tbl.appendChild(tblPr);

  const tblGrid = createW(doc, 'tblGrid');
  for (const w of colWidthsTwips) {
    const gc = createW(doc, 'gridCol');
    setW(gc, 'w', String(w));
    tblGrid.appendChild(gc);
  }
  tbl.appendChild(tblGrid);

  const addRow = (cells: string[], isHeader: boolean) => {
    const tr = createW(doc, 'tr');
    cells.forEach((cellText, idx) => {
      const tc = createW(doc, 'tc');
      const tcPr = createW(doc, 'tcPr');
      const tcW = createW(doc, 'tcW');
      setW(tcW, 'w', String(colWidthsTwips[idx] || 2000));
      setW(tcW, 'type', 'dxa');
      tcPr.appendChild(tcW);

      if (isHeader) {
        const shd = createW(doc, 'shd');
        setW(shd, 'val', 'clear');
        setW(shd, 'color', 'auto');
        setW(shd, 'fill', 'FAF7F2');
        tcPr.appendChild(shd);
      }
      const tcMar = createW(doc, 'tcMar');
      for (const [side, val] of [
        ['top', '80'],
        ['bottom', '80'],
        ['left', '110'],
        ['right', '110'],
      ]) {
        const m = createW(doc, side);
        setW(m, 'w', val);
        setW(m, 'type', 'dxa');
        tcMar.appendChild(m);
      }
      tcPr.appendChild(tcMar);
      tc.appendChild(tcPr);

      appendTextParagraph(doc, tc, cellText || '-', {
        bold: isHeader,
        colorHex: isHeader ? '18181B' : '27272A',
        sizeHalfPts: '18',
        spaceAfterTwips: '0',
      });
      tr.appendChild(tc);
    });
    tbl.appendChild(tr);
  };

  addRow(headers, true);
  for (const row of rows) {
    addRow(row, false);
  }

  parent.appendChild(tbl);

  const spacer = createW(doc, 'p');
  const pPr = createW(doc, 'pPr');
  const sp = createW(doc, 'spacing');
  setW(sp, 'after', '120');
  pPr.appendChild(sp);
  spacer.appendChild(pPr);
  parent.appendChild(spacer);
}

function buildContentTypesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="${CONTENT_TYPES_NS}">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;
}

function buildRootRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${RELS_NS}">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;
}

function buildDocumentRelsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${RELS_NS}">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W_NS}">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:color w:val="18181B"/>
        <w:sz w:val="21"/>
        <w:szCs w:val="21"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr><w:spacing w:after="100" w:line="264" w:lineRule="auto"/></w:pPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="0" w:after="100"/></w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/>
      <w:color w:val="18181B"/>
      <w:sz w:val="44"/>
      <w:szCs w:val="44"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="220" w:after="90"/>
      <w:pBdr>
        <w:bottom w:val="single" w:sz="6" w:space="4" w:color="EBE5DC"/>
      </w:pBdr>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="18181B"/>
      <w:sz w:val="28"/>
      <w:szCs w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="150" w:after="60"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:color w:val="C2410C"/>
      <w:sz w:val="23"/>
      <w:szCs w:val="23"/>
    </w:rPr>
  </w:style>
</w:styles>`;
}

export function buildMeetingDocxFileName(meeting: ProjectMeeting): string {
  const slug = sanitizeDocxFileName(meeting.title || 'Meeting_Report')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 48);
  const code = sanitizeDocxFileName(meeting.meetingCode || meeting.id || 'MTG');
  return `${code}_${slug}_Minutes.docx`;
}

export function computeMeetingDocumentFingerprint(meeting: ProjectMeeting): string {
  const payload = {
    title: meeting.title,
    date: meeting.date,
    time: meeting.time || '',
    durationMinutes: meeting.durationMinutes,
    meetingType: meeting.meetingType || 'General',
    projectOrTeam: meeting.projectOrTeam || '',
    description: meeting.description || '',
    processingStatus: meeting.processingStatus || '',
    attendees: meeting.attendees.map((a) => `${a.name}|${a.role || ''}`),
    summary: meeting.summary,
    discussionPoints: meeting.discussionPoints.map((d) => `${d.topic}:${d.summary}:${d.speaker || ''}:${d.timestamp || ''}`),
    decisions: meeting.decisions.map(
      (d) =>
        `${d.id}|${d.title || ''}|${d.text}|${d.decisionStatus || ''}|${d.outcomeState || ''}|${d.whySelected || ''}|${d.timestamp || ''}`
    ),
    actionItems: meeting.actionItems.map(
      (a) =>
        `${a.id}|${a.text}|${a.owner}|${a.dueDate || ''}|${a.priority || ''}|${a.done}|${a.status || ''}|${a.category || ''}`
    ),
    unresolvedQuestions: meeting.unresolvedQuestions,
    transcriptCount: meeting.transcriptSegments?.length || 0,
    transcriptSample: (meeting.transcriptSegments || [])
      .map((s) => `${s.id}:${s.speakerName}:${s.timestamp}:${s.content}`)
      .join('\n'),
    reportUpdatedAt: meeting.intelligenceReport?.humanReviewedAt || meeting.intelligenceReport?.generatedAt || '',
    execOverview: meeting.intelligenceReport?.executiveSummary.overviewParagraph || '',
  };
  return computeNormalizedTextHash(JSON.stringify(payload));
}

export async function generateMeetingDocxPackage(meeting: ProjectMeeting): Promise<{
  blob: Blob;
  bytes: Uint8Array;
  sha256: string;
  byteSize: number;
  fileName: string;
  fingerprint: string;
}> {
  const xmlDoc = parseXmlString(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W_NS}"><w:body/></w:document>`
  );
  const body = xmlDoc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!body) {
    throw new Error('Unable to initialize OOXML w:body element.');
  }

  const report = meeting.intelligenceReport;
  const participantsList =
    meeting.attendees.length > 0
      ? meeting.attendees.map((a) => (a.role ? `${a.name} (${a.role})` : a.name)).join(', ')
      : 'Not specified';

  // Document Title Block
  appendTextParagraph(xmlDoc, body, meeting.title || 'Meeting Intelligence Report', {
    styleId: 'Title',
    spaceAfterTwips: '60',
  });
  appendTextParagraph(
    xmlDoc,
    body,
    `${meeting.meetingCode || meeting.id}  •  ${meeting.date}${meeting.time ? ` at ${meeting.time}` : ''}  •  ${meeting.durationMinutes} min  •  ${meeting.meetingType || 'General'}`,
    {
      colorHex: 'C2410C',
      bold: true,
      sizeHalfPts: '20',
      spaceAfterTwips: '140',
    }
  );

  if (meeting.isDemoData) {
    appendTextParagraph(
      xmlDoc,
      body,
      'DEMO DATA NOTICE: This document contains illustrative synthetic meeting content for workspace demonstration.',
      {
        italic: true,
        colorHex: '92400E',
        sizeHalfPts: '18',
        spaceAfterTwips: '140',
      }
    );
  }

  // 1. Meeting Information Table
  appendTextParagraph(xmlDoc, body, '1. Meeting Information', { styleId: 'Heading1' });
  appendSimpleTable(
    xmlDoc,
    body,
    ['Field', 'Recorded Details'],
    [
      ['Meeting ID & Title', `${meeting.meetingCode || meeting.id} — ${meeting.title}`],
      ['Date, Time & Duration', `${meeting.date}${meeting.time ? ` (${meeting.time})` : ''} • ${meeting.durationMinutes} minutes`],
      ['Project / Team', meeting.projectOrTeam || 'Workspace General'],
      ['Participants', participantsList],
      ['Processing Status', meeting.processingStatus || (report ? 'Analyzed' : 'Recorded')],
      [
        'Transcript Source',
        meeting.transcriptSource
          ? `${meeting.transcriptSource.inputMethod.toUpperCase()}${meeting.transcriptSource.fileName ? ` (${meeting.transcriptSource.fileName})` : ''}`
          : 'Structured Meeting Record',
      ],
    ],
    [2600, 6760]
  );

  // 2. Executive Summary
  appendTextParagraph(xmlDoc, body, '2. Executive Summary', { styleId: 'Heading1' });
  if (report) {
    appendLabeledRunParagraph(xmlDoc, body, 'Purpose', report.executiveSummary.purpose, {
      labelColor: 'C2410C',
    });
    appendLabeledRunParagraph(
      xmlDoc,
      body,
      'What Was Discussed',
      report.executiveSummary.whatWasDiscussed,
      { labelColor: '18181B' }
    );
    appendLabeledRunParagraph(
      xmlDoc,
      body,
      'Outcome Status',
      `${report.executiveSummary.purposeAchieved.toUpperCase()} — ${report.executiveSummary.purposeNote}`,
      { labelColor: '18181B' }
    );
    const summaryBody =
      meeting.summary && meeting.summary.trim()
        ? meeting.summary
        : report.executiveSummary.overviewParagraph;
    appendTextParagraph(xmlDoc, body, summaryBody, {
      spaceAfterTwips: '100',
    });
    if (report.executiveSummary.majorOutcomes.length > 0) {
      appendTextParagraph(xmlDoc, body, 'Major Outcomes', { styleId: 'Heading2' });
      for (const out of report.executiveSummary.majorOutcomes) {
        appendTextParagraph(xmlDoc, body, out, { bullet: true });
      }
    }
  } else {
    appendTextParagraph(xmlDoc, body, meeting.summary || 'No summary recorded yet.');
  }

  // 3. What Happened & Topic-Wise Discussion
  appendTextParagraph(xmlDoc, body, '3. What Happened & Topic-Wise Discussion', {
    styleId: 'Heading1',
  });
  if (report) {
    appendTextParagraph(xmlDoc, body, report.whatHappened.overview);
    const topicGroups: Array<[string, string[]]> = [
      ['Problems Raised', report.whatHappened.problemsRaised],
      ['Proposed Solutions', report.whatHappened.proposedSolutions],
      ['Agreements Reached', report.whatHappened.agreements],
      ['Disagreements & Trade-offs', report.whatHappened.disagreements],
    ];
    for (const [heading, items] of topicGroups) {
      if (items.length > 0) {
        appendTextParagraph(xmlDoc, body, heading, { styleId: 'Heading2' });
        for (const item of items) {
          appendTextParagraph(xmlDoc, body, item, { bullet: true });
        }
      }
    }
    if (report.whatHappened.topics.length > 0) {
      appendTextParagraph(xmlDoc, body, 'Topic Breakdown', { styleId: 'Heading2' });
      report.whatHappened.topics.forEach((topic, idx) => {
        const span = topic.startTimestamp
          ? ` (${topic.startTimestamp}${topic.endTimestamp ? `–${topic.endTimestamp}` : ''})`
          : '';
        appendLabeledRunParagraph(
          xmlDoc,
          body,
          `${idx + 1}. ${topic.topic}${span}`,
          `${topic.summary} Outcome: ${topic.outcome}`,
          { labelColor: '18181B' }
        );
      });
    }
  } else if (meeting.discussionPoints.length > 0) {
    meeting.discussionPoints.forEach((dp, idx) => {
      appendLabeledRunParagraph(xmlDoc, body, `${idx + 1}. ${dp.topic}`, dp.summary);
    });
  } else {
    appendTextParagraph(xmlDoc, body, 'No topic breakdown recorded.');
  }

  // 4. Speaker-Wise Contributions
  appendTextParagraph(xmlDoc, body, '4. Speaker-Wise Contributions', { styleId: 'Heading1' });
  const speakers = report?.speakerContributions || [];
  if (speakers.length > 0) {
    for (const sc of speakers) {
      appendTextParagraph(
        xmlDoc,
        body,
        `${sc.speakerName}${sc.speakerRole ? ` (${sc.speakerRole})` : ''} — ${sc.segmentCount} turns (${sc.sharePercent}% share)`,
        { styleId: 'Heading2' }
      );
      if (sc.discussed.length) {
        appendLabeledRunParagraph(xmlDoc, body, 'Discussed', sc.discussed.join(' | '));
      }
      if (sc.suggestions.length) {
        appendLabeledRunParagraph(xmlDoc, body, 'Suggestions', sc.suggestions.join(' | '));
      }
      if (sc.concerns.length) {
        appendLabeledRunParagraph(xmlDoc, body, 'Concerns Raised', sc.concerns.join(' | '));
      }
      if (sc.acceptedResponsibilities.length) {
        appendLabeledRunParagraph(
          xmlDoc,
          body,
          'Accepted Responsibilities',
          sc.acceptedResponsibilities.join(' | ')
        );
      }
    }
  } else {
    appendTextParagraph(
      xmlDoc,
      body,
      `Participants listed: ${participantsList}. Attach or analyze a speaker-attributed transcript to populate per-speaker contribution details.`
    );
  }

  // 5. Key Decisions & Proposals
  appendTextParagraph(xmlDoc, body, '5. Key Decisions & Proposals', { styleId: 'Heading1' });
  if (meeting.decisions.length > 0) {
    meeting.decisions.forEach((d, idx) => {
      const statusLabel = (d.decisionStatus || d.outcomeState || 'Confirmed').toUpperCase();
      appendTextParagraph(
        xmlDoc,
        body,
        `${idx + 1}. [${statusLabel}] ${d.title || d.text}`,
        { styleId: 'Heading2' }
      );
      appendTextParagraph(xmlDoc, body, d.text);
      if (d.whySelected) {
        appendLabeledRunParagraph(xmlDoc, body, 'Why Selected', d.whySelected);
      }
      if (d.peopleInvolved?.length || d.timestamp) {
        appendLabeledRunParagraph(
          xmlDoc,
          body,
          'Attribution',
          `${d.peopleInvolved?.join(', ') || 'Team consensus'}${d.timestamp ? ` @ ${d.timestamp}` : ''}`
        );
      }
    });
  } else {
    appendTextParagraph(xmlDoc, body, 'No decisions recorded yet.');
  }

  // 6. Action Items & Owners
  appendTextParagraph(xmlDoc, body, '6. Action Items & Owners', { styleId: 'Heading1' });
  if (meeting.actionItems.length > 0) {
    appendSimpleTable(
      xmlDoc,
      body,
      ['#', 'Status', 'Action Description', 'Owner', 'Due Date', 'Time'],
      meeting.actionItems.map((a, idx) => [
        String(idx + 1),
        a.done ? 'DONE' : (a.status || a.category || 'OPEN').toUpperCase(),
        a.text,
        a.owner || 'Unassigned',
        a.dueDate || 'Not specified',
        a.timestamp || '-',
      ]),
      [480, 1200, 4120, 1460, 1300, 800]
    );
  } else {
    appendTextParagraph(xmlDoc, body, 'No action items recorded yet.');
  }

  // 7. Unresolved Questions & Risks
  appendTextParagraph(xmlDoc, body, '7. Unresolved Questions & Risks', { styleId: 'Heading1' });
  const unresolvedItems = report?.unresolvedItems || [];
  if (unresolvedItems.length > 0) {
    for (const u of unresolvedItems) {
      appendTextParagraph(
        xmlDoc,
        body,
        `[${u.kind.toUpperCase()}] ${u.text}${u.raisedBy ? ` (Raised by ${u.raisedBy}${u.timestamp ? `, ${u.timestamp}` : ''})` : ''}`,
        { bullet: true }
      );
    }
  } else if (meeting.unresolvedQuestions.length > 0) {
    for (const q of meeting.unresolvedQuestions) {
      appendTextParagraph(xmlDoc, body, q, { bullet: true });
    }
  } else {
    appendTextParagraph(xmlDoc, body, 'No unresolved questions or blockers captured.');
  }

  // 8. Next Steps
  appendTextParagraph(xmlDoc, body, '8. Next Steps', { styleId: 'Heading1' });
  if (report?.nextSteps.length) {
    for (const step of report.nextSteps) {
      appendTextParagraph(
        xmlDoc,
        body,
        `[${step.kind.toUpperCase()}] ${step.text}${step.owner ? ` — Owner: ${step.owner}` : ''}${step.dueDate ? ` (Due: ${step.dueDate})` : ''}`,
        { bullet: true }
      );
    }
  } else if (meeting.actionItems.some((a) => !a.done)) {
    meeting.actionItems
      .filter((a) => !a.done)
      .forEach((a) => {
        appendTextParagraph(
          xmlDoc,
          body,
          `${a.text} — Owner: ${a.owner || 'Unassigned'}`,
          { bullet: true }
        );
      });
  } else {
    appendTextParagraph(xmlDoc, body, 'Review open questions before locking follow-up deliverables.');
  }

  // 9. Source Transcript Highlights & Meeting Updates Anchor
  appendTextParagraph(xmlDoc, body, '9. Transcript Highlights & Meeting Updates', {
    styleId: 'Heading1',
  });
  const segments = (meeting.transcriptSegments || []).filter((s) => s.isHighlighted).slice(0, 8);
  if (segments.length > 0) {
    segments.forEach((seg) => {
      appendLabeledRunParagraph(
        xmlDoc,
        body,
        `${seg.timestamp} — ${seg.speakerName}${seg.speakerRole ? ` (${seg.speakerRole})` : ''}`,
        seg.content,
        { labelColor: '18181B' }
      );
    });
  } else if ((meeting.transcriptSegments || []).length > 0) {
    (meeting.transcriptSegments || []).slice(0, 6).forEach((seg) => {
      appendLabeledRunParagraph(
        xmlDoc,
        body,
        `${seg.timestamp} — ${seg.speakerName}`,
        seg.content
      );
    });
  } else {
    appendTextParagraph(xmlDoc, body, 'No transcript attached yet.');
  }

  // Required Word page section properties at very end of w:body
  const sectPr = createW(xmlDoc, 'sectPr');
  const pgSz = createW(xmlDoc, 'pgSz');
  setW(pgSz, 'w', '12240');
  setW(pgSz, 'h', '15840');
  const pgMar = createW(xmlDoc, 'pgMar');
  setW(pgMar, 'top', '1152');
  setW(pgMar, 'right', '1152');
  setW(pgMar, 'bottom', '1152');
  setW(pgMar, 'left', '1152');
  sectPr.appendChild(pgSz);
  sectPr.appendChild(pgMar);
  body.appendChild(sectPr);

  const documentXml = serializeXmlDocument(xmlDoc);

  const zip = new JSZip();
  zip.file('[Content_Types].xml', buildContentTypesXml());
  zip.file('_rels/.rels', buildRootRelsXml());
  zip.file('word/_rels/document.xml.rels', buildDocumentRelsXml());
  zip.file('word/styles.xml', buildStylesXml());
  zip.file('word/document.xml', documentXml);

  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    mimeType: DOCX_MIME,
  });
  const blob = uint8ArrayToBlob(bytes, DOCX_MIME);
  const fileName = buildMeetingDocxFileName(meeting);

  const check = await inspectDocxPackage(bytes, fileName);
  if (!check.valid) {
    throw new Error(check.error || 'Generated DOCX failed package validation.');
  }

  const sha256 = await computeSha256(bytes);
  return {
    blob,
    bytes,
    sha256,
    byteSize: bytes.byteLength,
    fileName,
    fingerprint: computeMeetingDocumentFingerprint(meeting),
  };
}

export async function downloadMeetingDocx(meeting: ProjectMeeting): Promise<{
  fileName: string;
  byteSize: number;
  sha256: string;
}> {
  const pkg = await generateMeetingDocxPackage(meeting);
  const url = URL.createObjectURL(pkg.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = pkg.fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return {
    fileName: pkg.fileName,
    byteSize: pkg.byteSize,
    sha256: pkg.sha256,
  };
}

export async function downloadDocumentTextAsDocx(
  title: string,
  textContent: string
): Promise<{ fileName: string; byteSize: number }> {
  const xmlDoc = parseXmlString(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W_NS}"><w:body/></w:document>`
  );
  const body = xmlDoc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!body) throw new Error('Unable to build DOCX body.');

  appendTextParagraph(xmlDoc, body, title || 'Connected Meeting Document', {
    styleId: 'Title',
    spaceAfterTwips: '140',
  });

  const lines = (textContent || '').split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const isHeading =
      /^(MEETING UPDATE|[1-9]\.\s|Meeting Updates|Architecture Overview|Decisions|Action Items|Executive Summary|Next Steps|Open Questions|Security|Requirements|Confirmed Decisions)/i.test(
        trimmed
      );
    appendTextParagraph(xmlDoc, body, trimmed, {
      styleId: isHeading ? 'Heading2' : undefined,
      bold: isHeading,
      spaceAfterTwips: isHeading ? '80' : '90',
    });
  }

  const sectPr = createW(xmlDoc, 'sectPr');
  const pgSz = createW(xmlDoc, 'pgSz');
  setW(pgSz, 'w', '12240');
  setW(pgSz, 'h', '15840');
  const pgMar = createW(xmlDoc, 'pgMar');
  setW(pgMar, 'top', '1152');
  setW(pgMar, 'right', '1152');
  setW(pgMar, 'bottom', '1152');
  setW(pgMar, 'left', '1152');
  sectPr.appendChild(pgSz);
  sectPr.appendChild(pgMar);
  body.appendChild(sectPr);

  const zip = new JSZip();
  zip.file('[Content_Types].xml', buildContentTypesXml());
  zip.file('_rels/.rels', buildRootRelsXml());
  zip.file('word/_rels/document.xml.rels', buildDocumentRelsXml());
  zip.file('word/styles.xml', buildStylesXml());
  zip.file('word/document.xml', serializeXmlDocument(xmlDoc));

  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    mimeType: DOCX_MIME,
  });
  const fileName = `${sanitizeDocxFileName(title || 'Google_Document').replace(/\s+/g, '_')}.docx`;
  const check = await inspectDocxPackage(bytes, fileName);
  if (!check.valid) throw new Error(check.error || 'Invalid generated DOCX package.');

  const blob = uint8ArrayToBlob(bytes, DOCX_MIME);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { fileName, byteSize: bytes.byteLength };
}
