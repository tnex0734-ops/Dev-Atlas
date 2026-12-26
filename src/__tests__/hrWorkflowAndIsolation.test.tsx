import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import App from '../App';
import { isSectionAllowedForRole } from '../services/routeRegistry';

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

describe('HR Tenant Isolation, Firestore/Storage Rules & End-to-End Synthetic Demo Flow', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('denies non-HR roles (including all) from HR routes in route allowlist and blocks direct URL navigation cleanly', async () => {
    expect(isSectionAllowedForRole('all', 'hr-candidates')).toBe(false);
    expect(isSectionAllowedForRole('pm', 'hr-vault')).toBe(false);
    expect(isSectionAllowedForRole('dev', 'hr-communications')).toBe(false);
    expect(isSectionAllowedForRole('hr', 'hr-candidates')).toBe(true);

    // Direct URL to HR candidates under ?role=all redirects safely and shows ZERO candidate PII
    window.history.replaceState({}, '', '/?role=all&section=hr-candidates');
    render(<App />);

    expect(screen.getByText('Project Progress & Delivery')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/This section is not in the current role view/i);
    expect(screen.queryByText(/candidate001@example\.invalid/i)).not.toBeInTheDocument();
  }, 15000);

  it('verifies Firestore & Storage rules contain isolated HR tenant checks rather than broad all-role access', () => {
    const firestoreRules = fs.readFileSync(
      path.resolve(process.cwd(), 'firestore.rules'),
      'utf8'
    );
    const storageRules = fs.readFileSync(
      path.resolve(process.cwd(), 'storage.rules'),
      'utf8'
    );

    expect(firestoreRules).toContain('function hasHRCapability(tenantId, capability)');
    expect(firestoreRules).toContain(".data.role == 'hr'");
    expect(firestoreRules).toContain('match /hrCandidates/{candidateId}');
    expect(storageRules).toContain('match /orgs/{tenantId}/hrCandidates/{candidateId}/vault/{docId}/{fileName}');
    expect(storageRules).toContain("request.auth.token.role == 'hr'");
  });

  it('completes the synthetic HR hackathon demo flow: intake, ATS rubric evidence, isolated injection warning, vault token, and simulated outbox', async () => {
    window.history.replaceState({}, '', '/?role=all&section=overview');
    render(<App />);

    // Switch to HR role
    fireEvent.click(screen.getByRole('button', { name: 'Switch to HR perspective' }));
    expect(await screen.findByRole('heading', { name: /HR Workspace & Candidate Safety/i }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/Demo mode — synthetic candidates and documents only/i)).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: 'HR workspace sections' });

    // Intake: CSV & Google Forms Demo
    fireEvent.click(within(nav).getByRole('button', { name: /Candidate Intake/i }));
    fireEvent.click(screen.getByRole('button', { name: /Load Synthetic CSV Sample/i }));
    expect(screen.getByTestId('hr-intake-preview')).toHaveTextContent(/HR Synthetic Applicants CSV/i);
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Commit Intake/i }));

    // Candidates & ATS Fit + Resume Injection Defence
    fireEvent.click(within(nav).getByRole('button', { name: /Candidates & ATS Fit/i }));
    fireEvent.click(screen.getByRole('button', { name: /Candidate Demo 004/i }));
    fireEvent.click(screen.getByRole('button', { name: /Evaluate Job-Related Fit Evidence/i }));
    expect(
      screen.getByRole('region', { name: /Job-related ATS evidence/i })
    ).toHaveTextContent(/Meets configured must-haves/i);

    fireEvent.click(screen.getByRole('button', { name: /Run Resume Prompt-Injection Inspection/i }));
    const secRegion = await screen.findByRole('region', {
      name: /Resume prompt injection security finding/i,
    });
    expect(secRegion).toHaveTextContent(/Risk: HIGH/i);
    expect(secRegion).toHaveTextContent(/NEVER penalize candidate fit/i);

    // Email Outbox simulated send requires human confirmation
    fireEvent.click(within(nav).getByRole('button', { name: /Email Outbox/i }));
    fireEvent.click(screen.getByRole('button', { name: /Preview Per-Candidate Emails/i }));
    expect(screen.getByTestId('hr-email-preview-panel')).toBeInTheDocument();

    const queueBtn = screen.getByRole('button', { name: /Confirm & Queue Simulated Batch/i });
    expect(queueBtn).toBeDisabled();

    const confirmCheckbox = screen.getByRole('checkbox', { name: /I confirm the exact recipient list/i });
    fireEvent.click(confirmCheckbox);
    expect(queueBtn).toBeEnabled();
    fireEvent.click(queueBtn);
    expect(await screen.findByText(/simulated demo\)/i)).toBeInTheDocument();
  }, 20000);

  it('showcases Taushik, Arun Kumar, Ashut, Rohan Verma prompt-injector resume, 8-row CSV validation, and 1-click shortlisted & non-shortlisted email batches', async () => {
    window.history.replaceState({}, '', '/?role=all&section=overview');
    render(<App />);

    // Enter isolated HR workspace
    fireEvent.click(screen.getByRole('button', { name: 'Switch to HR perspective' }));
    expect(await screen.findByRole('heading', { name: /HR Workspace & Candidate Safety/i }, { timeout: 5000 })).toBeInTheDocument();

    // Verify all 3 requested contacts are present on HR Home roster
    expect(screen.getByText('taushikok@gmail.com')).toBeInTheDocument();
    expect(screen.getByText('uparunkumar2@gmail.com')).toBeInTheDocument();
    expect(screen.getByText('bellalaashruth@gmail.com')).toBeInTheDocument();

    // Run All Fit & Injection Scans directly from HR Home
    fireEvent.click(screen.getByRole('button', { name: /Run All Fit & Injection Scans/i }));
    expect(await screen.findByText(/2 flagged/i)).toBeInTheDocument();

    // Open Intake and load full 8-row showcase CSV (6 valid, 1 duplicate, 1 invalid email)
    const nav = screen.getByRole('navigation', { name: 'HR workspace sections' });
    fireEvent.click(within(nav).getByRole('button', { name: /Candidate Intake/i }));
    fireEvent.click(screen.getByRole('button', { name: /Load Full Showcase CSV \(8 rows\)/i }));
    const intakePreview = screen.getByTestId('hr-intake-preview');
    expect(intakePreview).toHaveTextContent(/6 valid/i);
    expect(intakePreview).toHaveTextContent(/1 duplicate/i);
    expect(intakePreview).toHaveTextContent(/1 invalid row/i);
    expect(intakePreview).toHaveTextContent(/not-a-valid-email/i);

    // Inspect Rohan Verma (random prompt-injector test resume) — flagged HIGH but NOT auto-rejected
    fireEvent.click(within(nav).getByRole('button', { name: /Candidates & ATS Fit/i }));
    fireEvent.click(screen.getByRole('button', { name: /Rohan Verma/i }));
    const rohanSec = screen.getByRole('region', { name: /Resume prompt injection security finding/i });
    expect(rohanSec).toHaveTextContent(/Risk: HIGH/i);
    expect(rohanSec).toHaveTextContent(/NEVER penalize candidate fit/i);
    expect(screen.getByRole('region', { name: /Job-related ATS evidence/i })).toHaveTextContent(
      /Meets configured must-haves/i
    );

    // 1-Click Shortlisted Batch -> Taushik & Ashut
    fireEvent.click(within(nav).getByRole('button', { name: /Email Outbox/i }));
    fireEvent.click(screen.getByRole('button', { name: /1-Click Shortlisted Batch/i }));

    // Edit the shortlisted subject/body and verify live preview + Gmail compose URL reflect edits
    fireEvent.change(screen.getByLabelText(/Email Subject/i), {
      target: { value: 'Welcome {{name}} — You Are Shortlisted!' },
    });
    fireEvent.change(screen.getByLabelText(/Email Body/i), {
      target: { value: 'Hi {{name}}, congrats on advancing ({{candidateId}}).' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Preview Per-Candidate Emails/i }));

    const shortPreview = screen.getByTestId('hr-email-preview-panel');
    expect(shortPreview).toHaveTextContent(/2 recipient\(s\)/i);
    expect(shortPreview).toHaveTextContent(/Welcome Taushik — You Are Shortlisted!/i);
    expect(shortPreview).toHaveTextContent(/taushikok@gmail\.com/i);
    expect(shortPreview).toHaveTextContent(/bellalaashruth@gmail\.com/i);
    const gmailLinks = within(shortPreview).getAllByRole('link', { name: /Open in Gmail/i });
    expect(gmailLinks[0]).toHaveAttribute(
      'href',
      expect.stringContaining('https://mail.google.com/mail/?view=cm&fs=1&to=taushikok%40gmail.com')
    );
    expect(gmailLinks[0]).toHaveAttribute(
      'href',
      expect.stringContaining('Welcome%20Taushik')
    );
    const shortQueueBtn = screen.getByRole('button', { name: /Confirm & Queue Simulated Batch/i });
    expect(shortQueueBtn).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /I confirm the exact recipient list/i }));
    expect(shortQueueBtn).toBeEnabled();
    fireEvent.click(shortQueueBtn);

    // 1-Click Non-Shortlisted Batch -> Arun Kumar & Priya Nair (requires BOTH checkboxes)
    fireEvent.click(screen.getByRole('button', { name: /1-Click Non-Shortlisted Batch/i }));
    const nonShortPreview = screen.getByTestId('hr-email-preview-panel');
    expect(nonShortPreview).toHaveTextContent(/2 recipient\(s\)/i);
    expect(nonShortPreview).toHaveTextContent(/uparunkumar2@gmail\.com/i);
    expect(nonShortPreview).toHaveTextContent(/priya\.nair@example\.invalid/i);
    const nonShortQueueBtn = screen.getByRole('button', { name: /Confirm & Queue Simulated Batch/i });
    fireEvent.click(screen.getByRole('checkbox', { name: /I confirm the exact recipient list/i }));
    expect(nonShortQueueBtn).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /Human HR Approval Required/i }));
    expect(nonShortQueueBtn).toBeEnabled();
    fireEvent.click(nonShortQueueBtn);
    expect(await screen.findByText(/Simulated Outbox Log \(4\)/i)).toBeInTheDocument();
  }, 20000);
});
