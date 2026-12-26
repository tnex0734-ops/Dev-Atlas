// Narrow, namespace-aware OOXML package patcher for real .docx files.
// Only modifies word/document.xml, preserves unrelated package parts and w:sectPr,
// builds DOM XML text nodes safely, enforces anchor/hash guards & syncId idempotency,
// and re-opens/validates the generated ZIP before returning.

import JSZip from 'jszip';
import { DocxPatchOperationInput, DocxPatchResult } from '../../types/livingDocs';
import {
  DOCX_MIME,
  W_NS,
  XML_NS,
  computeNormalizedTextHash,
  computeSha256,
  normalizeText,
  parseXmlString,
  serializeXmlDocument,
  toUint8Array,
  uint8ArrayToBlob,
} from './docxBinaryUtils';
import {
  extractParagraphText,
  getDirectBodyParagraphs,
  getHeadingLevel,
  getParagraphStyleId,
} from './docxInspectionService';

function createWElement(doc: Document, localName: string): Element {
  return doc.createElementNS(W_NS, `w:${localName}`);
}

function setWAttr(el: Element, attrName: string, value: string): void {
  el.setAttributeNS(W_NS, `w:${attrName}`, value);
}

function createStyledTextParagraph(
  doc: Document,
  text: string,
  options?: {
    styleId?: string;
    bold?: boolean;
    fontSizeHalfPoints?: string;
    colorHex?: string;
    spaceAfterTwips?: string;
    templatePPr?: Element | null;
    templateRPr?: Element | null;
  }
): Element {
  const p = createWElement(doc, 'p');

  if (options?.templatePPr) {
    p.appendChild(doc.importNode(options.templatePPr, true));
  } else if (options?.styleId || options?.spaceAfterTwips) {
    const pPr = createWElement(doc, 'pPr');
    if (options.styleId) {
      const pStyle = createWElement(doc, 'pStyle');
      setWAttr(pStyle, 'val', options.styleId);
      pPr.appendChild(pStyle);
    }
    if (options.spaceAfterTwips) {
      const spacing = createWElement(doc, 'spacing');
      setWAttr(spacing, 'after', options.spaceAfterTwips);
      pPr.appendChild(spacing);
    }
    p.appendChild(pPr);
  }

  const r = createWElement(doc, 'r');
  if (options?.templateRPr) {
    r.appendChild(doc.importNode(options.templateRPr, true));
  } else if (options?.bold || options?.fontSizeHalfPoints || options?.colorHex) {
    const rPr = createWElement(doc, 'rPr');
    if (options.bold) {
      rPr.appendChild(createWElement(doc, 'b'));
    }
    if (options.colorHex) {
      const color = createWElement(doc, 'color');
      setWAttr(color, 'val', options.colorHex);
      rPr.appendChild(color);
    }
    if (options.fontSizeHalfPoints) {
      const sz = createWElement(doc, 'sz');
      setWAttr(sz, 'val', options.fontSizeHalfPoints);
      rPr.appendChild(sz);
    }
    r.appendChild(rPr);
  }

  const t = createWElement(doc, 't');
  t.setAttributeNS(XML_NS, 'xml:space', 'preserve');
  t.appendChild(doc.createTextNode(text));
  r.appendChild(t);
  p.appendChild(r);
  return p;
}

function getAllDocumentText(xmlDoc: Document): string {
  const tNodes = xmlDoc.getElementsByTagNameNS(W_NS, 't');
  let out = '';
  for (let i = 0; i < tNodes.length; i++) {
    out += (tNodes[i].textContent || '') + ' ';
  }
  return out;
}

function findHeadingParagraphIndex(
  paragraphs: Element[],
  targetHeading: string
): { index: number; element: Element; level: number } {
  const normalizedTarget = normalizeText(targetHeading).toLowerCase();
  const matches: Array<{ index: number; element: Element; level: number }> = [];

  paragraphs.forEach((p, idx) => {
    const lvl = getHeadingLevel(p);
    if (lvl !== null && lvl >= 1) {
      const headingText = normalizeText(extractParagraphText(p)).toLowerCase();
      if (headingText === normalizedTarget) {
        matches.push({ index: idx, element: p, level: lvl });
      }
    }
  });

  if (matches.length === 0) {
    throw new Error(
      `Target heading "${targetHeading}" was not found in document. Choose an existing section heading explicitly.`
    );
  }
  if (matches.length > 1) {
    throw new Error(
      `Target heading "${targetHeading}" appears ${matches.length} times (ambiguous anchor). Select a unique section anchor before syncing.`
    );
  }
  return matches[0];
}

