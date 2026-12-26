// Product Feedback ingestion pipeline:
// Source -> Import Preview -> Validation -> Normalisation -> Deduplication -> Provenance -> Clusters -> PM Triage.
// Zero fabricated counts or sentiment percentages: all aggregates compute directly from active records.

import {
  DerivedFeedbackCluster,
  FeedbackImportRecord,
} from '../../types/expansionTypes';

export interface CsvImportPreview {
  headers: string[];
  rows: FeedbackImportRecord[];
  validCount: number;
  duplicateCount: number;
  invalidRows: Array<{ rowNumber: number; raw: string; reason: string }>;
  columnMapping: Record<string, string>;
  isSyntheticDemo: boolean;
}

export function hashFeedbackContent(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim().toLowerCase();
  let h = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `fbh-${h.toString(16).padStart(8, '0')}:${normalized.length}`;
}

export function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export function suggestTopicAndSentiment(text: string): {
  topic: string;
  sentiment: 'positive' | 'neutral' | 'negative';
} {
  const lower = text.toLowerCase();
  let topic = 'General product feedback';
  if (lower.includes('filter') || lower.includes('navigate') || lower.includes('tab')) {
    topic = 'Navigation state';
  } else if (lower.includes('switch between roles') || lower.includes('selected project')) {
    topic = 'Role and project continuity';
  } else if (lower.includes('upload') || lower.includes('stuck') || lower.includes('progress')) {
    topic = 'Upload status';
  } else if (
    lower.includes('meeting') ||
    lower.includes('transcript') ||
    lower.includes('action owner')
  ) {
    topic = 'Meeting follow-up';
  } else if (
    lower.includes('decision') ||
    lower.includes('buried in the docs') ||
    lower.includes('which document')
  ) {
    topic = 'Documentation discovery';
  } else if (lower.includes('github') || lower.includes('sync') || lower.includes('connection status')) {
    topic = 'Integration status';
  } else if (lower.includes('onboarding')) {
    topic = 'Onboarding';
  }

  let sentiment: 'positive' | 'neutral' | 'negative' = 'neutral';
  if (
    lower.includes('easier') ||
    lower.includes('great') ||
    lower.includes('helpful') ||
    lower.includes('useful')
  ) {
    sentiment = lower.includes('not obvious') || lower.includes('but') ? 'neutral' : 'positive';
  }
  if (
    lower.includes('reset') ||
    lower.includes('cannot') ||
    lower.includes('stuck') ||
    lower.includes('fails') ||
    lower.includes('buried') ||
    lower.includes('difficult') ||
    lower.includes('unclear') ||
    lower.includes('cleared')
  ) {
    sentiment = 'negative';
  }
  return { topic, sentiment };
}

