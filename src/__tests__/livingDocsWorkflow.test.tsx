import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { AuthProvider } from '../context/AuthContext';
import { ProjectProvider } from '../context/ProjectContext';
import { AIProvider } from '../context/AIContext';
import { MeetingsView } from '../components/views/MeetingsView';
import {
  createIsolatedMemoryLivingDocsStorage,
  setLivingDocsStorageForTests,
} from '../services/livingDocs/adapters/IndexedDbDocumentStorage';
import {
  DEMO_HANDBOOK_FILENAME,
  DEMO_HANDBOOK_PUBLIC_PATH,
} from '../data/livingDocsDemoData';
import { DOCX_MIME, toUint8Array } from '../services/livingDocs/docxBinaryUtils';

// Silence Firestore background calls during offline jsdom renders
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

const renderedPreviewBlobs: Blob[] = [];
vi.mock('docx-preview', () => ({
  renderAsync: vi.fn(async (data: Blob, container: HTMLElement) => {
    renderedPreviewBlobs.push(data);
    const p = document.createElement('p');
    p.textContent = `Rendered DOCX preview (${data.size} bytes)`;
    container.appendChild(p);
  }),
}));

const DEMO_DOCX_BYTES = fs.readFileSync(
  path.resolve(process.cwd(), 'public/demo/living-docs/Signals_Lab_Engineering_Handbook_v1.docx')
);

function renderLivingDocsMeetingsApp() {
  return render(
    <AuthProvider currentProjectId="ws-signals-flagship">
      <ProjectProvider>
        <AIProvider>
          <MeetingsView />
        </AIProvider>
      </ProjectProvider>
    </AuthProvider>
  );
}

