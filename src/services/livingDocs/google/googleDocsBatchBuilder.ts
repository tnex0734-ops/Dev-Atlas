// Pure Google Docs REST API JSON parser & atomic batchUpdate builder.
// Uses writeControl.requiredRevisionId for optimistic concurrency (never overwrites concurrent edits).

import {
  DocumentUpdateMode,
  DocumentUpdateProposal,
  GoogleDocSection,
} from '../../../types/googleLivingDocs';
import { findMatchingSection, normalizeHeadingName } from './documentSectionMapper';

export interface GoogleDocsParagraphElement {
  textRun?: { content?: string };
}

export interface GoogleDocsStructuralElement {
  startIndex?: number;
  endIndex?: number;
  paragraph?: {
    paragraphStyle?: { namedStyleType?: string };
    elements?: GoogleDocsParagraphElement[];
  };
}

export interface GoogleDocsApiDocument {
  documentId?: string;
  title?: string;
  revisionId?: string;
  body?: {
    content?: GoogleDocsStructuralElement[];
  };
}

export function extractGoogleDocSections(doc: GoogleDocsApiDocument): {
  textContent: string;
  sections: GoogleDocSection[];
  endIndex: number;
} {
  const elements = doc.body?.content || [];
  const allTextParts: string[] = [];
  const headings: Array<{ heading: string; level: number; startIndex: number; endIndex: number }> = [];
  let maxEndIndex = 1;

  for (const el of elements) {
    if (typeof el.endIndex === 'number' && el.endIndex > maxEndIndex) {
      maxEndIndex = el.endIndex;
    }
    if (!el.paragraph) continue;
    const text = (el.paragraph.elements || [])
      .map((pe) => pe.textRun?.content || '')
      .join('')
      .trim();
    if (text) allTextParts.push(text);

    const styleType = el.paragraph.paragraphStyle?.namedStyleType || '';
    const headingMatch = styleType.match(/^HEADING_([1-6])$/);
    if (headingMatch && text) {
      headings.push({
        heading: text,
        level: Number(headingMatch[1]),
        startIndex: el.startIndex ?? 1,
        endIndex: el.endIndex ?? (el.startIndex ?? 1) + text.length + 1,
      });
    }
  }

  const sections: GoogleDocSection[] = headings.map((h, idx) => {
    const nextStart = headings[idx + 1]?.startIndex ?? maxEndIndex;
    const bodyPreview = elements
      .filter((el) => {
        const s = el.startIndex ?? 0;
        return s >= h.endIndex && s < nextStart && el.paragraph;
      })
      .map((el) =>
        (el.paragraph?.elements || [])
          .map((pe) => pe.textRun?.content || '')
          .join('')
          .trim()
      )
      .filter(Boolean)
      .join('\n')
      .slice(0, 600);

    return {
      heading: h.heading,
      normalizedHeading: normalizeHeadingName(h.heading),
      level: h.level,
      startIndex: h.startIndex,
      endIndex: h.endIndex,
      contentPreview: bodyPreview,
    };
  });

  return {
    textContent: allTextParts.join('\n'),
    sections,
    endIndex: Math.max(1, maxEndIndex - 1),
  };
}

export interface GoogleDocsBatchUpdatePayload {
  requests: Array<Record<string, unknown>>;
  writeControl?: {
    requiredRevisionId: string;
  };
}

export function buildGoogleDocsBatchUpdate(options: {
  doc: GoogleDocsApiDocument;
  requiredRevisionId: string;
  updateMode: DocumentUpdateMode;
  approvedProposals: DocumentUpdateProposal[];
  formattedMeetingUpdate: string;
}): GoogleDocsBatchUpdatePayload {
  const { sections, endIndex } = extractGoogleDocSections(options.doc);

  // Build insertions sorted DESCENDING by document index so earlier indices never shift!
  const insertions: Array<{ index: number; text: string; headingLine?: { length: number } }> = [];

  if (options.updateMode === 'append-meeting-update') {
    const existingUpdates = findMatchingSection('Meeting Updates', sections);
    if (existingUpdates) {
      insertions.push({
        index: existingUpdates.endIndex,
        text: `\n${options.formattedMeetingUpdate}\n`,
      });
    } else {
      const heading = 'Meeting Updates';
      insertions.push({
        index: endIndex,
        text: `\n${heading}\n${options.formattedMeetingUpdate}\n`,
        headingLine: { length: heading.length },
      });
    }
  } else {
    // Update Existing Sections mode — insert each approved change under its matching heading,
    // or append a new heading if the section does not yet exist.
    const missingSectionBlocks: string[] = [];

    for (const prop of options.approvedProposals) {
      const content = (prop.editedContent ?? prop.proposedContent).trim();
      const cite = prop.evidenceRefs[0]
        ? ` (${prop.evidenceRefs[0].speaker ? `${prop.evidenceRefs[0].speaker}, ` : ''}${prop.evidenceRefs[0].timestamp})`
        : '';
      const formattedBullet = `\n- [${prop.meetingCode}] ${prop.title}: ${content}${cite}\n`;

      const targetSec = findMatchingSection(prop.targetSection, sections);
      if (targetSec) {
        insertions.push({
          index: targetSec.endIndex,
          text: formattedBullet,
        });
      } else {
        missingSectionBlocks.push(`${prop.targetSection}\n${formattedBullet.trim()}`);
      }
    }

    if (missingSectionBlocks.length > 0) {
      insertions.push({
        index: endIndex,
        text: `\n${missingSectionBlocks.join('\n\n')}\n`,
      });
    }
  }

  // Sort strictly descending by index to preserve index stability inside Google Docs batchUpdate
  insertions.sort((a, b) => b.index - a.index);

  const requests: Array<Record<string, unknown>> = [];
  for (const ins of insertions) {
    requests.push({
      insertText: {
        location: { index: Math.max(1, ins.index) },
        text: ins.text,
      },
    });
    if (ins.headingLine) {
      requests.push({
        updateParagraphStyle: {
          range: {
            startIndex: Math.max(1, ins.index) + 1,
            endIndex: Math.max(1, ins.index) + 1 + ins.headingLine.length,
          },
          paragraphStyle: {
            namedStyleType: 'HEADING_2',
          },
          fields: 'namedStyleType',
        },
      });
    }
  }

  const includeWriteControl =
    Boolean(options.requiredRevisionId) && !options.requiredRevisionId.startsWith('sha-');

  return includeWriteControl
    ? {
        requests,
        writeControl: {
          requiredRevisionId: options.requiredRevisionId,
        },
      }
    : {
        requests,
      };
}
