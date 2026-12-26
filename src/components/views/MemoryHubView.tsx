import React, { useState } from 'react';
import {
  BrainCircuit,
  Calendar,
  Scale,
  PenTool,
  BookOpen,
  History,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { RoleType } from '../../types';
import { MeetingsView } from './MeetingsView';
import { ProjectMemoryView } from './ProjectMemoryView';
import { DecisionsLogView } from './DecisionsLogView';
import { SecondBrainView } from './SecondBrainView';
import { ContextBlocksView } from './ContextBlocksView';

export type MemoryHubTab = 'meetings' | 'timeline' | 'decisions' | 'notes' | 'context';

interface MemoryHubViewProps {
  initialTab?: MemoryHubTab;
}

const ROLE_MEMORY_HIGHLIGHT: Record<RoleType, { label: string; focus: string }> = {
  all: {
    label: 'All Disciplines View',
    focus: 'Balanced view across meeting decisions, action ownership, ADRs, and institutional rationale.',
  },
  pm: {
    label: 'Product Lens',
    focus: 'Prioritizing customer impact, scope decisions, unresolved product questions, and owner deadlines.',
  },
  designer: {
    label: 'Designer Lens',
    focus: 'Prioritizing UX research insights, design suggestions vs confirmed choices, and Figma validation follow-ups.',
  },
  dev: {
    label: 'Developer Lens',
    focus: 'Prioritizing technical ADRs, architecture constraints, API contracts, and implementation tasks.',
  },
  qa: {
    label: 'QA Lens',
    focus: 'Prioritizing test commitments, cross-viewport checks, risks, blockers, and regression criteria.',
  },
  ops: {
    label: 'Operations Lens',
    focus: 'Prioritizing rollout readiness, reliability risks, incident post-mortems, and dependencies.',
  },
  memory: {
    label: 'Memory Lens',
    focus: 'Prioritizing full chronology, decision supersession lineage, rationale chains, and open questions.',
  },
  hr: {
    label: 'HR Lens',
    focus: 'Structured hiring syncs and privacy governance discussions (candidate PII stays isolated in HR Workspace).',
  },
};

export const MemoryHubView: React.FC<MemoryHubViewProps> = ({ initialTab = 'meetings' }) => {
  const { activeRole, meetings, decisions, memoryEvents, secondBrainNotes, contextBlocks } = useProject();
  const [activeTab, setActiveTab] = useState<MemoryHubTab>(initialTab);

  const lens = ROLE_MEMORY_HIGHLIGHT[activeRole] || ROLE_MEMORY_HIGHLIGHT.all;

  const tabs: Array<{ id: MemoryHubTab; label: string; icon: React.ReactNode; count: number }> = [
    { id: 'meetings', label: 'Meeting Intelligence', icon: <Calendar className="h-3.5 w-3.5" />, count: meetings.length },
    { id: 'timeline', label: 'Memory Timeline', icon: <History className="h-3.5 w-3.5" />, count: memoryEvents.length },
    { id: 'decisions', label: 'Decisions (ADRs)', icon: <Scale className="h-3.5 w-3.5" />, count: decisions.length },
    { id: 'notes', label: 'Second Brain', icon: <PenTool className="h-3.5 w-3.5" />, count: secondBrainNotes.length },
    { id: 'context', label: 'Context Blocks', icon: <BookOpen className="h-3.5 w-3.5" />, count: contextBlocks.length },
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      <header className="border-b border-[#E4DDD2] pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <BrainCircuit className="h-5 w-5 text-[#C2410C]" />
            <h1 className="type-page-title text-[#18181b]">
              Team &amp; Project Memory
            </h1>
          </div>
          <p className="mt-1 text-sm text-[#3f3f46]">
            One shared memory stream connecting meetings, decisions, rationale lineage, scratchpad notes, and architecture context.
          </p>
        </div>

        {/* Role lens banner: emphasizes role relevance while keeping identical canonical records */}
        <div className="rounded-xl border border-[#E4DDD2] bg-white px-3.5 py-2 text-xs max-w-md">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#C2410C]">
            {lens.label}
          </div>
          <div className="text-[#3f3f46] mt-0.5 leading-snug">{lens.focus}</div>
        </div>
      </header>

      {/* Unified Memory Tabs */}
      <nav aria-label="Memory workspace tabs" className="flex items-center gap-1 border-b border-[#E4DDD2] overflow-x-auto pb-px">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'border-[#FF6039] text-[#18181b]'
                  : 'border-transparent text-[#52525b] hover:text-[#18181b]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[11px] px-1.5 py-0.5 rounded-full ${
                  active ? 'bg-[#FFF0EC] text-[#C2410C]' : 'bg-[#F3EFE8] text-[#52525b]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Active Memory Surface */}
      <div>
        {activeTab === 'meetings' && <MeetingsView />}
        {activeTab === 'timeline' && <ProjectMemoryView />}
        {activeTab === 'decisions' && <DecisionsLogView />}
        {activeTab === 'notes' && <SecondBrainView />}
        {activeTab === 'context' && <ContextBlocksView />}
      </div>
    </div>
  );
};
