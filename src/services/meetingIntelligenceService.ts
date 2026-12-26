// DevAtlas Meeting Intelligence Pipeline
// Implements an 11-stage deterministic + optional LLM-enhanced pipeline reusing aiService.ts.
// Strict truthfulness guarantees:
// - Never invents speaker identities, owners, deadlines, or decisions.
// - Separates confirmed decisions from proposals/suggestions and unresolved matters.
// - Preserves original transcript separately from AI-generated interpretations.
// - Validates all structured outputs and source segment IDs.
// - Never logs full transcript content to the console.

import {
  MeetingActionItem,
  MeetingDecisionItem,
  MeetingDiscussionPoint,
  MeetingIntelligenceReport,
  MeetingNextStep,
  MeetingParticipant,
  MeetingPipelineStage,
  MeetingTopicSummary,
  MeetingType,
  MeetingUnresolvedItem,
  SpeakerContributionSummary,
  TranscriptSegment,
} from '../types';
import { AIProviderConfig } from '../types/aiTypes';
import { sendAIRequest } from './aiService';

export interface MeetingAnalysisInput {
  title: string;
  description?: string;
  meetingType?: MeetingType;
  projectOrTeam?: string;
  date?: string;
  durationMinutes?: number;
  participants?: MeetingParticipant[];
  rawTranscript: string;
  fileName?: string;
  existingSegments?: TranscriptSegment[]; // Optional override when user edited speaker labels
  useExternalAI?: boolean;
  providerConfig?: AIProviderConfig;
}

export interface MeetingAnalysisResult {
  segments: TranscriptSegment[];
  participants: MeetingParticipant[];
  decisions: MeetingDecisionItem[];
  actionItems: MeetingActionItem[];
  discussionPoints: MeetingDiscussionPoint[];
  unresolvedQuestions: string[];
  summary: string;
  report: MeetingIntelligenceReport;
  durationEstimateMinutes: number;
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have',
  'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'can',
  'may', 'might', 'must', 'shall', 'this', 'that', 'these', 'those', 'it', 'its',
  'we', 'our', 'us', 'they', 'them', 'their', 'you', 'your', 'i', 'me', 'my',
  'not', 'no', 'so', 'if', 'then', 'than', 'also', 'just', 'very', 'into', 'about',
  'up', 'out', 'all', 'any', 'some', 'more', 'most', 'need', 'needs', 'make', 'get',
]);

const NON_PERSON_OWNER_WORDS = new Set([
  'we', 'someone', 'somebody', 'everyone', 'everybody', 'anyone', 'anybody', 'nobody',
  'team', 'teams', 'they', 'it', 'this', 'that', 'all', 'group', 'engineering',
  'product', 'design', 'qa', 'ops', 'security', 'marketing', 'sales', 'stakeholders',
  'leadership', 'users', 'customers', 'backend', 'frontend', 'mobile', 'action', 'todo',
  'decision', 'note', 'topic', 'next', 'maybe', 'probably', 'please', 'let',
]);

const TECHNICAL_KEYWORDS = [
  'api', 'architecture', 'backend', 'bundle', 'cache', 'caching', 'ci', 'cloudflare',
  'cookie', 'database', 'deployment', 'encryption', 'endpoint', 'frontend', 'graphql',
  'idempotency', 'latency', 'localstorage', 'middleware', 'migration', 'oauth',
  'payload', 'persistence', 'postgres', 'redis', 'refactor', 'responsive', 'rest',
  'saml', 'schema', 'security', 'session', 'sql', 'sqlite', 'sso', 'state', 'storage',
  'token', 'typescript', 'validation', 'viewport', 'webhook', 'wireframe',
];

// ---------------------------------------------------------------------------
// Utility Helpers
// ---------------------------------------------------------------------------

export function slugifySpeakerId(name: string): string {
  const clean = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `spk-${clean || 'unknown'}`;
}

