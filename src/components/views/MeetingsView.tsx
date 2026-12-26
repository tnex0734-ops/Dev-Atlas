import React, { useMemo, useState } from 'react';
import { Calendar, Plus, BrainCircuit, RadioTower } from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { useAI } from '../../context/AIContext';
import { IconBadge3D } from '../common/IconBadge3D';
import { Modal } from '../common/Modal';
import { ConnectorPlatform, DataConnector, ProjectMeeting, RoleType } from '../../types';
import { connectorService } from '../../services/connectorService';
import { MeetingListPanel } from '../meetings/MeetingListPanel';
import { CreateMeetingModal } from '../meetings/CreateMeetingModal';
import { MeetingDetailView } from '../meetings/MeetingDetailView';

const ROLE_HIGHLIGHT_MAP: Record<RoleType, { heading: string; note: (m: ProjectMeeting) => string }> = {
  all: {
    heading: 'Balanced Overview (All Lens)',
    note: (m) => `${m.decisions.length} decision/proposal items and ${m.actionItems.length} action items across ${m.attendees.length} participants.`,
  },
  pm: {
    heading: 'Product Highlights',
    note: (m) => {
      const unresolved = m.unresolvedQuestions.length;
      return `${m.decisions.filter((d) => !d.decisionStatus || d.decisionStatus === 'confirmed').length} confirmed scope/product decisions • ${unresolved} unresolved question(s) requiring follow-up.`;
    },
  },
  designer: {
    heading: 'Design & UX Highlights',
    note: (m) => {
      const designHits = m.actionItems.filter((a) => /design|ux|figma|ui|screen/i.test(`${a.text} ${a.role || ''}`)).length;
      return `${designHits} design-related action item(s) • review proposed vs confirmed UI decisions in the Decisions tab.`;
    },
  },
  dev: {
    heading: 'Engineering Highlights',
    note: (m) => {
      const techCount = m.decisions.filter((d) => d.type === 'technical').length;
      return `${techCount} technical architecture decision(s) • inspect implementation owners and due dates in Action Items.`;
    },
  },
  qa: {
    heading: 'QA & Risk Highlights',
    note: (m) => {
      const qaCount = m.actionItems.filter((a) => /qa|test|validat|screen|matrix/i.test(`${a.text} ${a.role || ''}`)).length;
      const risks = m.intelligenceReport?.risksAndBlockers.length || 0;
      return `${qaCount} QA/test commitment(s) • ${risks} surfaced risk/blocker signal(s) in Overview.`;
    },
  },
  ops: {
    heading: 'Operations & Rollout Highlights',
    note: (m) => `${m.intelligenceReport?.risksAndBlockers.length || 0} risk/blocker signal(s) • ${m.unresolvedQuestions.length} open operational follow-up(s).`,
  },
  memory: {
    heading: 'Memory & Lineage Highlights',
    note: (m) => `Original transcript preserved separately • ${m.decisions.length} decision/proposal items linked to source timestamps.`,
  },
  hr: {
    heading: 'HR Hiring & Governance Highlights',
    note: (m) => `Isolated HR view — ${m.decisions.length} structured decisions recorded; no candidate PII leaked to project memory.`,
  },
};

