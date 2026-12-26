// Inspects and validates real OOXML (.docx) packages, bookmarks, content controls, and heading anchors.

import JSZip from 'jszip';
import { DocxAnchorInfo, DocxInspectionResult } from '../../types/livingDocs';
import {
  MAX_DOCX_BYTES,
  W_NS,
  computeNormalizedTextHash,
  computeSha256,
  normalizeText,
  parseXmlString,
  toUint8Array,
} from './docxBinaryUtils';

const UNSUPPORTED_EXTENSIONS = ['.doc', '.docm', '.dotm', '.dotx', '.rtf', '.pdf', '.odt'];

export function validateDocxFileMetadata(fileName: string, byteSize: number): string | null {
  const lower = fileName.trim().toLowerCase();
  if (!lower.endsWith('.docx')) {
    const unsupported = UNSUPPORTED_EXTENSIONS.find((ext) => lower.endsWith(ext));
    if (unsupported) {
      return `Unsupported format (${unsupported}). Only standard unencrypted .docx files are supported in this MVP.`;
    }
    return 'Invalid file type. Select a valid .docx Word document.';
  }
  if (byteSize <= 0) {
    return 'Selected file is empty (0 bytes).';
  }
  if (byteSize > MAX_DOCX_BYTES) {
    return `File exceeds the ${(MAX_DOCX_BYTES / (1024 * 1024)).toFixed(0)} MB maximum size limit.`;
  }
  return null;
}

export function extractParagraphText(pElement: Element): string {
  const tNodes = pElement.getElementsByTagNameNS(W_NS, 't');
  let out = '';
  for (let i = 0; i < tNodes.length; i++) {
    out += tNodes[i].textContent || '';
  }
  return out;
}

export function getParagraphStyleId(pElement: Element): string | undefined {
  const pPr = pElement.getElementsByTagNameNS(W_NS, 'pPr')[0];
  if (!pPr) return undefined;
  const pStyle = pPr.getElementsByTagNameNS(W_NS, 'pStyle')[0];
  return (
    pStyle?.getAttributeNS(W_NS, 'val') ||
    pStyle?.getAttribute('w:val') ||
    pStyle?.getAttribute('val') ||
    undefined
  );
}

export function getHeadingLevel(pElement: Element): number | null {
  const style = getParagraphStyleId(pElement);
  if (style) {
    const match = /^Heading([1-6])$/i.exec(style);
    if (match) return parseInt(match[1], 10);
    if (/^Title$/i.test(style)) return 0;
  }
  const pPr = pElement.getElementsByTagNameNS(W_NS, 'pPr')[0];
  const outlineLvl = pPr?.getElementsByTagNameNS(W_NS, 'outlineLvl')[0];
  const val =
    outlineLvl?.getAttributeNS(W_NS, 'val') ||
    outlineLvl?.getAttribute('w:val') ||
    outlineLvl?.getAttribute('val');
  if (val !== null && val !== undefined && /^\d+$/.test(val)) {
    const num = parseInt(val, 10);
    if (num >= 0 && num <= 5) return num + 1;
  }
  return null;
}

export function getDirectBodyParagraphs(bodyEl: Element): Element[] {
  const list: Element[] = [];
  for (let i = 0; i < bodyEl.childNodes.length; i++) {
    const node = bodyEl.childNodes[i];
    if (node.nodeType === 1) {
      const el = node as Element;
      if (el.namespaceURI === W_NS && el.localName === 'p') {
        list.push(el);
      }
    }
  }
  return list;
}