export function normalizeTimestamp(raw: string | undefined | null): {
  label: string;
  seconds: number | null;
  isValid: boolean;
} {
  if (!raw || !raw.trim()) {
    return { label: 'Unstamped', seconds: null, isValid: true };
  }

  let cleaned = raw.trim().replace(/^[\[(]|[\])]$/g, '').replace(/[,.]\d+$/, '').trim();
  const ampmMatch = cleaned.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (ampmMatch) {
    let h = parseInt(ampmMatch[1], 10);
    const m = parseInt(ampmMatch[2], 10);
    const s = ampmMatch[3] ? parseInt(ampmMatch[3], 10) : 0;
    const period = ampmMatch[4].toUpperCase();
    if (h < 1 || h > 12 || m > 59 || s > 59) {
      return { label: 'Unstamped', seconds: null, isValid: false };
    }
    if (period === 'PM' && h !== 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    const label = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}${s ? `:${String(s).padStart(2, '0')}` : ''}`;
    return { label, seconds: h * 3600 + m * 60 + s, isValid: true };
  }

  const hmsMatch = cleaned.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
  if (hmsMatch) {
    const h = parseInt(hmsMatch[1], 10);
    const m = parseInt(hmsMatch[2], 10);
    const s = parseInt(hmsMatch[3], 10);
    if (h > 23 || m > 59 || s > 59) {
      return { label: 'Unstamped', seconds: null, isValid: false };
    }
    const label = h > 0
      ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return { label, seconds: h * 3600 + m * 60 + s, isValid: true };
  }

  const msMatch = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (msMatch) {
    const a = parseInt(msMatch[1], 10);
    const b = parseInt(msMatch[2], 10);
    // Treat valid clock HH:MM or MM:SS where both < 60 (or hour <= 23)
    if (a > 59 || b > 59) {
      return { label: 'Unstamped', seconds: null, isValid: false };
    }
    return {
      label: `${String(a).padStart(2, '0')}:${String(b).padStart(2, '0')}`,
      seconds: a * 60 + b,
      isValid: true,
    };
  }

  return { label: 'Unstamped', seconds: null, isValid: false };
}

function stripOuterQuotes(text: string): string {
  const t = text.trim();
  if (
    (t.startsWith('"') && t.endsWith('"') && t.length > 2) ||
    (t.startsWith('\u201c') && t.endsWith('\u201d') && t.length > 2)
  ) {
    return t.slice(1, -1).trim();
  }
  return t;
}

function tokenizeSignificant(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w))
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const word of a) {
    if (b.has(word)) intersection++;
  }
  return intersection / (a.size + b.size - intersection);
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z\u201c"0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
}

function truncateSentence(text: string, max = 140): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + '…';
}

function extractRoleAndName(rawHeader: string): {
  name: string;
  role?: string;
  affiliation?: string;
  confidence: 'explicit' | 'unknown';
} {
  let cleaned = rawHeader.replace(/^<v\s+/i, '').replace(/>$/, '').replace(/:\s*$/, '').trim();
  let role: string | undefined;
  let affiliation: string | undefined;

  const parenMatch = cleaned.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (parenMatch) {
    cleaned = parenMatch[1].trim();
    const roleRaw = parenMatch[2].trim();
    const affSplit = roleRaw.split(/[,@/]\s*/);
    role = affSplit[0].trim();
    if (affSplit.length > 1) {
      affiliation = affSplit.slice(1).join(', ').trim();
    }
  }

  // Handle "Speaker 1" / "Unknown Speaker" honestly
  if (/^(unknown\s+speaker|speaker\s+\d+|unidentified)$/i.test(cleaned)) {
    return { name: cleaned, role, affiliation, confidence: 'unknown' };
  }

  return { name: cleaned, role, affiliation, confidence: 'explicit' };
}

function isLikelySpeakerLabel(candidate: string): boolean {
  const t = candidate.trim();
  if (!t || t.length < 2 || t.length > 52) return false;
  const lower = t.toLowerCase();
  const nonSpeakerPrefixes = [
    'action', 'action item', 'todo', 'decision', 'technical decision', 'verbal agreement',
    'agreement', 'topic', 'note', 'notes', 'summary', 'outcome', 'question', 'risk',
    'blocker', 'dependency', 'next step', 'meeting', 'date', 'agenda', 'http', 'https',
    'webvtt', 'attendees', 'participants', 'title', 'duration',
  ];
  if (nonSpeakerPrefixes.some((p) => lower === p || lower.startsWith(`${p}:`))) return false;
  if (/^\d+$/.test(t)) return false;
  if (/[.!?]/.test(t.replace(/\([^)]*\)/g, ''))) return false;
  // Allow "Speaker 1", "Unknown Speaker", or capitalized names up to 5 words
  const baseName = t.replace(/\([^)]*\)/g, '').trim();
  const words = baseName.split(/\s+/);
  if (words.length > 5) return false;
  return /^[A-Z]/.test(baseName);
}

// ---------------------------------------------------------------------------
// Stage 2: Normalize Transcript Structure (Multi-Format)
// ---------------------------------------------------------------------------

export function parseTranscriptToSegments(
  rawTranscript: string,
  metadataParticipants: MeetingParticipant[] = [],
  fileName?: string
): { segments: TranscriptSegment[]; warnings: string[]; invalidTimestamps: number } {
  const warnings: string[] = [];
  let invalidTimestamps = 0;
  const segments: TranscriptSegment[] = [];

  if (!rawTranscript || !rawTranscript.trim()) {
    return { segments: [], warnings: ['No transcript content was provided.'], invalidTimestamps: 0 };
  }

  const trimmed = rawTranscript.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();

  // Build quick metadata role lookup
  const roleLookup = new Map<string, MeetingParticipant>();
  metadataParticipants.forEach((p) => {
    if (p.name?.trim()) {
      roleLookup.set(p.name.trim().toLowerCase(), p);
      const first = p.name.trim().split(/\s+/)[0].toLowerCase();
      if (first.length > 2 && !roleLookup.has(first)) {
        roleLookup.set(first, p);
      }
    }
  });

  const enrichParticipant = (name: string, inlineRole?: string, inlineAff?: string) => {
    const exact = roleLookup.get(name.toLowerCase());
    const first = name.split(/\s+/)[0]?.toLowerCase();
    const firstMatch = first ? roleLookup.get(first) : undefined;
    // Match by first name only if unambiguous (only one participant with that first name)
    const firstMatchesCount = metadataParticipants.filter(
      (p) => p.name.split(/\s+/)[0]?.toLowerCase() === first
    ).length;
    const matched = exact || (firstMatchesCount === 1 ? firstMatch : undefined);
    return {
      speakerRole: inlineRole || (matched?.role && matched.role !== 'Team Contributor' ? matched.role : undefined),
      speakerAffiliation: inlineAff || matched?.affiliation,
    };
  };

  let segIndex = 1;
  const pushSegment = (
    speakerName: string,
    content: string,
    rawTs?: string,
    inlineRole?: string,
    inlineAff?: string,
    confidence: 'explicit' | 'inferred' | 'unknown' = 'explicit'
  ) => {
    const cleanContent = stripOuterQuotes(content.replace(/\s+/g, ' ').trim());
    if (!cleanContent) return;

    const ts = normalizeTimestamp(rawTs);
    if (!ts.isValid) {
      invalidTimestamps++;
    }

    const finalSpeaker = speakerName.trim() || 'Unknown Speaker';
    const finalConfidence: 'explicit' | 'inferred' | 'unknown' =
      /^(unknown\s+speaker|speaker\s+\d+|unidentified)$/i.test(finalSpeaker) ? 'unknown' : confidence;

    const enriched = enrichParticipant(finalSpeaker, inlineRole, inlineAff);

    segments.push({
      id: `seg-${String(segIndex++).padStart(3, '0')}`,
      speakerId: slugifySpeakerId(finalSpeaker),
      speakerName: finalSpeaker,
      speakerRole: enriched.speakerRole,
      speakerAffiliation: enriched.speakerAffiliation,
      timestamp: ts.label,
      timestampSeconds: ts.seconds,
      content: cleanContent,
      speakerConfidence: finalConfidence,
      linkedInsightIds: [],
    });
  };

  // Format A: JSON transcript (.json or JSON object/array)
  if (
    (fileName?.toLowerCase().endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) &&
    (trimmed.startsWith('[') || trimmed.startsWith('{'))
  ) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.segments)
        ? parsed.segments
        : Array.isArray(parsed?.transcript)
        ? parsed.transcript
        : null;
      if (list) {
        for (const entry of list) {
          if (entry && typeof entry === 'object') {
            const text = String(entry.content ?? entry.text ?? entry.utterance ?? '').trim();
            if (!text) continue;
            const rawSpk = String(entry.speaker ?? entry.speakerName ?? entry.author ?? 'Unknown Speaker').trim();
            const rawRole = entry.role ?? entry.speakerRole;
            const rawAff = entry.affiliation ?? entry.speakerAffiliation;
            const rawTs = entry.timestamp ?? entry.time ?? entry.start;
            pushSegment(
              rawSpk,
              text,
              rawTs ? String(rawTs) : undefined,
              rawRole ? String(rawRole) : undefined,
              rawAff ? String(rawAff) : undefined,
              rawSpk === 'Unknown Speaker' ? 'unknown' : 'explicit'
            );
          }
        }
        if (segments.length > 0) {
          if (invalidTimestamps > 0) {
            warnings.push(`${invalidTimestamps} invalid timestamp(s) were normalized to "Unstamped".`);
          }
          return { segments, warnings, invalidTimestamps };
        }
      }
    } catch {
      warnings.push('Input looked like JSON but could not be parsed; processed as plain text transcript.');
    }
  }

  // Format B: WebVTT / SRT subtitle transcripts
  if (/^WEBVTT/i.test(trimmed) || /\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(trimmed)) {
    const blocks = trimmed.split(/\n{2,}/);
    for (const block of blocks) {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0 || /^WEBVTT/i.test(lines[0]) || /^NOTE\b/i.test(lines[0])) continue;
      const arrowIdx = lines.findIndex((l) => l.includes('-->'));
      if (arrowIdx === -1) continue;
      const startRaw = lines[arrowIdx].split('-->')[0].trim();
      const bodyText = lines.slice(arrowIdx + 1).join(' ').trim();
      if (!bodyText) continue;

      const vTagMatch = bodyText.match(/^<v\s+([^>]+)>(.*)$/i);
      if (vTagMatch) {
        const info = extractRoleAndName(vTagMatch[1]);
        const cleaned = vTagMatch[2].replace(/<\/v>/gi, '').trim();
        pushSegment(info.name, cleaned, startRaw, info.role, info.affiliation, info.confidence);
        continue;
      }

      const inlineSpk = bodyText.match(/^([^:]{2,48}):\s*(.+)$/);
      if (inlineSpk && isLikelySpeakerLabel(inlineSpk[1])) {
        const info = extractRoleAndName(inlineSpk[1]);
        pushSegment(info.name, inlineSpk[2], startRaw, info.role, info.affiliation, info.confidence);
      } else {
        pushSegment('Unknown Speaker', bodyText, startRaw, undefined, undefined, 'unknown');
      }
    }
    if (segments.length > 0) {
      if (invalidTimestamps > 0) {
        warnings.push(`${invalidTimestamps} invalid timestamp(s) were normalized to "Unstamped".`);
      }
      return { segments, warnings, invalidTimestamps };
    }
  }

  // Format C: Line-by-line multi-format parser (handles inline dash, bracketed timestamps, Meet multi-line, Zoom, Teams, plain text)
  const rawLines = trimmed.split('\n');
  let pendingTimestamp: string | undefined;
  let pendingSpeaker: { name: string; role?: string; affiliation?: string; confidence: 'explicit' | 'unknown' } | null = null;
  let activeContentLines: string[] = [];

  const flushPending = () => {
    if (activeContentLines.length > 0) {
      const joined = activeContentLines.join(' ').trim();
      if (pendingSpeaker) {
        pushSegment(
          pendingSpeaker.name,
          joined,
          pendingTimestamp,
          pendingSpeaker.role,
          pendingSpeaker.affiliation,
          pendingSpeaker.confidence
        );
      } else {
        pushSegment('Unknown Speaker', joined, pendingTimestamp, undefined, undefined, 'unknown');
      }
      activeContentLines = [];
      pendingSpeaker = null;
    }
  };

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i].trim();
    if (!line) {
      if (activeContentLines.length > 0) {
        flushPending();
      }
      continue;
    }

    // Standalone topic header — emit notice via context lines only if not empty
    if (/^(?:###|topic:|agenda:)/i.test(line)) {
      flushPending();
      continue;
    }

    // Standalone timestamp line (Google Meet format: "09:30 AM" or "10:02")
    if (/^\[?\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?\]?$/i.test(line)) {
      flushPending();
      pendingTimestamp = line;
      continue;
    }

    // Pattern 1: "10:02 — Sarah (Product Manager): Content" OR "10:02 - Sarah (Product Manager)" (header only)
    const tsDashSpeaker = line.match(
      /^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)\]?\s*(?:\u2014|\u2013|-|\|)\s*([^:]{2,56}?)(?::\s*(.+))?$/i
    );
    if (tsDashSpeaker && isLikelySpeakerLabel(tsDashSpeaker[2])) {
      flushPending();
      pendingTimestamp = tsDashSpeaker[1];
      const info = extractRoleAndName(tsDashSpeaker[2]);
      if (tsDashSpeaker[3] !== undefined && tsDashSpeaker[3].trim()) {
        pushSegment(info.name, tsDashSpeaker[3], pendingTimestamp, info.role, info.affiliation, info.confidence);
      } else {
        pendingSpeaker = info;
      }
      continue;
    }

    // Pattern 2: "[00:01:15] Sarah (PM): Content" OR "00:01:15 Sarah Jenkins: Content" (Zoom / bracketed)
    const tsSpaceSpeaker = line.match(
      /^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:AM|PM))?)\]?\s+([^:]{2,56}):\s*(.+)$/i
    );
    if (tsSpaceSpeaker && isLikelySpeakerLabel(tsSpaceSpeaker[2])) {
      flushPending();
      pendingTimestamp = tsSpaceSpeaker[1];
      const info = extractRoleAndName(tsSpaceSpeaker[2]);
      pushSegment(info.name, tsSpaceSpeaker[3], pendingTimestamp, info.role, info.affiliation, info.confidence);
      continue;
    }

    // Pattern 3: "Elena Rostova  11:00 AM" (MS Teams header)
    const teamsHeader = line.match(
      /^([A-Z][a-zA-Z\s'.-]{1,42}(?:\s*\([^)]+\))?)\s{2,}(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)$/i
    );
    if (teamsHeader && isLikelySpeakerLabel(teamsHeader[1])) {
      flushPending();
      pendingTimestamp = teamsHeader[2];
      pendingSpeaker = extractRoleAndName(teamsHeader[1]);
      continue;
    }

    // Pattern 4: Speaker header only: "Sarah Jenkins (Senior Product Manager):"
    const speakerHeaderOnly = line.match(/^([^:]{2,56}):\s*$/);
    if (speakerHeaderOnly && isLikelySpeakerLabel(speakerHeaderOnly[1])) {
      flushPending();
      pendingSpeaker = extractRoleAndName(speakerHeaderOnly[1]);
      continue;
    }

    // Pattern 5: Inline "Sarah (PM) 10:04 AM: Content" or "Sarah (PM): Content"
    const inlineSpeaker = line.match(
      /^([^:]{2,56}?)(?:\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?))?:\s+(.+)$/i
    );
    if (inlineSpeaker) {
      const candidate = inlineSpeaker[1].trim();
      const lowerCand = candidate.toLowerCase();
      // Preserve explicit structured lines like "Action: ..." or "Decision: ..." inside the active speaker's speech
      const isStructuredDirective = /^(action(?:\s*item)?|todo|decision|technical\s+decision|verbal\s+agreement|agreement|risk|blocker|question|next\s+step|proposal|suggestion)$/i.test(lowerCand);
      if (isStructuredDirective && pendingSpeaker) {
        activeContentLines.push(line);
        continue;
      }
      if (!isStructuredDirective && isLikelySpeakerLabel(candidate)) {
        flushPending();
        const info = extractRoleAndName(candidate);
        const tsToUse = inlineSpeaker[2] || pendingTimestamp;
        pushSegment(info.name, inlineSpeaker[3], tsToUse, info.role, info.affiliation, info.confidence);
        pendingTimestamp = tsToUse;
        continue;
      }
      // If directive has no active speaker, emit cleanly with Unknown Speaker
      if (isStructuredDirective) {
        flushPending();
        pushSegment('Unknown Speaker', line, pendingTimestamp, undefined, undefined, 'unknown');
        continue;
      }
    }

    // Regular continuation line
    activeContentLines.push(line);
  }

  flushPending();

  // If zero speaker labels were found across entire transcript, check if we have only Unknown Speaker
  const allUnknown = segments.length > 0 && segments.every((s) => s.speakerConfidence === 'unknown');
  if (allUnknown) {
    warnings.push(
      'No explicit speaker labels were detected. Segments are attributed as "Unknown Speaker" — identities were not guessed.'
    );
  }

  if (invalidTimestamps > 0) {
    warnings.push(`${invalidTimestamps} invalid timestamp(s) were normalized to "Unstamped".`);
  }
  const allUnstamped = segments.length > 0 && segments.every((s) => s.timestamp === 'Unstamped');
  if (allUnstamped && invalidTimestamps === 0) {
    warnings.push('No timestamps were detected in the transcript. Segments are marked "Unstamped".');
  }

  return { segments, warnings, invalidTimestamps };
}

// ---------------------------------------------------------------------------
// Stage 4: Topic Segmentation
// ---------------------------------------------------------------------------

const TOPIC_CLUSTERS: Array<{ label: string; keywords: string[] }> = [
  { label: 'Onboarding & User Setup Experience', keywords: ['onboarding', 'setup', 'initial', 'new users', 'signup', 'sign-up', 'wizard', 'guided', 'steps'] },
  { label: 'Technical Architecture & Implementation', keywords: ['architecture', 'schema', 'database', 'redis', 'cache', 'cloudflare', 'api', 'backend', 'endpoint', 'refactor', 'storage', 'migration'] },
  { label: 'Security, Auth & Permissions', keywords: ['security', 'auth', 'sso', 'saml', 'oauth', 'token', 'encryption', 'aes', 'permission', 'compliance', 'vulnerability', 'privacy'] },
  { label: 'Design, UX & Accessibility', keywords: ['design', 'ux', 'ui', 'figma', 'tooltip', 'layout', 'token', 'contrast', 'wcag', 'wireframe', 'animation', 'spacing', 'button'] },
  { label: 'QA, Testing & Screen-Size Validation', keywords: ['qa', 'test', 'testing', 'screen', 'viewport', 'responsive', 'mobile', 'tablet', 'keyboard', 'regression', 'playwright', 'bug', 'edge case', 'flaky'] },
  { label: 'Analytics, Metrics & Telemetry', keywords: ['analytics', 'telemetry', 'metric', 'drop-off', 'dropoff', 'event', 'tracking', 'crash', 'monitoring', 'dashboard'] },
  { label: 'Timeline, Release & Delivery Scope', keywords: ['release', 'timeline', 'deadline', 'freeze', 'sprint', 'milestone', 'rollout', 'launch', 'scope', 'friday', 'monday', 'wednesday', 'thursday', 'quarter'] },
];

function classifySegmentTopic(content: string): string {
  const lower = content.toLowerCase();
  let bestLabel = 'General Discussion';
  let bestScore = 0;
  for (const cluster of TOPIC_CLUSTERS) {
    let score = 0;
    for (const kw of cluster.keywords) {
      if (lower.includes(kw)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      bestLabel = cluster.label;
    }
  }
  return bestLabel;
}

function buildTopics(
  segments: TranscriptSegment[],
  rawTranscript: string
): MeetingTopicSummary[] {
  if (segments.length === 0) return [];

  // Group segments preserving chronological topic order
  const topicBuckets = new Map<string, TranscriptSegment[]>();
  const topicOrder: string[] = [];

  // Check if explicit topic headings exist in raw text
  const explicitTopics = rawTranscript
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^(?:topic:|###\s*)/i.test(l))
    .map((l) => l.replace(/^(?:topic:|###\s*)/i, '').trim())
    .filter(Boolean);

  if (explicitTopics.length > 0 && segments.length >= explicitTopics.length) {
    const chunkSize = Math.ceil(segments.length / explicitTopics.length);
    explicitTopics.forEach((t, idx) => {
      const slice = segments.slice(idx * chunkSize, (idx + 1) * chunkSize);
      if (slice.length > 0) {
        topicOrder.push(t);
        topicBuckets.set(t, slice);
      }
    });
  } else {
    for (const seg of segments) {
      const label = classifySegmentTopic(seg.content);
      if (!topicBuckets.has(label)) {
        topicBuckets.set(label, []);
        topicOrder.push(label);
      }
      topicBuckets.get(label)!.push(seg);
    }
  }

  return topicOrder.map((topic, idx) => {
    const segs = topicBuckets.get(topic) || [];
    const problemsRaised: string[] = [];
    const proposedSolutions: string[] = [];
    const differentOpinions: string[] = [];
    const agreements: string[] = [];
    const disagreements: string[] = [];
    const keyDevelopments: string[] = [];

    for (const s of segs) {
      for (const sentence of splitSentences(s.content)) {
        const l = sentence.toLowerCase();
        if (/(struggling|problem|issue|pain|drop-off|dropoff|fail|error|concern|risk|bottleneck|confus|hard to|blocked|slow|bug|timeout|crash)/.test(l)) {
          problemsRaised.push(`${s.speakerName}: ${truncateSentence(sentence, 150)}`);
        }
        if (/(suggest|propose|we can|we could|recommend|introduce|simplify|reduce|adopt|implement|option|solution|fix|approach)/.test(l)) {
          proposedSolutions.push(`${s.speakerName}: ${truncateSentence(sentence, 150)}`);
        }
        if (/(however|alternatively|instead|on the other hand|trade-off|wait|concern about|push back|rather than|different)/.test(l)) {
          differentOpinions.push(`${s.speakerName}: ${truncateSentence(sentence, 150)}`);
        }
        if (/(agree|agreed|sounds good|makes sense|confirmed|approved|locked in|let's go with|we will go with|final decision|decision:)/.test(l)) {
          agreements.push(`${s.speakerName}: ${truncateSentence(sentence, 150)}`);
        }
        if (/(disagree|cannot agree|conflict|debate|still open|unresolved|don't think we should|should not|not yet|hold off)/.test(l)) {
          disagreements.push(`${s.speakerName}: ${truncateSentence(sentence, 150)}`);
        }
      }
      keyDevelopments.push(`${s.speakerName} (${s.timestamp}): ${truncateSentence(s.content, 130)}`);
    }

    const speakers = Array.from(new Set(segs.map((s) => s.speakerName)));
    const firstTs = segs.find((s) => s.timestamp !== 'Unstamped')?.timestamp;
    const lastTs = [...segs].reverse().find((s) => s.timestamp !== 'Unstamped')?.timestamp;

    const outcome =
      agreements.length > 0
        ? truncateSentence(agreements[agreements.length - 1], 160)
        : disagreements.length > 0
        ? `Unresolved / differing viewpoints noted (${disagreements.length}).`
        : 'Discussed without a formally recorded final decision.';

    const summary = segs
      .slice(0, 3)
      .map((s) => `${s.speakerName} noted: ${truncateSentence(s.content, 120)}`)
      .join(' ');

    return {
      id: `topic-${idx + 1}`,
      topic,
      summary,
      keyDevelopments: keyDevelopments.slice(0, 4),
      problemsRaised: Array.from(new Set(problemsRaised)).slice(0, 4),
      proposedSolutions: Array.from(new Set(proposedSolutions)).slice(0, 4),
      differentOpinions: Array.from(new Set(differentOpinions)).slice(0, 4),
      agreements: Array.from(new Set(agreements)).slice(0, 4),
      disagreements: Array.from(new Set(disagreements)).slice(0, 4),
      outcome,
      speakers,
      startTimestamp: firstTs,
      endTimestamp: lastTs,
      sourceSegmentIds: segs.map((s) => s.id),
    };
  });
}

// ---------------------------------------------------------------------------
// Stage 5: Decision Extraction (Confirmed vs Proposed vs Unresolved)
// ---------------------------------------------------------------------------

function extractDecisions(
  segments: TranscriptSegment[]
): { decisions: MeetingDecisionItem[]; conflicts: MeetingUnresolvedItem[] } {
  const decisions: MeetingDecisionItem[] = [];
  const conflicts: MeetingUnresolvedItem[] = [];

  const confirmedCue =
    /\b(decision\s*:|technical\s+decision\s*:|verbal\s+agreement\s*:|final\s+decision\s*:|decided\s+to|decided\s+that|agreed\s+to|agreed\s+that|agreed\s+on|we\s+agree\b|we\s+will\s+go\s+with|we'll\s+go\s+with|let's\s+go\s+with|let's\s+lock\s+in|locked\s+in|approved\s*:|confirmed\s*:|standardize\s+on|let's\s+adopt|we\s+will\s+adopt|we'll\s+adopt|we're\s+going\s+with|confirmed\s+decision|consensus\s*:|move\s+forward\s+with)\b/i;

  const explicitDecisionHeader = /^(?:technical\s+decision|verbal\s+agreement|decision|confirmed|approved|agreement)\s*:/i;

  const proposedCue =
    /\b(i\s+suggest|suggest\s+that|suggestion\s*:|proposal\s*:|i\s+propose|we\s+could|maybe\s+we\s+should|let's\s+consider|we\s+might\s+want|one\s+idea|i\s+recommend|recommend\s+we|option\s*:|what\s+if\s+we|perhaps\s+we)\b/i;

  const unresolvedCue =
    /\b(tbd|to\s+be\s+decided|pending\s+approval|needs?\s+sign[- ]?off|still\s+debating|unresolved|defer(?:red)?\s+(?:the\s+decision|this\s+decision|until\s+later|to\s+next\s+(?:sprint|meeting|quarter))|push\s+to\s+next\s+(?:sprint|meeting|quarter)|not\s+decided|cannot\s+decide|revisit\s+later|need\s+to\s+decide|waiting\s+(?:on|for)\s+(?:approval|review|sign[- ]?off))\b/i;

  let decCounter = 1;

  const negationRegex = /\b(not|no|never|don't|do\s+not|remove|drop|defer|delay|avoid|skip|without)\b/i;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const sentences = splitSentences(seg.content);

    for (const sentence of sentences) {
      const cleaned = sentence.trim();
      const lower = cleaned.toLowerCase();

      // Skip bare questions here (handled in unresolved questions)
      if (cleaned.endsWith('?') && !explicitDecisionHeader.test(cleaned)) continue;

      let status: 'confirmed' | 'proposed' | 'unresolved' | null = null;
      if (unresolvedCue.test(cleaned)) {
        status = 'unresolved';
      } else if (explicitDecisionHeader.test(cleaned) || confirmedCue.test(cleaned)) {
        // Guard: if wrapped in hesitation ("maybe we could agree later"), downgrade to proposed/unresolved
        if (/\b(maybe|perhaps|if\s+approved|tentatively|might)\b/i.test(cleaned)) {
          status = 'proposed';
        } else {
          status = 'confirmed';
        }
      } else if (proposedCue.test(cleaned)) {
        status = 'proposed';
      }

      if (!status) continue;

      const statement = cleaned
        .replace(/^(?:technical\s+decision|verbal\s+agreement|final\s+decision|decision|agreement|proposal|suggestion|confirmed|approved)\s*:\s*/i, '')
        .trim();

      if (statement.length < 10) continue;

      // Avoid duplicates ONLY when polarity (negation) matches — opposite-polarity statements are conflicts, not duplicates!
      // Also never let an earlier 'proposed' item swallow a later 'confirmed' or 'unresolved' decision.
      const stmtTokens = tokenizeSignificant(statement);
      const stmtNeg = negationRegex.test(statement);
      const matchingExisting = decisions.find(
        (d) =>
          negationRegex.test(d.text) === stmtNeg &&
          jaccardSimilarity(stmtTokens, tokenizeSignificant(d.text)) >= 0.65
      );
      if (matchingExisting) {
        if (matchingExisting.decisionStatus === status) {
          // True duplicate with same status and polarity — skip
          continue;
        }
        if (matchingExisting.decisionStatus === 'proposed' && status === 'confirmed') {
          // Keep the proposal record intact so the proposer's suggestion stays distinct, OR attach proposer credit to the confirmed decision
          // Fall through to emit the confirmed decision separately with link back to the proposal discussion!
        } else if (matchingExisting.decisionStatus === 'confirmed' && status === 'proposed') {
          continue;
        }
      }

      const isTech = TECHNICAL_KEYWORDS.some((kw) => lower.includes(kw));
      const prevSeg = i > 0 ? segments[i - 1] : undefined;
      const nextSeg = i < segments.length - 1 ? segments[i + 1] : undefined;

      // Collect people involved ONLY from grounded neighboring segments discussing the same topic
      const involvedSet = new Set<string>([seg.speakerName]);
      if (matchingExisting?.decisionStatus === 'proposed' && status === 'confirmed') {
        (matchingExisting.peopleInvolved || []).forEach((p) => involvedSet.add(p));
      }
      if (status === 'confirmed' && prevSeg) {
        involvedSet.add(prevSeg.speakerName);
      }
      if (
        nextSeg &&
        /\b(agree|agreed|sounds good|confirmed|yes|support|second|makes sense|\+1)\b/i.test(nextSeg.content)
      ) {
        involvedSet.add(nextSeg.speakerName);
      }

      // Extract "why it was selected" if explicitly present with because / since / to reduce / so that
      let whySelected: string | undefined;
      const whyMatch = statement.match(/\b(?:because|since|so\s+that|in\s+order\s+to|to\s+prevent|to\s+reduce|to\s+improve|due\s+to)\s+(.+)$/i);
      if (whyMatch) {
        whySelected = truncateSentence(whyMatch[0], 180);
      } else if (matchingExisting?.decisionStatus === 'proposed' && status === 'confirmed') {
        whySelected = `Confirms earlier proposal from ${(matchingExisting.peopleInvolved || []).join(', ')} at ${matchingExisting.timestamp || 'earlier in meeting'}.`;
      } else if (prevSeg && status === 'confirmed') {
        whySelected = `Follows discussion raised by ${prevSeg.speakerName} at ${prevSeg.timestamp}: "${truncateSentence(prevSeg.content, 110)}"`;
      }

      const id = `mdec-${String(decCounter++).padStart(3, '0')}`;
      const titleSource = statement.split(/[.,;]/)[0].trim();
      decisions.push({
        id,
        title: truncateSentence(titleSource, 78),
        text: statement,
        whySelected,
        supportingDiscussion:
          matchingExisting?.decisionStatus === 'proposed' && status === 'confirmed'
            ? `Prior proposal (${matchingExisting.timestamp || 'earlier'}): ${truncateSentence(matchingExisting.text, 140)}`
            : prevSeg
            ? `${prevSeg.speakerName} (${prevSeg.timestamp}): ${truncateSentence(prevSeg.content, 140)}`
            : undefined,
        peopleInvolved: Array.from(involvedSet),
        timestamp: seg.timestamp,
        sourceSegmentIds: [seg.id],
        decisionStatus: status,
        type: isTech ? 'technical' : 'verbal',
        evidenceQuote: cleaned,
      });

      // Annotate source segment
      seg.isHighlighted = true;
      seg.highlightReason = status === 'confirmed' ? 'Decision' : status === 'proposed' ? 'Proposal' : 'Unresolved';
      seg.linkedInsightIds = Array.from(new Set([...(seg.linkedInsightIds || []), id]));
    }
  }

  // Detect potential conflicting decisions (shared topic words + opposing polarity)
  for (let i = 0; i < decisions.length; i++) {
    for (let j = i + 1; j < decisions.length; j++) {
      const a = decisions[i];
      const b = decisions[j];
      const sim = jaccardSimilarity(tokenizeSignificant(a.text), tokenizeSignificant(b.text));
      const opp = negationRegex.test(a.text) !== negationRegex.test(b.text);
      if (sim >= 0.35 && opp) {
        conflicts.push({
          id: `conf-${i + 1}-${j + 1}`,
          kind: 'conflict',
          text: `Possible conflict between "${a.title}" (${a.timestamp}) and "${b.title}" (${b.timestamp}). Human confirmation recommended.`,
          timestamp: b.timestamp,
          sourceSegmentIds: Array.from(new Set([...(a.sourceSegmentIds || []), ...(b.sourceSegmentIds || [])])),
        });
      }
    }
  }

  return { decisions, conflicts };
}

// ---------------------------------------------------------------------------
// Stage 6: Action Item Extraction (No Invented Owners or Deadlines)
// ---------------------------------------------------------------------------

function extractDueDate(text: string): string | undefined {
  const patterns = [
    /\bby\s+(?:end\s+of\s+(?:day|week|sprint|month|quarter)|eod|eow|tomorrow|today|next\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|sprint)|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:\s+(?:morning|afternoon|evening|\d{1,2}(?::\d{2})?\s*(?:am|pm)?(?:\s*utc)?))?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/i,
    /\bbefore\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|code\s+freeze|release|launch|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2})/i,
    /\bdue\s+(?:on\s+)?(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}|\d{4}-\d{2}-\d{2}|monday|tuesday|wednesday|thursday|friday|tomorrow|next\s+week)/i,
    /\bwithin\s+\d+\s+(?:hour|hours|day|days|week|weeks)\b/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[0].trim();
  }
  return undefined;
}

function extractPriority(text: string): 'P0' | 'P1' | 'P2' | undefined {
  if (/\b(p0|critical|blocker|urgent|immediately|asap)\b/i.test(text)) return 'P0';
  if (/\b(p1|high\s+priority|must[- ]have)\b/i.test(text)) return 'P1';
  if (/\b(p2|low\s+priority|nice\s+to\s+have|when\s+time\s+permits)\b/i.test(text)) return 'P2';
  return undefined;
}

function findExplicitOwner(
  sentence: string,
  speaker: TranscriptSegment,
  knownParticipants: MeetingParticipant[]
): { owner: string; explicit: boolean; role?: string } {
  const knownByFirst = new Map<string, MeetingParticipant>();
  knownParticipants.forEach((p) => {
    const first = p.name.split(/\s+/)[0]?.toLowerCase();
    if (first && first.length > 2) knownByFirst.set(first, p);
  });

  // 1. Explicit "assigned to X" or "@X"
  const assignedMatch = sentence.match(/\bassigned\s+to\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/);
  if (assignedMatch) {
    const candidate = assignedMatch[1].trim();
    const first = candidate.split(/\s+/)[0].toLowerCase();
    if (!NON_PERSON_OWNER_WORDS.has(first)) {
      const kp = knownByFirst.get(first);
      return { owner: kp?.name || candidate, explicit: true, role: kp?.role };
    }
  }

  const mentionMatch = sentence.match(/@([A-Z][a-zA-Z]+)/);
  if (mentionMatch) {
    const first = mentionMatch[1].toLowerCase();
    const kp = knownByFirst.get(first);
    if (kp) return { owner: kp.name, explicit: true, role: kp.role };
  }

  // 2. Explicit "Name will / to handle / owns"
  const nameWillMatch = sentence.match(/\b([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)\s+(?:will|is\s+going\s+to|'ll|to\s+own|owns|to\s+handle|to\s+follow\s+up|to\s+prepare|to\s+draft|to\s+update|to\s+create|to\s+validate|to\s+test|to\s+implement|to\s+review)\b/);
  if (nameWillMatch) {
    const candidate = nameWillMatch[1].trim();
    const first = candidate.split(/\s+/)[0].toLowerCase();
    if (!NON_PERSON_OWNER_WORDS.has(first)) {
      const kp = knownByFirst.get(first);
      if (kp) return { owner: kp.name, explicit: true, role: kp.role };
      // Only trust exact capitalized non-stopword names inside explicit action statements
      if (/^(?:action|todo|next\s+step)/i.test(sentence)) {
        return { owner: candidate, explicit: true };
      }
    }
  }

  // 3. Explicit "Name, can you / please ..."
  const addressedMatch = sentence.match(/^([A-Z][a-zA-Z]+)[,:]\s+(?:please\s+|can\s+you\s+|could\s+you\s+)/);
  if (addressedMatch) {
    const first = addressedMatch[1].toLowerCase();
    const kp = knownByFirst.get(first);
    if (kp) return { owner: kp.name, explicit: true, role: kp.role };
  }

  // 4. First-person commitment by identified speaker: "I'll ...", "I will ...", "I can take ..."
  if (
    /\b(i'll|i\s+will|i\s+am\s+going\s+to|i'm\s+going\s+to|i\s+can\s+(?:take|own|handle|draft|prepare|run|update|build|write|test|share|schedule|check))\b/i.test(sentence) &&
    speaker.speakerConfidence !== 'unknown'
  ) {
    return {
      owner: speaker.speakerName,
      explicit: true,
      role: speaker.speakerRole,
    };
  }

  // 5. Otherwise — NEVER invent an owner!
  return { owner: 'Unassigned', explicit: false };
}

function extractActionItems(
  segments: TranscriptSegment[],
  participants: MeetingParticipant[]
): { actionItems: MeetingActionItem[]; duplicatesMerged: number } {
  const rawItems: MeetingActionItem[] = [];
  let actCounter = 1;

  const explicitActionTag = /^(?:action(?:\s+item)?|todo|next\s+step)\s*:\s*/i;
  const checkboxTag = /^[-*]\s*\[\s*\]\s*/;
  const commitmentCue = /\b(i'll|i\s+will|i\s+can\s+(?:take|own|handle|draft|prepare|run|update|build|write|test|share|schedule|check)|will\s+(?:implement|update|create|deploy|execute|run|test|validate|draft|prepare|share|review|monitor|tag|add|schedule|audit|build|write|refactor|follow\s+up|check|send|document|benchmark|investigate)|assigned\s+to)\b/i;
  const suggestedActionCue = /\b(someone\s+should|we\s+should|we\s+need\s+to|we\s+must|needs?\s+to\s+be|should\s+also|let's\s+make\s+sure)\b/i;

  for (const seg of segments) {
    const sentences = splitSentences(seg.content);
    let lastSegAction: MeetingActionItem | null = null;

    for (const sentence of sentences) {
      const cleaned = sentence.trim();
      if (cleaned.endsWith('?')) continue;

      const isTagged = explicitActionTag.test(cleaned) || checkboxTag.test(cleaned);
      const isCommitment = commitmentCue.test(cleaned);
      const isSuggested = suggestedActionCue.test(cleaned);

      if (!isTagged && !isCommitment && !isSuggested) {
        // Attach grounded priority/due-date qualifiers stated in the immediately following sentence of the same speaker turn
        if (lastSegAction) {
          const followPriority = extractPriority(cleaned);
          const followDue = extractDueDate(cleaned);
          if (followPriority && !lastSegAction.priority) {
            lastSegAction.priority = followPriority;
          }
          if (followDue && !lastSegAction.dueDate) {
            lastSegAction.dueDate = followDue;
          }
        }
        continue;
      }

      // Avoid turning pure problem descriptions ("users are struggling") or pure decisions into actions
      if (!isTagged && !isCommitment && /^(?:decision|technical\s+decision|verbal\s+agreement|agreed|we\s+agreed)/i.test(cleaned)) {
        continue;
      }

      const taskText = cleaned
        .replace(explicitActionTag, '')
        .replace(checkboxTag, '')
        .trim();

      if (taskText.length < 10) continue;

      const ownerInfo = findExplicitOwner(cleaned, seg, participants);
      const dueDate = extractDueDate(cleaned);
      const priority = extractPriority(cleaned);

      let category: MeetingActionItem['category'];
      if (/\b(clarif|someone|tbd|not\s+sure\s+who|who\s+will|depends\s+on|pending)\b/i.test(cleaned)) {
        category = 'needs-clarification';
      } else if (ownerInfo.explicit && (isTagged || isCommitment)) {
        category = 'assigned';
      } else if (ownerInfo.explicit) {
        category = 'suggested';
      } else if (isTagged) {
        category = 'unassigned';
      } else {
        category = 'suggested';
      }

      const id = `mact-${String(actCounter++).padStart(3, '0')}`;
      const created: MeetingActionItem = {
        id,
        text: taskText,
        owner: ownerInfo.owner,
        ownerExplicit: ownerInfo.explicit,
        role: ownerInfo.role,
        dueDate,
        priority,
        category,
        status: 'open',
        done: false,
        timestamp: seg.timestamp,
        sourceSegmentIds: [seg.id],
        evidenceQuote: cleaned,
      };
      rawItems.push(created);
      lastSegAction = created;

      seg.isHighlighted = true;
      if (!seg.highlightReason) seg.highlightReason = 'Action Item';
      seg.linkedInsightIds = Array.from(new Set([...(seg.linkedInsightIds || []), id]));
    }
  }

  // Deduplicate near-identical action items
  const deduped: MeetingActionItem[] = [];
  let duplicatesMerged = 0;

  for (const item of rawItems) {
    const tokens = tokenizeSignificant(item.text);
    const match = deduped.find(
      (existing) => jaccardSimilarity(tokens, tokenizeSignificant(existing.text)) >= 0.72
    );
    if (match) {
      duplicatesMerged++;
      match.sourceSegmentIds = Array.from(new Set([...(match.sourceSegmentIds || []), ...(item.sourceSegmentIds || [])]));
      if (!match.ownerExplicit && item.ownerExplicit) {
        match.owner = item.owner;
        match.ownerExplicit = true;
        match.role = item.role;
        match.category = item.category;
      }
      if (!match.dueDate && item.dueDate) match.dueDate = item.dueDate;
      if (!match.priority && item.priority) match.priority = item.priority;
    } else {
      deduped.push(item);
    }
  }

  return { actionItems: deduped, duplicatesMerged };
}

// ---------------------------------------------------------------------------
// Stage 7: Unresolved Questions, Risks, Blockers, Dependencies
// ---------------------------------------------------------------------------

function extractUnresolvedAndRisks(
  segments: TranscriptSegment[],
  conflicts: MeetingUnresolvedItem[]
): { unresolvedItems: MeetingUnresolvedItem[]; risksAndBlockers: MeetingUnresolvedItem[] } {
  const unresolvedItems: MeetingUnresolvedItem[] = [...conflicts];
  const risksAndBlockers: MeetingUnresolvedItem[] = [];
  let counter = 1;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const nextSeg = segments[i + 1];
    const sentences = splitSentences(seg.content);

    for (const sentence of sentences) {
      const cleaned = sentence.trim();
      const lower = cleaned.toLowerCase();

      // Questions without an immediate explicit answer
      if (cleaned.endsWith('?')) {
        const nextAnswers =
          nextSeg &&
          !nextSeg.content.trim().endsWith('?') &&
          /\b(yes|no|we will|we'll|agreed|confirmed|good question.*let's|definitely)\b/i.test(nextSeg.content) &&
          !/\b(not sure|tbd|later|pending|need to check|follow up|revisit|still open|depends)\b/i.test(nextSeg.content);

        if (!nextAnswers) {
          const id = `unr-${counter++}`;
          unresolvedItems.push({
            id,
            kind: 'question',
            text: cleaned,
            raisedBy: seg.speakerName,
            timestamp: seg.timestamp,
            sourceSegmentIds: [seg.id],
          });
          seg.isHighlighted = true;
          if (!seg.highlightReason) seg.highlightReason = 'Question';
          seg.linkedInsightIds = Array.from(new Set([...(seg.linkedInsightIds || []), id]));
        }
        continue;
      }

      if (/\b(pending\s+approval|needs?\s+sign[- ]?off|awaiting\s+approval|approval\s+from)\b/i.test(lower)) {
        const id = `unr-${counter++}`;
        unresolvedItems.push({
          id,
          kind: 'pending-approval',
          text: cleaned,
          raisedBy: seg.speakerName,
          timestamp: seg.timestamp,
          sourceSegmentIds: [seg.id],
        });
      } else if (/\b(revisit|follow[- ]?up\s+needed|defer(?:red)?|still\s+open|tbd|not\s+decided|unresolved)\b/i.test(lower)) {
        const id = `unr-${counter++}`;
        unresolvedItems.push({
          id,
          kind: 'follow-up',
          text: cleaned,
          raisedBy: seg.speakerName,
          timestamp: seg.timestamp,
          sourceSegmentIds: [seg.id],
        });
      }

      if (/\b(blocker|blocked\s+by|can't\s+ship\s+until|cannot\s+proceed|hard\s+dependency)\b/i.test(lower)) {
        const id = `rsk-${counter++}`;
        risksAndBlockers.push({
          id,
          kind: 'blocker',
          text: cleaned,
          raisedBy: seg.speakerName,
          timestamp: seg.timestamp,
          sourceSegmentIds: [seg.id],
        });
        seg.isHighlighted = true;
        if (!seg.highlightReason) seg.highlightReason = 'Concern';
      } else if (/\b(depends\s+on|dependency|waiting\s+for|blocked\s+on)\b/i.test(lower)) {
        const id = `rsk-${counter++}`;
        risksAndBlockers.push({
          id,
          kind: 'dependency',
          text: cleaned,
          raisedBy: seg.speakerName,
          timestamp: seg.timestamp,
          sourceSegmentIds: [seg.id],
        });
      } else if (/\b(risk|worried|concern|might\s+break|regression|drop-off|dropoff|timeout|vulnerability|could\s+fail|outage)\b/i.test(lower)) {
        const id = `rsk-${counter++}`;
        risksAndBlockers.push({
          id,
          kind: 'risk',
          text: cleaned,
          raisedBy: seg.speakerName,
          timestamp: seg.timestamp,
          sourceSegmentIds: [seg.id],
        });
        seg.isHighlighted = true;
        if (!seg.highlightReason) seg.highlightReason = 'Concern';
      }
    }
  }

  return {
    unresolvedItems: unresolvedItems.slice(0, 16),
    risksAndBlockers: risksAndBlockers.slice(0, 16),
  };
}

// ---------------------------------------------------------------------------
// Stage 9: Speaker-Wise Contributions
// ---------------------------------------------------------------------------

function buildSpeakerContributions(
  segments: TranscriptSegment[],
  decisions: MeetingDecisionItem[],
  actionItems: MeetingActionItem[]
): SpeakerContributionSummary[] {
  const totalWords = segments.reduce(
    (sum, s) => sum + s.content.split(/\s+/).filter(Boolean).length,
    0
  );

  const map = new Map<string, {
    speakerId: string;
    speakerName: string;
    speakerRole?: string;
    segs: TranscriptSegment[];
  }>();

  for (const s of segments) {
    if (!map.has(s.speakerId)) {
      map.set(s.speakerId, {
        speakerId: s.speakerId,
        speakerName: s.speakerName,
        speakerRole: s.speakerRole,
        segs: [],
      });
    }
    const entry = map.get(s.speakerId)!;
    if (!entry.speakerRole && s.speakerRole) entry.speakerRole = s.speakerRole;
    entry.segs.push(s);
  }

  return Array.from(map.values())
    .map((entry) => {
      const wordCount = entry.segs.reduce(
        (sum, s) => sum + s.content.split(/\s+/).filter(Boolean).length,
        0
      );
      const discussed: string[] = [];
      const suggestions: string[] = [];
      const concerns: string[] = [];

      for (const seg of entry.segs) {
        discussed.push(`${truncateSentence(seg.content, 130)}${seg.timestamp !== 'Unstamped' ? ` (${seg.timestamp})` : ''}`);
        for (const sent of splitSentences(seg.content)) {
          if (/\b(suggest|propose|recommend|we\s+can|we\s+could|option|idea|what\s+if)\b/i.test(sent)) {
            suggestions.push(truncateSentence(sent, 150));
          }
          if (/\b(concern|risk|worried|issue|problem|struggling|fail|bug|validate|regression|blocker|depends\s+on|drop-off|dropoff|timeout|conflict|however)\b/i.test(sent)) {
            concerns.push(truncateSentence(sent, 150));
          }
        }
      }

      const supportedDecisions = decisions
        .filter((d) => d.peopleInvolved?.includes(entry.speakerName))
        .map((d) => `${d.decisionStatus === 'confirmed' ? '[Confirmed]' : d.decisionStatus === 'proposed' ? '[Proposed]' : '[Unresolved]'} ${truncateSentence(d.text, 120)}`);

      const acceptedResponsibilities = actionItems
        .filter((a) => a.ownerExplicit && a.owner.toLowerCase() === entry.speakerName.toLowerCase())
        .map((a) => `${truncateSentence(a.text, 120)}${a.dueDate ? ` (${a.dueDate})` : ''}`);

      return {
        speakerId: entry.speakerId,
        speakerName: entry.speakerName,
        speakerRole: entry.speakerRole,
        segmentCount: entry.segs.length,
        wordCount,
        sharePercent: totalWords > 0 ? Math.round((wordCount / totalWords) * 100) : 0,
        discussed: discussed.slice(0, 6),
        suggestions: Array.from(new Set(suggestions)).slice(0, 5),
        concerns: Array.from(new Set(concerns)).slice(0, 5),
        supportedDecisions: Array.from(new Set(supportedDecisions)).slice(0, 5),
        acceptedResponsibilities: Array.from(new Set(acceptedResponsibilities)).slice(0, 5),
        sourceSegmentIds: entry.segs.map((s) => s.id),
        timestamps: entry.segs.map((s) => s.timestamp).filter((t) => t !== 'Unstamped'),
      };
    })
    .sort((a, b) => b.wordCount - a.wordCount);
}

// ---------------------------------------------------------------------------
// Stage 8: Executive Summary & Next Steps
// ---------------------------------------------------------------------------

function buildExecutiveSummary(
  input: MeetingAnalysisInput,
  segments: TranscriptSegment[],
  topics: MeetingTopicSummary[],
  decisions: MeetingDecisionItem[],
  actionItems: MeetingActionItem[],
  unresolvedItems: MeetingUnresolvedItem[]
): MeetingIntelligenceReport['executiveSummary'] {
  if (segments.length === 0) {
    return {
      purpose: input.description?.trim() || 'No meeting description or transcript was supplied.',
      whatWasDiscussed: 'Insufficient evidence: no transcript segments available to summarize.',
      majorOutcomes: [],
      purposeAchieved: 'unclear',
      purposeNote: 'Add or upload a transcript to evaluate whether the meeting achieved its purpose.',
      overviewParagraph:
        'Insufficient transcript evidence to generate a grounded meeting summary. Paste or upload a transcript to run Meeting Intelligence analysis.',
    };
  }

  const confirmed = decisions.filter((d) => d.decisionStatus === 'confirmed');
  const proposed = decisions.filter((d) => d.decisionStatus === 'proposed');
  const assignedActions = actionItems.filter((a) => a.category === 'assigned');

  const purpose =
    input.description?.trim() ||
    (topics.length > 0
      ? `Align on ${topics.slice(0, 2).map((t) => t.topic).join(' and ')} (${input.title}).`
      : `Discuss ${input.title}.`);

  const topicList = topics.slice(0, 4).map((t) => t.topic).join(', ');
  const whatWasDiscussed = `Covered ${topics.length} topic area${topics.length === 1 ? '' : 's'}: ${topicList || 'general alignment'} across ${segments.length} transcript segment${segments.length === 1 ? '' : 's'}.`;

  const majorOutcomes: string[] = [];
  if (confirmed.length > 0) {
    majorOutcomes.push(`${confirmed.length} confirmed decision${confirmed.length === 1 ? '' : 's'}: ${truncateSentence(confirmed[0].title || confirmed[0].text, 110)}`);
  }
  if (proposed.length > 0) {
    majorOutcomes.push(`${proposed.length} proposal${proposed.length === 1 ? '' : 's'}/suggestion${proposed.length === 1 ? '' : 's'} raised for consideration.`);
  }
  if (assignedActions.length > 0) {
    majorOutcomes.push(`${assignedActions.length} assigned action item${assignedActions.length === 1 ? '' : 's'} with explicit owners.`);
  }
  if (unresolvedItems.length > 0) {
    majorOutcomes.push(`${unresolvedItems.length} unresolved question${unresolvedItems.length === 1 ? '' : 's'} or open item${unresolvedItems.length === 1 ? '' : 's'} remain.`);
  }

  let purposeAchieved: 'yes' | 'partially' | 'unclear' | 'no' = 'unclear';
  let purposeNote = '';
  if (segments.length < 2) {
    purposeAchieved = 'unclear';
    purposeNote = 'Transcript is too short to reliably confirm whether all meeting objectives were met.';
  } else if (confirmed.length >= 1 && unresolvedItems.length === 0) {
    purposeAchieved = 'yes';
    purposeNote = `Recorded ${confirmed.length} confirmed decision(s) and ${assignedActions.length} owned action item(s) with no open unresolved questions.`;
  } else if (confirmed.length >= 1 && unresolvedItems.length > 0) {
    purposeAchieved = 'partially';
    purposeNote = `Reached ${confirmed.length} confirmed decision(s), but ${unresolvedItems.length} open question(s)/pending item(s) still need follow-up.`;
  } else {
    purposeAchieved = 'partially';
    purposeNote = 'Discussion occurred, but no explicitly confirmed final decisions were detected in the transcript.';
  }

  const overviewParagraph = [
    `${input.title} (${segments.length} segments) focused on ${topicList || 'team alignment'}.`,
    confirmed.length > 0
      ? `The team confirmed ${confirmed.length} decision${confirmed.length === 1 ? '' : 's'}` +
        (assignedActions.length > 0 ? ` and captured ${assignedActions.length} explicitly assigned action item${assignedActions.length === 1 ? '' : 's'}.` : '.')
      : `No explicitly confirmed final decisions were recorded in the transcript.`,
    unresolvedItems.length > 0
      ? `${unresolvedItems.length} unresolved item${unresolvedItems.length === 1 ? '' : 's'} require follow-up.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    purpose,
    whatWasDiscussed,
    majorOutcomes,
    purposeAchieved,
    purposeNote,
    overviewParagraph,
  };
}

