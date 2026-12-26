// Strict Figma URL parser, node-ID targeting converter, Embed 2.0 URL builder,
// and exact postMessage origin guard per docs/10_FIGMA_NODE_TARGETING_AND_PRODUCTION_PREVIEW.md.

import { FigmaAccessState, ParsedFigmaUrl } from '../../types/expansionTypes';

const ALLOWED_FIGMA_HOSTS = new Set(['figma.com', 'www.figma.com', 'embed.figma.com']);
const ALLOWED_FILE_TYPES = new Set(['design', 'file', 'proto', 'board']);
const SAFE_NODE_ID_PATTERN = /^[A-Za-z0-9_:-]{1,64}$/;
const SAFE_FILE_KEY_PATTERN = /^[A-Za-z0-9_-]{3,128}$/;

export function toEmbedNodeId(rawNodeId: string): string {
  const cleaned = rawNodeId.trim();
  if (!SAFE_NODE_ID_PATTERN.test(cleaned)) {
    throw new Error(`Invalid Figma node-id syntax: "${rawNodeId}"`);
  }
  return cleaned.replace(/:/g, '-');
}

export function toRestApiNodeId(rawNodeId: string): string {
  const cleaned = rawNodeId.trim();
  if (!SAFE_NODE_ID_PATTERN.test(cleaned)) {
    throw new Error(`Invalid Figma node-id syntax: "${rawNodeId}"`);
  }
  return cleaned.replace(/-/g, ':');
}

export function isAllowedFigmaPostMessageOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' && ALLOWED_FIGMA_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function parseFigmaUrl(rawInput: string): ParsedFigmaUrl {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      fileType: null,
      fileKey: '',
      fileName: '',
      embedUrl: null,
      rawUrl: rawInput,
      error: 'Enter a Figma URL or select a seeded demo frame.',
    };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return {
      valid: false,
      fileType: null,
      fileKey: '',
      fileName: '',
      embedUrl: null,
      rawUrl: rawInput,
      error: 'Malformed URL. Paste a valid https://www.figma.com/design/... URL.',
    };
  }

  if (url.protocol !== 'https:') {
    return {
      valid: false,
      fileType: null,
      fileKey: '',
      fileName: '',
      embedUrl: null,
      rawUrl: rawInput,
      error: 'Blocked unsafe protocol. Only https:// Figma URLs are permitted.',
    };
  }

  const host = url.hostname.toLowerCase();
  if (!ALLOWED_FIGMA_HOSTS.has(host)) {
    return {
      valid: false,
      fileType: null,
      fileKey: '',
      fileName: '',
      embedUrl: null,
      rawUrl: rawInput,
      error: `Untrusted host "${host}". Only official figma.com domains are allowlisted.`,
    };
  }

  // Expected paths: /{type}/{fileKey}/{optional-slug}
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    return {
      valid: false,
      fileType: null,
      fileKey: '',
      fileName: '',
      embedUrl: null,
      rawUrl: rawInput,
      error: 'Figma URL must include /{type}/{fileKey} (for example /design/<key>/Frame).',
    };
  }

  const rawType = segments[0].toLowerCase();
  if (!ALLOWED_FILE_TYPES.has(rawType)) {
    return {
      valid: false,
      fileType: null,
      fileKey: '',
      fileName: '',
      embedUrl: null,
      rawUrl: rawInput,
      error: `Unsupported Figma file type "${segments[0]}". Expected design, file, proto, or board.`,
    };
  }

  const fileKey = segments[1];
  if (!SAFE_FILE_KEY_PATTERN.test(fileKey)) {
    return {
      valid: false,
      fileType: null,
      fileKey: '',
      fileName: '',
      embedUrl: null,
      rawUrl: rawInput,
      error: 'Invalid Figma file key in URL.',
    };
  }

  const fileName = decodeURIComponent(segments[2] || 'Devatless-Design-Review');
  const rawNodeId = url.searchParams.get('node-id');
  const rawVersionId = url.searchParams.get('version-id');

  let embedNodeId: string | undefined;
  let restNodeId: string | undefined;
  if (rawNodeId !== null && rawNodeId.trim() !== '') {
    if (!SAFE_NODE_ID_PATTERN.test(rawNodeId.trim())) {
      return {
        valid: false,
        fileType: rawType as ParsedFigmaUrl['fileType'],
        fileKey,
        fileName,
        embedUrl: null,
        rawUrl: rawInput,
        error: `Malformed Figma node-id query value "${rawNodeId}".`,
      };
    }
    embedNodeId = toEmbedNodeId(rawNodeId);
    restNodeId = toRestApiNodeId(rawNodeId);
  }

  // Construct strict official Figma Embed 2.0 URL retaining ONLY safe documented params
  const safeSlug = encodeURIComponent(fileName).replace(/%20/g, '-');
  const embedParams = new URLSearchParams();
  embedParams.set('embed-host', 'devatless');
  if (embedNodeId) {
    embedParams.set('node-id', embedNodeId);
  }
  if (rawVersionId && /^[A-Za-z0-9_-]{1,64}$/.test(rawVersionId)) {
    embedParams.set('version-id', rawVersionId);
  }

  const isDemoPlaceholder = fileKey.toUpperCase() === 'DEMO_FILE_KEY';
  const embedUrl = isDemoPlaceholder
    ? null
    : `https://embed.figma.com/${rawType}/${encodeURIComponent(fileKey)}/${safeSlug}?${embedParams.toString()}`;

  return {
    valid: true,
    fileType: rawType as ParsedFigmaUrl['fileType'],
    fileKey,
    fileName,
    nodeId: embedNodeId,
    restNodeId,
    versionId: rawVersionId || undefined,
    embedUrl,
    rawUrl: rawInput,
    accessNotice: isDemoPlaceholder
      ? 'Seeded hackathon fixture frame (no external Figma account required).'
      : embedNodeId
      ? `Targeted exact Figma node ${embedNodeId} via Embed 2.0.`
      : 'Loaded full Figma file preview via Embed 2.0 (no node-id required). Optionally pick a frame below.',
  };
}