export async function inspectDocxPackage(
  input: Blob | ArrayBuffer | Uint8Array,
  fileName: string
): Promise<DocxInspectionResult> {
  const bytes = await toUint8Array(input);
  const metaError = validateDocxFileMetadata(fileName, bytes.byteLength);
  if (metaError) {
    return {
      valid: false,
      fileName,
      byteSize: bytes.byteLength,
      sha256: '',
      partNames: [],
      anchors: [],
      headings: [],
      documentText: '',
      warnings: [],
      error: metaError,
    };
  }

  // Reject OLE compound encrypted documents (magic bytes D0 CF 11 E0) cleanly before JSZip
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  ) {
    return {
      valid: false,
      fileName,
      byteSize: bytes.byteLength,
      sha256: '',
      partNames: [],
      anchors: [],
      headings: [],
      documentText: '',
      warnings: [],
      error: 'Encrypted or legacy binary OLE documents are not supported. Use an unencrypted .docx file.',
    };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch (err) {
    return {
      valid: false,
      fileName,
      byteSize: bytes.byteLength,
      sha256: '',
      partNames: [],
      anchors: [],
      headings: [],
      documentText: '',
      warnings: [],
      error: `Invalid DOCX ZIP archive: ${err instanceof Error ? err.message : 'corrupted archive'}`,
    };
  }

  const partNames = Object.keys(zip.files).filter((name) => !zip.files[name].dir).sort();
  if (!partNames.includes('[Content_Types].xml')) {
    return {
      valid: false,
      fileName,
      byteSize: bytes.byteLength,
      sha256: '',
      partNames,
      anchors: [],
      headings: [],
      documentText: '',
      warnings: [],
      error: 'Invalid DOCX package: missing [Content_Types].xml.',
    };
  }

  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    return {
      valid: false,
      fileName,
      byteSize: bytes.byteLength,
      sha256: '',
      partNames,
      anchors: [],
      headings: [],
      documentText: '',
      warnings: [],
      error: 'Invalid DOCX package: missing word/document.xml.',
    };
  }

  const warnings: string[] = [];
  if (partNames.some((p) => p.endsWith('.bin') && p.includes('vbaProject'))) {
    return {
      valid: false,
      fileName,
      byteSize: bytes.byteLength,
      sha256: '',
      partNames,
      anchors: [],
      headings: [],
      documentText: '',
      warnings: [],
      error: 'Macro-enabled packages containing vbaProject binaries are rejected.',
    };
  }

  let xmlDoc: Document;
  try {
    const xmlStr = await docEntry.async('string');
    xmlDoc = parseXmlString(xmlStr);
  } catch (err) {
    return {
      valid: false,
      fileName,
      byteSize: bytes.byteLength,
      sha256: '',
      partNames,
      anchors: [],
      headings: [],
      documentText: '',
      warnings: [],
      error: err instanceof Error ? err.message : 'Unable to parse word/document.xml.',
    };
  }

  const bodyEl = xmlDoc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!bodyEl) {
    return {
      valid: false,
      fileName,
      byteSize: bytes.byteLength,
      sha256: '',
      partNames,
      anchors: [],
      headings: [],
      documentText: '',
      warnings: [],
      error: 'Invalid word/document.xml: missing w:body element.',
    };
  }

  const allT = xmlDoc.getElementsByTagNameNS(W_NS, 't');
  const fullChunks: string[] = [];
  for (let i = 0; i < allT.length; i++) {
    const txt = allT[i].textContent;
    if (txt) fullChunks.push(txt);
  }
  const documentText = fullChunks.join(' ');

  const directParagraphs = getDirectBodyParagraphs(bodyEl);
  const headingNormCounts = new Map<string, number>();

  const rawHeadings: Array<{
    pIndex: number;
    label: string;
    norm: string;
    level: number;
    sampleText?: string;
    sampleHash?: string;
  }> = [];

  directParagraphs.forEach((p, idx) => {
    const lvl = getHeadingLevel(p);
    if (lvl !== null && lvl >= 1) {
      const label = normalizeText(extractParagraphText(p));
      if (!label) return;
      const norm = label.toLowerCase();
      headingNormCounts.set(norm, (headingNormCounts.get(norm) || 0) + 1);

      let sampleText: string | undefined;
      for (let j = idx + 1; j < directParagraphs.length; j++) {
        const nextP = directParagraphs[j];
        if (getHeadingLevel(nextP) !== null) break;
        const candidate = normalizeText(extractParagraphText(nextP));
        if (candidate) {
          sampleText = candidate;
          break;
        }
      }

      rawHeadings.push({
        pIndex: idx,
        label,
        norm,
        level: lvl,
        sampleText,
        sampleHash: sampleText ? computeNormalizedTextHash(sampleText) : undefined,
      });
    }
  });

  const anchors: DocxAnchorInfo[] = [];

  // Bookmarks
  const bookmarkNodes = xmlDoc.getElementsByTagNameNS(W_NS, 'bookmarkStart');
  const bookmarkCounts = new Map<string, number>();
  for (let i = 0; i < bookmarkNodes.length; i++) {
    const bName =
      bookmarkNodes[i].getAttributeNS(W_NS, 'name') ||
      bookmarkNodes[i].getAttribute('w:name') ||
      '';
    if (bName && bName !== '_GoBack') {
      bookmarkCounts.set(bName.toLowerCase(), (bookmarkCounts.get(bName.toLowerCase()) || 0) + 1);
    }
  }
  for (let i = 0; i < bookmarkNodes.length; i++) {
    const bName =
      bookmarkNodes[i].getAttributeNS(W_NS, 'name') ||
      bookmarkNodes[i].getAttribute('w:name') ||
      '';
    if (!bName || bName === '_GoBack') continue;
    const norm = bName.toLowerCase();
    anchors.push({
      id: `bookmark:${bName}`,
      kind: 'bookmark',
      label: bName,
      normalizedLabel: norm,
      paragraphIndex: i,
      isUnique: (bookmarkCounts.get(norm) || 0) === 1,
    });
  }

  // Content controls (<w:sdt>)
  const sdtNodes = xmlDoc.getElementsByTagNameNS(W_NS, 'sdt');
  for (let i = 0; i < sdtNodes.length; i++) {
    const tagEl = sdtNodes[i].getElementsByTagNameNS(W_NS, 'tag')[0];
    const tagVal =
      tagEl?.getAttributeNS(W_NS, 'val') || tagEl?.getAttribute('w:val') || '';
    if (!tagVal) continue;
    const textSample = normalizeText(extractParagraphText(sdtNodes[i]));
    anchors.push({
      id: `sdt:${tagVal}`,
      kind: 'content-control',
      label: tagVal,
      normalizedLabel: tagVal.toLowerCase(),
      paragraphIndex: i,
      isUnique: true,
      sampleParagraphText: textSample || undefined,
      sampleParagraphHash: textSample ? computeNormalizedTextHash(textSample) : undefined,
    });
  }

  const headings: DocxAnchorInfo[] = rawHeadings.map((h) => ({
    id: `heading:${h.norm}:${h.pIndex}`,
    kind: 'heading',
    label: h.label,
    normalizedLabel: h.norm,
    level: h.level,
    paragraphIndex: h.pIndex,
    isUnique: (headingNormCounts.get(h.norm) || 0) === 1,
    sampleParagraphText: h.sampleText,
    sampleParagraphHash: h.sampleHash,
  }));

  anchors.push(...headings);

  if (headings.length === 0) {
    warnings.push(
      'No Heading styles detected. Existing sections cannot be replaced automatically; append updates may target a created Devatless Meeting Updates heading.'
    );
  }

  const sha256 = await computeSha256(bytes);

  return {
    valid: true,
    fileName,
    byteSize: bytes.byteLength,
    sha256,
    partNames,
    anchors,
    headings,
    documentText,
    warnings,
  };
}