function buildNextSteps(
  actionItems: MeetingActionItem[],
  unresolvedItems: MeetingUnresolvedItem[]
): MeetingNextStep[] {
  const steps: MeetingNextStep[] = [];
  let idx = 1;

  for (const act of actionItems) {
    const isConfirmed = act.category === 'assigned' && act.ownerExplicit;
    steps.push({
      id: `step-${idx++}`,
      text: act.text,
      kind: isConfirmed ? 'confirmed-commitment' : 'ai-suggestion',
      owner: act.owner !== 'Unassigned' ? act.owner : undefined,
      dueDate: act.dueDate,
      timestamp: act.timestamp,
      sourceSegmentIds: act.sourceSegmentIds || [],
    });
  }

  for (const u of unresolvedItems.slice(0, 4)) {
    steps.push({
      id: `step-${idx++}`,
      text: `Follow up to resolve (${u.kind.replace('-', ' ')}): ${truncateSentence(u.text, 130)}`,
      kind: 'ai-suggestion',
      owner: undefined,
      timestamp: u.timestamp,
      sourceSegmentIds: u.sourceSegmentIds || [],
    });
  }

  return steps;
}

// ---------------------------------------------------------------------------
// Stage 11: Schema Validator
// ---------------------------------------------------------------------------

export function validateMeetingIntelligenceReport(
  report: MeetingIntelligenceReport,
  validSegmentIds: Set<string>,
  knownSpeakers: Set<string>,
  rawTranscriptLower: string
): { report: MeetingIntelligenceReport; validationWarnings: string[] } {
  const validationWarnings: string[] = [];

  const filterIds = (ids: unknown): string[] => {
    if (!Array.isArray(ids)) return [];
    return ids.filter((id): id is string => typeof id === 'string' && validSegmentIds.has(id));
  };

  // Validate executiveSummary
  const validPurpose = new Set(['yes', 'partially', 'unclear', 'no']);
  const exec = report.executiveSummary || {
    purpose: 'Not specified',
    whatWasDiscussed: 'Insufficient evidence',
    majorOutcomes: [],
    purposeAchieved: 'unclear' as const,
    purposeNote: 'No summary available.',
    overviewParagraph: 'Insufficient evidence to generate summary.',
  };

  if (!validPurpose.has(exec.purposeAchieved)) {
    exec.purposeAchieved = 'unclear';
    validationWarnings.push('Normalized invalid purposeAchieved value to "unclear".');
  }

  // Validate speaker contributions bounds & segment refs
  const safeSpeakers = (Array.isArray(report.speakerContributions) ? report.speakerContributions : []).map((sc) => ({
    ...sc,
    sharePercent: Math.max(0, Math.min(100, Number.isFinite(sc.sharePercent) ? Math.round(sc.sharePercent) : 0)),
    sourceSegmentIds: filterIds(sc.sourceSegmentIds),
    discussed: Array.isArray(sc.discussed) ? sc.discussed.filter((x) => typeof x === 'string') : [],
    suggestions: Array.isArray(sc.suggestions) ? sc.suggestions.filter((x) => typeof x === 'string') : [],
    concerns: Array.isArray(sc.concerns) ? sc.concerns.filter((x) => typeof x === 'string') : [],
    supportedDecisions: Array.isArray(sc.supportedDecisions) ? sc.supportedDecisions.filter((x) => typeof x === 'string') : [],
    acceptedResponsibilities: Array.isArray(sc.acceptedResponsibilities)
      ? sc.acceptedResponsibilities.filter((x) => typeof x === 'string')
      : [],
    timestamps: Array.isArray(sc.timestamps) ? sc.timestamps.filter((x) => typeof x === 'string') : [],
  }));

  // Validate nextSteps — never allow hallucinated owners/dates if LLM injected them
  const safeNextSteps = (Array.isArray(report.nextSteps) ? report.nextSteps : []).map((ns) => {
    let owner = ns.owner;
    if (owner && owner !== 'Unassigned' && !knownSpeakers.has(owner.toLowerCase()) && !rawTranscriptLower.includes(owner.toLowerCase().split(' ')[0])) {
      validationWarnings.push(`Removed ungrounded owner "${owner}" from a next step.`);
      owner = undefined;
    }
    let dueDate = ns.dueDate;
    if (dueDate && !rawTranscriptLower.includes(dueDate.toLowerCase().replace(/^(by|before|due)\s+/i, '').trim())) {
      validationWarnings.push(`Removed ungrounded deadline "${dueDate}" from a next step.`);
      dueDate = undefined;
    }
    return {
      ...ns,
      kind: ns.kind === 'confirmed-commitment' ? ('confirmed-commitment' as const) : ('ai-suggestion' as const),
      owner,
      dueDate,
      sourceSegmentIds: filterIds(ns.sourceSegmentIds),
    };
  });

  // Validate topics
  const safeTopics = (Array.isArray(report.whatHappened?.topics) ? report.whatHappened.topics : []).map((t) => ({
    ...t,
    sourceSegmentIds: filterIds(t.sourceSegmentIds),
  }));

  return {
    report: {
      ...report,
      executiveSummary: exec,
      whatHappened: {
        overview: report.whatHappened?.overview || '',
        topics: safeTopics,
        problemsRaised: Array.isArray(report.whatHappened?.problemsRaised) ? report.whatHappened.problemsRaised : [],
        proposedSolutions: Array.isArray(report.whatHappened?.proposedSolutions) ? report.whatHappened.proposedSolutions : [],
        differentOpinions: Array.isArray(report.whatHappened?.differentOpinions) ? report.whatHappened.differentOpinions : [],
        agreements: Array.isArray(report.whatHappened?.agreements) ? report.whatHappened.agreements : [],
        disagreements: Array.isArray(report.whatHappened?.disagreements) ? report.whatHappened.disagreements : [],
        finalOutcomes: Array.isArray(report.whatHappened?.finalOutcomes) ? report.whatHappened.finalOutcomes : [],
      },
      speakerContributions: safeSpeakers,
      unresolvedItems: (Array.isArray(report.unresolvedItems) ? report.unresolvedItems : []).map((u) => ({
        ...u,
        sourceSegmentIds: filterIds(u.sourceSegmentIds),
      })),
      risksAndBlockers: (Array.isArray(report.risksAndBlockers) ? report.risksAndBlockers : []).map((r) => ({
        ...r,
        sourceSegmentIds: filterIds(r.sourceSegmentIds),
      })),
      nextSteps: safeNextSteps,
      warnings: Array.from(new Set([...(report.warnings || []), ...validationWarnings])),
    },
    validationWarnings,
  };
}

