// Binary, Blob, SHA-256, and OOXML namespace utilities shared across browser and Node/jsdom tests.

export const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export const XML_NS = 'http://www.w3.org/XML/1998/namespace';
export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const MAX_DOCX_BYTES = 20 * 1024 * 1024; // 20 MB default demo safety limit

export async function toUint8Array(input: Blob | ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  if (input instanceof Uint8Array) {
    return new Uint8Array(input);
  }
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  if (typeof (input as Blob).arrayBuffer === 'function') {
    const ab = await (input as Blob).arrayBuffer();
    return new Uint8Array(ab);
  }
  if (typeof Response !== 'undefined') {
    const ab = await new Response(input as Blob).arrayBuffer();
    return new Uint8Array(ab);
  }
  throw new Error('Unable to read DOCX binary payload in current runtime.');
}

export function uint8ArrayToBlob(bytes: Uint8Array, mimeType: string = DOCX_MIME): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: mimeType });
}

export async function computeSha256(input: Uint8Array | ArrayBuffer | Blob): Promise<string> {
  const bytes = await toUint8Array(input);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const bufferCopy = new Uint8Array(bytes.byteLength);
    bufferCopy.set(bytes);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bufferCopy.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback pure-JS FNV+length hash only if WebCrypto subtle is absent in an unusual test harness
  return computeNormalizedTextHash(Array.from(bytes.slice(0, 4096)).join(','));
}

export function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function computeNormalizedTextHash(text: string): string {
  const norm = normalizeText(text);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < norm.length; i++) {
    const c = norm.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i) & 0xffff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}:${norm.length}`;
}

export function sanitizeDocxFileName(fileName: string): string {
  const trimmed = fileName.trim().replace(/[/\\?%*:|"<>]/g, '_');
  return trimmed || 'Living_Document.docx';
}

export function buildRevisionDownloadName(fileName: string, revision: number): string {
  const clean = sanitizeDocxFileName(fileName);
  const withoutExt = clean.replace(/\.docx$/i, '').replace(/_v\d+$/i, '');
  return `${withoutExt}_v${revision}.docx`;
}

export function parseXmlString(xml: string): Document {
  if (typeof DOMParser === 'undefined') {
    throw new Error('XML DOMParser is not available in this environment.');
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  const parserErrors = doc.getElementsByTagName('parsererror');
  if (parserErrors.length > 0) {
    throw new Error(`Invalid XML in word/document.xml: ${parserErrors[0].textContent || 'parse error'}`);
  }
  return doc;
}

export function serializeXmlDocument(doc: Document): string {
  if (typeof XMLSerializer === 'undefined') {
    throw new Error('XMLSerializer is not available in this environment.');
  }
  const raw = new XMLSerializer().serializeToString(doc);
  if (raw.startsWith('<?xml')) {
    return raw;
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${raw}`;
}