export function resolveFigmaAccessGuidance(state: FigmaAccessState): {
  title: string;
  guidance: string;
} {
  switch (state) {
    case 'private-access-required':
      return {
        title: 'Private Figma file requires access permission',
        guidance:
          'This Figma file cannot be embedded without active Figma viewing access or configured server-side Figma OAuth (file_content:read). Use Open in Figma to check sharing, or upload an authorised PNG/WebP frame snapshot below.',
      };
    case 'missing-node-id':
      return {
        title: 'Showing full Figma file preview (no node-id required)',
        guidance:
          'You can browse, pan, and zoom the entire Figma file below without a node-id. Optionally pick a specific frame to narrow the review target.',
      };
    case 'unavailable':
      return {
        title: 'Figma Embed did not confirm load or is restricted',
        guidance:
          'Ensure browser third-party framing for embed.figma.com is permitted and that you have Figma view permission, or switch to an authorised image fallback.',
      };
    case 'fixture-only':
      return {
        title: 'Seeded Demo Design Frame Fixture',
        guidance:
          'Offline demo fixture representing the target Figma frame without external OAuth credentials. Paste any permitted Figma ?node-id=... URL above to load a live official Figma Embed 2.0 frame.',
      };
    case 'invalid-url':
      return {
        title: 'Invalid or Untrusted Figma URL',
        guidance: 'Only official https://www.figma.com/ or https://embed.figma.com/ design links are accepted.',
      };
    case 'public-embed':
    default:
      return {
        title: 'Official Figma Embed 2.0 Active',
        guidance:
          'Iframe targeted to the exact pasted node-id with embed-host=devatless. Review comments saved locally unless Figma OAuth write scope is connected.',
      };
  }
}
