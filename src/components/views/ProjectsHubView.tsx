import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  FolderKanban,
  Kanban,
  FileText,
  CheckCircle,
  MessageSquare,
  Milestone,
  GitBranch,
  Activity,
  Zap,
  Compass,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { RoleType } from '../../types';
import { DevTasksView } from './DevTasksView';
import { RequirementsView } from './RequirementsView';
import { ValidationStudioView } from './ValidationStudioView';
import { FeedbackHubView } from './FeedbackHubView';
import { RoadmapView } from './RoadmapView';
import { DevFeaturesView } from './DevFeaturesView';
import { ProductHealthView } from './ProductHealthView';

const PromptGeneratorView = lazy(() =>
  import('./PromptGeneratorView').then((m) => ({ default: m.PromptGeneratorView }))
);
const CompetitorIntelligenceView = lazy(() =>
  import('./CompetitorIntelligenceView').then((m) => ({ default: m.CompetitorIntelligenceView }))
);

type ProjectsTab =
  | 'tasks'
  | 'requirements'
  | 'validation'
  | 'feedback'
  | 'competitors'
  | 'roadmap'
  | 'branches'
  | 'prompts'
  | 'health';

const DEFAULT_TAB_FOR_ROLE: Record<RoleType, ProjectsTab> = {
  all: 'roadmap',
  pm: 'requirements',
  designer: 'validation',
  dev: 'tasks',
  qa: 'validation',
  ops: 'health',
  memory: 'requirements',
  hr: 'requirements',
};

export const ProjectsHubView: React.FC = () => {
  const {
    activeWorkspace,
    activeRole,
    devTasks,
    prds,
    validationSessions,
    feedback,
    roadmap,
    sprintFeatures,
  } = useProject();

  const [manualTab, setManualTab] = useState<ProjectsTab | null>(null);
  const activeTab: ProjectsTab = manualTab || DEFAULT_TAB_FOR_ROLE[activeRole] || 'tasks';

  const tabs = useMemo(() => {
    const base: Array<{ id: ProjectsTab; label: string; icon: React.ReactNode; count?: number }> = [
      { id: 'tasks', label: 'Engineering Tasks', icon: <Kanban className="h-3.5 w-3.5" />, count: devTasks.length },
      { id: 'requirements', label: 'PRDs & Specs', icon: <FileText className="h-3.5 w-3.5" />, count: prds.length },
      { id: 'validation', label: 'Design Validation', icon: <CheckCircle className="h-3.5 w-3.5" />, count: validationSessions.length },
      { id: 'feedback', label: 'User Signals', icon: <MessageSquare className="h-3.5 w-3.5" />, count: feedback.length },
      { id: 'competitors', label: 'Competitors', icon: <Compass className="h-3.5 w-3.5" /> },
      { id: 'roadmap', label: 'Roadmap', icon: <Milestone className="h-3.5 w-3.5" />, count: roadmap.length },
      { id: 'branches', label: 'Shipping & PRs', icon: <GitBranch className="h-3.5 w-3.5" />, count: sprintFeatures.length },
      { id: 'prompts', label: 'Prompt AI', icon: <Zap className="h-3.5 w-3.5" /> },
      { id: 'health', label: 'Product Health', icon: <Activity className="h-3.5 w-3.5" /> },
    ];
    return base;
  }, [devTasks.length, prds.length, validationSessions.length, feedback.length, roadmap.length, sprintFeatures.length]);

  return (
    <div className="space-y-5 animate-fade-in">
      <header className="border-b border-[#E4DDD2] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <FolderKanban className="h-5 w-5 text-[#C2410C]" />
            <h1 className="type-page-title text-[#18181b]">
              Projects — {activeWorkspace.name}
            </h1>
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-white border border-[#E4DDD2] text-[#18181b]">
              {activeWorkspace.code} {activeWorkspace.version}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#3f3f46]">
            {activeWorkspace.tagline} — Unified delivery context across requirements, design parity, tasks, and roadmap ({activeWorkspace.activeSprint}).
          </p>
        </div>
      </header>

      <nav aria-label="Projects workspace tabs" className="flex items-center gap-1 border-b border-[#E4DDD2] overflow-x-auto pb-px">
        {tabs.map((t) => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setManualTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'border-[#FF6039] text-[#18181b]'
                  : 'border-transparent text-[#52525b] hover:text-[#18181b]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.count !== undefined && (
                <span
                  className={`font-mono text-[11px] px-1.5 py-0.5 rounded-full ${
                    isActive ? 'bg-[#FFF0EC] text-[#C2410C]' : 'bg-[#F3EFE8] text-[#52525b]'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div>
        {activeTab === 'tasks' && <DevTasksView />}
        {activeTab === 'requirements' && <RequirementsView />}
        {activeTab === 'validation' && <ValidationStudioView />}
        {activeTab === 'feedback' && <FeedbackHubView />}
        {activeTab === 'competitors' && (
          <Suspense fallback={<div className="p-6 text-xs text-[#52525b]">Loading Competitor Intelligence...</div>}>
            <CompetitorIntelligenceView />
          </Suspense>
        )}
        {activeTab === 'roadmap' && <RoadmapView />}
        {activeTab === 'branches' && <DevFeaturesView />}
        {activeTab === 'prompts' && (
          <Suspense fallback={<div className="p-6 text-xs text-[#52525b]">Loading Prompt AI Engine...</div>}>
            <PromptGeneratorView />
          </Suspense>
        )}
        {activeTab === 'health' && <ProductHealthView />}
      </div>
    </div>
  );
};
