import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import App from '../App';
import { getRoleNavigationConfig, isSectionAllowedForRole, ROLE_NAVIGATION_MATRIX } from '../services/routeRegistry';

// Silence Firebase subscriptions during offline jsdom renders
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

describe('Role-Aware Navigation, Route Allowlists & All Showcase Preservation', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/?role=all&section=overview');
  });

  it('keeps all 7 role tabs visible, preserves All overview, and shows All Capabilities only in All mode', () => {
    render(<App />);

    const roleNav = screen.getByRole('navigation', { name: 'Role Perspectives' });
    expect(roleNav).toHaveTextContent('All');
    expect(roleNav).toHaveTextContent('Product');
    expect(roleNav).toHaveTextContent('Designer');
    expect(roleNav).toHaveTextContent('Developer');
    expect(roleNav).toHaveTextContent('QA');
    expect(roleNav).toHaveTextContent('Operations');
    expect(roleNav).toHaveTextContent('Memory');

    // Existing All showcase remains intact
    expect(screen.getByText('Project Progress & Delivery')).toBeInTheDocument();

    // All Capabilities visible in All sidebar
    const primaryNav = screen.getByRole('navigation', { name: 'Primary destinations' });
    expect(within(primaryNav).getByRole('button', { name: /All Capabilities/i })).toBeInTheDocument();
  });

  it('derives role-specific sidebars, preserves allowed routes across role switches, and redirects disallowed routes safely', async () => {
    render(<App />);

    const primaryNav = screen.getByRole('navigation', { name: 'Primary destinations' });

    // Navigate to Knowledge Graph in All mode
    fireEvent.click(within(primaryNav).getByRole('button', { name: /Knowledge Graph/i }));
    expect(await screen.findByRole('heading', { name: /Knowledge Graph/i }, { timeout: 5000 })).toBeInTheDocument();

    // Switch to Developer (knowledge-graph IS in Developer allowlist) -> preserves route & workspace!
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Developer perspective' }));
    expect(screen.getByRole('heading', { name: /Knowledge Graph/i })).toBeInTheDocument();
    expect(screen.getAllByText('Signals Lab Core Platform').length).toBeGreaterThanOrEqual(1);
    // Developer sidebar must NOT show All Capabilities
    expect(within(primaryNav).queryByRole('button', { name: /All Capabilities/i })).not.toBeInTheDocument();
    expect(within(primaryNav).getByRole('button', { name: /Dev Tasks/i })).toBeInTheDocument();

    // Switch to QA while on Knowledge Graph (disallowed in QA) -> lands on QA & Security Home
    fireEvent.click(screen.getByRole('button', { name: 'Switch to QA perspective' }));
    expect(await screen.findByRole('heading', { name: 'QA & Security Home' }, { timeout: 5000 })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('button', { name: /Security Command Center/i })).toBeInTheDocument();

    // Navigate to Incident Intelligence (Engineering Intel), then switch to Operations -> route preserved!
    fireEvent.click(within(primaryNav).getByRole('button', { name: /Incident Intelligence/i }));
    expect(await screen.findByText('Unresolved Issues', {}, { timeout: 5000 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Operations perspective' }));
    expect(screen.getByText('Unresolved Issues')).toBeInTheDocument();
    expect(within(primaryNav).getByRole('button', { name: /Maintenance & Runbooks/i })).toBeInTheDocument();

    // Switch to All -> restore Overview and inspect All Capabilities directory
    fireEvent.click(screen.getByRole('button', { name: 'Switch to All perspective' }));
    fireEvent.click(within(primaryNav).getByRole('button', { name: /All Capabilities/i }));
    expect(await screen.findByRole('heading', { name: /All Capabilities/i }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('route: meetings')).toBeInTheDocument();
    expect(screen.getByText('route: decisions')).toBeInTheDocument();
    expect(screen.getByText('route: security')).toBeInTheDocument();
    expect(screen.getByText('route: bugs')).toBeInTheDocument();
  }, 15000);

  it('redirects direct deep links outside the active role allowlist to role default with clear notice', async () => {
    window.history.replaceState({}, '', '/?role=designer&section=security');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Design Home' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/This section is not in the current role view/i);
  }, 10000);

  it('matches typed allowlist rules for all 7 roles', () => {
    expect(isSectionAllowedForRole('all', 'all-capabilities')).toBe(true);
    expect(isSectionAllowedForRole('pm', 'all-capabilities')).toBe(false);
    expect(isSectionAllowedForRole('designer', 'validation')).toBe(true);
    expect(isSectionAllowedForRole('designer', 'security')).toBe(false);
    expect(isSectionAllowedForRole('dev', 'knowledge-graph')).toBe(true);
    expect(isSectionAllowedForRole('ops', 'maintenance')).toBe(true);
    expect(isSectionAllowedForRole('memory', 'project-memory')).toBe(true);

    // Every role has Meeting Intelligence ('meetings') and Home ('overview')
    Object.keys(ROLE_NAVIGATION_MATRIX).forEach((role) => {
      const cfg = getRoleNavigationConfig(role as keyof typeof ROLE_NAVIGATION_MATRIX);
      expect(cfg.allowedSections).toContain('overview');
      expect(cfg.allowedSections).toContain('meetings');
    });
  });
});
