import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { DEMO_MEETINGS, DEMO_MEETING_PROJECTS, MEETING_SPEAKERS } from '../data/meetingIntelligenceDemoData';
import {
  ActionCenterProjectState,
  buildRoleNeedsAttentionData,
  SpecialistRoleType,
} from '../services/actionCenterService';
import { NeedsAttentionCard } from '../components/action-cards/NeedsAttentionCard';
import { MeetingsView } from '../components/views/MeetingsView';
import { ProjectProvider } from '../context/ProjectContext';
import { AIProvider } from '../context/AIContext';
import {
  initialBugItems,
  initialContextBlocks,
  initialDecisions,
  initialDesignReviews,
  initialDevTasks,
  initialFeedback,
  initialFigmaSpecs,
  initialIncidents,
  initialMaintenance,
  initialMeetings,
  initialPRDs,
  initialProblemClusters,
  initialQATestCases,
  initialReadinessChecks,
  initialReleases,
  initialSandboxBuilds,
  initialSecondBrainNotes,
  initialSecurityFindings,
  initialSprintFeatures,
  initialUXFindings,
  initialValidationSessions,
} from '../data/initialSeedData';
import { isSectionAllowedForRole } from '../services/routeRegistry';

// Silence Firestore background warnings in offline jsdom
vi.mock('../services/repositories/meetingRepository', () => ({
  meetingRepository: {
    getMeetings: vi.fn().mockResolvedValue([]),
    saveMeeting: vi.fn().mockResolvedValue(undefined),
    updateMeeting: vi.fn().mockResolvedValue(undefined),
    toggleActionItem: vi.fn().mockResolvedValue({}),
    deleteMeeting: vi.fn().mockResolvedValue(undefined),
    subscribeToMeetings: vi.fn(() => () => {}),
  },
}));
vi.mock('../services/repositories/taskRepository', () => ({
  taskRepository: {
    subscribeToTasks: vi.fn(() => () => {}),
    saveTask: vi.fn().mockResolvedValue(undefined),
    updateTaskStatus: vi.fn().mockResolvedValue(undefined),
    deleteTask: vi.fn().mockResolvedValue(undefined),
  },
}));
vi.mock('../services/repositories/decisionRepository', () => ({
  decisionRepository: {
    subscribeToDecisions: vi.fn(() => () => {}),
    saveDecision: vi.fn().mockResolvedValue(undefined),
    deleteDecision: vi.fn().mockResolvedValue(undefined),
  },
}));
vi.mock('../services/repositories/memoryRepository', () => ({
  memoryRepository: {
    subscribeToMemory: vi.fn(() => () => {}),
    saveMemoryEvent: vi.fn().mockResolvedValue(undefined),
    deleteMemoryEvent: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('Six Role-Relevant Demo Meetings & Transcript Grounding', () => {
  it('provides 6 fictional role-relevant meetings labelled DEMO DATA with >=8 timestamped segments', () => {
    expect(DEMO_MEETING_PROJECTS.length).toBeGreaterThanOrEqual(1);
    expect(Object.keys(MEETING_SPEAKERS).length).toBeGreaterThanOrEqual(6);
    expect(DEMO_MEETINGS).toHaveLength(6);

    const expectedIds = [
      'DEMO-MTG-PM-001',
      'DEMO-MTG-DES-001',
      'DEMO-MTG-DEV-001',
      'DEMO-MTG-QA-001',
      'DEMO-MTG-OPS-001',
      'DEMO-MTG-MEM-001',
    ];
    expect(DEMO_MEETINGS.map((m) => m.id)).toEqual(expectedIds);

    DEMO_MEETINGS.forEach((mtg) => {
      expect(mtg.isDemoData).toBe(true);
      expect(mtg.demoLabel).toBe('DEMO DATA');
      expect(mtg.transcriptSegments?.length).toBeGreaterThanOrEqual(8);
      expect(mtg.outcomes).toBeDefined();
      expect(mtg.decisions.length).toBeGreaterThanOrEqual(1);
      expect(mtg.decisions[0].sourceSegmentIds?.length).toBeGreaterThanOrEqual(1);
      mtg.transcriptSegments!.forEach((seg) => {
        expect(seg.timestamp).not.toBe('Unstamped');
        expect(seg.speakerName).toBeTruthy();
        expect(seg.topic).toBeTruthy();
        expect(seg.stance).toBeTruthy();
      });
    });
  });

  it('defaults MeetingsView list to the active specialist role and supports segment jump & Sources modal', () => {
    localStorage.clear();
    window.history.replaceState({}, '', '/?role=designer&section=meetings');

    render(
      <ProjectProvider>
        <AIProvider>
          <MeetingsView />
        </AIProvider>
      </ProjectProvider>
    );

    // Designer role default filter displays Design usability meeting and hides Ops postmortem by default
    expect(screen.getByText(/Designer filter active/i)).toBeInTheDocument();
    expect(screen.getByText('Onboarding Usability Review & Design Validation')).toBeInTheDocument();
    expect(screen.queryByText('API Latency Incident Postmortem')).not.toBeInTheDocument();

    // Open Sources & Integrations modal cleanly without leaving MeetingsView
    fireEvent.click(screen.getByRole('button', { name: /Manage meeting sources/i }));
    expect(screen.getByText('Meeting Sources & Integrations')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Close modal/i }));

    // Open Designer meeting and inspect transcript topics, stances, outcomes, and Ask DevAtlas CTA
    fireEvent.click(screen.getByText('Onboarding Usability Review & Design Validation'));
    expect(screen.getByRole('button', { name: /Ask DevAtlas about this meeting/i })).toBeInTheDocument();
    expect(screen.getByText('Meeting Outcomes')).toBeInTheDocument();

    const tabs = screen.getByRole('navigation', { name: 'Meeting sections' });
    fireEvent.click(within(tabs).getByRole('button', { name: /Decisions/i }));
    expect(screen.getAllByText('Decided').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('No Decision').length).toBeGreaterThanOrEqual(1);

    const jumpButtons = screen.getAllByTitle('Jump to source transcript segment');
    fireEvent.click(jumpButtons[0]);
    expect(screen.getByText('Clear evidence highlight')).toBeInTheDocument();
    expect(screen.getByText('Research findings')).toBeInTheDocument();
  });
});

describe('Six Role-Specific NeedsAttentionCard Models & UI States', () => {
  const populatedState: ActionCenterProjectState = {
    feedback: initialFeedback,
    problemClusters: initialProblemClusters,
    prds: initialPRDs,
    validationSessions: initialValidationSessions,
    uxFindings: initialUXFindings,
    designReviews: initialDesignReviews,
    figmaSpecs: initialFigmaSpecs,
    devTasks: initialDevTasks,
    sprintFeatures: initialSprintFeatures,
    sandboxBuilds: initialSandboxBuilds,
    decisions: initialDecisions,
    qaTestCases: initialQATestCases,
    bugs: initialBugItems,
    securityFindings: initialSecurityFindings,
    readinessChecks: initialReadinessChecks,
    incidents: initialIncidents,
    releases: initialReleases,
    maintenanceTasks: initialMaintenance,
    secondBrainNotes: initialSecondBrainNotes,
    meetings: initialMeetings,
    contextBlocks: initialContextBlocks,
  };

  const emptyState: ActionCenterProjectState = {
    feedback: [],
    problemClusters: [],
    prds: [],
    validationSessions: [],
    uxFindings: [],
    designReviews: [],
    figmaSpecs: [],
    devTasks: [],
    sprintFeatures: [],
    sandboxBuilds: [],
    decisions: [],
    qaTestCases: [],
    bugs: [],
    securityFindings: [],
    readinessChecks: [],
    incidents: [],
    releases: [],
    maintenanceTasks: [],
    secondBrainNotes: [],
    meetings: [],
    contextBlocks: [],
  };

  const roles: SpecialistRoleType[] = ['pm', 'designer', 'dev', 'qa', 'ops', 'memory'];

  beforeEach(() => {
    localStorage.clear();
  });

  it('builds unique role-scoped action models routing only within each role allowlist without fabricated data', () => {
    const visuals = new Set<string>();

    roles.forEach((role) => {
      const model = buildRoleNeedsAttentionData(role, populatedState);
      visuals.add(model.visualAsset);
      expect(model.items.length).toBeLessThanOrEqual(3);
      expect(isSectionAllowedForRole(role, model.primaryCtaSection)).toBe(true);

      model.items.forEach((item) => {
        expect(isSectionAllowedForRole(role, item.targetSection)).toBe(true);
      });

      const emptyModel = buildRoleNeedsAttentionData(role, emptyState);
      expect(emptyModel.items).toHaveLength(0);
      expect(emptyModel.emptyHeadline).toBeTruthy();
      expect(isSectionAllowedForRole(role, emptyModel.emptyActionSection)).toBe(true);
    });

    // All 6 roles use a distinct SVG visual asset
    expect(visuals.size).toBe(6);
  });

  it('renders populated, loading, error, and empty states with real navigation callbacks', () => {
    const onNavigate = vi.fn();
    const pmModel = buildRoleNeedsAttentionData('pm', populatedState);

    const { rerender } = render(
      <NeedsAttentionCard model={pmModel} onNavigate={onNavigate} />
    );

    expect(screen.getByRole('heading', { name: pmModel.title })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(pmModel.primaryCtaLabel, 'i') }));
    expect(onNavigate).toHaveBeenCalledWith(pmModel.primaryCtaSection);

    // Loading state
    rerender(<NeedsAttentionCard model={pmModel} onNavigate={onNavigate} isLoading />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');

    // Error state
    rerender(
      <NeedsAttentionCard
        model={pmModel}
        onNavigate={onNavigate}
        errorMessage="Unable to load workspace records."
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load workspace records.');

    // Honest empty state
    const emptyModel = buildRoleNeedsAttentionData('pm', emptyState);
    rerender(<NeedsAttentionCard model={emptyModel} onNavigate={onNavigate} />);
    expect(screen.getByText(emptyModel.emptyHeadline)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(emptyModel.emptyActionLabel, 'i') }));
    expect(onNavigate).toHaveBeenCalledWith(emptyModel.emptyActionSection);
  });
});