// ---------------------------------------------------------------------------
// Main Synchronous Deterministic Pipeline
// ---------------------------------------------------------------------------

export function analyzeMeetingTranscript(input: MeetingAnalysisInput): MeetingAnalysisResult {
  const stages: MeetingPipelineStage[] = [];
  const warnings: string[] = [];

  // Stage 1: Receive transcript & metadata
  const raw = (input.rawTranscript || '').trim();
  const hasMetadataParticipants = Boolean(input.participants && input.participants.length > 0);
  stages.push({
    stage: '1. Input & Metadata',
    status: raw ? 'completed' : 'warning',
    detail: raw
      ? `Received ${raw.split('\n').length} line(s) for "${input.title}".`
      : 'Transcript is missing or empty; insufficient evidence.',
  });

  // Stage 2: Normalize transcript structure
  let segments: TranscriptSegment[];
  if (input.existingSegments && input.existingSegments.length > 0) {
    segments = input.existingSegments.map((s) => ({ ...s, linkedInsightIds: [] }));
  } else {
    const parsed = parseTranscriptToSegments(raw, input.participants || [], input.fileName);
    segments = parsed.segments;
    warnings.push(...parsed.warnings);
  }
  stages.push({
    stage: '2. Normalize Transcript',
    status: segments.length > 0 ? (warnings.length > 0 ? 'warning' : 'completed') : 'skipped',
    detail: `Normalized ${segments.length} timestamped segment(s).`,
  });

  // Stage 3: Identify available speaker info
  const participantMap = new Map<string, MeetingParticipant>();
  (input.participants || []).forEach((p) => {
    if (p.name?.trim()) {
      participantMap.set(slugifySpeakerId(p.name), {
        ...p,
        speakerId: slugifySpeakerId(p.name),
      });
    }
  });
  for (const s of segments) {
    if (!participantMap.has(s.speakerId)) {
      participantMap.set(s.speakerId, {
        name: s.speakerName,
        role: s.speakerRole || (s.speakerConfidence === 'unknown' ? 'Unidentified Speaker' : 'Participant'),
        affiliation: s.speakerAffiliation,
        speakerId: s.speakerId,
        isInferred: s.speakerConfidence === 'unknown',
      });
    } else if (s.speakerRole) {
      const existing = participantMap.get(s.speakerId)!;
      if (!existing.role || existing.role === 'Participant' || existing.role === 'Team Contributor') {
        existing.role = s.speakerRole;
      }
    }
  }
  const participants = Array.from(participantMap.values());
  const unknownSpeakerCount = segments.filter((s) => s.speakerConfidence === 'unknown').length;
  stages.push({
    stage: '3. Speaker Identification',
    status: unknownSpeakerCount > 0 ? 'warning' : segments.length > 0 ? 'completed' : 'skipped',
    detail:
      unknownSpeakerCount > 0
        ? `${participants.length} label(s); ${unknownSpeakerCount} segment(s) lack explicit speaker identity.`
        : `${participants.length} speaker label(s) preserved (no auto-diarization).`,
  });

  // Handle empty / insufficient transcript gracefully
  if (segments.length === 0) {
    const emptyReport: MeetingIntelligenceReport = {
      generatedAt: new Date().toISOString(),
      executionMode: 'deterministic-local',
      providerLabel: 'DevAtlas Local Pipeline (No external transfer)',
      externalTransferPerformed: false,
      pipelineStages: [
        ...stages,
        { stage: '4–10. Analysis & Synthesis', status: 'skipped', detail: 'Insufficient transcript evidence.' },
        { stage: '11. Schema Validation', status: 'completed', detail: 'Returned empty grounded report.' },
      ],
      warnings: Array.from(new Set([...warnings, 'Insufficient evidence: no transcript segments found.'])),
      evidenceStatus: 'insufficient',
      executiveSummary: buildExecutiveSummary(input, [], [], [], [], []),
      whatHappened: {
        overview: 'No transcript provided yet. Paste or upload a transcript to generate meeting intelligence.',
        topics: [],
        problemsRaised: [],
        proposedSolutions: [],
        differentOpinions: [],
        agreements: [],
        disagreements: [],
        finalOutcomes: [],
      },
      speakerContributions: [],
      unresolvedItems: [],
      risksAndBlockers: [],
      nextSteps: [],
    };
    return {
      segments: [],
      participants,
      decisions: [],
      actionItems: [],
      discussionPoints: [],
      unresolvedQuestions: [],
      summary: emptyReport.executiveSummary.overviewParagraph,
      report: emptyReport,
      durationEstimateMinutes: input.durationMinutes || 0,
    };
  }

  // Stage 4: Topic Segmentation
  const topics = buildTopics(segments, raw);
  stages.push({
    stage: '4. Topic Segmentation',
    status: 'completed',
    detail: `Segmented conversation into ${topics.length} topic(s).`,
  });

  // Stage 5: Extract Decisions (Confirmed vs Proposed vs Unresolved)
  const { decisions, conflicts } = extractDecisions(segments);
  const confirmedCount = decisions.filter((d) => d.decisionStatus === 'confirmed').length;
  const proposedCount = decisions.filter((d) => d.decisionStatus === 'proposed').length;
  if (conflicts.length > 0) {
    warnings.push(`Detected ${conflicts.length} potentially conflicting decision statement(s); flagged for review.`);
  }
  stages.push({
    stage: '5. Decisions & Proposals',
    status: conflicts.length > 0 ? 'warning' : 'completed',
    detail: `${confirmedCount} confirmed, ${proposedCount} proposed, ${decisions.length - confirmedCount - proposedCount} unresolved.`,
  });

  // Stage 6: Extract Action Items
  const { actionItems, duplicatesMerged } = extractActionItems(segments, participants);
  const unassignedCount = actionItems.filter((a) => !a.ownerExplicit).length;
  if (duplicatesMerged > 0) {
    warnings.push(`Merged ${duplicatesMerged} duplicate action item(s) across transcript segments.`);
  }
  if (unassignedCount > 0) {
    warnings.push(`${unassignedCount} action item(s) had no explicitly stated owner and were left Unassigned.`);
  }
  stages.push({
    stage: '6. Action Items',
    status: unassignedCount > 0 ? 'warning' : 'completed',
    detail: `${actionItems.length} action item(s) (${actionItems.length - unassignedCount} explicitly owned, ${unassignedCount} unassigned/clarification).`,
  });

  // Stage 7: Unresolved Questions, Risks, Blockers, Dependencies
  const { unresolvedItems, risksAndBlockers } = extractUnresolvedAndRisks(segments, conflicts);
  stages.push({
    stage: '7. Questions, Risks & Blockers',
    status: 'completed',
    detail: `${unresolvedItems.length} unresolved item(s), ${risksAndBlockers.length} risk/blocker signal(s).`,
  });

  // Stage 8: Executive Summary
  const executiveSummary = buildExecutiveSummary(input, segments, topics, decisions, actionItems, unresolvedItems);
  stages.push({
    stage: '8. Executive Summary',
    status: 'completed',
    detail: `Purpose achieved: ${executiveSummary.purposeAchieved}.`,
  });

  // Stage 9: Speaker Contributions
  const speakerContributions = buildSpeakerContributions(segments, decisions, actionItems);
  stages.push({
    stage: '9. Speaker Contributions',
    status: 'completed',
    detail: `Summarized ${speakerContributions.length} participant(s) from spoken segments.`,
  });

  // Stage 10: Evidence & Next Steps
  const nextSteps = buildNextSteps(actionItems, unresolvedItems);
  stages.push({
    stage: '10. Evidence & Timestamps',
    status: 'completed',
    detail: `Linked insights to ${segments.filter((s) => s.linkedInsightIds && s.linkedInsightIds.length > 0).length} source segment(s).`,
  });

  // Determine evidence sufficiency
  const evidenceStatus: MeetingIntelligenceReport['evidenceStatus'] =
    segments.length >= 4 && unknownSpeakerCount < segments.length
      ? 'sufficient'
      : 'partial';

  if (evidenceStatus === 'partial') {
    warnings.push('Evidence is partial (short transcript or missing speaker labels). Review insights before sharing.');
  }

  const allProblems = Array.from(new Set(topics.flatMap((t) => t.problemsRaised))).slice(0, 8);
  const allSolutions = Array.from(new Set(topics.flatMap((t) => t.proposedSolutions))).slice(0, 8);
  const allOpinions = Array.from(new Set(topics.flatMap((t) => t.differentOpinions))).slice(0, 8);
  const allAgreements = Array.from(new Set(topics.flatMap((t) => t.agreements))).slice(0, 8);
  const allDisagreements = Array.from(new Set(topics.flatMap((t) => t.disagreements))).slice(0, 8);
  const finalOutcomes = decisions
    .filter((d) => d.decisionStatus === 'confirmed')
    .map((d) => d.text)
    .slice(0, 8);

  const rawReport: MeetingIntelligenceReport = {
    generatedAt: new Date().toISOString(),
    executionMode: 'deterministic-local',
    providerLabel: 'DevAtlas Local Pipeline (No external transfer)',
    externalTransferPerformed: false,
    pipelineStages: stages,
    warnings: Array.from(new Set(warnings)),
    evidenceStatus,
    executiveSummary,
    whatHappened: {
      overview: `${input.title} covered ${topics.length} topic area${topics.length === 1 ? '' : 's'} with ${speakerContributions.length} speaker label${speakerContributions.length === 1 ? '' : 's'}.`,
      topics,
      problemsRaised: allProblems,
      proposedSolutions: allSolutions,
      differentOpinions: allOpinions,
      agreements: allAgreements,
      disagreements: allDisagreements,
      finalOutcomes,
    },
    speakerContributions,
    unresolvedItems,
    risksAndBlockers,
    nextSteps,
  };

  // Stage 11: Validate structured output
  const validSegIds = new Set(segments.map((s) => s.id));
  const knownSpeakerSet = new Set(participants.map((p) => p.name.toLowerCase()));
  const validated = validateMeetingIntelligenceReport(rawReport, validSegIds, knownSpeakerSet, raw.toLowerCase());
  validated.report.pipelineStages.push({
    stage: '11. Schema Validation',
    status: validated.validationWarnings.length > 0 ? 'warning' : 'completed',
    detail:
      validated.validationWarnings.length > 0
        ? `Validated with ${validated.validationWarnings.length} adjustment(s).`
        : 'All references, bounds, and schemas verified.',
  });

  // Legacy-compatible discussionPoints for existing DevAtlas widgets (Overview, AI Studio context)
  const discussionPoints: MeetingDiscussionPoint[] = topics.map((t) => ({
    topic: t.topic,
    summary: t.summary,
    speaker: t.speakers[0],
    timestamp: t.startTimestamp,
    sourceSegmentIds: t.sourceSegmentIds,
  }));

  // Estimate duration from timestamps if user didn't provide one
  const timedSecs = segments
    .map((s) => s.timestampSeconds)
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);
  const spanMinutes =
    timedSecs.length >= 2
      ? Math.max(1, Math.round((timedSecs[timedSecs.length - 1] - timedSecs[0]) / 60) + 1)
      : Math.max(5, Math.round(segments.length * 1.5));

  return {
    segments,
    participants,
    decisions,
    actionItems,
    discussionPoints,
    unresolvedQuestions: unresolvedItems.map((u) => u.text),
    summary: validated.report.executiveSummary.overviewParagraph,
    report: validated.report,
    durationEstimateMinutes: input.durationMinutes || spanMinutes,
  };
}

