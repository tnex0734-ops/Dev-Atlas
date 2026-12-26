// Real Repository TypeScript Compiler AST + Git Indexer for DevAtlas Graphify.
// Runs locally inside the Vite dev server bridge (never in browser bundle).
// Enforces secret/config exclusions matching src/services/graph/graphifyAdapter.ts.

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import ts from 'typescript';
import type {
  CodeGraph,
  CodeGraphEdge,
  CodeGraphNode,
  GraphEdgeType,
  GraphNodeType,
} from '../src/types/graphTypes';

const execFileAsync = promisify(execFile);

const EXCLUDED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'graphify-out',
  '.local',
  '.firebase',
  '.vercel',
  '.agents',
  '.agent',
  '.idx',
  '.vscode',
]);

const EXCLUDED_FILE_REGEXES: RegExp[] = [
  /(^|\/)\.env($|\.)/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /\.secret/i,
  /credentials/i,
  /serviceAccount/i,
  /firebase-admin/i,
  /^src\/graphify-out\//i,
];

export const SAFE_GIT_REF_REGEX = /^(?!-)[A-Za-z0-9_.\-\/^~]{1,120}$/;

const EXTERNAL_BOUNDARY_PACKAGES: Array<{
  match: (spec: string) => boolean;
  id: string;
  label: string;
  type: GraphNodeType;
  description: string;
}> = [
  {
    match: (s) => s === 'firebase/firestore' || s.startsWith('firebase/firestore/'),
    id: 'ext:firebase/firestore',
    label: 'Firebase Firestore',
    type: 'database',
    description: 'Cloud Firestore client SDK boundary',
  },
  {
    match: (s) => s === 'firebase/auth' || s.startsWith('firebase/auth/'),
    id: 'ext:firebase/auth',
    label: 'Firebase Auth',
    type: 'api',
    description: 'Firebase Authentication boundary',
  },
  {
    match: (s) => s === 'firebase/storage' || s.startsWith('firebase/storage/'),
    id: 'ext:firebase/storage',
    label: 'Firebase Storage',
    type: 'database',
    description: 'Firebase Cloud Storage SDK boundary',
  },
  {
    match: (s) => s === 'recharts',
    id: 'ext:recharts',
    label: 'Recharts Visualization',
    type: 'package',
    description: 'Charting library dependency',
  },
  {
    match: (s) => s === 'jszip' || s === 'docx-preview',
    id: 'ext:ooxml-docx',
    label: 'DOCX / JSZip Runtime',
    type: 'package',
    description: 'OOXML archive parser & renderer',
  },
];

export interface RepoGitStatusInfo {
  gitAvailable: boolean;
  repoName: string;
  branch: string;
  headSha: string;
  shortSha: string;
  headCommittedAt: string;
  workingTreeDirty: boolean;
  modifiedTrackedFiles: string[];
  untrackedFiles: string[];
}

export interface RepoIndexResult {
  graph: CodeGraph;
  git: RepoGitStatusInfo;
  durationMs: number;
  stats: {
    filesScanned: number;
    symbolsExtracted: number;
    edgesExtracted: number;
    testFiles: number;
    externalBoundaries: number;
  };
}

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

export function isExcludedRelativePath(relPath: string): boolean {
  const norm = toPosix(relPath).replace(/^\/+/, '');
  if (!norm) return true;
  const segments = norm.split('/');
  if (segments.some((seg) => EXCLUDED_DIRS.has(seg))) return true;
  return EXCLUDED_FILE_REGEXES.some((re) => re.test(norm));
}

export function resolveSafeRepoPath(rootDir: string, relPath: string): string | null {
  const norm = toPosix(relPath).replace(/^\/+/, '');
  if (!norm || norm.includes('\0') || path.isAbsolute(norm)) return null;
  if (isExcludedRelativePath(norm)) return null;
  const resolved = path.resolve(rootDir, norm);
  const rootResolved = path.resolve(rootDir);
  if (resolved !== rootResolved && !resolved.startsWith(`${rootResolved}${path.sep}`)) {
    return null;
  }
  return resolved;
}

