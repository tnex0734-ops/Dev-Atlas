import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Database,
  FileCode2,
  GitBranch,
  GitCommit,
  Info,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { GraphProviderId, GraphProviderStatus } from '../../types/graphTypes';

interface GraphTopToolbarProps {
  status: GraphProviderStatus;
  selectedProvider: GraphProviderId;
  onSelectProvider: (id: GraphProviderId) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isIndexing: boolean;
  onReindex: () => void;
  onRefreshStatus: () => void;
  onImportArtifactFile: (rawText: string, fileName: string) => void;
  excludedPatterns: string[];
  activeTab: 'explorer' | 'impact' | 'history';
  onTabChange: (tab: 'explorer' | 'impact' | 'history') => void;
}

const TRUTH_BADGE_MAP: Record<
  GraphProviderStatus['truthStatus'],
  { label: string; className: string }
> = {
  verified: {
    label: 'VERIFIED REPO AST',
    className: 'border-emerald-700/25 bg-emerald-50 text-emerald-900',
  },
  partial: {
    label: 'REPO AST SNAPSHOT',
    className: 'border-amber-700/25 bg-amber-50 text-amber-900',
  },
  demo: {
    label: 'DEMO FIXTURE (NON-LIVE)',
    className: 'border-orange-700/30 bg-orange-50 text-[#C2410C]',
  },
  unavailable: {
    label: 'OFFLINE / UNAVAILABLE',
    className: 'border-rose-700/30 bg-rose-50 text-rose-900',
  },
};

