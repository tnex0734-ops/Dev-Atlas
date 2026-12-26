// Workspace Source Code & Markdown Catalog Service
// Indexes real repository source files (.ts, .tsx, .css, .json, .html, .js) and Markdown (.md) documents
// using lazy Vite raw imports so the AI Prompt Engine can search, @-mention, tick/untick, and inject actual file contents.

import { FileVaultItem } from '../types';

export type RepoFileCategory = 'all' | 'code' | 'markdown' | 'styles-config' | 'vault';

export interface WorkspaceFileEntry {
  path: string;
  name: string;
  directory: string;
  extension: string;
  category: Exclude<RepoFileCategory, 'all'>;
  source: 'repo' | 'vault';
  summary?: string;
}

const RAW_FILE_MODULES: Record<string, () => Promise<string>> = {
  ...import.meta.glob<string>(
    [
      '/src/**/*.{ts,tsx,css,json,md}',
      '/docs/**/*.md',
      '/functions/src/**/*.ts',
      '/*.md',
      '/index.html',
      '/package.json',
      '/tailwind.config.js',
      '/vite.config.ts',
      '/tsconfig.json',
    ],
    { query: '?raw', import: 'default' }
  ),
};

const contentCache = new Map<string, string>();

function getExtension(filePath: string): string {
  const base = filePath.split('/').pop() || filePath;
  const dotIdx = base.lastIndexOf('.');
  return dotIdx >= 0 ? base.slice(dotIdx).toLowerCase() : '';
}

function classifyExtension(ext: string): Exclude<RepoFileCategory, 'all'> {
  if (ext === '.md' || ext === '.mdx') return 'markdown';
  if (ext === '.css' || ext === '.json' || ext === '.html' || ext === '.js') return 'styles-config';
  return 'code';
}

export function getFenceLanguage(extension: string): string {
  switch (extension) {
    case '.ts':
      return 'ts';
    case '.tsx':
      return 'tsx';
    case '.js':
      return 'js';
    case '.css':
      return 'css';
    case '.json':
      return 'json';
    case '.html':
      return 'html';
    case '.md':
    case '.mdx':
      return 'markdown';
    default:
      return 'text';
  }
}

export function listWorkspaceFiles(vaultFiles: FileVaultItem[] = []): WorkspaceFileEntry[] {
  const entries = new Map<string, WorkspaceFileEntry>();

  for (const rawKey of Object.keys(RAW_FILE_MODULES)) {
    const cleanPath = rawKey.replace(/^\/+/, '');
    if (!cleanPath || cleanPath.startsWith('.agents/')) continue;

    const parts = cleanPath.split('/');
    const name = parts[parts.length - 1] || cleanPath;
    const directory = parts.length > 1 ? parts.slice(0, -1).join('/') : 'root';
    const extension = getExtension(cleanPath);

    entries.set(cleanPath, {
      path: cleanPath,
      name,
      directory,
      extension,
      category: classifyExtension(extension),
      source: 'repo',
    });
  }

  for (const vaultItem of vaultFiles) {
    const vaultPath = `vault/${vaultItem.fileName}`;
    if (!entries.has(vaultPath)) {
      const ext = getExtension(vaultItem.fileName) || '.file';
      const kb = Math.max(1, Math.round(vaultItem.sizeBytes / 1024));
      entries.set(vaultPath, {
        path: vaultPath,
        name: vaultItem.fileName,
        directory: 'Project File Vault',
        extension: ext,
        category: ext === '.md' ? 'markdown' : 'vault',
        source: 'vault',
        summary: `${vaultItem.fileType} (${kb} KB) — ${vaultItem.associatedFeature}`,
      });
    }
  }

  const categoryPriority: Record<Exclude<RepoFileCategory, 'all'>, number> = {
    markdown: 0,
    code: 1,
    'styles-config': 2,
    vault: 3,
  };

  return Array.from(entries.values()).sort((a, b) => {
    const pDiff = categoryPriority[a.category] - categoryPriority[b.category];
    if (pDiff !== 0) return pDiff;
    return a.path.localeCompare(b.path);
  });
}

export function filterWorkspaceFiles(
  files: WorkspaceFileEntry[],
  query: string,
  category: RepoFileCategory = 'all'
): WorkspaceFileEntry[] {
  const q = query.trim().toLowerCase();
  const base =
    category === 'all' ? files : files.filter((f) => f.category === category);

  if (!q) return base;

  const scored = base
    .map((file) => {
      const lowerPath = file.path.toLowerCase();
      const lowerName = file.name.toLowerCase();
      const lowerExt = file.extension.toLowerCase();
      const lowerSummary = (file.summary || '').toLowerCase();

      if (lowerName === q) return { file, score: 100 };
      if (lowerName.startsWith(q)) return { file, score: 85 };
      if (lowerExt === q || `.${q}` === lowerExt) return { file, score: 75 };
      if (lowerName.includes(q)) return { file, score: 65 };
      if (lowerPath.includes(q)) return { file, score: 50 };
      if (lowerSummary.includes(q)) return { file, score: 30 };
      return null;
    })
    .filter((item): item is { file: WorkspaceFileEntry; score: number } => item !== null)
    .sort((a, b) => b.score - a.score || a.file.path.localeCompare(b.file.path));

  return scored.map((item) => item.file);
}

export async function loadWorkspaceFileContent(
  filePath: string,
  vaultFiles: FileVaultItem[] = []
): Promise<string> {
  const normalized = filePath.replace(/^\/+/, '');
  if (contentCache.has(normalized)) {
    return contentCache.get(normalized)!;
  }

  const loaderKey = `/${normalized}`;
  const loader = RAW_FILE_MODULES[loaderKey];
  if (loader) {
    try {
      const raw = await loader();
      const content = typeof raw === 'string' ? raw : String(raw ?? '');
      contentCache.set(normalized, content);
      return content;
    } catch (err) {
      const fallback = `// Unable to load ${normalized}: ${err instanceof Error ? err.message : 'read error'}`;
      contentCache.set(normalized, fallback);
      return fallback;
    }
  }

  if (normalized.startsWith('vault/')) {
    const fileName = normalized.replace(/^vault\//, '');
    const vaultItem = vaultFiles.find((v) => v.fileName === fileName);
    if (vaultItem) {
      const kb = Math.max(1, Math.round(vaultItem.sizeBytes / 1024));
      const metadataBody = [
        `// Workspace Vault File: ${vaultItem.fileName}`,
        `// Type: ${vaultItem.fileType} | Size: ${kb} KB | Uploaded by: ${vaultItem.uploadedBy}`,
        `// Feature: ${vaultItem.associatedFeature} (${vaultItem.uploadedAt})`,
      ].join('\n');
      contentCache.set(normalized, metadataBody);
      return metadataBody;
    }
  }

  return `// File reference queued: ${normalized}`;
}

export function getCachedFileContent(filePath: string): string | undefined {
  return contentCache.get(filePath.replace(/^\/+/, ''));
}

export function truncateForPrompt(
  content: string,
  isCompact: boolean,
  filePath: string
): { body: string; truncated: boolean } {
  const maxChars = isCompact ? 1400 : 18000;
  if (content.length <= maxChars) {
    return { body: content, truncated: false };
  }
  return {
    body: `${content.slice(0, maxChars)}\n\n/* ... truncated (${content.length - maxChars} more chars in ${filePath}) ... */`,
    truncated: true,
  };
}