function ensureCustomUpdatesHeading(
  xmlDoc: Document,
  bodyEl: Element,
  headingText: string
): Element {
  const direct = getDirectBodyParagraphs(bodyEl);
  const existing = direct.find(
    (p) =>
      getHeadingLevel(p) !== null &&
      normalizeText(extractParagraphText(p)).toLowerCase() === headingText.toLowerCase()
  );
  if (existing) return existing;

  const headingP = createStyledTextParagraph(xmlDoc, headingText, {
    styleId: 'Heading1',
    bold: true,
    spaceAfterTwips: '120',
  });

  const sectPr = findBodySectPr(bodyEl);
  if (sectPr) {
    bodyEl.insertBefore(headingP, sectPr);
  } else {
    bodyEl.appendChild(headingP);
  }
  return headingP;
}

function findBodySectPr(bodyEl: Element): Element | null {
  for (let i = bodyEl.childNodes.length - 1; i >= 0; i--) {
    const node = bodyEl.childNodes[i];
    if (node.nodeType === 1) {
      const el = node as Element;
      if (el.namespaceURI === W_NS && el.localName === 'sectPr') {
        return el;
      }
    }
  }
  return null;
}

function findInsertionPointAfterSection(
  bodyEl: Element,
  headingElement: Element,
  headingLevel: number
): Element | null {
  let cursor: ChildNode | null = headingElement.nextSibling;
  while (cursor) {
    if (cursor.nodeType === 1) {
      const el = cursor as Element;
      if (el.namespaceURI === W_NS && el.localName === 'sectPr') {
        return el;
      }
      if (el.namespaceURI === W_NS && el.localName === 'p') {
        const lvl = getHeadingLevel(el);
        if (lvl !== null && lvl <= headingLevel) {
          return el;
        }
      }
      // Keep any trailing DOCUMENT CONTROL banner table near end after sections
      if (el.namespaceURI === W_NS && el.localName === 'tbl') {
        const tblText = normalizeText(extractParagraphText(el)).toLowerCase();
        if (tblText.includes('document control')) {
          return el;
        }
      }
    }
    cursor = cursor.nextSibling;
  }
  return findBodySectPr(bodyEl);
}

function findBookmarkElement(xmlDoc: Document, bookmarkName: string): Element | null {
  const bStarts = xmlDoc.getElementsByTagNameNS(W_NS, 'bookmarkStart');
  const matches: Element[] = [];
  for (let i = 0; i < bStarts.length; i++) {
    const name =
      bStarts[i].getAttributeNS(W_NS, 'name') ||
      bStarts[i].getAttribute('w:name') ||
      '';
    if (name.toLowerCase() === bookmarkName.toLowerCase()) {
      matches.push(bStarts[i]);
    }
  }
  if (matches.length > 1) {
    throw new Error(`Bookmark anchor "${bookmarkName}" is not unique.`);
  }
  if (matches.length === 1) {
    let parent: Node | null = matches[0].parentNode;
    while (parent && parent.nodeType === 1) {
      const el = parent as Element;
      if (el.namespaceURI === W_NS && el.localName === 'p') {
        return el;
      }
      parent = parent.parentNode;
    }
  }
  return null;
}