export async function execGit(
  rootDir: string,
  args: string[],
  timeoutMs = 8000
): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await execFileAsync('git', args, {
      cwd: rootDir,
      timeout: timeoutMs,
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true,
    });
    return { ok: true, stdout: stdout ?? '', stderr: stderr ?? '' };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    return {
      ok: false,
      stdout: e.stdout ?? '',
      stderr: e.stderr ?? e.message ?? 'Git execution failed',
    };
  }
}

export async function inspectRepoGitStatus(rootDir: string): Promise<RepoGitStatusInfo> {
  const fallbackName = path.basename(rootDir) || 'workspace';
  const branchRes = await execGit(rootDir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (!branchRes.ok) {
    return {
      gitAvailable: false,
      repoName: fallbackName,
      branch: 'unavailable',
      headSha: 'unavailable',
      shortSha: 'unavailable',
      headCommittedAt: '',
      workingTreeDirty: false,
      modifiedTrackedFiles: [],
      untrackedFiles: [],
    };
  }

  const [shaRes, dateRes, statusRes, remoteRes] = await Promise.all([
    execGit(rootDir, ['rev-parse', 'HEAD']),
    execGit(rootDir, ['log', '-1', '--format=%cI']),
    execGit(rootDir, ['status', '--porcelain']),
    execGit(rootDir, ['remote', 'get-url', 'origin']),
  ]);

  let repoName = fallbackName;
  if (remoteRes.ok && remoteRes.stdout.trim()) {
    const cleaned = remoteRes.stdout.trim().replace(/\.git$/, '');
    const parts = cleaned.split('/').filter(Boolean);
    if (parts.length >= 2) {
      repoName = `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
    } else if (parts.length === 1) {
      repoName = parts[0];
    }
  }

  const modifiedTrackedFiles: string[] = [];
  const untrackedFiles: string[] = [];
  for (const rawLine of (statusRes.stdout || '').split(/\r?\n/)) {
    if (!rawLine || rawLine.length < 4) continue;
    const code = rawLine.slice(0, 2);
    let filePart = rawLine.slice(3).trim();
    if (filePart.includes(' -> ')) {
      filePart = filePart.split(' -> ').pop() || filePart;
    }
    const cleanPath = toPosix(filePart).replace(/^"|"$/g, '');
    if (isExcludedRelativePath(cleanPath)) continue;
    if (code === '??') {
      untrackedFiles.push(cleanPath);
    } else {
      modifiedTrackedFiles.push(cleanPath);
    }
  }

  const headSha = shaRes.stdout.trim() || 'unknown';
  return {
    gitAvailable: true,
    repoName,
    branch: branchRes.stdout.trim() || 'HEAD',
    headSha,
    shortSha: headSha.slice(0, 7),
    headCommittedAt: dateRes.stdout.trim(),
    workingTreeDirty: modifiedTrackedFiles.length > 0 || untrackedFiles.length > 0,
    modifiedTrackedFiles,
    untrackedFiles,
  };
}

function classifyModuleCommunity(relPath: string): { id: number; name: string } {
  if (relPath.startsWith('src/__tests__/') || /\.(test|spec)\.(ts|tsx|js|jsx)$/i.test(relPath)) {
    return { id: 8, name: 'Automated Tests' };
  }
  if (relPath.startsWith('src/security/')) {
    return { id: 6, name: 'Security Module' };
  }
  if (relPath.startsWith('src/context/')) {
    return { id: 2, name: 'Context & State' };
  }
  if (relPath.startsWith('src/services/graph/')) {
    return { id: 10, name: 'Graphify Engine' };
  }
  if (relPath.startsWith('src/services/')) {
    return { id: 3, name: 'Domain Services' };
  }
  if (relPath.startsWith('src/components/views/')) {
    return { id: 4, name: 'Workspace Views' };
  }
  if (relPath.startsWith('src/components/graph/')) {
    return { id: 11, name: 'Graphify UI' };
  }
  if (relPath.startsWith('src/components/')) {
    return { id: 5, name: 'Shared UI Components' };
  }
  if (relPath.startsWith('src/types/')) {
    return { id: 7, name: 'Type Contracts' };
  }
  if (relPath.startsWith('src/data/')) {
    return { id: 9, name: 'Seed & Demo Data' };
  }
  if (relPath.startsWith('server/')) {
    return { id: 12, name: 'Local Dev Bridge' };
  }
  if (relPath.startsWith('functions/')) {
    return { id: 13, name: 'Cloud Functions' };
  }
  return { id: 1, name: 'App Entry & Core' };
}

function walkSourceFiles(rootDir: string): string[] {
  const roots = ['src', 'server', 'functions/src', 'index.html', 'vite.config.ts'];
  const collected: string[] = [];

  const visit = (absPath: string) => {
    const rel = toPosix(path.relative(rootDir, absPath));
    if (isExcludedRelativePath(rel)) return;
    if (!fs.existsSync(absPath)) return;
    const stat = fs.statSync(absPath);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(absPath)) {
        visit(path.join(absPath, entry));
      }
      return;
    }
    if (
      rel === 'index.html' ||
      rel === 'vite.config.ts' ||
      (/\.(ts|tsx|js|jsx)$/i.test(rel) && !rel.endsWith('.d.ts'))
    ) {
      collected.push(rel);
    }
  };

  for (const entry of roots) {
    visit(path.join(rootDir, entry));
  }
  return Array.from(new Set(collected)).sort();
}

function resolveRelativeImport(
  fromRelPath: string,
  specifier: string,
  knownFilesSet: Set<string>
): string | null {
  let baseRel: string | null = null;
  if (specifier.startsWith('@/')) {
    baseRel = `src/${specifier.slice(2)}`;
  } else if (specifier.startsWith('./') || specifier.startsWith('../')) {
    const dir = path.posix.dirname(fromRelPath);
    baseRel = path.posix.normalize(path.posix.join(dir, specifier));
  } else {
    return null;
  }

  const candidates = [
    baseRel,
    `${baseRel}.ts`,
    `${baseRel}.tsx`,
    `${baseRel}.js`,
    `${baseRel}.jsx`,
    `${baseRel}/index.ts`,
    `${baseRel}/index.tsx`,
  ];
  for (const cand of candidates) {
    if (knownFilesSet.has(cand)) return cand;
  }
  return null;
}

function isExported(node: ts.Node): boolean {
  if (!ts.canHaveModifiers(node)) return false;
  const mods = ts.getModifiers(node);
  return Boolean(mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
}

function lineSpan(sf: ts.SourceFile, node: ts.Node): { lineStart: number; lineEnd: number } {
  const start = sf.getLineAndCharacterOfPosition(node.getStart(sf));
  const end = sf.getLineAndCharacterOfPosition(node.getEnd());
  return {
    lineStart: start.line + 1,
    lineEnd: end.line + 1,
  };
}

interface ExtractedSymbolMeta {
  nodeId: string;
  name: string;
  filePath: string;
  type: GraphNodeType;
  lineStart: number;
  lineEnd: number;
}

export async function indexRepositoryWithTypeScript(
  rootDir: string,
  projectId: string
): Promise<RepoIndexResult> {
  const started = Date.now();
  const git = await inspectRepoGitStatus(rootDir);
  const indexedAt = new Date().toISOString();
  const sourceFiles = walkSourceFiles(rootDir);
  const knownFilesSet = new Set(sourceFiles);

  const nodes: CodeGraphNode[] = [];
  const edges: CodeGraphEdge[] = [];
  const edgeIds = new Set<string>();
  const externalBoundarySeen = new Set<string>();
  const fileSymbolsMap = new Map<string, ExtractedSymbolMeta[]>();
  const exportedSymbolByFileAndName = new Map<string, ExtractedSymbolMeta>();

  const addEdge = (edge: Omit<CodeGraphEdge, 'id'>) => {
    const id = `edge:${edge.sourceNodeId}:${edge.type}:${edge.targetNodeId}`;
    if (edgeIds.has(id)) return;
    edgeIds.add(id);
    edges.push({ id, ...edge });
  };

  let testFilesCount = 0;

  // Pass 1: File nodes + Top-level symbol definitions
  for (const relPath of sourceFiles) {
    const absPath = resolveSafeRepoPath(rootDir, relPath);
    if (!absPath) continue;
    const isTestFile =
      relPath.startsWith('src/__tests__/') || /\.(test|spec)\.(ts|tsx|js|jsx)$/i.test(relPath);
    if (isTestFile) testFilesCount += 1;

    const comm = classifyModuleCommunity(relPath);
    const fileNodeId = `file:${relPath}`;
    let content = '';
    try {
      content = fs.readFileSync(absPath, 'utf8');
    } catch {
      continue;
    }

    const totalLines = content.split(/\r?\n/).length;
    nodes.push({
      id: fileNodeId,
      projectId,
      type: isTestFile ? 'test' : 'file',
      label: path.posix.basename(relPath),
      description: `${isTestFile ? 'Test suite' : 'Source file'} in ${comm.name} (${totalLines} lines)`,
      sourcePath: relPath,
      lineStart: 1,
      lineEnd: totalLines,
      community: comm.id,
      communityName: comm.name,
      extractionState: 'extracted',
      confidence: 1,
      sourceRevision: git.headSha,
      indexedAt,
    });

    if (!/\.(ts|tsx|js|jsx)$/i.test(relPath)) continue;

    const scriptKind = relPath.endsWith('.tsx')
      ? ts.ScriptKind.TSX
      : relPath.endsWith('.jsx')
        ? ts.ScriptKind.JSX
        : relPath.endsWith('.js')
          ? ts.ScriptKind.JS
          : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(relPath, content, ts.ScriptTarget.Latest, true, scriptKind);
    const localSymbols: ExtractedSymbolMeta[] = [];

    const registerSymbol = (
      name: string,
      type: GraphNodeType,
      node: ts.Node,
      exported: boolean
    ) => {
      if (!name) return;
      const span = lineSpan(sf, node);
      const symId = `sym:${relPath}#${name}`;
      if (nodes.some((n) => n.id === symId)) return;
      nodes.push({
        id: symId,
        projectId,
        type,
        label: name,
        description: `${exported ? 'Exported ' : ''}${type} defined in ${relPath}:${span.lineStart}-${span.lineEnd}`,
        sourcePath: relPath,
        symbol: name,
        lineStart: span.lineStart,
        lineEnd: span.lineEnd,
        community: comm.id,
        communityName: comm.name,
        extractionState: 'extracted',
        confidence: 1,
        sourceRevision: git.headSha,
        indexedAt,
      });
      addEdge({
        projectId,
        sourceNodeId: fileNodeId,
        targetNodeId: symId,
        type: 'defines',
        extractionState: 'extracted',
        sourcePath: relPath,
        lineStart: span.lineStart,
        lineEnd: span.lineEnd,
        evidence: `${relPath}:${span.lineStart} defines ${name}`,
        confidence: 1,
      });
      const meta: ExtractedSymbolMeta = {
        nodeId: symId,
        name,
        filePath: relPath,
        type,
        lineStart: span.lineStart,
        lineEnd: span.lineEnd,
      };
      localSymbols.push(meta);
      if (exported) {
        exportedSymbolByFileAndName.set(`${relPath}#${name}`, meta);
      }
    };

    for (const stmt of sf.statements) {
      if (ts.isFunctionDeclaration(stmt) && stmt.name) {
        registerSymbol(stmt.name.text, 'function', stmt, isExported(stmt));
      } else if (ts.isClassDeclaration(stmt) && stmt.name) {
        registerSymbol(stmt.name.text, 'class', stmt, isExported(stmt));
      } else if (ts.isVariableStatement(stmt)) {
        const exported = isExported(stmt);
        for (const decl of stmt.declarationList.declarations) {
          if (!ts.isIdentifier(decl.name)) continue;
          const varName = decl.name.text;
          const init = decl.initializer;
          if (!init) continue;
          const isFnLike =
            ts.isArrowFunction(init) ||
            ts.isFunctionExpression(init) ||
            (ts.isCallExpression(init) &&
              /^[A-Z]/.test(varName)); // React.memo / React.lazy / forwardRef components
          if (isFnLike || (exported && /Service|Engine|Repository|Provider|Context|Adapter$/.test(varName))) {
            registerSymbol(
              varName,
              isFnLike ? 'function' : 'module',
              stmt,
              exported
            );
          }
        }
      }
    }

    fileSymbolsMap.set(relPath, localSymbols);
  }

  // Pass 2: Imports, External Boundaries & Call-level edges via TypeScript AST
  for (const relPath of sourceFiles) {
    if (!/\.(ts|tsx|js|jsx)$/i.test(relPath)) continue;
    const absPath = resolveSafeRepoPath(rootDir, relPath);
    if (!absPath) continue;
    let content = '';
    try {
      content = fs.readFileSync(absPath, 'utf8');
    } catch {
      continue;
    }

    const isTestFile =
      relPath.startsWith('src/__tests__/') || /\.(test|spec)\.(ts|tsx|js|jsx)$/i.test(relPath);
    const fileNodeId = `file:${relPath}`;
    const sf = ts.createSourceFile(
      relPath,
      content,
      ts.ScriptTarget.Latest,
      true,
      relPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    );

    const importedLocalBindings = new Map<string, ExtractedSymbolMeta>();

    for (const stmt of sf.statements) {
      let moduleSpec: string | null = null;
      const specLine = lineSpan(sf, stmt);

      if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
        moduleSpec = stmt.moduleSpecifier.text;
      } else if (
        ts.isExportDeclaration(stmt) &&
        stmt.moduleSpecifier &&
        ts.isStringLiteral(stmt.moduleSpecifier)
      ) {
        moduleSpec = stmt.moduleSpecifier.text;
      }

      if (!moduleSpec) continue;

      const resolvedTarget = resolveRelativeImport(relPath, moduleSpec, knownFilesSet);
      if (resolvedTarget) {
        const targetFileNodeId = `file:${resolvedTarget}`;
        const edgeType: GraphEdgeType = isTestFile && !resolvedTarget.includes('__tests__')
          ? 'tests'
          : 'imports';
        addEdge({
          projectId,
          sourceNodeId: fileNodeId,
          targetNodeId: targetFileNodeId,
          type: edgeType,
          extractionState: 'extracted',
          sourcePath: relPath,
          lineStart: specLine.lineStart,
          lineEnd: specLine.lineEnd,
          evidence: `${relPath}:${specLine.lineStart} ${edgeType} ${resolvedTarget}`,
          confidence: 1,
        });

        // Track named imports to resolved exported symbols for call tracing
        if (ts.isImportDeclaration(stmt) && stmt.importClause?.namedBindings) {
          const nb = stmt.importClause.namedBindings;
          if (ts.isNamedImports(nb)) {
            for (const el of nb.elements) {
              const exportedName = (el.propertyName || el.name).text;
              const localName = el.name.text;
              const sym = exportedSymbolByFileAndName.get(`${resolvedTarget}#${exportedName}`);
              if (sym) {
                importedLocalBindings.set(localName, sym);
                addEdge({
                  projectId,
                  sourceNodeId: fileNodeId,
                  targetNodeId: sym.nodeId,
                  type: isTestFile ? 'tests' : 'references',
                  extractionState: 'extracted',
                  sourcePath: relPath,
                  lineStart: specLine.lineStart,
                  lineEnd: specLine.lineEnd,
                  evidence: `${relPath}:${specLine.lineStart} imports symbol ${exportedName}`,
                  confidence: 1,
                });
              }
            }
          }
        }
        continue;
      }

      // Check external architecture boundaries (Firestore, Auth, etc.)
      for (const boundary of EXTERNAL_BOUNDARY_PACKAGES) {
        if (!boundary.match(moduleSpec)) continue;
        if (!externalBoundarySeen.has(boundary.id)) {
          externalBoundarySeen.add(boundary.id);
          nodes.push({
            id: boundary.id,
            projectId,
            type: boundary.type,
            label: boundary.label,
            description: boundary.description,
            sourcePath: moduleSpec,
            community: 99,
            communityName: 'External Boundaries',
            extractionState: 'extracted',
            confidence: 1,
            sourceRevision: git.headSha,
            indexedAt,
          });
        }
        addEdge({
          projectId,
          sourceNodeId: fileNodeId,
          targetNodeId: boundary.id,
          type: 'uses',
          extractionState: 'extracted',
          sourcePath: relPath,
          lineStart: specLine.lineStart,
          lineEnd: specLine.lineEnd,
          evidence: `${relPath}:${specLine.lineStart} imports ${moduleSpec}`,
          confidence: 1,
        });
      }
    }

    // Walk AST call expressions to attach real symbol-to-symbol & React lazy import links
    const fileSymbols = fileSymbolsMap.get(relPath) || [];
    const findEnclosingSymbol = (line: number): string => {
      for (const sym of fileSymbols) {
        if (line >= sym.lineStart && line <= sym.lineEnd) {
          return sym.nodeId;
        }
      }
      return fileNodeId;
    };

    const visitCalls = (node: ts.Node) => {
      if (ts.isCallExpression(node)) {
        const callSpan = lineSpan(sf, node);
        if (
          node.expression.kind === ts.SyntaxKind.ImportKeyword &&
          node.arguments.length > 0 &&
          ts.isStringLiteral(node.arguments[0])
        ) {
          const dynTarget = resolveRelativeImport(relPath, node.arguments[0].text, knownFilesSet);
          if (dynTarget) {
            addEdge({
              projectId,
              sourceNodeId: findEnclosingSymbol(callSpan.lineStart),
              targetNodeId: `file:${dynTarget}`,
              type: 'imports',
              extractionState: 'extracted',
              sourcePath: relPath,
              lineStart: callSpan.lineStart,
              lineEnd: callSpan.lineEnd,
              evidence: `${relPath}:${callSpan.lineStart} dynamic import(${node.arguments[0].text})`,
              confidence: 1,
            });
          }
        } else if (ts.isIdentifier(node.expression)) {
          const targetSym = importedLocalBindings.get(node.expression.text);
          if (targetSym) {
            addEdge({
              projectId,
              sourceNodeId: findEnclosingSymbol(callSpan.lineStart),
              targetNodeId: targetSym.nodeId,
              type: isTestFile ? 'tests' : 'calls',
              extractionState: 'extracted',
              sourcePath: relPath,
              lineStart: callSpan.lineStart,
              lineEnd: callSpan.lineEnd,
              evidence: `${relPath}:${callSpan.lineStart} calls ${targetSym.name}()`,
              confidence: 0.95,
            });
          }
        }
      } else if (ts.isJsxOpeningLikeElement(node) && ts.isIdentifier(node.tagName)) {
        const targetSym = importedLocalBindings.get(node.tagName.text);
        if (targetSym) {
          const jsxSpan = lineSpan(sf, node);
          addEdge({
            projectId,
            sourceNodeId: findEnclosingSymbol(jsxSpan.lineStart),
            targetNodeId: targetSym.nodeId,
            type: isTestFile ? 'tests' : 'uses',
            extractionState: 'extracted',
            sourcePath: relPath,
            lineStart: jsxSpan.lineStart,
            lineEnd: jsxSpan.lineEnd,
            evidence: `${relPath}:${jsxSpan.lineStart} renders <${targetSym.name} />`,
            confidence: 0.95,
          });
        }
      }
      ts.forEachChild(node, visitCalls);
    };

    if (importedLocalBindings.size > 0 || content.includes('import(')) {
      visitCalls(sf);
    }
  }

  const graph: CodeGraph = {
    projectId,
    metadata: {
      schemaVersion: 1,
      sourceEngine: 'devatlas-local-ast',
      engineVersion: `typescript-${ts.version}`,
      extractionMode: 'code-only-local',
      builtAtCommit: git.headSha,
      indexedAt,
      excludedPatterns: [
        '.env*',
        'node_modules/**',
        'dist/**',
        'graphify-out/**',
        '.git/**',
        '*.pem',
        '*.key',
      ],
      queryLogDisabled: true,
      isStale: git.workingTreeDirty,
      warnings: git.workingTreeDirty
        ? [
            `Working tree has ${git.modifiedTrackedFiles.length} modified and ${git.untrackedFiles.length} untracked file(s) uncommitted relative to ${git.shortSha}.`,
          ]
        : [],
    },
    nodes,
    edges,
  };

  return {
    graph,
    git,
    durationMs: Date.now() - started,
    stats: {
      filesScanned: sourceFiles.length,
      symbolsExtracted: exportedSymbolByFileAndName.size,
      edgesExtracted: edges.length,
      testFiles: testFilesCount,
      externalBoundaries: externalBoundarySeen.size,
    },
  };
}