// ---------------------------------------------------------------------------
// Optional Live LLM Enhancement (Reuses existing aiService.ts & user consent)
// ---------------------------------------------------------------------------

export async function analyzeMeetingWithAI(
  input: MeetingAnalysisInput,
  signal?: AbortSignal
): Promise<MeetingAnalysisResult> {
  // Always compute grounded deterministic baseline first so evidence IDs, timestamps, and fallback exist
  const baseline = analyzeMeetingTranscript(input);

  const canUseExternal =
    Boolean(input.useExternalAI) &&
    Boolean(input.providerConfig?.apiKey && input.providerConfig.apiKey.trim().length > 0) &&
    baseline.segments.length > 0;

  if (!canUseExternal || !input.providerConfig) {
    return baseline;
  }

  const numberedTranscript = baseline.segments
    .map((s) => `[${s.id} | ${s.timestamp} | ${s.speakerName}${s.speakerRole ? ` (${s.speakerRole})` : ''}]: ${s.content}`)
    .join('\n');

  const systemPrompt = [
    'You are DevAtlas Meeting Intelligence.',
    'Analyze ONLY the provided transcript segments. Do NOT invent owners, due dates, speaker identities, or decisions.',
    'Return ONLY valid JSON with keys: executiveSummary ({ purpose, whatWasDiscussed, majorOutcomes, purposeAchieved, purposeNote, overviewParagraph }), whatHappenedOverview, problemsRaised, proposedSolutions, agreements, disagreements, finalOutcomes.',
    'purposeAchieved must be one of: "yes", "partially", "unclear", "no".',
  ].join(' ');

  try {
    const response = await sendAIRequest(
      [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `Meeting: ${input.title}\nType: ${input.meetingType || 'General'}\nTranscript:\n${numberedTranscript.slice(0, 14000)}`,
        },
      ],
      input.providerConfig,
      signal
    );

    // Extract JSON block defensively
    const jsonMatch = response.content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Model response did not contain a valid JSON object.');
    }
    const parsed = JSON.parse(jsonMatch[0]);

    if (!parsed.executiveSummary || typeof parsed.executiveSummary !== 'object') {
      throw new Error('Model JSON missing required executiveSummary field.');
    }

    const mergedReport: MeetingIntelligenceReport = {
      ...baseline.report,
      executionMode: 'live-llm',
      providerLabel: `${input.providerConfig.provider.toUpperCase()} / ${response.metadata.model || input.providerConfig.model}`,
      modelUsed: response.metadata.model || input.providerConfig.model,
      externalTransferPerformed: true,
      executiveSummary: {
        purpose: String(parsed.executiveSummary.purpose || baseline.report.executiveSummary.purpose),
        whatWasDiscussed: String(parsed.executiveSummary.whatWasDiscussed || baseline.report.executiveSummary.whatWasDiscussed),
        majorOutcomes: Array.isArray(parsed.executiveSummary.majorOutcomes)
          ? parsed.executiveSummary.majorOutcomes.map(String)
          : baseline.report.executiveSummary.majorOutcomes,
        purposeAchieved: parsed.executiveSummary.purposeAchieved || baseline.report.executiveSummary.purposeAchieved,
        purposeNote: String(parsed.executiveSummary.purposeNote || baseline.report.executiveSummary.purposeNote),
        overviewParagraph: String(parsed.executiveSummary.overviewParagraph || baseline.report.executiveSummary.overviewParagraph),
      },
      whatHappened: {
        ...baseline.report.whatHappened,
        overview: String(parsed.whatHappenedOverview || baseline.report.whatHappened.overview),
        problemsRaised: Array.isArray(parsed.problemsRaised) ? parsed.problemsRaised.map(String) : baseline.report.whatHappened.problemsRaised,
        proposedSolutions: Array.isArray(parsed.proposedSolutions) ? parsed.proposedSolutions.map(String) : baseline.report.whatHappened.proposedSolutions,
        agreements: Array.isArray(parsed.agreements) ? parsed.agreements.map(String) : baseline.report.whatHappened.agreements,
        disagreements: Array.isArray(parsed.disagreements) ? parsed.disagreements.map(String) : baseline.report.whatHappened.disagreements,
        finalOutcomes: Array.isArray(parsed.finalOutcomes) ? parsed.finalOutcomes.map(String) : baseline.report.whatHappened.finalOutcomes,
      },
    };

    const validSegIds = new Set(baseline.segments.map((s) => s.id));
    const knownSpeakers = new Set(baseline.participants.map((p) => p.name.toLowerCase()));
    const validated = validateMeetingIntelligenceReport(
      mergedReport,
      validSegIds,
      knownSpeakers,
      (input.rawTranscript || '').toLowerCase()
    );

    return {
      ...baseline,
      summary: validated.report.executiveSummary.overviewParagraph,
      report: validated.report,
    };
  } catch (err) {
    // Graceful fallback without logging raw transcript
    const errMsg = err instanceof Error ? err.message : 'External AI provider failed.';
    return {
      ...baseline,
      report: {
        ...baseline.report,
        executionMode: 'hybrid-fallback',
        providerLabel: 'DevAtlas Local Pipeline (Fallback after external AI error)',
        externalTransferPerformed: true,
        warnings: [
          ...baseline.report.warnings,
          `Configured AI provider did not return a valid structured response (${errMsg}). Completed safely using the deterministic local pipeline.`,
        ],
      },
    };
  }
}

export function recomputeReportFromEditedMeeting(params: {
  title: string;
  description?: string;
  meetingType?: MeetingType;
  segments: TranscriptSegment[];
  participants: MeetingParticipant[];
  decisions: MeetingDecisionItem[];
  actionItems: MeetingActionItem[];
  existingReport: MeetingIntelligenceReport;
}): MeetingIntelligenceReport {
  const speakerContributions = buildSpeakerContributions(
    params.segments,
    params.decisions,
    params.actionItems
  );
  const nextSteps = buildNextSteps(params.actionItems, params.existingReport.unresolvedItems);

  return {
    ...params.existingReport,
    speakerContributions,
    nextSteps,
    humanReviewed: true,
    humanReviewedAt: new Date().toISOString(),
  };
}
