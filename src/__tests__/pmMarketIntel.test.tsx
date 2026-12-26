import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { DEMO_PRODUCT_FEEDBACK_CSV, COMPETITOR_WATCHLIST_SEED } from '../data/pmDemoFixtures';
import {
  buildFeedbackImportPreview,
  computeDerivedClusters,
} from '../services/marketIntel/feedbackIngestionService';
import { validatePublicCompetitorSourceUrl } from '../services/marketIntel/competitorIntelService';
import { ProjectProvider } from '../context/ProjectContext';
import { FeedbackHubView } from '../components/views/FeedbackHubView';
import { CompetitorIntelligenceView } from '../components/views/CompetitorIntelligenceView';
import { UserIssuesView } from '../components/views/UserIssuesView';
import { initialFeedback, initialProblemClusters } from '../data/initialSeedData';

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

describe('PM Intelligence — 18-Row Feedback CSV, Provenance & Competitor Fixtures', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('parses all 18 synthetic CSV rows, computes exact cluster counts, deduplicates re-imports, and blocks .invalid or Reddit URLs', () => {
    const preview = buildFeedbackImportPreview(DEMO_PRODUCT_FEEDBACK_CSV, { isSyntheticDemo: true });
    expect(preview.rows).toHaveLength(18);
    expect(preview.validCount).toBe(18);
    expect(preview.duplicateCount).toBe(0);
    expect(preview.isSyntheticDemo).toBe(true);

    // Re-importing the exact batch flags all 18 as duplicates
    const dupPreview = buildFeedbackImportPreview(DEMO_PRODUCT_FEEDBACK_CSV, {
      existingRecords: preview.rows,
      isSyntheticDemo: true,
    });
    expect(dupPreview.duplicateCount).toBe(18);
    expect(dupPreview.validCount).toBe(0);

    const clusters = computeDerivedClusters(preview.rows);
    const navCluster = clusters.find((c) => c.topic === 'Navigation state');
    const uploadCluster = clusters.find((c) => c.topic === 'Upload status');
    expect(navCluster?.count).toBe(4);
    expect(uploadCluster?.count).toBe(4);

    // Competitor fixtures never use .invalid URLs & validator blocks .invalid and reddit
    COMPETITOR_WATCHLIST_SEED.forEach((comp) => {
      comp.events.forEach((ev) => {
        expect(ev.sourceUrl).toMatch(/^https:\/\/github\.com\//);
        expect(ev.sourceUrl).not.toContain('.invalid');
        expect(ev.fixtureOnly).toBe(true);
      });
    });

    expect(validatePublicCompetitorSourceUrl('https://competitor.invalid/news').valid).toBe(false);
    expect(validatePublicCompetitorSourceUrl('https://www.reddit.com/r/saas').valid).toBe(false);
    expect(validatePublicCompetitorSourceUrl('https://github.com/growthbook/growthbook/releases').valid).toBe(true);
  });

  it('renders PM import preview, persists PM topic correction, and separates confirmed competitor evidence from AI inference', () => {
    const { unmount } = render(
      <ProjectProvider>
        <FeedbackHubView />
      </ProjectProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Load 18-Row Demo Feedback CSV/i }));
    const previewBox = screen.getByTestId('feedback-import-preview');
    expect(previewBox).toHaveTextContent('Import Preview (18 rows parsed)');
    expect(previewBox).toHaveTextContent('SYNTHETIC DEMO FIXTURE');

    fireEvent.click(within(previewBox).getByRole('button', { name: /Commit Import to Workspace/i }));
    expect(screen.getByText(/18 unique/i)).toBeInTheDocument();

    // Correct topic label & verify persistence
    const correctBtns = screen.getAllByRole('button', { name: /Correct Topic/i });
    fireEvent.click(correctBtns[0]);
    const topicInput = screen.getByLabelText(/Correct topic label/i);
    fireEvent.change(topicInput, { target: { value: 'Navigation & Filter Persistence' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Topic/i }));
    expect(screen.getAllByText(/Navigation & Filter Persistence/i).length).toBeGreaterThanOrEqual(1);

    unmount();

    // Competitor Intelligence View separation check
    render(
      <ProjectProvider>
        <CompetitorIntelligenceView />
      </ProjectProvider>
    );
    expect(screen.getAllByText(/Source-backed demo fixture — not a live fetch/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/GrowthBook v5\.2\.2/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('region', { name: /Confirmed source fact/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /AI inference interpretation/i })).toBeInTheDocument();
  });

  it('renders multi-source feedback channels + charts, validates Log Feedback inputs, and blocks invalid or duplicate competitor URLs', () => {
    const { unmount } = render(
      <ProjectProvider>
        <FeedbackHubView />
      </ProjectProvider>
    );

    // Restored charts & multi-source channel summary strip
    expect(screen.getByRole('heading', { name: /Channel Volume & Impact/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Sentiment/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /App Store/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Play \/ Android/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /GitHub SDKs/i })).toBeInTheDocument();

    // Open Log Feedback modal & test client validation errors
    fireEvent.click(screen.getByRole('button', { name: /Log Feedback/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save Feedback/i }));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    // Reject non-https URLs cleanly
    fireEvent.change(screen.getByLabelText(/User Handle/i), { target: { value: '@play_tester' } });
    fireEvent.change(screen.getByLabelText(/Feedback Comment/i), {
      target: { value: 'Play Store session replay upload stalls after app resume.' },
    });
    fireEvent.change(screen.getByLabelText(/Source URL/i), { target: { value: 'http://play.google.com/store' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Feedback/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/https:\/\//i);

    unmount();

    // Competitor Intelligence validation checks
    render(
      <ProjectProvider>
        <CompetitorIntelligenceView />
      </ProjectProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Add Source/i }));
    fireEvent.change(screen.getByLabelText(/Competitor Name/i), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Source/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 2 characters/i);

    fireEvent.change(screen.getByLabelText(/Competitor Name/i), { target: { value: 'GrowthBook' } });
    fireEvent.change(screen.getByLabelText(/Official Release URL/i), {
      target: { value: 'https://github.com/growthbook/growthbook/releases' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Source/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/already registered/i);
  });

  it('includes balanced real PostHog & competitor success and failure records across Feedback, Clusters, and Competitors', () => {
    const hasPositiveResolved = initialFeedback.some(
      (f) => f.sentiment === 'positive' && f.id === 'ph-resolved-32479'
    );
    const hasNegativeFailure = initialFeedback.some(
      (f) => f.sentiment === 'negative' && f.id === 'ph-appstore-11083749598'
    );
    expect(hasPositiveResolved).toBe(true);
    expect(hasNegativeFailure).toBe(true);
    expect(initialProblemClusters.some((c) => c.sentiment === 'positive' && c.status === 'promoted')).toBe(true);
    expect(initialProblemClusters.some((c) => c.sentiment === 'negative' && c.severity === 'critical')).toBe(true);

    const growthbook = COMPETITOR_WATCHLIST_SEED.find((c) => c.id === 'COMP-GROWTHBOOK');
    expect(growthbook?.events.some((e) => e.category === 'feature-and-sdk-launch')).toBe(true);

    render(
      <ProjectProvider>
        <UserIssuesView />
      </ProjectProvider>
    );
    expect(screen.getByText(/RESOLVED • VERIFIED WIN/i)).toBeInTheDocument();
    expect(screen.getByText(/Outcome: Resolved & Closed/i)).toBeInTheDocument();
    expect(screen.getByText(/Mobile SDK Replay PII Masking/i)).toBeInTheDocument();
  });
});
