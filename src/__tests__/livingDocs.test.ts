import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  buildDemoLivingDocsMeeting,
  DEMO_HANDBOOK_DOC_ID,
  DEMO_HANDBOOK_FILENAME,
} from '../data/livingDocsDemoData';
import {
  DOCX_MIME,
  MAX_DOCX_BYTES,
  W_NS,
  parseXmlString,
  toUint8Array,
} from '../services/livingDocs/docxBinaryUtils';
import {
  extractParagraphText,
  inspectDocxPackage,
  validateDocxFileMetadata,
} from '../services/livingDocs/docxInspectionService';
import { patchDocxPackage } from '../services/livingDocs/docxPatchService';
import {
  canApproveProposal,
  extractProposalsFromMeeting,
} from '../services/livingDocs/meetingOutcomeProposalService';
import {
  authorizeDocumentationReviewer,
  documentSyncService,
} from '../services/livingDocs/documentSyncService';
import {
  generateMeetingDocxPackage,
} from '../services/livingDocs/docxGeneratorService';
import { documentRevisionService } from '../services/livingDocs/documentRevisionService';
import { livingDocumentRepository } from '../services/livingDocs/livingDocumentRepository';
import {
  createIsolatedMemoryLivingDocsStorage,
  setLivingDocsStorageForTests,
} from '../services/livingDocs/adapters/IndexedDbDocumentStorage';
import {
  FirebaseStorageDocumentAdapter,
  MicrosoftGraphDocumentAdapter,
} from '../services/livingDocs/adapters/CloudDocumentAdapters';

const renderSpy = vi.fn().mockResolvedValue(undefined);
vi.mock('docx-preview', () => ({
  renderAsync: (...args: unknown[]) => renderSpy(...args),
}));

const DEMO_DOCX_PATH = path.resolve(
  process.cwd(),
  'public/demo/living-docs/Signals_Lab_Engineering_Handbook_v1.docx'
);

function loadRealDemoDocxBlob(): Blob {
  const buf = fs.readFileSync(DEMO_DOCX_PATH);
  return new Blob([buf], { type: DOCX_MIME });
}

async function buildMinimalSyntheticDocx(options?: {
  duplicateHeading?: boolean;
  omitDocumentXml?: boolean;
  includeVba?: boolean;
  corruptXml?: boolean;
}): Promise<Blob> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  if (options?.includeVba) {
    zip.file('word/vbaProject.bin', new Uint8Array([1, 2, 3, 4]));
  }

  if (!options?.omitDocumentXml) {
    const extraHeading = options?.duplicateHeading
      ? `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>3. Authentication and session policy</w:t></w:r></w:p>`
      : '';
    const xml = options?.corruptXml
      ? `<w:document xmlns:w="${W_NS}"><w:body><w:p><unclosed>`
      : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W_NS}">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>3. Authentication and session policy</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Normal"/><w:spacing w:after="120"/></w:pPr><w:r><w:rPr><w:color w:val="222222"/></w:rPr><w:t>Baseline policy paragraph.</w:t></w:r></w:p>
    ${extraHeading}
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>7. Meeting updates</w:t></w:r></w:p>
    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr>
  </w:body>
