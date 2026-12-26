import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ProjectProvider } from '../context/ProjectContext';
import { AIProvider } from '../context/AIContext';
import { MeetingsView } from '../components/views/MeetingsView';

// Silence Firestore background warnings during offline jsdom renders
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

function renderMeetingsWorkspace() {
  return render(
    <ProjectProvider>
      <AIProvider>
        <MeetingsView />
      </AIProvider>
    </ProjectProvider>
  );
}

describe('MeetingsView — Interactive Workflow Verification', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders the meetings list with DEMO DATA label, honest input notice, and working search/filters', () => {
    renderMeetingsWorkspace();

    expect(screen.getByText('Meetings & Intelligence')).toBeInTheDocument();
    expect(screen.getByText(/Live Zoom, Google Meet, Microsoft Teams|not active in this build/i)).toBeInTheDocument();
    expect(screen.getByText('Onboarding Flow Simplification & Responsive Validation')).toBeInTheDocument();
    expect(screen.getAllByText('DEMO DATA').length).toBeGreaterThanOrEqual(1);

    const searchInput = screen.getByLabelText('Search meetings');
    fireEvent.change(searchInput, { target: { value: 'Android 14' } });
    expect(screen.getByText('Android 14 Telemetry Crash Emergency Standup')).toBeInTheDocument();
    expect(screen.queryByText('Onboarding Flow Simplification & Responsive Validation')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Clear filters'));
    expect(screen.getByText('Onboarding Flow Simplification & Responsive Validation')).toBeInTheDocument();
  });

  it('opens meeting detail, jumps from insight timestamp to highlighted transcript segment, and navigates all tabs', () => {
    renderMeetingsWorkspace();

    fireEvent.click(screen.getByText('Onboarding Flow Simplification & Responsive Validation'));

    // Detail header & tabs
    expect(screen.getByRole('heading', { name: 'Onboarding Flow Simplification & Responsive Validation' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Meeting sections' });
    expect(within(nav).getByRole('button', { name: 'Overview' })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: /Transcript/i })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: /Speakers/i })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: /Decisions/i })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: /Action Items/i })).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Report' })).toBeInTheDocument();

    // Overview executive summary sections
    expect(screen.getByText('Executive Summary')).toBeInTheDocument();
    expect(screen.getByText('What Happened in the Meeting?')).toBeInTheDocument();
    expect(screen.getByText('Unresolved Questions & Open Items')).toBeInTheDocument();

    // Navigate to Decisions tab, verify confirmed vs proposed separation, and click a timestamp jump link
    fireEvent.click(within(nav).getByRole('button', { name: /Decisions/i }));
    expect(screen.getByRole('button', { name: /Confirmed \(/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Proposed \/ Suggestions \(/i })).toBeInTheDocument();

    const jumpButtons = screen.getAllByTitle('Jump to source transcript segment');
    expect(jumpButtons.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(jumpButtons[0]);

    // Switched to Transcript tab with active highlight banner
    expect(screen.getByText('Clear evidence highlight')).toBeInTheDocument();
    expect(screen.getByLabelText('Search transcript')).toBeInTheDocument();
    expect(screen.getByText(/Original Unmodified Transcript/i)).toBeInTheDocument();

    // Speakers tab
    fireEvent.click(within(nav).getByRole('button', { name: /Speakers/i }));
    expect(screen.getByText('Participation Share (from transcript word count)')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Sarah' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Rahul' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Ananya' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Kiran' })).toBeInTheDocument();

    // Action Items tab
    fireEvent.click(within(nav).getByRole('button', { name: /Action Items/i }));
    expect(screen.getByRole('button', { name: /^Assigned \(/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Needs Clarification \(/i })).toBeInTheDocument();
    expect(screen.getAllByText('Unassigned').length).toBeGreaterThanOrEqual(1);

    // Report tab
    fireEvent.click(within(nav).getByRole('button', { name: 'Report' }));
    expect(screen.getByText('Shareable Meeting Intelligence Report')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy Summary/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Markdown \(\.md\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Minutes \(\.txt\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Print \/ PDF/i })).toBeInTheDocument();
  });

  it('opens Create / Import Meeting modal with honest Integrations Status and allows creating a manual meeting', () => {
    renderMeetingsWorkspace();

    fireEvent.click(screen.getByRole('button', { name: /Create or import meeting/i }));
    expect(screen.getByText('Create or Import Meeting')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Integrations Status/i }));
    expect(screen.getAllByText('Not configured').length).toBeGreaterThanOrEqual(4);

    fireEvent.click(screen.getByRole('button', { name: /Manual Record/i }));
    const titleInput = screen.getByLabelText(/Meeting Title/i);
    fireEvent.change(titleInput, { target: { value: 'Manual Architecture Check-in' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Draft Record/i }));

    // Opens created meeting in detail view
    expect(screen.getByRole('heading', { name: 'Manual Architecture Check-in' })).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByText('No transcript attached')).toBeInTheDocument();
  });
});