describe('Living Docs — End-to-End Review & DOCX Patch Workflow UI', () => {
  beforeEach(() => {
    localStorage.clear();
    renderedPreviewBlobs.length = 0;
    setLivingDocsStorageForTests(createIsolatedMemoryLivingDocsStorage());
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes(DEMO_HANDBOOK_PUBLIC_PATH) || url.includes(DEMO_HANDBOOK_FILENAME)) {
        return new Response(new Uint8Array(DEMO_DOCX_BYTES), {
          status: 200,
          headers: { 'Content-Type': DOCX_MIME },
        });
      }
      return new Response('Not Found', { status: 404 });
    });
  });

  afterEach(() => {
    setLivingDocsStorageForTests(undefined);
    vi.restoreAllMocks();
  });

  it('opens MTG-SIGN-024, jumps to transcript evidence, edits & approves selected proposal, patches real DOCX v2, re-renders preview, and restores v1 as v3', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    renderLivingDocsMeetingsApp();

    // 1. MTG-SIGN-024 demo meeting appears in list & opens
    const meetingTitle = 'Authentication & Session Architecture Sync';
    expect(await screen.findByText(meetingTitle)).toBeInTheDocument();
    fireEvent.click(screen.getByText(meetingTitle));

    expect(await screen.findByRole('heading', { name: meetingTitle })).toBeInTheDocument();

    // 2. Open Documentation Updates tab
    const nav = screen.getByRole('navigation', { name: 'Meeting sections' });
    fireEvent.click(within(nav).getByRole('button', { name: /Documentation Updates/i }));

    // Demo handbook loads as v1 with honest local/cloud status and unselected checkboxes
    expect(await screen.findByText(DEMO_HANDBOOK_FILENAME)).toBeInTheDocument();
    expect(screen.getByText(/Local demo document — stored in this browser/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Firebase Storage \(Bucket unverified|Firebase Storage not configured/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Microsoft 365 \/ OneDrive: Not connected/i)).toBeInTheDocument();

    const policyPropTitle = 'Adopt refresh-token rotation and a seven-day inactivity timeout';
    const selectPolicyCheckbox = (await screen.findByRole('checkbox', {
      name: new RegExp(`Select ${policyPropTitle} for DOCX sync`, 'i'),
    })) as HTMLInputElement;
    const recordPropTitle = 'Record the meeting outcome and follow-ups';
    const selectRecordCheckbox = screen.getByRole('checkbox', {
      name: new RegExp(`Select ${recordPropTitle} for DOCX sync`, 'i'),
    }) as HTMLInputElement;

    expect(selectPolicyCheckbox.checked).toBe(false);
    expect(selectRecordCheckbox.checked).toBe(false);
    expect(screen.getByRole('button', { name: /Approve selected & update DOCX \(0\)/i })).toBeDisabled();

    // 3. Reject unsupported file extension via Import input without mutating v1
    const fileInput = screen.getByLabelText(/Import Word DOCX document/i) as HTMLInputElement;
    const badFile = new File(['macro payload'], 'bad_spec.docm', { type: 'application/octet-stream' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByText(/DOCX Validation Rejected File/i)).toBeInTheDocument();

    // 4. Jump to transcript timestamp evidence and back
    const jumpButtons = screen.getAllByRole('button', { name: /Jump 09:40/i });
    fireEvent.click(jumpButtons[0]);
    expect(await screen.findByText(/fifteen-minute access-token lifetime/i)).toBeInTheDocument();

    // Return to Documentation Updates tab
    fireEvent.click(within(nav).getByRole('button', { name: /Documentation Updates/i }));
    await screen.findByText(DEMO_HANDBOOK_FILENAME);

    // 5. Edit wording of Proposal 1 & Approve ONLY Proposal 1 (keep Proposal 2 unselected)
    const policyCard = screen.getByRole('article', { name: policyPropTitle });
    fireEvent.click(within(policyCard).getByRole('button', { name: /Edit text/i }));
    const editTextarea = within(policyCard).getByLabelText(/Edit exact text that will be written/i);
    const editedWording =
      'Approved policy (edited in review): 15-minute access tokens, rotating refresh tokens, token-family revocation, and 7-day inactivity expiry.';
    fireEvent.change(editTextarea, { target: { value: editedWording } });
    fireEvent.click(within(policyCard).getByRole('button', { name: /Save Word Text/i }));

    fireEvent.click(within(policyCard).getByRole('button', { name: /^Approve$/i }));

    const syncButton = screen.getByRole('button', {
      name: /Approve selected & update DOCX \(1\)/i,
    });
    expect(syncButton).toBeEnabled();
    fireEvent.click(syncButton);

    // Confirm modal updates actual DOCX binary
    const confirmBtn = await screen.findByRole('button', { name: /Confirm & Update DOCX Binary/i });
    fireEvent.click(confirmBtn);

    await waitFor(
      () => {
        expect(screen.getAllByText(/^Revision v2$/i).length).toBeGreaterThanOrEqual(1);
      },
      { timeout: 6000 }
    );

    // Verify new Blob was passed to docx-preview AND real word/document.xml holds edited wording
    expect(renderedPreviewBlobs.length).toBeGreaterThanOrEqual(2);
    const latestBlob = renderedPreviewBlobs[renderedPreviewBlobs.length - 1];
    const latestZip = await JSZip.loadAsync(await toUint8Array(latestBlob));
    const latestXml = await latestZip.file('word/document.xml')!.async('string');
    expect(latestXml).toContain(editedWording);
    expect(latestXml).not.toContain('sync-mtg024-meeting-record');

    // 6. Restore v1 -> creates immutable v3
    const restoreBtn = screen.getByRole('button', { name: /Restore as new version/i });
    fireEvent.click(restoreBtn);

    await waitFor(
      () => {
        expect(screen.getAllByText(/^Revision v3$/i).length).toBeGreaterThanOrEqual(1);
      },
      { timeout: 6000 }
    );
  }, 20000);

  it('auto-creates documented .docx for any meeting, live-updates on meeting edits, and previews Word (.docx) inside Report tab', async () => {
    renderLivingDocsMeetingsApp();

    const onboardingTitle = 'Onboarding Flow Simplification & Responsive Validation';
    expect(await screen.findByText(onboardingTitle)).toBeInTheDocument();
    fireEvent.click(screen.getByText(onboardingTitle));

    // Overview quick Documented Meeting Format strip
    expect(await screen.findByText(/Documented Meeting Format \(\.docx\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View \/ Sync Live \.docx/i })).toBeInTheDocument();

    // Open Documentation Updates -> automatically generates formatted _Minutes.docx v1 and renders via docx-preview
    fireEvent.click(screen.getByRole('button', { name: /View \/ Sync Live \.docx/i }));
    await waitFor(
      () => {
        expect(screen.getAllByText(/_Minutes\.docx/i).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText(/Live Meeting Report DOCX/i)).toBeInTheDocument();
      },
      { timeout: 5000 }
    );
    expect(renderedPreviewBlobs.length).toBeGreaterThanOrEqual(1);

    // Edit executive summary in Overview -> live-updates existing meeting DOCX to v2 automatically
    const nav = screen.getByRole('navigation', { name: 'Meeting sections' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Overview' }));
    const editBtns = screen.getAllByRole('button', { name: /^Edit$/i });
    fireEvent.click(editBtns[editBtns.length - 1]);
    const summaryArea = screen.getAllByRole('textbox').find((el) =>
      (el as HTMLTextAreaElement).value.length > 0
    ) as HTMLTextAreaElement;
    fireEvent.change(summaryArea, {
      target: { value: 'LIVE DOC SYNC CHECK: Updated executive summary for Word binary.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Summary/i }));

    fireEvent.click(within(nav).getByRole('button', { name: /Documentation Updates/i }));
    await waitFor(
      () => {
        expect(screen.getAllByText(/^Revision v2$/i).length).toBeGreaterThanOrEqual(1);
      },
      { timeout: 6000 }
    );
    const v2Blob = renderedPreviewBlobs[renderedPreviewBlobs.length - 1];
    const v2Zip = await JSZip.loadAsync(await toUint8Array(v2Blob));
    const v2Xml = await v2Zip.file('word/document.xml')!.async('string');
    expect(v2Xml).toContain('LIVE DOC SYNC CHECK: Updated executive summary for Word binary.');

    // Report tab includes Word (.docx) download button & Live Word Document (.docx) viewer toggle
    fireEvent.click(within(nav).getByRole('button', { name: 'Report' }));
    expect(screen.getByRole('button', { name: /^Word \(\.docx\)$/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Live Word Document \(\.docx\)/i }));
    await waitFor(() => {
      expect(screen.getByText(/Real OOXML \.docx compiled live from meeting outcomes/i)).toBeInTheDocument();
    });
  }, 20000);
});
