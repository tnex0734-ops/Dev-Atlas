import React, { useMemo, useState } from 'react';
import {
  RadioTower,
  FolderOpen,
  GitBranch,
  Info,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Calendar,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { ConnectorsView } from './ConnectorsView';
import { FileVaultView } from './FileVaultView';
import { connectorService } from '../../services/connectorService';

type SourcesTab = 'overview' | 'connectors' | 'files';

export const SourcesView: React.FC = () => {
  const { activeWorkspace, fileVault, meetings, setActiveSection } = useProject();
  const [activeTab, setActiveTab] = useState<SourcesTab>('overview');

  const connectors = useMemo(
    () => connectorService.getConnectors(activeWorkspace.id, activeWorkspace.repoUrl),
    [activeWorkspace.id, activeWorkspace.repoUrl]
  );

  // Honest capability table: clearly distinguishes live local data vs client-only placeholders vs unconfigured OAuth
  const sourceInventory = useMemo(() => {
    const meetConnector = connectors.find((c) => c.id === 'google-meet');
    const zoomConnector = connectors.find((c) => c.id === 'zoom');
    const teamsConnector = connectors.find((c) => c.id === 'teams');
    const githubConnector = connectors.find((c) => c.id === 'github');
    const figmaConnector = connectors.find((c) => c.id === 'figma');

    return [
      {
        name: 'GitHub Repository Ingestion',
        kind: 'Code & Repository',
        realStatus: activeWorkspace.repoUrl ? 'Configured (Client / Cloud Function)' : 'Disconnected',
        truthNote: activeWorkspace.repoUrl
          ? `Linked to ${activeWorkspace.repoUrl}. Live API fetch requires unauthenticated rate limit or server GITHUB_TOKEN.`
          : 'No GitHub URL configured for this workspace.',
        lastSync: githubConnector?.lastSyncedAt || 'Not synced',
        action: () => setActiveTab('connectors'),
      },
      {
        name: 'Transcript Paste & File Upload (.txt/.md/.vtt/.srt/.json)',
        kind: 'Meeting Transcripts',
        realStatus: 'Live Local',
        truthNote: `Runs deterministically in-browser. ${meetings.length} meeting record(s) in workspace.`,
        lastSync: 'Local real-time',
        action: () => setActiveSection('meetings'),
      },
      {
        name: 'Google Meet / Zoom / Microsoft Teams OAuth Sync',
        kind: 'External Video Platforms',
        realStatus:
          meetConnector?.status === 'connected' || zoomConnector?.status === 'connected' || teamsConnector?.status === 'connected'
            ? 'Demo / Local Placeholder'
            : 'Not Configured',
        truthNote:
          'Live OAuth tokens and automated audio/video transcription are not configured in this environment. Use transcript paste/upload instead.',
        lastSync: meetConnector?.lastSyncedAt || 'None',
        action: () => setActiveTab('connectors'),
      },
      {
        name: 'Graphify Code Knowledge Extraction',
        kind: 'Code AST Graph',
        realStatus: 'Local Adapter Ready',
        truthNote: 'Supports local code-only Graphify graph.json import and curated AST snapshot without sending code to hosted endpoints.',
        lastSync: 'Local index',
        action: () => setActiveSection('knowledge-graph'),
      },
      {
        name: 'Project Files & Asset Vault',
        kind: 'Documents & Specs',
        realStatus: 'Demo Seed / Local',
        truthNote: `${fileVault.length} file artifact(s) registered in workspace vault.`,
        lastSync: fileVault[0]?.uploadedAt || 'Seed data',
        action: () => setActiveTab('files'),
      },
      {
        name: 'Figma Dev Mode & Customer Signals',
        kind: 'Design & Feedback',
        realStatus: figmaConnector?.status === 'connected' ? 'Demo Seed' : 'Disconnected',
        truthNote: 'Seeded tokens, specs, and feedback clusters for demonstration; live webhook ingestion is not active.',
        lastSync: figmaConnector?.lastSyncedAt || 'None',
        action: () => setActiveTab('connectors'),
      },
    ];
  }, [connectors, activeWorkspace.repoUrl, meetings.length, fileVault, setActiveSection]);

  return (
    <div className="space-y-6 animate-fade-in">
      <header className="border-b border-[#E4DDD2] pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <RadioTower className="h-5 w-5 text-[#C2410C]" />
            <h1 className="type-page-title text-[#18181b]">
              Sources &amp; Ingestion
            </h1>
          </div>
          <p className="mt-1 text-sm text-[#3f3f46]">
            Unified inventory of repositories, meeting transcript inputs, project files, and integration readiness.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSection('meetings')}
            className="btn-primary-orange text-xs"
          >
            <Calendar className="h-3.5 w-3.5" />
            <span>Import Transcript</span>
          </button>
        </div>
      </header>

      {/* Tabs */}
      <nav aria-label="Sources tabs" className="flex items-center gap-1 border-b border-[#E4DDD2] overflow-x-auto">
        {(
          [
            { id: 'overview', label: 'Source Status & Permissions' },
            { id: 'connectors', label: `Connectors Config (${connectors.length})` },
            { id: 'files', label: `Project Files (${fileVault.length})` },
          ] as Array<{ id: SourcesTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === tab.id
                ? 'border-[#FF6039] text-[#18181b]'
                : 'border-transparent text-[#52525b] hover:text-[#18181b]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E4DDD2] bg-white px-4 py-3 flex items-start gap-2.5 text-xs text-[#3f3f46]">
            <Info className="h-4 w-4 text-[#C2410C] shrink-0 mt-0.5" />
            <span>
              <strong>Honest integration status:</strong> Connector cards below accurately distinguish live local capabilities from browser configuration placeholders and demo seed streams. No live OAuth sync runs automatically in the background.
            </span>
          </div>

          <div className="rounded-xl border border-[#E4DDD2] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E4DDD2] bg-[#FAF7F2] text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525b]">
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Actual Status</th>
                    <th className="py-3 px-4">Last Sync</th>
                    <th className="py-3 px-4">Notes &amp; Permissions</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f3efe8]">
                  {sourceInventory.map((row) => {
                    const isLive = row.realStatus.startsWith('Live') || row.realStatus.startsWith('Local');
                    const isDemo = row.realStatus.includes('Demo');
                    return (
                      <tr key={row.name} className="hover:bg-[#FAF7F2]/60">
                        <td className="py-3.5 px-4 font-bold text-[#18181b]">{row.name}</td>
                        <td className="py-3.5 px-4 text-[#52525b] whitespace-nowrap">{row.kind}</td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                              isLive
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : isDemo
                                ? 'bg-amber-50 text-amber-900 border-amber-200'
                                : 'bg-zinc-100 text-zinc-700 border-zinc-300'
                            }`}
                          >
                            {isLive ? <CheckCircle2 className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                            {row.realStatus}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[#52525b] whitespace-nowrap">{row.lastSync}</td>
                        <td className="py-3.5 px-4 text-[#3f3f46] max-w-md">{row.truthNote}</td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={row.action}
                            className="inline-flex items-center gap-1 font-semibold text-[#C2410C] hover:underline cursor-pointer"
                          >
                            Open <ExternalLink className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {activeWorkspace.repoUrl && (
            <div className="rounded-xl border border-[#E4DDD2] bg-white p-4 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <GitBranch className="h-4 w-4 text-[#52525b]" />
                <span>
                  Active repository link: <strong className="font-mono text-[#18181b]">{activeWorkspace.repoUrl}</strong>
                </span>
              </div>
              <a
                href={activeWorkspace.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#C2410C] hover:underline inline-flex items-center gap-1"
              >
                Open GitHub <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </div>
      )}

      {activeTab === 'connectors' && <ConnectorsView />}
      {activeTab === 'files' && <FileVaultView />}
    </div>
  );
};
