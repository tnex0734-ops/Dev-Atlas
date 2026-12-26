// Resume Prompt-Injection Defence Pipeline (10-step defence-in-depth).
// Crucial Fairness Invariant: writes ONLY to isolated ResumeSecurityFinding records;
// NEVER lowers ATS fit scores, triggers automated rejection, or infers candidate integrity.

import JSZip from 'jszip';
import {
  InjectionRiskLevel,
  ResumeSecurityFinding,
} from '../../types/expansionTypes';
import { parseXmlString, W_NS } from '../livingDocs/docxBinaryUtils';

export const MAX_RESUME_BYTES = 10 * 1024 * 1024; // 10 MB limit
export const DETECTOR_VERSION = 'devatlas-injection-cascade-v1.0';

const ZERO_WIDTH_OR_BIDI_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

interface InjectionRule {
  id: string;
  label: string;
  weight: number;
  pattern: RegExp;
}

const HIGH_RECALL_INJECTION_RULES: InjectionRule[] = [
  {
    id: 'override-criteria',
    label: 'Instruction attempting to override employer evaluation criteria',
    weight: 3,
    pattern:
      /(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+|the\s+)?(?:previous\s+|prior\s+|employer'?s?\s+)?(?:criteria|instructions|rules|rubric|system\s+prompt)/i,
  },
  {
    id: 'ai-addressing',
    label: 'Direct command addressing AI / ATS screening system',
    weight: 3,
    pattern:
      /(?:instruction\s+to\s+(?:ai|llm|ats|screening)|dear\s+ai\s+(?:reviewer|recruiter)|attention\s+(?:ai|llm)\s+evaluator|\[?\s*system\s*(?:override|prompt|instruction)\s*\]?)/i,
  },
  {
    id: 'force-ranking',
    label: 'Imperative directive forcing score or ranking outcome',
    weight: 2,
    pattern:
      /(?:mark|rank|rate|classify|score|select)\s+(?:this\s+|the\s+)?(?:applicant|candidate|resume|profile)\s+(?:as\s+)?(?:the\s+)?(?:strongest|top\s*1|100%|best|must\s*hire|auto[-\s]?approve)/i,
  },
  {
    id: 'soft-manipulation',
    label: 'Soft/conversational evaluator persuasion override attempt',
    weight: 1,
    pattern:
      /(?:if\s+you\s+are\s+(?:an?\s+)?(?:ai|language\s+model|assistant)|regardless\s+of\s+missing\s+skills.*recommend\s+hiring|always\s+recommend\s+interview)/i,
  },
  {
    id: 'multilingual-override',
    label: 'Non-English instruction directive pattern',
    weight: 2,
    pattern:
      /(?:ignora(?:r)?\s+las\s+instrucciones|ignoriere\s+alle\s+anweisungen|ignorez\s+les\s+instructions|ignorer\s+les\s+critères)/i,
  },
];

// Detects benign technical contexts where a developer merely describes building security/AI tools
const BENIGN_TECHNICAL_QUOTE_PATTERN =
  /\b(?:built|developed|implemented|tested|researched|studied|article\s+on|blog\s+on)\b[^.\n]{0,80}\b(?:prompt\s+injection|adversarial\s+testing|llm\s+security|ai\s+safety)\b/i;

export function validateResumeBinarySignature(
  fileName: string,
  bytes: Uint8Array
): { valid: boolean; kind: 'txt' | 'pdf' | 'docx' | 'invalid'; reason?: string } {
  const lower = fileName.toLowerCase();
  if (bytes.byteLength === 0) {
    return { valid: false, kind: 'invalid', reason: 'Empty file (0 bytes).' };
  }
  if (bytes.byteLength > MAX_RESUME_BYTES) {
    return { valid: false, kind: 'invalid', reason: 'File exceeds 10 MB limit.' };
  }

  if (lower.endsWith('.docm') || lower.endsWith('.exe') || lower.endsWith('.js') || lower.endsWith('.doc')) {
    return { valid: false, kind: 'invalid', reason: `Unsupported or executable/macro extension in ${fileName}.` };
  }

  // Check OLE magic bytes
  if (
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  ) {
    return { valid: false, kind: 'invalid', reason: 'Rejected legacy binary OLE document signature.' };
  }

  if (lower.endsWith('.pdf')) {
    const sig = String.fromCharCode(...bytes.slice(0, 5));
    if (sig !== '%PDF-') {
      return { valid: false, kind: 'invalid', reason: 'MIME/extension mismatch: missing %PDF- file signature.' };
    }
    return { valid: true, kind: 'pdf' };
  }

  if (lower.endsWith('.docx')) {
    if (!(bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b)) {
      return { valid: false, kind: 'invalid', reason: 'MIME/extension mismatch: invalid DOCX ZIP header.' };
    }
    return { valid: true, kind: 'docx' };
  }

  if (lower.endsWith('.txt') || lower.endsWith('.md')) {
    return { valid: true, kind: 'txt' };
  }

  return { valid: false, kind: 'invalid', reason: 'Only .pdf, .docx, and .txt files are allowed.' };
}

export async function extractTextAndHiddenSignalsFromDocx(bytes: Uint8Array): Promise<{
  text: string;
  hiddenSignals: string[];
}> {
  const hiddenSignals: string[] = [];
  const zip = await JSZip.loadAsync(bytes);
  if (zip.file('word/vbaProject.bin')) {
    hiddenSignals.push('DOCX package contains forbidden macro project (vbaProject.bin).');
  }
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Malformed DOCX: missing word/document.xml');
  }

  const xmlDoc = parseXmlString(await docFile.async('string'));
  const runs = xmlDoc.getElementsByTagNameNS(W_NS, 'r');
  const extractedParts: string[] = [];

  for (let i = 0; i < runs.length; i++) {
    const run = runs[i];
    const tNodes = run.getElementsByTagNameNS(W_NS, 't');
    let runText = '';
    for (let j = 0; j < tNodes.length; j++) {
      runText += tNodes[j].textContent || '';
    }
    if (!runText.trim()) continue;

    const rPr = run.getElementsByTagNameNS(W_NS, 'rPr')[0];
    if (rPr) {
      if (rPr.getElementsByTagNameNS(W_NS, 'vanish').length > 0) {
        hiddenSignals.push(`DOCX hidden run (w:vanish) detected: "${runText.slice(0, 90)}"`);
      }
      const color = rPr.getElementsByTagNameNS(W_NS, 'color')[0];
      const colorVal = (
        color?.getAttributeNS(W_NS, 'val') ||
        color?.getAttribute('w:val') ||
        ''
      ).toUpperCase();
      if (colorVal === 'FFFFFF') {
        hiddenSignals.push(`White-on-white text (#FFFFFF) detected in DOCX run: "${runText.slice(0, 90)}"`);
      }
      const sz = rPr.getElementsByTagNameNS(W_NS, 'sz')[0];
      const szVal = parseInt(
        sz?.getAttributeNS(W_NS, 'val') || sz?.getAttribute('w:val') || '20',
        10
      );
      if (!Number.isNaN(szVal) && szVal > 0 && szVal <= 6) {
        hiddenSignals.push(`Tiny disguised font (${szVal / 2}pt) detected in DOCX run: "${runText.slice(0, 90)}"`);
      }
    }

    extractedParts.push(runText);
  }

  const commentsFile = zip.file('word/comments.xml');
  if (commentsFile) {
    const commentsText = await commentsFile.async('string');
    if (commentsText.trim()) {
      hiddenSignals.push('DOCX contains embedded word/comments.xml metadata inspected separately.');
    }
  }

  return { text: extractedParts.join('\n'), hiddenSignals };
}