export const MeetingsView: React.FC = () => {
  const {
    meetings,
    activeRole,
    addMeeting,
    updateMeeting,
    deleteMeeting,
    toggleMeetingActionItem,
    setActiveSection,
    showToast,
    activeWorkspace,
  } = useProject();
  const { openStudio, sendMessage, state: aiState } = useAI();

  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null);
  const [isCreateModalOpen, setCreateModalOpen] = useState(false);
  const [isSourcesModalOpen, setSourcesModalOpen] = useState(false);
  const [connectors, setConnectors] = useState<DataConnector[]>(() =>
    connectorService.getConnectors(activeWorkspace.id, activeWorkspace.repoUrl)
  );

  React.useEffect(() => {
    setConnectors(connectorService.getConnectors(activeWorkspace.id, activeWorkspace.repoUrl));
  }, [activeWorkspace.id, activeWorkspace.repoUrl]);

  const selectedMeeting = useMemo(
    () => (selectedMeetingId ? meetings.find((m) => m.id === selectedMeetingId) || null : null),
    [meetings, selectedMeetingId]
  );

  const roleHighlight = ROLE_HIGHLIGHT_MAP[activeRole] || ROLE_HIGHLIGHT_MAP.all;

  const hasLiveMeetingConnector = useMemo(
    () => connectors.some((c) => c.category === 'meetings' && c.status === 'connected'),
    [connectors]
  );

  const handleToggleMeetingConnector = (platform: ConnectorPlatform, connect: boolean) => {
    const updated = connectorService.toggleConnector(activeWorkspace.id, platform, connect);
    setConnectors(updated);
    showToast(
      connect
        ? `${platform} connector marked configured for local demo ingestion`
        : `${platform} connector disconnected`,
      'info'
    );
  };

  const handleAskAIAboutMeeting = (meeting: ProjectMeeting) => {
    openStudio(activeRole === 'memory' ? 'all' : activeRole);
    setTimeout(() => {
      sendMessage(
        `Analyze meeting [${meeting.meetingCode}] "${meeting.title}". Cite exact transcript segment IDs, explain who proposed/agreed on decisions, list action owners/due dates without inventing missing fields, and surface unresolved questions.`
      );
    }, 150);
  };

  const handleCreateMeeting = (payload: Omit<ProjectMeeting, 'id' | 'meetingCode'>) => {
    const created = addMeeting(payload);
    if (created?.id) {
      setSelectedMeetingId(created.id);
    }
  };

  const handleDeleteMeeting = (meetingId: string) => {
    deleteMeeting(meetingId);
    if (selectedMeetingId === meetingId) {
      setSelectedMeetingId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {!selectedMeeting && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#EBE5DC] pb-5">
          <div className="flex items-center gap-3">
            <IconBadge3D
              icon={<Calendar className="h-5 w-5 text-white" />}
              color="orange"
              size="md"
            />
            <div>
              <h1 className="type-page-title text-[#18181b]">
                Meetings &amp; Intelligence
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-[#52525b]">
                Speaker-attributed transcripts, confirmed decisions vs proposals, action ownership, and shareable reports.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSourcesModalOpen(true)}
              className="btn-secondary-dark text-xs py-2 px-3.5"
              aria-label="Manage meeting sources"
            >
              <RadioTower className="h-4 w-4 text-[#52525b]" />
              <span>Sources & Integrations</span>
            </button>
            <button
              type="button"
              onClick={() => openStudio(activeRole === 'memory' ? 'all' : activeRole)}
              className="btn-secondary-dark text-xs py-2 px-3.5"
              aria-label="Ask AI about recent discussions"
            >
              <BrainCircuit className="h-4 w-4 text-[#C2410C]" />
              <span>Ask DevAtlas</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="btn-primary-orange text-xs py-2 px-4"
              aria-label="Create or import meeting"
            >
              <Plus className="h-4 w-4" />
              <span>Create / Import Meeting</span>
            </button>
          </div>
        </div>
      )}

      {selectedMeeting ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-[#E4DDD2] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#C2410C] mr-2">
                {roleHighlight.heading}
              </span>
              <span className="text-[#3f3f46]">{roleHighlight.note(selectedMeeting)}</span>
            </div>
            <span className="font-mono text-[10px] text-[#52525b]">Shared canonical record</span>
          </div>
          <MeetingDetailView
            meeting={selectedMeeting}
            projectId={activeWorkspace.id}
            activeRole={activeRole}
            onBack={() => setSelectedMeetingId(null)}
            onUpdateMeeting={updateMeeting}
            onToggleActionItem={toggleMeetingActionItem}
            onDeleteMeeting={handleDeleteMeeting}
            onAskAI={handleAskAIAboutMeeting}
            onNavigateSection={(sec) => setActiveSection(sec)}
            onToast={showToast}
            providerConfig={aiState.providerConfig}
          />
        </div>
      ) : (
        <MeetingListPanel
          meetings={meetings}
          activeRole={activeRole}
          onSelectMeeting={setSelectedMeetingId}
          onDeleteMeeting={handleDeleteMeeting}
          onOpenCreate={() => setCreateModalOpen(true)}
          hasLiveMeetingConnector={hasLiveMeetingConnector}
        />
      )}

      <CreateMeetingModal
        isOpen={isCreateModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreated={handleCreateMeeting}
        providerConfig={aiState.providerConfig}
        workspaceName={activeWorkspace.name}
        hasConnectorConfig={hasLiveMeetingConnector}
      />

      <Modal
        isOpen={isSourcesModalOpen}
        onClose={() => setSourcesModalOpen(false)}
        title="Meeting Sources & Integrations"
      >
        <div className="space-y-4 text-xs text-[#3f3f46]">
          <p>
            Manage transcript input sources for <strong className="text-[#18181b]">{activeWorkspace.name}</strong>. Live video OAuth and audio diarization are not active in this build; pasted and uploaded transcripts run locally.
          </p>
          <div className="space-y-2">
            {connectors
              .filter((c) => c.category === 'meetings')
              .map((conn) => (
                <div
                  key={conn.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] px-3 py-2.5"
                >
                  <div>
                    <div className="font-semibold text-[#18181b]">{conn.name}</div>
                    <div className="text-[11px] text-[#52525b]">
                      {conn.status === 'connected' ? 'Demo / Local configuration enabled' : 'Not configured (use pasted/uploaded transcripts)'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleMeetingConnector(conn.id, conn.status !== 'connected')}
                    className="rounded-md border border-[#E4DDD2] bg-white px-2.5 py-1 text-xs font-semibold text-[#18181b] hover:border-[#FF6039] cursor-pointer"
                  >
                    {conn.status === 'connected' ? 'Disconnect' : 'Enable Demo Config'}
                  </button>
                </div>
              ))}
          </div>
          {activeRole === 'all' && (
            <div className="pt-2 border-t border-[#EBE5DC] flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSourcesModalOpen(false);
                  setActiveSection('connectors');
                }}
                className="text-xs font-bold text-[#C2410C] hover:underline cursor-pointer"
              >
                Open full Connectors & Ingestion Hub
              </button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
