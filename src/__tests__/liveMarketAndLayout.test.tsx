import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import App from '../App';
import { mergeLiveCompetitorsIntoWatchlist } from '../services/marketIntel/liveMarketService';
import { COMPETITOR_WATCHLIST_SEED } from '../data/pmDemoFixtures';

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

describe('Layout Placement & Live Market Merge Verification', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/?role=all&section=overview');
  });

  it('keeps top-right header controls intact, moves user profile to bottom-left sidebar, and renders Ask DevAtlas at bottom-right', () => {
    render(<App />);

    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('button', { name: /Search and command palette/i })).toBeInTheDocument();
    expect(within(banner).getByRole('button', { name: /Open Prompt AI Engine/i })).toBeInTheDocument();
    // Ask DevAtlas and account menu must NOT live inside top-right header anymore
    expect(within(banner).queryByRole('button', { name: /Ask DevAtlas contextual assistant/i })).not.toBeInTheDocument();
    expect(within(banner).queryByRole('button', { name: /Account menu/i })).not.toBeInTheDocument();

    // User profile badge / Sign In resides inside left sidebar footer
    const sidebar = document.querySelector('aside');
    expect(sidebar).not.toBeNull();
    expect(
      within(sidebar as HTMLElement).getByRole('button', { name: /Account menu|Sign In/i })
    ).toBeInTheDocument();

    // Floating Ask DevAtlas renders at bottom-right outside header
    const floatingAsk = screen.getByRole('button', { name: /Ask DevAtlas contextual assistant/i });
    expect(floatingAsk).toHaveTextContent('Ask DevAtlas');
    expect(floatingAsk.className).toContain('fixed');
  });

  it('merges live competitor updates without overwriting human PM review links or custom competitors', () => {
    const existing = COMPETITOR_WATCHLIST_SEED.map((c) =>
      c.id === 'COMP-GROWTHBOOK'
        ? {
            ...c,
            events: c.events.map((ev) => ({
              ...ev,
              reviewState: 'linked-to-insight' as const,
              linkedPrdCode: 'PRD-ATLAS-103',
            })),
          }
        : c
    );

    const merged = mergeLiveCompetitorsIntoWatchlist(existing, [
      {
        ...COMPETITOR_WATCHLIST_SEED[0],
        sources: [
          {
            ...COMPETITOR_WATCHLIST_SEED[0].sources[0],
            status: 'live-fetched',
          },
        ],
        events: [
          {
            ...COMPETITOR_WATCHLIST_SEED[0].events[0],
            fixtureOnly: false,
            reviewState: 'unreviewed',
          },
        ],
      },
    ]);

    const gb = merged.find((c) => c.id === 'COMP-GROWTHBOOK');
    expect(gb?.sources[0].status).toBe('live-fetched');
    expect(gb?.events[0].reviewState).toBe('linked-to-insight');
    expect(gb?.events[0].linkedPrdCode).toBe('PRD-ATLAS-103');
  });
});