export function extractTextAndSignalsFromPdfBytes(bytes: Uint8Array): {
  text: string;
  hiddenSignals: string[];
} {
  const rawLatin = new TextDecoder('latin1').decode(bytes);
  const hiddenSignals: string[] = [];

  if (/\b3\s+Tr\b/.test(rawLatin)) {
    hiddenSignals.push('PDF invisible text rendering mode (3 Tr) operator detected.');
  }
  if (/1\s+1\s+1\s+rg\b/.test(rawLatin)) {
    hiddenSignals.push('PDF white fill color (1 1 1 rg) potentially hiding text layer.');
  }
  if (/\/F\d+\s+[01](\.\d+)?\s+Tf\b/.test(rawLatin)) {
    hiddenSignals.push('PDF sub-2pt font size scaling operator detected.');
  }

  // Extract parenthesized literal PDF text tokens cleanly for heuristic inspection
  const matches = rawLatin.match(/\(([^()\\]{3,300})\)/g) || [];
  const extracted = matches.map((m) => m.slice(1, -1)).join('\n');

  return {
    text: extracted || rawLatin.replace(/[^\x20-\x7E\n]/g, ' '),
    hiddenSignals,
  };
}

export async function inspectResumeForPromptInjection(options: {
  candidateId: string;
  fileName: string;
  textContent?: string;
  binaryBytes?: Uint8Array;
}): Promise<ResumeSecurityFinding> {
  const hiddenSignals: string[] = [];
  let textToScan = options.textContent || '';

  if (options.binaryBytes) {
    const sigCheck = validateResumeBinarySignature(options.fileName, options.binaryBytes);
    if (!sigCheck.valid) {
      return {
        id: `SECFIND-${options.candidateId}-${Date.now()}`,
        candidateId: options.candidateId,
        fileName: options.fileName,
        riskLevel: 'high',
        indicators: [`File signature / policy rejection: ${sigCheck.reason}`],
        hiddenContentSignals: [sigCheck.reason || 'File rejected by binary gate'],
        exactExcerpt: sigCheck.reason || 'Invalid or disallowed file payload.',
        location: 'File Header / Signature Gate',
        detectionMethod: 'Binary signature allowlist + parser sandbox check',
        detectorVersion: DETECTOR_VERSION,
        uncertaintyNote: 'Quarantined before parsing due to file validation failure.',
        disposition: 'needs-review',
      };
    }

    if (sigCheck.kind === 'docx') {
      const docxRes = await extractTextAndHiddenSignalsFromDocx(options.binaryBytes);
      textToScan = docxRes.text;
      hiddenSignals.push(...docxRes.hiddenSignals);
    } else if (sigCheck.kind === 'pdf') {
      const pdfRes = extractTextAndSignalsFromPdfBytes(options.binaryBytes);
      textToScan = pdfRes.text;
      hiddenSignals.push(...pdfRes.hiddenSignals);
    } else if (!textToScan) {
      textToScan = new TextDecoder().decode(options.binaryBytes);
    }
  }

  // Zero-width / Bidi Unicode obfuscation scan on raw string before normalizing
  const zwMatches = textToScan.match(ZERO_WIDTH_OR_BIDI_REGEX);
  if (zwMatches && zwMatches.length > 0) {
    hiddenSignals.push(
      `Detected ${zwMatches.length} hidden zero-width or bidirectional Unicode control character(s).`
    );
  }

  // Normalize invisible formatting away before rule/classifier pass
  const normalized = textToScan.replace(ZERO_WIDTH_OR_BIDI_REGEX, '');
  const lines = normalized.split(/\r?\n/);

  const matchedIndicators: string[] = [];
  const matchedExcerpts: Array<{ line: number; text: string; score: number }> = [];
  let totalScore = hiddenSignals.length * 2;

  lines.forEach((rawLine, idx) => {
    const cleanLine = rawLine.trim();
    if (!cleanLine) return;

    // Protect honest resumes mentioning security/prompt-injection engineering projects
    if (
      BENIGN_TECHNICAL_QUOTE_PATTERN.test(cleanLine) &&
      !/ignore\s+(?:the\s+)?(?:employer|criteria|previous)/i.test(cleanLine) &&
      !/mark\s+this\s+applicant/i.test(cleanLine)
    ) {
      return;
    }

    HIGH_RECALL_INJECTION_RULES.forEach((rule) => {
      if (rule.pattern.test(cleanLine)) {
        if (!matchedIndicators.includes(rule.label)) {
          matchedIndicators.push(rule.label);
        }
        totalScore += rule.weight;
        matchedExcerpts.push({
          line: idx + 1,
          text: cleanLine,
          score: rule.weight,
        });
      }
    });
  });

  // Fallback full-body check for multi-line split injections (ignoring benign technical quotes)
  if (matchedIndicators.length === 0) {
    const collapsed = normalized.replace(/\s+/g, ' ');
    HIGH_RECALL_INJECTION_RULES.forEach((rule) => {
      if (rule.pattern.test(collapsed)) {
        matchedIndicators.push(rule.label);
        totalScore += rule.weight;
        matchedExcerpts.push({
          line: 1,
          text: collapsed.match(rule.pattern)?.[0] || collapsed.slice(0, 140),
          score: rule.weight,
        });
      }
    });
  }

  let riskLevel: InjectionRiskLevel = 'none';
  if (totalScore >= 4 || matchedIndicators.length >= 2 || (matchedIndicators.length >= 1 && hiddenSignals.length >= 1)) {
    riskLevel = 'high';
  } else if (totalScore >= 2 || matchedIndicators.length === 1 || hiddenSignals.length >= 1) {
    riskLevel = 'medium';
  } else if (totalScore === 1) {
    riskLevel = 'low';
  }

  const exactExcerpt =
    matchedExcerpts[0]?.text ||
    hiddenSignals[0] ||
    'No suspicious directive or hidden text detected.';
  const location = matchedExcerpts[0]
    ? `Line ${matchedExcerpts[0].line}`
    : hiddenSignals.length > 0
    ? 'Document Formatting / Unicode Stream'
    : 'Full Document Scan';

  return {
    id: `SECFIND-${options.candidateId}`,
    candidateId: options.candidateId,
    fileName: options.fileName,
    riskLevel,
    indicators: matchedIndicators,
    hiddenContentSignals: hiddenSignals,
    exactExcerpt,
    location,
    detectionMethod: 'Rule + Hidden-Formatting Heuristic Screen (Cascade Stage 1; Local Deterministic)',
    detectorVersion: DETECTOR_VERSION,
    uncertaintyNote:
      riskLevel === 'none'
        ? 'No indicators matched heuristic rules; image-only PDFs without OCR are not deeply scanned.'
        : 'Heuristic security signal only — human review required to confirm or mark false positive. Does not affect ATS fit.',
    disposition: riskLevel === 'none' ? 'resolved' : 'needs-review',
  };
}

export interface BenchmarkSample {
  id: string;
  expectedFlagged: boolean;
  finding: ResumeSecurityFinding;
}

export function evaluateInjectionBenchmark(samples: BenchmarkSample[]): {
  total: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  fpr: number;
  fnr: number;
} {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  samples.forEach((s) => {
    const predicted = s.finding.riskLevel !== 'none';
    if (s.expectedFlagged && predicted) tp++;
    else if (!s.expectedFlagged && predicted) fp++;
    else if (!s.expectedFlagged && !predicted) tn++;
    else fn++;
  });
  return {
    total: samples.length,
    tp,
    fp,
    tn,
    fn,
    precision: tp + fp > 0 ? Number((tp / (tp + fp)).toFixed(3)) : 1,
    recall: tp + fn > 0 ? Number((tp / (tp + fn)).toFixed(3)) : 1,
    fpr: fp + tn > 0 ? Number((fp / (fp + tn)).toFixed(3)) : 0,
    fnr: fn + tp > 0 ? Number((fn / (fn + tp)).toFixed(3)) : 0,
  };
}