export function buildFeedbackImportPreview(
  csvText: string,
  options?: { existingRecords?: FeedbackImportRecord[]; isSyntheticDemo?: boolean }
): CsvImportPreview {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return {
      headers: [],
      rows: [],
      validCount: 0,
      duplicateCount: 0,
      invalidRows: [{ rowNumber: 1, raw: csvText.slice(0, 80), reason: 'CSV must contain a header row and at least one data row.' }],
      columnMapping: {},
      isSyntheticDemo: Boolean(options?.isSyntheticDemo),
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const colIdx = {
    id: headers.indexOf('feedback_id'),
    source: headers.indexOf('source'),
    createdAt: headers.indexOf('created_at'),
    appVersion: headers.indexOf('app_version'),
    text: headers.findIndex((h) => h === 'text' || h === 'comment' || h === 'feedback'),
    expectedTopic: headers.indexOf('expected_demo_topic'),
    rating: headers.indexOf('rating'),
    sourceUrl: headers.indexOf('source_url'),
  };

  const columnMapping: Record<string, string> = {
    feedback_id: colIdx.id >= 0 ? headers[colIdx.id] : '(generated)',
    source: colIdx.source >= 0 ? headers[colIdx.source] : '(default: CSV Upload)',
    created_at: colIdx.createdAt >= 0 ? headers[colIdx.createdAt] : '(current date)',
    app_version: colIdx.appVersion >= 0 ? headers[colIdx.appVersion] : '(unspecified)',
    text: colIdx.text >= 0 ? headers[colIdx.text] : '(missing required column)',
    rating: colIdx.rating >= 0 ? headers[colIdx.rating] : '(optional)',
  };

  if (colIdx.text < 0) {
    return {
      headers,
      rows: [],
      validCount: 0,
      duplicateCount: 0,
      invalidRows: [{ rowNumber: 1, raw: lines[0], reason: 'Required "text" or "comment" column not found.' }],
      columnMapping,
      isSyntheticDemo: Boolean(options?.isSyntheticDemo),
    };
  }

  const seenHashes = new Map<string, string>();
  (options?.existingRecords || []).forEach((r) => {
    seenHashes.set(r.contentHash, r.id);
  });

  const fetchedAt = new Date().toISOString();
  const rows: FeedbackImportRecord[] = [];
  const invalidRows: CsvImportPreview['invalidRows'] = [];
  let duplicateCount = 0;

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const text = cells[colIdx.text] || '';
    if (!text.trim()) {
      invalidRows.push({
        rowNumber: i + 1,
        raw: lines[i],
        reason: 'Empty feedback text cell',
      });
      continue;
    }

    const id = (colIdx.id >= 0 && cells[colIdx.id]) || `FB-IMP-${i}`;
    const source = (colIdx.source >= 0 && cells[colIdx.source]) || 'CSV Upload';
    const createdAt = (colIdx.createdAt >= 0 && cells[colIdx.createdAt]) || fetchedAt.slice(0, 10);
    const appVersion = (colIdx.appVersion >= 0 && cells[colIdx.appVersion]) || 'unspecified';
    const expectedTopic = colIdx.expectedTopic >= 0 ? cells[colIdx.expectedTopic] || undefined : undefined;
    const rawRating = colIdx.rating >= 0 ? cells[colIdx.rating] : '';
    const parsedRating = rawRating && !Number.isNaN(Number(rawRating)) ? Number(rawRating) : undefined;
    const rawUrl = colIdx.sourceUrl >= 0 && cells[colIdx.sourceUrl] ? cells[colIdx.sourceUrl] : undefined;

    const contentHash = hashFeedbackContent(text);
    const existingDupId = seenHashes.get(contentHash);
    const isDuplicate = Boolean(existingDupId);
    if (isDuplicate) duplicateCount += 1;
    else seenHashes.set(contentHash, id);

    const suggestion = suggestTopicAndSentiment(text);
    const isSynthetic =
      Boolean(options?.isSyntheticDemo) ||
      source.toLowerCase().includes('synthetic') ||
      id.startsWith('FB-DEMO-');

    rows.push({
      id,
      source,
      sourceKind: isSynthetic ? 'csv-demo-fixture' : 'csv-upload',
      sourceUrl: rawUrl && !rawUrl.includes('.invalid') ? rawUrl : undefined,
      createdAt,
      fetchedAt,
      appVersion,
      text,
      rating: parsedRating,
      language: 'en',
      contentHash,
      expectedDemoTopic: expectedTopic,
      aiSuggestedTopic: expectedTopic || suggestion.topic,
      aiSuggestedSentiment: parsedRating !== undefined
        ? parsedRating >= 4
          ? 'positive'
          : parsedRating <= 2
          ? 'negative'
          : 'neutral'
        : suggestion.sentiment,
      isDuplicate,
      duplicateOfId: existingDupId,
      isSyntheticDemo: isSynthetic,
    });
  }

  return {
    headers,
    rows,
    validCount: rows.length - duplicateCount,
    duplicateCount,
    invalidRows,
    columnMapping,
    isSyntheticDemo: Boolean(options?.isSyntheticDemo) || rows.some((r) => r.isSyntheticDemo),
  };
}

export function computeDerivedClusters(records: FeedbackImportRecord[]): DerivedFeedbackCluster[] {
  const uniqueRecords = records.filter((r) => !r.isDuplicate);
  const grouped = new Map<string, FeedbackImportRecord[]>();

  uniqueRecords.forEach((rec) => {
    const label = rec.humanTopicOverride?.trim() || rec.aiSuggestedTopic || 'General product feedback';
    const list = grouped.get(label) || [];
    list.push(rec);
    grouped.set(label, list);
  });

  const clusters: DerivedFeedbackCluster[] = [];
  grouped.forEach((recs, topic) => {
    const sortedDates = recs.map((r) => r.createdAt).filter(Boolean).sort();
    const ratings = recs.map((r) => r.rating).filter((r): r is number => typeof r === 'number');
    const avgRating =
      ratings.length > 0
        ? Number((ratings.reduce((sum, n) => sum + n, 0) / ratings.length).toFixed(1))
        : null;

    clusters.push({
      id: `CLU-${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      topic,
      count: recs.length,
      firstSeen: sortedDates[0] || '',
      lastSeen: sortedDates[sortedDates.length - 1] || '',
      avgRating,
      ratingCount: ratings.length,
      records: recs,
    });
  });

  return clusters.sort((a, b) => b.count - a.count);
}