</w:document>`;
    zip.file('word/document.xml', xml);
  }

  return await zip.generateAsync({ type: 'blob', mimeType: DOCX_MIME });
}

describe('Living Docs — DOCX Engine, Evidence Grounding & Revision Safety', () => {
  beforeEach(() => {
    setLivingDocsStorageForTests(createIsolatedMemoryLivingDocsStorage());
    renderSpy.mockClear();
  });

  afterEach(() => {
    setLivingDocsStorageForTests(undefined);
    vi.restoreAllMocks();
  });

  // ── A. DOCX Engine Validation ──
  it('inspects the real Signals_Lab_Engineering_Handbook_v1.docx cleanly (19 parts & unique anchors)', async () => {
    const blob = loadRealDemoDocxBlob();
    const res = await inspectDocxPackage(blob, DEMO_HANDBOOK_FILENAME);

    expect(res.valid).toBe(true);
    expect(res.partNames).toHaveLength(19);
    expect(res.headings.some((h) => h.label === '3. Authentication and session policy' && h.isUnique)).toBe(true);
    expect(res.headings.some((h) => h.label === '7. Meeting updates' && h.isUnique)).toBe(true);
  });

  it('rejects unsupported extensions, oversized files, OLE legacy headers, invalid ZIP, missing document.xml, corrupt XML, and VBA macros', async () => {
    expect(validateDocxFileMetadata('macro.docm', 1024)).toMatch(/Unsupported format/i);
    expect(validateDocxFileMetadata('old.doc', 1024)).toMatch(/Unsupported format/i);
    expect(validateDocxFileMetadata('huge.docx', MAX_DOCX_BYTES + 10)).toMatch(/maximum size limit/i);

    // OLE legacy bytes disguised as .docx
    const oleBlob = new Blob([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])]);
    expect((await inspectDocxPackage(oleBlob, 'fake.docx')).valid).toBe(false);

    // Corrupt non-ZIP payload
    const badZip = await inspectDocxPackage(new Blob(['not a zip']), 'bad.docx');
    expect(badZip.valid).toBe(false);

    // Missing word/document.xml
    const noDocXml = await inspectDocxPackage(
      await buildMinimalSyntheticDocx({ omitDocumentXml: true }),
      'nodoc.docx'
    );
    expect(noDocXml.valid).toBe(false);
    expect(noDocXml.error).toMatch(/word\/document\.xml/i);

    // Contains VBA macros
    const vbaDoc = await inspectDocxPackage(
      await buildMinimalSyntheticDocx({ includeVba: true }),
      'macro_inside.docx'
    );
    expect(vbaDoc.valid).toBe(false);
    expect(vbaDoc.error).toMatch(/macro/i);

    // Corrupt XML
    const corruptXml = await inspectDocxPackage(
      await buildMinimalSyntheticDocx({ corruptXml: true }),
      'corrupt.docx'
    );
    expect(corruptXml.valid).toBe(false);
  });

  it('blocks missing headings, ambiguous duplicate headings, and mismatched paragraph text hashes', async () => {
    const cleanDocx = await buildMinimalSyntheticDocx();

    // Missing heading
    await expect(
      patchDocxPackage(cleanDocx, 1, [
        {
          proposalId: 'P1',
          meetingCode: 'MTG-1',
          reviewerName: 'Alice',
          reviewerRole: 'pm',
          targetHeading: '99. Nonexistent Section',
          operation: 'append_after_heading',
          finalText: 'Should fail cleanly.',
          syncId: 'sync-missing',
        },
      ])
    ).rejects.toThrow(/was not found/i);

    // Ambiguous heading
    const dupDocx = await buildMinimalSyntheticDocx({ duplicateHeading: true });
    await expect(
      patchDocxPackage(dupDocx, 1, [
        {
          proposalId: 'P2',
          meetingCode: 'MTG-2',
          reviewerName: 'Alice',
          reviewerRole: 'pm',
          targetHeading: '3. Authentication and session policy',
          operation: 'append_after_heading',
          finalText: 'Ambiguous fail.',
          syncId: 'sync-dup',
        },
      ])
    ).rejects.toThrow(/ambiguous anchor/i);

    // Expected paragraph hash mismatch
    await expect(
      patchDocxPackage(cleanDocx, 1, [
        {
          proposalId: 'P3',
          meetingCode: 'MTG-3',
          reviewerName: 'Alice',
          reviewerRole: 'pm',
          targetHeading: '3. Authentication and session policy',
          operation: 'replace_anchored_paragraph',
          expectedParagraphHash: 'deadbeef00000000:10',
          finalText: 'Hash mismatch fail.',
          syncId: 'sync-hash',
        },
      ])
    ).rejects.toThrow(/no longer matches the baseline snapshot/i);
  });

  it('preserves paragraph/run styles, keeps w:sectPr final child, retains unrelated 19 package parts, and enforces syncId idempotency', async () => {
    const origBlob = loadRealDemoDocxBlob();
    const meeting = buildDemoLivingDocsMeeting();
    const doc = await livingDocumentRepository.ensureDemoHandbookLinked({
      projectId: 'ws-signals-flagship',
      meetingId: meeting.id,
      actorUserId: 'demo-user',
      actorRole: 'dev',
      seedBlob: origBlob,
    });

    const proposals = extractProposalsFromMeeting(meeting, doc, 'ws-signals-flagship');
    expect(proposals).toHaveLength(2);
    expect(proposals.every((p) => p.selectedForSync === false)).toBe(true);

    // Also test style preservation on minimal styled DOCX
    const minimalBlob = await buildMinimalSyntheticDocx();
    const styledPatch = await patchDocxPackage(minimalBlob, 1, [
      {
        proposalId: 'PROP-STYLE',
        meetingCode: 'MTG-SIGN-024',
        reviewerName: 'Maya',
        reviewerRole: 'pm',
        targetHeading: '3. Authentication and session policy',
        operation: 'replace_anchored_paragraph',
        expectedCurrentText: 'Baseline policy paragraph.',
        finalText: 'Updated styled policy text.',
        syncId: 'sync-style-check',
      },
    ]);
    const styledZip = await JSZip.loadAsync(styledPatch.bytes);
    const styledXml = parseXmlString(await styledZip.file('word/document.xml')!.async('string'));
    const body = styledXml.getElementsByTagNameNS(W_NS, 'body')[0];
    expect(body.lastElementChild?.localName).toBe('sectPr');

    // Check style attributes survived replacement
    const bodyParas = Array.from(body.childNodes).filter(
      (n): n is Element => n.nodeType === 1 && (n as Element).localName === 'p'
    );
    const updatedPara = bodyParas.find((p) =>
      extractParagraphText(p).includes('Updated styled policy text.')
    );
    expect(updatedPara).toBeDefined();
    expect(updatedPara!.getElementsByTagNameNS(W_NS, 'color')[0]?.getAttributeNS(W_NS, 'val') ||
      updatedPara!.getElementsByTagNameNS(W_NS, 'color')[0]?.getAttribute('w:val')).toBe('222222');

    // Test idempotency on repeated syncId
    const secondPass = await patchDocxPackage(styledPatch.blob, 2, [
      {
        proposalId: 'PROP-STYLE',
        meetingCode: 'MTG-SIGN-024',
        reviewerName: 'Maya',
        reviewerRole: 'pm',
        targetHeading: '3. Authentication and session policy',
        operation: 'replace_anchored_paragraph',
        finalText: 'Updated styled policy text.',
        syncId: 'sync-style-check',
      },
    ]);
    expect(secondPass.appliedProposalIds).toHaveLength(0);
    expect(secondPass.skippedSyncIds).toEqual(['sync-style-check']);
  });

  // ── B. Outcome & Evidence Rules ──
  it('blocks proposals lacking transcript evidence, keeps unresolved questions out of confirmed policy, and writes human-edited text', async () => {
    const meeting = buildDemoLivingDocsMeeting();
    const doc = await livingDocumentRepository.ensureDemoHandbookLinked({
      projectId: 'ws-signals-flagship',
      meetingId: meeting.id,
      actorUserId: 'demo-user',
      actorRole: 'dev',
      seedBlob: loadRealDemoDocxBlob(),
    });

    const proposals = extractProposalsFromMeeting(meeting, doc, 'ws-signals-flagship');
    const authProp = proposals[0];

    // No-evidence gate check
    const unsupported = { ...authProp, id: 'PROP-NOEV', evidence: [], evidenceState: 'no_evidence' as const };
    expect(canApproveProposal(unsupported).allowed).toBe(false);

    // Partial selection + human edit + reject unresolved items check
    const customWording =
      'Human-reviewed policy: 15m access tokens, rotating refresh tokens, family revocation on reuse, 7-day idle expiry.';
    const editedProposals = [
      {
        ...authProp,
        status: 'approved' as const,
        selectedForSync: true,
        editedText: customWording,
      },
      {
        ...proposals[1],
        status: 'rejected' as const,
        selectedForSync: false,
      },
    ];

    const syncRes = await documentSyncService.syncApprovedSelectedProposals({
      projectId: doc.projectId,
      meetingId: meeting.id,
      meetingCode: meeting.meetingCode,
      meetingTitle: meeting.title,
      meetingDate: meeting.date,
      documentId: doc.id,
      proposals: editedProposals,
      reviewerUserId: 'user-arjun',
      reviewerName: 'Arjun Mehta',
      reviewerRole: 'dev',
      isProjectMember: true,
    });

    expect(syncRes.success).toBe(true);
    expect(syncRes.appliedCount).toBe(1);
    expect(syncRes.document.currentRevision).toBe(2);
    expect(renderSpy).toHaveBeenCalled();

    // Read generated v2 ZIP parts & XML cleanly
    const v2Bytes = await toUint8Array(syncRes.updatedBlob!);
    const v2Zip = await JSZip.loadAsync(v2Bytes);
    const v2Parts = Object.keys(v2Zip.files).filter((n) => !v2Zip.files[n].dir);
    expect(v2Parts).toHaveLength(19);

    const v2XmlStr = await v2Zip.file('word/document.xml')!.async('string');
    expect(v2XmlStr).toContain(customWording);
    // Unselected/rejected proposal 2 and unresolved password-reset text were NOT inserted as policy
    expect(v2XmlStr).not.toContain('sync-mtg024-meeting-record');
  });

  // ── C. Versioning, Concurrency, Restore & Permissions ──
  it('supports immutable v1/v2 history, v1 restore to v3, stale hash conflict guard, permission checks, and honest cloud status', async () => {
    const meeting = buildDemoLivingDocsMeeting();
    const doc = await livingDocumentRepository.ensureDemoHandbookLinked({
      projectId: 'ws-signals-flagship',
      meetingId: meeting.id,
      actorUserId: 'demo-user',
      actorRole: 'dev',
      seedBlob: loadRealDemoDocxBlob(),
    });

    const proposals = extractProposalsFromMeeting(meeting, doc, 'ws-signals-flagship');
    const approvedOne = proposals.map((p, idx) =>
      idx === 0 ? { ...p, status: 'approved' as const, selectedForSync: true } : p
    );

    const firstSync = await documentSyncService.syncApprovedSelectedProposals({
      projectId: doc.projectId,
      meetingId: meeting.id,
      meetingCode: meeting.meetingCode,
      documentId: doc.id,
      proposals: approvedOne,
      reviewerUserId: 'user-maya',
      reviewerName: 'Maya Rao',
      reviewerRole: 'pm',
      isProjectMember: true,
    });
    expect(firstSync.success).toBe(true);
    expect(firstSync.document.currentRevision).toBe(2);

    // v1 Blob stays immutable and accessible
    const v1BlobAfterSync = await livingDocumentRepository.getDocumentBlob(doc.id, 1);
    expect(v1BlobAfterSync).not.toBeNull();
    const v1Xml = await (await JSZip.loadAsync(await toUint8Array(v1BlobAfterSync!)))
      .file('word/document.xml')!
      .async('string');
    expect(v1Xml).toContain('Refresh sessions may remain active for up to 30 days');

    // Stale revision write using old v1 proposal baseline is blocked cleanly
    const staleAttempt = await documentSyncService.syncApprovedSelectedProposals({
      projectId: doc.projectId,
      meetingId: meeting.id,
      meetingCode: meeting.meetingCode,
      documentId: doc.id,
      proposals: [{ ...proposals[1], status: 'approved', selectedForSync: true }],
      reviewerUserId: 'user-maya',
      reviewerName: 'Maya Rao',
      reviewerRole: 'pm',
      isProjectMember: true,
    });
    expect(staleAttempt.success).toBe(false);
    expect(staleAttempt.conflict).toBe(true);
    expect(staleAttempt.document.currentRevision).toBe(2);

    // Failed patch preserves pointer untouched at v2
    const brokenProp = {
      ...proposals[1],
      expectedDocumentRevision: 2,
      expectedDocumentSha256: firstSync.document.currentSha256,
      targetHeading: 'Missing Heading ABC',
      status: 'approved' as const,
      selectedForSync: true,
    };
    const failedSync = await documentSyncService.syncApprovedSelectedProposals({
      projectId: doc.projectId,
      meetingId: meeting.id,
      meetingCode: meeting.meetingCode,
      documentId: doc.id,
      proposals: [brokenProp],
      reviewerUserId: 'user-maya',
      reviewerName: 'Maya Rao',
      reviewerRole: 'pm',
      isProjectMember: true,
    });
    expect(failedSync.success).toBe(false);
    expect((await livingDocumentRepository.getDocument(doc.id))?.currentRevision).toBe(2);

    // Restore v1 -> creates immutable v3 (does not overwrite v2)
    const restoreRes = await documentRevisionService.restoreRevisionAsNewVersion({
      documentId: doc.id,
      targetRevision: 1,
      reviewerName: 'Maya Rao',
      reviewerRole: 'pm',
    });
    expect(restoreRes.newRevision.revision).toBe(3);
    const allRevs = await livingDocumentRepository.listRevisions(doc.id);
    expect(allRevs.map((r) => r.revision).sort()).toEqual([1, 2, 3]);
    expect(allRevs.find((r) => r.revision === 3)?.status).toBe('current');

    // Permission enforcement
    expect(
      authorizeDocumentationReviewer({
        reviewerUserId: '',
        reviewerRole: 'dev',
        isProjectMember: true,
      }).authorized
    ).toBe(false);
    expect(
      authorizeDocumentationReviewer({
        reviewerUserId: 'u1',
        reviewerRole: 'dev',
        isProjectMember: false,
      }).authorized
    ).toBe(false);

    // Honest cloud adapter status
    expect(new FirebaseStorageDocumentAdapter().getStatus().connected).toBe(false);
    expect(new MicrosoftGraphDocumentAdapter().getStatus().label).toMatch(/Not connected/i);
  });

  it('generates formatted Meeting Intelligence .docx files, live-updates to v2 when meeting data edits occur, and extracts action+summary proposals for existing docs', async () => {
    const meeting = buildDemoLivingDocsMeeting();
    const firstPkg = await generateMeetingDocxPackage(meeting);
    const inspected = await inspectDocxPackage(firstPkg.bytes, firstPkg.fileName);

    expect(inspected.valid).toBe(true);
    expect(inspected.headings.some((h) => h.label.includes('Executive Summary'))).toBe(true);
    expect(inspected.headings.some((h) => h.label.includes('Action Items'))).toBe(true);
    expect(inspected.documentText).toContain(meeting.title);
    expect(inspected.documentText).toContain('Maya Rao');

    // Sync auto-report v1
    const r1 = await livingDocumentRepository.ensureMeetingReportDocumentSynced({
      projectId: 'ws-signals-flagship',
      meeting,
      actorUserId: 'user-pm',
      actorRole: 'pm',
    });
    expect(r1.updated).toBe(true);
    expect(r1.document.currentRevision).toBe(1);

    // Repeating with unchanged meeting does not create spurious duplicate revision
    const rSame = await livingDocumentRepository.ensureMeetingReportDocumentSynced({
      projectId: 'ws-signals-flagship',
      meeting,
      actorUserId: 'user-pm',
      actorRole: 'pm',
    });
    expect(rSame.updated).toBe(false);
    expect(rSame.document.currentRevision).toBe(1);

    // Editing meeting summary / adding an action item triggers live update -> immutable v2
    const editedMeeting = {
      ...meeting,
      summary: 'LIVE UPDATED SUMMARY: Token expiry policy finalized with dual-region telemetry.',
      actionItems: [
        ...meeting.actionItems,
        {
          id: 'act-live-new',
          text: 'Publish telemetry dashboards before GA cutover',
          owner: 'Vikram Shah',
          done: false,
          category: 'assigned' as const,
        },
      ],
    };
    const r2 = await livingDocumentRepository.ensureMeetingReportDocumentSynced({
      projectId: 'ws-signals-flagship',
      meeting: editedMeeting,
      actorUserId: 'user-pm',
      actorRole: 'pm',
    });
    expect(r2.updated).toBe(true);
    expect(r2.document.currentRevision).toBe(2);

    const v2Zip = await JSZip.loadAsync(await toUint8Array(r2.blob));
    const v2Xml = await v2Zip.file('word/document.xml')!.async('string');
    expect(v2Xml).toContain('LIVE UPDATED SUMMARY');
    expect(v2Xml).toContain('Publish telemetry dashboards before GA cutover');

    // Verify existing-document extraction generates action item + summary proposals for general meetings
    const standardMeeting = { ...editedMeeting, id: 'MTG-CUSTOM-99', meetingCode: 'MTG-099' };
    const existingDocBlob = await buildMinimalSyntheticDocx();
    const { document: customDoc } = await livingDocumentRepository.importDocxFile({
      projectId: 'ws-custom',
      file: existingDocBlob,
      fileName: 'Existing_Architecture_Spec.docx',
      importedBy: 'Architect',
      importedRole: 'dev',
    });
    const extracted = extractProposalsFromMeeting(standardMeeting, customDoc, 'ws-custom');
    expect(extracted.some((p) => p.kind === 'action_item')).toBe(true);
    expect(extracted.some((p) => p.kind === 'meeting_record')).toBe(true);
  });
});
