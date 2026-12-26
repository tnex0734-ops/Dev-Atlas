import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import {
  isAllowedFigmaPostMessageOrigin,
  parseFigmaUrl,
  toEmbedNodeId,
  toRestApiNodeId,
} from '../services/designReview/figmaUrlService';
import { ProductionPreviewRegistry } from '../services/designReview/productionPreviewRegistry';
import { ProjectProvider } from '../context/ProjectContext';
import { ValidationStudioView } from '../components/views/ValidationStudioView';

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

describe('Design Review Studio — Figma Node Targeting & Distinct Production Preview', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('converts node IDs explicitly between Embed hyphen format and REST API colon format', () => {
    expect(toEmbedNodeId('5:3')).toBe('5-3');
    expect(toRestApiNodeId('5-3')).toBe('5:3');
    expect(() => toEmbedNodeId('bad node id <script>')).toThrow();
  });

  it('targets exact node-id in Embed 2.0 URL, drops unsafe params, rejects lookalikes, and validates postMessage origins', () => {
    // Acceptance Test 1 & 2
    const parsed = parseFigmaUrl(
      'https://www.figma.com/design/AbCdEf12345/Candidate-Flow?node-id=5-3&t=unsafeToken&utm_source=x'
    );
    expect(parsed.valid).toBe(true);
    expect(parsed.nodeId).toBe('5-3');
    expect(parsed.restNodeId).toBe('5:3');
    expect(parsed.embedUrl).toBe(
      'https://embed.figma.com/design/AbCdEf12345/Candidate-Flow?embed-host=devatless&node-id=5-3'
    );

    // Acceptance Test 4
    expect(parseFigmaUrl('https://evil-figma.com/design/AbCd/Foo?node-id=1-1').valid).toBe(false);
    expect(parseFigmaUrl('javascript:alert(1)').valid).toBe(false);
    expect(isAllowedFigmaPostMessageOrigin('https://embed.figma.com')).toBe(true);
    expect(isAllowedFigmaPostMessageOrigin('https://figma.com.evil.test')).toBe(false);

    // ProductionPreviewRegistry resolves Candidate Workspace deterministically
    const mapped = ProductionPreviewRegistry.resolveForFigmaTarget('DEMO_FILE_KEY', '5-3');
    expect(mapped?.id).toBe('candidate-workspace');
    expect(mapped?.label).toBe('DEMO PRODUCTION PREVIEW');
  });

  it('switches iframe target dynamically across node links, requires frame selection when absent, shows private guidance, preserves pins, and records audit approvals', () => {
    render(
      <ProjectProvider>
        <ValidationStudioView />
      </ProjectProvider>
    );

    // Left pane renders live official Figma Embed 2.0 iframe for projects-base by default
    const defaultIframe = screen.getByTestId('figma-embed-iframe') as HTMLIFrameElement;
    expect(defaultIframe.src).toContain('embed.figma.com/design/RNsq1KmSm8tEiNfECWmwNd/projects-base');
    expect(defaultIframe.src).toContain('embed-host=devatless');
    expect(defaultIframe.src).toContain('node-id=0-1');

    // Right pane renders the Spotify Mix mobile faux preview mapped to projects-base,
    // visibly marked DEMO PRODUCTION PREVIEW
    expect(screen.getByTestId('spotify-mix-mobile-preview')).toBeInTheDocument();
    expect(screen.getAllByText('DEMO PRODUCTION PREVIEW').length).toBeGreaterThanOrEqual(1);

    // Switching to Demo Candidate Fixture (1-1) renders the Candidate Workspace preview
    fireEvent.click(screen.getByRole('button', { name: /Demo Candidate Fixture \(1-1\)/i }));
    expect(screen.getByTestId('demo-candidate-workspace-preview')).toBeInTheDocument();

    // Paste Figma URL with ?node-id=5-3 -> loads exact iframe src with node-id=5-3
    const urlInput = screen.getByLabelText(/Paste Figma design URL/i);
    fireEvent.change(urlInput, {
      target: { value: 'https://www.figma.com/design/PublicKey999/Candidate-Review?node-id=5-3' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Load Figma Frame/i }));

    const iframeA = screen.getByTestId('figma-embed-iframe') as HTMLIFrameElement;
    expect(iframeA.src).toContain('embed.figma.com/design/PublicKey999/Candidate-Review');
    expect(iframeA.src).toContain('embed-host=devatless');
    expect(iframeA.src).toContain('node-id=5-3');

    // Switch link to node-id=8-12 -> iframe updates immediately
    fireEvent.change(urlInput, {
      target: { value: 'https://www.figma.com/design/PublicKey999/Candidate-Review?node-id=8-12' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Load Figma Frame/i }));
    const iframeB = screen.getByTestId('figma-embed-iframe') as HTMLIFrameElement;
    expect(iframeB.src).toContain('node-id=8-12');

    // Test Private State displays guidance instead of blank iframe
    fireEvent.click(screen.getByRole('button', { name: /Test Private State/i }));
    expect(screen.getByTestId('figma-private-state')).toBeInTheDocument();

    // URL without node-id still loads full official Figma Embed 2.0 preview (no fabricated node-id)
    // and keeps the optional frame selector available
    fireEvent.change(urlInput, {
      target: { value: 'https://www.figma.com/design/PublicKey999/Candidate-Review' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Load Figma Frame/i }));
    expect(screen.getByLabelText(/Select frame:/i)).toBeInTheDocument();
    const fullFileIframe = screen.getByTestId('figma-embed-iframe') as HTMLIFrameElement;
    expect(fullFileIframe.src).toBe(
      'https://embed.figma.com/design/PublicKey999/Candidate-Review?embed-host=devatless'
    );

    // Select Mobile viewport and confirm normalized pins remain rendered
    fireEvent.click(screen.getByRole('button', { name: /Mobile viewport/i }));
    expect(screen.getByText(/PIN-001/)).toBeInTheDocument();

    // Request changes with mandatory reason & Approve audit trail
    fireEvent.click(screen.getByRole('button', { name: /Request Changes/i }));
    fireEvent.change(screen.getByLabelText(/Reason required/i), {
      target: { value: 'Helper text missing below identity checklist' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Record Change Request/i }));
    expect(screen.getByText(/changes-requested/i)).toBeInTheDocument();
    expect(screen.getByText(/Helper text missing below identity checklist/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Approve$/i }));
    expect(screen.getAllByText(/^approved$/i).length).toBeGreaterThanOrEqual(1);
  });
});