export const GraphTopToolbar: React.FC<GraphTopToolbarProps> = ({
  status,
  selectedProvider,
  onSelectProvider,
  searchQuery,
  onSearchChange,
  isIndexing,
  onReindex,
  onRefreshStatus,
  onImportArtifactFile,
  excludedPatterns,
  activeTab,
  onTabChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [dismissedSnapshotNote, setDismissedSnapshotNote] = useState(false);
  const truthBadge = TRUTH_BADGE_MAP[status.truthStatus];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportArtifactFile(text, file.name);
    e.target.value = '';
  };

  return (
    <div className="space-y-3">
      <header className="rounded-xl border border-surface-border bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1.5 font-mono text-ink-primary font-semibold">
                <Database className="h-3.5 w-3.5 text-[#C2410C]" aria-hidden="true" />
                {status.repoName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono">
                <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                {status.branch}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <GitCommit className="h-3.5 w-3.5" aria-hidden="true" />
                {status.shortSha}
              </span>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${truthBadge.className}`}
              >
                {truthBadge.label}
              </span>
            </div>

            <h1 className="type-page-title text-ink-primary text-balance">
              Codebase Knowledge Graph — Graphify & Change Impact
            </h1>
            <p className="text-sm text-ink-secondary max-w-2xl text-pretty">
              See what connects to any file, inspect who relies on it, and check if a change is safe to ship.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="sr-only" htmlFor="graph-provider-select">
              Data Source
            </label>
            <select
              id="graph-provider-select"
              value={selectedProvider}
              onChange={(e) => onSelectProvider(e.target.value as GraphProviderId)}
              className="rounded-lg border border-surface-border bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-ink-primary focus:outline-none focus:ring-2 focus:ring-[#C2410C]"
            >
              <option value="graphify-local">Live Workspace Code</option>
              <option value="graphify-mcp">Graphify MCP Server</option>
              <option value="graph-artifact">Imported Graph File (JSON)</option>
              <option value="demo-fixture">Demo Sample (Offline)</option>
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-white px-3 py-2 text-xs font-semibold text-ink-primary hover:border-[#C2410C] transition-colors cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              <span>Import JSON</span>
            </button>

            <button
              type="button"
              onClick={onRefreshStatus}
              aria-label="Refresh status"
              className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-white px-2.5 py-2 text-xs font-semibold text-ink-primary hover:border-ink-muted transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={onReindex}
              disabled={
                isIndexing ||
                selectedProvider === 'graph-artifact' ||
                selectedProvider === 'graphify-mcp' ||
                status.truthStatus === 'partial'
              }
              title={
                status.truthStatus === 'partial'
                  ? 'Viewing build-time or imported snapshot. Run locally (npm run dev) for live file scans.'
                  : 'Re-index workspace source files'
              }
              className="btn-primary-orange text-xs disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FileCode2 className="h-3.5 w-3.5 text-[#161616]" aria-hidden="true" />
              <span>{isIndexing ? 'Scanning...' : 'Rescan Code'}</span>
            </button>

            <button
              type="button"
              aria-label="Engine settings and privacy exclusions"
              aria-expanded={showSettings}
              onClick={() => setShowSettings((prev) => !prev)}
              className={`inline-flex items-center justify-center rounded-lg border p-2 transition-colors cursor-pointer ${
                showSettings
                  ? 'border-[#C2410C] bg-[#FAF7F2] text-[#C2410C]'
                  : 'border-surface-border bg-white text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Clean Workspace Navigation Tabs + Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-t border-surface-border pt-3">
          <div role="tablist" aria-label="Workspace tabs" className="flex flex-wrap items-center gap-1.5">
            <button
              role="tab"
              aria-selected={activeTab === 'explorer'}
              type="button"
              onClick={() => onTabChange('explorer')}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'explorer'
                  ? 'bg-[#18181b] text-white'
                  : 'bg-[#FAF7F2] text-ink-secondary hover:text-ink-primary border border-surface-border'
              }`}
            >
              Graphify Explorer
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'impact'}
              type="button"
              onClick={() => onTabChange('impact')}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'impact'
                  ? 'bg-[#FF6039] text-[#161616]'
                  : 'bg-[#FAF7F2] text-ink-secondary hover:text-ink-primary border border-surface-border'
              }`}
            >
              Change Impact Studio
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'history'}
              type="button"
              onClick={() => onTabChange('history')}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-[#18181b] text-white'
                  : 'bg-[#FAF7F2] text-ink-secondary hover:text-ink-primary border border-surface-border'
              }`}
            >
              Test Runs & Status
            </button>
          </div>

          <div className="relative min-w-[260px] sm:w-80">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Find a file, function, or test..."
              aria-label="Search repository files and symbols"
              className="w-full rounded-lg border border-surface-border bg-[#FAF7F2] pl-8 pr-3 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-[#C2410C]"
            />
          </div>
        </div>

        {showSettings && (
          <div className="rounded-lg border border-surface-border bg-[#FAF7F2] p-3 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-ink-primary">
                <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <span>Security Exclusions & Engine Details</span>
              </div>
              <span className="font-mono text-ink-secondary">
                {status.engineLabel} · Last updated:{' '}
                {status.indexedAt
                  ? new Date(status.indexedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : 'Not scanned yet'}
              </span>
            </div>
            <p className="text-ink-secondary">{status.details}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-ink-primary">Never scanned:</span>
              {excludedPatterns.map((pat) => (
                <code
                  key={pat}
                  className="rounded border border-surface-border bg-white px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary"
                >
                  {pat}
                </code>
              ))}
            </div>
          </div>
        )}
      </header>

      {(status.isStale || status.truthStatus === 'unavailable' || status.truthStatus === 'demo') && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            status.truthStatus === 'unavailable'
              ? 'border-rose-300 bg-rose-50 text-rose-950'
              : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong className="mr-1">{truthBadge.label}:</strong>
              {status.staleReasons[0] || status.details}
            </span>
          </div>
          {selectedProvider === 'graphify-local' && status.available && status.truthStatus === 'verified' && (
            <button
              type="button"
              onClick={onReindex}
              disabled={isIndexing}
              className="rounded-md border border-amber-800/30 bg-white px-3 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer shrink-0"
            >
              Rescan now
            </button>
          )}
        </div>
      )}

      {!status.isStale && status.truthStatus === 'partial' && !dismissedSnapshotNote && (
        <div
          role="status"
          className="rounded-xl border border-surface-border bg-[#FAF7F2] px-4 py-2 text-xs text-ink-secondary flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Info className="h-3.5 w-3.5 text-[#C2410C] shrink-0" aria-hidden="true" />
            <span className="truncate">
              <strong className="text-ink-primary mr-1">Full Codebase Snapshot:</strong>
              {status.staleReasons[0] || status.details}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedSnapshotNote(true)}
            aria-label="Dismiss snapshot notice"
            className="rounded p-1 text-ink-muted hover:text-ink-primary hover:bg-white cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};