export async function patchDocxPackage(
  sourceInput: Blob | ArrayBuffer | Uint8Array,
  sourceRevision: number,
  operations: DocxPatchOperationInput[]
): Promise<DocxPatchResult> {
  if (operations.length === 0) {
    throw new Error('Select at least one approved proposal to update the DOCX document.');
  }

  const sourceBytes = await toUint8Array(sourceInput);
  const zip = await JSZip.loadAsync(sourceBytes);
  const originalParts = Object.keys(zip.files).filter((n) => !zip.files[n].dir).sort();
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Invalid DOCX package: word/document.xml is missing.');
  }

  const xmlStr = await docEntry.async('string');
  const xmlDoc = parseXmlString(xmlStr);
  const bodyEl = xmlDoc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!bodyEl) {
    throw new Error('Invalid word/document.xml: missing w:body element.');
  }

  const existingBodyText = normalizeText(getAllDocumentText(xmlDoc));
  const insertedText: string[] = [];
  const appliedProposalIds: string[] = [];
  const skippedSyncIds: string[] = [];
  const idempotencyMarkers: string[] = [];

  for (const op of operations) {
    const syncMarker = `Devatless sync: ${op.meetingCode} / ${op.syncId}`;
    if (existingBodyText.includes(op.syncId) || existingBodyText.includes(syncMarker)) {
      skippedSyncIds.push(op.syncId);
      idempotencyMarkers.push(syncMarker);
      continue;
    }

    const finalTextClean = op.finalText.trim();
    if (!finalTextClean) {
      throw new Error(`Proposal "${op.proposalId}" cannot write empty text.`);
    }

    if (op.operation === 'replace_anchored_paragraph') {
      const directParagraphs = getDirectBodyParagraphs(bodyEl);
      let targetP: Element | null = null;

      // Precedence 1: Bookmark if explicitly specified
      if (op.targetAnchorId?.startsWith('bookmark:')) {
        targetP = findBookmarkElement(xmlDoc, op.targetAnchorId.slice('bookmark:'.length));
      }

      // Precedence 2 + 3: Unique heading + matching exact paragraph hash/text
      if (!targetP) {
        const heading = findHeadingParagraphIndex(directParagraphs, op.targetHeading);
        const candidates: Element[] = [];
        for (let i = heading.index + 1; i < directParagraphs.length; i++) {
          const cand = directParagraphs[i];
          const lvl = getHeadingLevel(cand);
          if (lvl !== null && lvl <= heading.level) break;
          if (normalizeText(extractParagraphText(cand))) {
            candidates.push(cand);
          }
        }

        if (op.expectedCurrentText || op.expectedParagraphHash) {
          const expectedHash =
            op.expectedParagraphHash ||
            (op.expectedCurrentText ? computeNormalizedTextHash(op.expectedCurrentText) : '');
          const matched = candidates.filter((cand) => {
            const text = extractParagraphText(cand);
            return computeNormalizedTextHash(text) === expectedHash;
          });
          if (matched.length === 0) {
            throw new Error(
              `Paragraph under "${op.targetHeading}" no longer matches the baseline snapshot (stale or modified document). Refresh and re-review before patching.`
            );
          }
          if (matched.length > 1) {
            throw new Error(
              `Multiple identical paragraphs matched under "${op.targetHeading}". Choose a unique anchor.`
            );
          }
          targetP = matched[0];
        } else if (candidates.length === 1) {
          targetP = candidates[0];
        } else {
          throw new Error(
            `Replacement under "${op.targetHeading}" requires an exact baseline paragraph text match.`
          );
        }
      }

      // Preserve existing w:pPr and first-run w:rPr while replacing text runs safely
      const existingPPr = targetP.getElementsByTagNameNS(W_NS, 'pPr')[0];
      const existingStyleId = getParagraphStyleId(targetP);
      const firstRun = targetP.getElementsByTagNameNS(W_NS, 'r')[0];
      const firstRPr = firstRun?.getElementsByTagNameNS(W_NS, 'rPr')[0] || null;

      while (targetP.firstChild) {
        targetP.removeChild(targetP.firstChild);
      }
      if (existingPPr) {
        targetP.appendChild(existingPPr);
      } else if (existingStyleId) {
        const pPr = createWElement(xmlDoc, 'pPr');
        const pStyle = createWElement(xmlDoc, 'pStyle');
        setWAttr(pStyle, 'val', existingStyleId);
        pPr.appendChild(pStyle);
        targetP.appendChild(pPr);
      }

      const newRun = createWElement(xmlDoc, 'r');
      if (firstRPr) {
        newRun.appendChild(xmlDoc.importNode(firstRPr, true));
      }
      const newT = createWElement(xmlDoc, 't');
      newT.setAttributeNS(XML_NS, 'xml:space', 'preserve');
      newT.appendChild(xmlDoc.createTextNode(finalTextClean));
      newRun.appendChild(newT);
      targetP.appendChild(newRun);

      // Add subtle traceable sync provenance line right after updated policy paragraph
      const syncCaption = createStyledTextParagraph(
        xmlDoc,
        `${syncMarker} • Approved by ${op.reviewerName} (${op.reviewerRole}) • Rev v${sourceRevision + 1}`,
        {
          colorHex: '5B6673',
          fontSizeHalfPoints: '16',
          spaceAfterTwips: '140',
        }
      );
      if (targetP.nextSibling) {
        bodyEl.insertBefore(syncCaption, targetP.nextSibling);
      } else {
        const sectPr = findBodySectPr(bodyEl);
        if (sectPr) bodyEl.insertBefore(syncCaption, sectPr);
        else bodyEl.appendChild(syncCaption);
      }

      insertedText.push(finalTextClean, syncMarker);
      appliedProposalIds.push(op.proposalId);
      idempotencyMarkers.push(syncMarker);
    } else {
      // append_after_heading or append_meeting_record
      let headingElement: Element;
      let headingLevel = 1;

      try {
        const directParagraphs = getDirectBodyParagraphs(bodyEl);
        const found = findHeadingParagraphIndex(directParagraphs, op.targetHeading);
        headingElement = found.element;
        headingLevel = found.level;
      } catch (err) {
        if (op.allowCreateUpdatesSection) {
          headingElement = ensureCustomUpdatesHeading(
            xmlDoc,
            bodyEl,
            op.targetHeading || 'Devatless Meeting Updates'
          );
          headingLevel = 1;
        } else {
          throw err;
        }
      }

      const insertBeforeEl = findInsertionPointAfterSection(bodyEl, headingElement, headingLevel);

      const headerLine = `${op.meetingCode}${op.meetingTitle ? ` — ${op.meetingTitle}` : ''}${op.meetingDate ? ` (${op.meetingDate})` : ''}`;
      const headerPara = createStyledTextParagraph(xmlDoc, headerLine, {
        bold: true,
        colorHex: '18181B',
        fontSizeHalfPoints: '21',
        spaceAfterTwips: '60',
      });

      const bodyPara = createStyledTextParagraph(xmlDoc, finalTextClean, {
        spaceAfterTwips: '80',
      });

      const metaPara = createStyledTextParagraph(
        xmlDoc,
        `${syncMarker} • Reviewed by ${op.reviewerName} (${op.reviewerRole})`,
        {
          colorHex: '5B6673',
          fontSizeHalfPoints: '16',
          spaceAfterTwips: '160',
        }
      );

      if (insertBeforeEl) {
        bodyEl.insertBefore(headerPara, insertBeforeEl);
        bodyEl.insertBefore(bodyPara, insertBeforeEl);
        bodyEl.insertBefore(metaPara, insertBeforeEl);
      } else {
        bodyEl.appendChild(headerPara);
        bodyEl.appendChild(bodyPara);
        bodyEl.appendChild(metaPara);
      }

      insertedText.push(finalTextClean, syncMarker);
      appliedProposalIds.push(op.proposalId);
      idempotencyMarkers.push(syncMarker);
    }
  }

  // Ensure w:sectPr remains final element child of w:body if present
  const sectPr = findBodySectPr(bodyEl);
  if (sectPr && sectPr !== bodyEl.lastElementChild) {
    bodyEl.appendChild(sectPr);
  }

  const serializedXml = serializeXmlDocument(xmlDoc);
  zip.file('word/document.xml', serializedXml);

  const patchedBytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    mimeType: DOCX_MIME,
  });
  const patchedBlob = uint8ArrayToBlob(patchedBytes, DOCX_MIME);

  // Re-open generated ZIP & validate XML + parts + w:sectPr + expected inserted content
  const verifyZip = await JSZip.loadAsync(patchedBytes);
  const verifiedParts = Object.keys(verifyZip.files).filter((n) => !verifyZip.files[n].dir).sort();
  if (originalParts.some((p) => !verifiedParts.includes(p))) {
    throw new Error('DOCX package validation failed: one or more original package parts were lost.');
  }

  const verifiedDocEntry = verifyZip.file('word/document.xml');
  if (!verifiedDocEntry) {
    throw new Error('DOCX package validation failed: word/document.xml missing after serialization.');
  }
  const verifiedXmlStr = await verifiedDocEntry.async('string');
  const verifiedXmlDoc = parseXmlString(verifiedXmlStr);
  const verifiedBody = verifiedXmlDoc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!verifiedBody) {
    throw new Error('DOCX validation failed: w:body missing after patch.');
  }
  const verifiedSectPr = findBodySectPr(verifiedBody);
  if (sectPr && verifiedSectPr !== verifiedBody.lastElementChild) {
    throw new Error('DOCX validation failed: w:sectPr is no longer the final body child.');
  }

  const verifiedNormText = normalizeText(getAllDocumentText(verifiedXmlDoc));
  for (const snippet of insertedText) {
    if (!verifiedNormText.includes(normalizeText(snippet))) {
      throw new Error('DOCX validation failed: expected approved content missing from saved XML.');
    }
  }

  const sha256 = await computeSha256(patchedBytes);

  return {
    blob: patchedBlob,
    bytes: patchedBytes,
    sha256,
    byteSize: patchedBytes.byteLength,
    insertedText,
    appliedProposalIds,
    skippedSyncIds,
    sourceRevision,
    idempotencyMarkers,
  };
}
