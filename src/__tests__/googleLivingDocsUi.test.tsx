import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { GoogleDocsLinkPanel } from '../components/meetings/living-docs/GoogleDocsLinkPanel';
import { buildDemoLivingDocsMeeting } from '../data/livingDocsDemoData';

describe('GoogleDocsLinkPanel UI Flow', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          configured: false,
          connected: false,
          provider: 'unconfigured',
          accountHint: null,
          autoRefreshEnabled: false,
          scopes: [],
          reason: 'OAuth not configured',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
  });

  it('connects Local Demo Handbook, toggles section mapping, approves changes, requires confirmation checkbox, and records sync history', async () => {
    const meeting = buildDemoLivingDocsMeeting();
    const onJump = vi.fn();
    const onToast = vi.fn();

    render(
      <GoogleDocsLinkPanel
        meeting={meeting}
        projectId="proj-signals"
        actorUid="uid-demo"
        actorName="Elena Rostova"
        onJumpToSegment={onJump}
        onToast={onToast}
      />
    );

    expect(await screen.findByText(/OAuth Not Configured/i)).toBeInTheDocument();

    // Expand section mapping editor and verify default mapping
    fireEvent.click(screen.getByRole('button', { name: /Section Mapping/i }));
    expect(screen.getByLabelText(/Target section for Confirmed Decisions/i)).toHaveValue('Decisions');

    // Connect Local Demo Mode
    fireEvent.click(screen.getByRole('button', { name: /Try Local Demo Mode/i }));
    expect(await screen.findByTestId('linked-google-doc-metadata')).toHaveTextContent(
      /LOCAL DEMO ONLY/i
    );

    // Approve all proposals -> button stays disabled until explicit confirmation checkbox is checked
    fireEvent.click(screen.getByRole('button', { name: /Approve All/i }));
    const publishBtn = screen.getByRole('button', { name: /Approve & Update Document/i });
    expect(publishBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox', { name: /I confirm publishing/i }));
    expect(publishBtn).toBeEnabled();
    fireEvent.click(publishBtn);

    expect(await screen.findByText(/External Document Sync History \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/not-applicable-demo/i)).toBeInTheDocument();
    expect(screen.getByTestId('live-google-doc-preview')).toHaveTextContent(/Updated Live/i);
    expect(screen.getByTestId('live-google-doc-preview')).toHaveTextContent(/MTG-SIGN-024/);
  });
});
