import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Eye,
  Fingerprint,
  History,
  ImagePlus,
  Layers,
  Link2,
  Lock,
  MapPin,
  Monitor,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { StatusBadge } from '../common/StatusBadge';
import { Modal } from '../common/Modal';
import { MemoryTrigger } from '../memory/MemoryTrigger';
import { RoleMemoryWidget } from '../memory/RoleMemoryWidget';
import { DesignAnnotation } from '../../types';
import {
  DesignReviewAuditEvent,
  DesignReviewPin,
  FigmaAccessState,
  ReviewViewportPreset,
} from '../../types/expansionTypes';
import {
  isAllowedFigmaPostMessageOrigin,
  parseFigmaUrl,
  resolveFigmaAccessGuidance,
  toEmbedNodeId,
} from '../../services/designReview/figmaUrlService';
import {
  DEMO_FIGMA_DEFAULT_PINS,
  ProductionPreviewRegistry,
} from '../../services/designReview/productionPreviewRegistry';
import { DemoCandidateWorkspacePreview } from '../design/DemoCandidateWorkspacePreview';
import { SpotifyMixMobilePreview } from '../design/SpotifyMixMobilePreview';
import { EXPANSION_FEATURE_FLAGS } from '../../config/featureFlags';

const LIVE_FIGMA_PROJECTS_BASE_URL =
  'https://www.figma.com/design/RNsq1KmSm8tEiNfECWmwNd/projects-base?node-id=0-1';
const SEEDED_CANDIDATE_URL =
  'https://www.figma.com/design/DEMO_FILE_KEY/Devatless-Design-Review-Demo?node-id=1-1';
const LAST_FIGMA_URL_STORAGE_KEY = 'devatlas_design_review_figma_url_v1';
const AUDIT_STORAGE_KEY = 'devatlas_design_review_audit_v1';
const PINS_STORAGE_KEY = 'devatlas_design_review_pins_v1';

const AVAILABLE_KNOWN_FRAMES = [
  { nodeId: '0-1', label: '0-1 — projects-base (Live Figma Page)' },
  { nodeId: '1-1', label: '1-1 — Candidate Workspace (Desktop)' },
  { nodeId: '5-3', label: '5-3 — Candidate Document Checklist Frame' },
  { nodeId: '2-14', label: '2-14 — StreamFlow Checkout Sheet' },
];

export const ValidationStudioView: React.FC = () => {
  const {
    validationSessions,
    addAnnotation,
    resolveAnnotation,
    updateValidationSessionStatus,
    createDevTask,
    showToast,
  } = useProject();

  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    validationSessions[0]?.id || 'val-default'
  );
  const [viewMode, setViewMode] = useState<'side-by-side' | 'figma-only' | 'live-only' | 'overlay'>('side-by-side');
  const [viewport, setViewport] = useState<ReviewViewportPreset>('desktop');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(55);
  const [syncScroll, setSyncScroll] = useState<boolean>(false);

  // Figma deep-link input & node targeting state (defaults to live projects-base Figma file)
  const [figmaInputUrl, setFigmaInputUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LAST_FIGMA_URL_STORAGE_KEY);
      if (saved && parseFigmaUrl(saved).valid) return saved;
    } catch {}
    return LIVE_FIGMA_PROJECTS_BASE_URL;
  });
  const [submittedFigmaUrl, setSubmittedFigmaUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LAST_FIGMA_URL_STORAGE_KEY);
      if (saved && parseFigmaUrl(saved).valid) return saved;
    } catch {}
    return LIVE_FIGMA_PROJECTS_BASE_URL;
  });
  const [explicitSelectedFrameId, setExplicitSelectedFrameId] = useState<string>('');
  const [simulatedAccessOverride, setSimulatedAccessOverride] = useState<
    'none' | 'private-403' | 'unavailable'
  >('none');
  const [authorizedFallbackImage, setAuthorizedFallbackImage] = useState<string | null>(null);
  const [selectedRouteOverrideId, setSelectedRouteOverrideId] = useState<string>('');

  // Normalized 0..1 coordinate pins persisted locally alongside Validation Studio annotations
  const [reviewPins, setReviewPins] = useState<DesignReviewPin[]>(() => {
    try {
      const saved = localStorage.getItem(PINS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEMO_FIGMA_DEFAULT_PINS;
  });

  const [auditHistory, setAuditHistory] = useState<DesignReviewAuditEvent[]>(() => {
    try {
      const saved = localStorage.getItem(AUDIT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [
      {
        id: 'rev-audit-init-01',
        sessionId: 'REV-DEMO-001',
        action: 'link-changed',
        figmaFileKey: 'RNsq1KmSm8tEiNfECWmwNd',
        nodeId: '0-1',
        figmaVersion: 'Live Embed 2.0',
        productionMode: 'demo-fixture',
        productionRoute: '/demo/candidate-workspace',
        reviewer: 'System Seed',
        reason: 'Initialized live Figma projects-base Embed 2.0 preview',
        timestamp: '2026-12-26T08:45:00Z',
      },
    ];
  });

  useEffect(() => {
    try {
      if (parseFigmaUrl(submittedFigmaUrl).valid) {
        localStorage.setItem(LAST_FIGMA_URL_STORAGE_KEY, submittedFigmaUrl);
      }
    } catch {}
  }, [submittedFigmaUrl]);

  useEffect(() => {
    try {
      localStorage.setItem(PINS_STORAGE_KEY, JSON.stringify(reviewPins));
    } catch {}
  }, [reviewPins]);

  useEffect(() => {
    try {
      localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(auditHistory));
    } catch {}
  }, [auditHistory]);

  // Verify postMessage origin cleanly per Figma Embed security guidance
  useEffect(() => {
    const handleMessage = (ev: MessageEvent) => {
      if (!isAllowedFigmaPostMessageOrigin(ev.origin)) {
        return; // Strictly ignore non-Figma origins
      }
      if (ev.data && typeof ev.data === 'object' && 'type' in ev.data) {
        // Known Figma embed events can be audited cleanly without trusting arbitrary scripts
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Pin Creation Modal state
  const [isPinModeActive, setIsPinModeActive] = useState(false);
  const [newPinNormalized, setNewPinNormalized] = useState<{ x: number; y: number } | null>(null);
  const [pinText, setPinText] = useState('');
  const [pinType, setPinType] = useState<DesignAnnotation['type']>('spacing');
  const [pinSeverity, setPinSeverity] = useState<DesignReviewPin['severity']>('major');
  const [pinAuthorRole, setPinAuthorRole] = useState<'Designer' | 'Developer' | 'PM' | 'QA'>('Designer');

  // Request changes reason modal
  const [isChangesModalOpen, setIsChangesModalOpen] = useState(false);
  const [changesReason, setChangesReason] = useState('');

  // Interactive demo discrepancy toggles
  const [fsmState, setFsmState] = useState<
    'idle' | 'initiating' | 'biometric-challenge' | 'processing' | 'success' | 'retry-fallback'
  >('idle');
  const [isSimulatedTokenPaddingFixed, setIsSimulatedTokenPaddingFixed] = useState(false);
  const [isCandidateDiscrepancyFixed, setIsCandidateDiscrepancyFixed] = useState(false);

  const leftScrollRef = useRef<HTMLDivElement | null>(null);
  const rightScrollRef = useRef<HTMLDivElement | null>(null);
  const fallbackUploadRef = useRef<HTMLInputElement | null>(null);

  const currentSession =
    validationSessions.find((s) => s.id === selectedSessionId) ||
    validationSessions[0] || {
      id: 'val-default',
      featureId: 'feat-01',
      featureTitle: 'Candidate Workspace — Desktop Review',
      screenName: 'Design Spec vs Production Preview',
      figmaFrameUrl: SEEDED_CANDIDATE_URL,
      figmaLastUpdated: 'Today',
      version: 'DEMO-V12',
      status: 'In Review' as const,
      designer: 'Design Systems Lead',
      leadDev: 'Lead Engineer',
      mismatchCount: 2,
      annotations: [],
      history: [],
    };

  // Resolve parsed URL + explicit frame selection if URL omitted node-id
  const parsedFigma = useMemo(() => {
    const base = parseFigmaUrl(submittedFigmaUrl);
    if (base.valid && !base.nodeId && explicitSelectedFrameId) {
      return parseFigmaUrl(
        `https://www.figma.com/${base.fileType}/${base.fileKey}/${encodeURIComponent(
          base.fileName
        )}?node-id=${encodeURIComponent(toEmbedNodeId(explicitSelectedFrameId))}`
      );
    }
    return base;
  }, [submittedFigmaUrl, explicitSelectedFrameId]);

  const figmaAccessState: FigmaAccessState = useMemo(() => {
    if (!parsedFigma.valid) return 'invalid-url';
    if (simulatedAccessOverride === 'private-403') return 'private-access-required';
    if (simulatedAccessOverride === 'unavailable') return 'unavailable';
    if (parsedFigma.fileKey.toUpperCase() === 'DEMO_FILE_KEY') return 'fixture-only';
    if (!parsedFigma.nodeId) return 'missing-node-id';
    return 'public-embed';
  }, [parsedFigma, simulatedAccessOverride]);

  const showLiveEmbed =
    parsedFigma.valid &&
    Boolean(parsedFigma.embedUrl) &&
    parsedFigma.fileKey.toUpperCase() !== 'DEMO_FILE_KEY' &&
    simulatedAccessOverride === 'none' &&
    !authorizedFallbackImage;

  const accessGuidance = useMemo(
    () => resolveFigmaAccessGuidance(figmaAccessState),
    [figmaAccessState]
  );

  // Right-pane production preview resolution via ProductionPreviewRegistry
  const matchedPreviewMapping = useMemo(() => {
    if (selectedRouteOverrideId) {
      return ProductionPreviewRegistry.getById(selectedRouteOverrideId);
    }
    if (parsedFigma.valid) {
      return ProductionPreviewRegistry.resolveForFigmaTarget(
        parsedFigma.fileKey,
        parsedFigma.nodeId
      );
    }
    return null;
  }, [parsedFigma, selectedRouteOverrideId]);

  const activePinsForTarget = useMemo(() => {
    if (!parsedFigma.valid) return reviewPins;
    if (parsedFigma.fileKey.toUpperCase() === 'DEMO_FILE_KEY') {
      return reviewPins.filter((p) => p.reviewId === 'REV-DEMO-001' || p.nodeId === parsedFigma.nodeId);
    }
    return reviewPins.filter(
      (p) => !parsedFigma.nodeId || p.nodeId === parsedFigma.nodeId || p.reviewId === currentSession.id
    );
  }, [reviewPins, parsedFigma, currentSession.id]);

  const handleLoadFigmaUrl = (e?: React.FormEvent) => {
    e?.preventDefault();
    const check = parseFigmaUrl(figmaInputUrl);
    setSubmittedFigmaUrl(figmaInputUrl);
    setExplicitSelectedFrameId('');
    setSimulatedAccessOverride('none');
    setSelectedRouteOverrideId('');

    if (!check.valid) {
      showToast(check.error || 'Rejected unsafe or invalid Figma URL.', 'error');
      return;
    }

    setAuditHistory((prev) => [
      {
        id: `rev-audit-${Date.now()}`,
        sessionId: currentSession.id,
        action: 'link-changed',
        figmaFileKey: check.fileKey,
        nodeId: check.nodeId,
        figmaVersion: check.versionId,
        productionMode: 'demo-fixture',
        productionRoute:
          ProductionPreviewRegistry.resolveForFigmaTarget(check.fileKey, check.nodeId)?.route ||
          'unmapped',
        reviewer: 'Active Reviewer',
        reason: check.nodeId
          ? `Loaded Figma link targeted to node ${check.nodeId}`
          : 'Loaded Figma file URL awaiting explicit frame selection',
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);

    showToast(
      check.nodeId
        ? `Targeted Figma node ${check.nodeId}`
        : 'Loaded full Figma file preview (no node-id required)',
      'success'
    );
  };

  const handleSwitchPresetUrl = (presetUrl: string, overrideRouteId?: string) => {
    setFigmaInputUrl(presetUrl);
    setSubmittedFigmaUrl(presetUrl);
    setExplicitSelectedFrameId('');
    setSimulatedAccessOverride('none');
    setSelectedRouteOverrideId(overrideRouteId || '');
  };

  const handleUploadFallbackScreenshot = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Select a PNG, JPEG, or WebP authorised design snapshot.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAuthorizedFallbackImage(reader.result);
        setAuditHistory((prev) => [
          {
            id: `rev-audit-${Date.now()}`,
            sessionId: currentSession.id,
            action: 'screenshot-fallback',
            figmaFileKey: parsedFigma.fileKey || 'uploaded-snapshot',
            nodeId: parsedFigma.nodeId,
            productionMode: matchedPreviewMapping?.mode || 'demo-fixture',
            productionRoute: matchedPreviewMapping?.route || 'unmapped',
            reviewer: 'Active Reviewer',
            reason: `Loaded authorised image fallback: ${file.name}`,
            timestamp: new Date().toISOString(),
          },
          ...prev,
        ]);
        showToast(`Loaded fallback image: ${file.name}`, 'info');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPinModeActive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xNorm = Math.max(0.02, Math.min(0.98, Number(((e.clientX - rect.left) / rect.width).toFixed(3))));
    const yNorm = Math.max(0.02, Math.min(0.98, Number(((e.clientY - rect.top) / rect.height).toFixed(3))));
    setNewPinNormalized({ x: xNorm, y: yNorm });
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPinNormalized || !pinText.trim()) return;

    const newPin: DesignReviewPin = {
      id: `PIN-${Date.now().toString().slice(-4)}`,
      reviewId: parsedFigma.fileKey.toUpperCase() === 'DEMO_FILE_KEY' ? 'REV-DEMO-001' : currentSession.id,
      nodeId: parsedFigma.nodeId || '1-1',
      x: newPinNormalized.x,
      y: newPinNormalized.y,
      viewport,
      severity: pinSeverity,
      status: 'open',
      comment: pinText.trim(),
      author: `${pinAuthorRole} Reviewer`,
      timestamp: new Date().toISOString(),
      commentOrigin: 'devatless-only',
    };

    setReviewPins((prev) => [...prev, newPin]);

    addAnnotation(currentSession.id, {
      xPercent: Math.round(newPinNormalized.x * 100),
      yPercent: Math.round(newPinNormalized.y * 100),
      author: `${pinAuthorRole} Reviewer`,
      authorRole: pinAuthorRole,
      text: pinText.trim(),
      type: pinType,
    });

    setAuditHistory((prev) => [
      {
        id: `rev-audit-${Date.now()}`,
        sessionId: currentSession.id,
        action: 'pin-added',
        figmaFileKey: parsedFigma.fileKey || currentSession.id,
        nodeId: parsedFigma.nodeId,
        figmaVersion: currentSession.version,
        productionMode: matchedPreviewMapping?.mode || 'demo-fixture',
        productionRoute: matchedPreviewMapping?.route || 'unmapped',
        reviewer: `${pinAuthorRole} Reviewer`,
        reason: pinText.trim(),
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);

    setNewPinNormalized(null);
    setPinText('');
    setIsPinModeActive(false);
    showToast('Pinned discrepancy & recorded in review history (Devatless local review)', 'success');
  };

  const handleResolvePin = (pinId: string) => {
    setReviewPins((prev) => prev.map((p) => (p.id === pinId ? { ...p, status: 'resolved' } : p)));
    resolveAnnotation(currentSession.id, pinId);
    setAuditHistory((prev) => [
      {
        id: `rev-audit-${Date.now()}`,
        sessionId: currentSession.id,
        action: 'pin-resolved',
        figmaFileKey: parsedFigma.fileKey || currentSession.id,
        nodeId: parsedFigma.nodeId,
        productionMode: matchedPreviewMapping?.mode || 'demo-fixture',
        productionRoute: matchedPreviewMapping?.route || 'unmapped',
        reviewer: 'Active Reviewer',
        reason: `Resolved pin ${pinId}`,
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleLinkPinToTask = (pin: DesignReviewPin) => {
    if (pin.linkedTaskId) {
      showToast(`Already linked to task ${pin.linkedTaskId}`, 'info');
      return;
    }
    const createdCode = `DEV-PIN-${pin.id.replace(/[^0-9]/g, '') || '01'}`;
    createDevTask({
      title: `Fix UI discrepancy (${pin.id}): ${pin.comment.slice(0, 64)}`,
      requirementId: 'req-01',
      requirementTitle: matchedPreviewMapping?.title || currentSession.featureTitle,
      status: 'todo',
      priority: pin.severity === 'blocker' ? 'P0' : pin.severity === 'major' ? 'P1' : 'P2',
      assignee: {
        name: 'Alex Rivera',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop',
        role: 'Lead Engineer',
      },
      figmaFrameRef: parsedFigma.nodeId ? `node-${parsedFigma.nodeId}` : 'design-review',
      contextSummary: `Linked from Design Review Studio pin ${pin.id} at normalized (${pin.x}, ${pin.y}) in ${pin.viewport} viewport.`,
      techStackTags: ['Design Review', 'UI Parity'],
      whyItExists: pin.comment,
    });
    setReviewPins((prev) =>
      prev.map((p) => (p.id === pin.id ? { ...p, linkedTaskId: createdCode } : p))
    );
    showToast('Created Engineering Task linked to discrepancy pin', 'success');
  };

  const handleApproveReview = () => {
    updateValidationSessionStatus(currentSession.id, 'Approved');
    setAuditHistory((prev) => [
      {
        id: `rev-audit-${Date.now()}`,
        sessionId: currentSession.id,
        action: 'approved',
        figmaFileKey: parsedFigma.fileKey || 'DEMO_FILE_KEY',
        nodeId: parsedFigma.nodeId,
        figmaVersion: parsedFigma.versionId || currentSession.version,
        productionMode: matchedPreviewMapping?.mode || 'demo-fixture',
        productionRoute: matchedPreviewMapping?.route || 'unmapped',
        reviewer: 'Elena Rostova (Design Reviewer)',
        reason: 'Approved implementation against targeted Figma frame.',
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);
    showToast('Design review approved & recorded in audit history', 'success');
  };

  const handleConfirmRequestChanges = (e: React.FormEvent) => {
    e.preventDefault();
    if (!changesReason.trim()) return;
    updateValidationSessionStatus(currentSession.id, 'Changes Requested');
    setAuditHistory((prev) => [
      {
        id: `rev-audit-${Date.now()}`,
        sessionId: currentSession.id,
        action: 'changes-requested',
        figmaFileKey: parsedFigma.fileKey || 'DEMO_FILE_KEY',
        nodeId: parsedFigma.nodeId,
        figmaVersion: parsedFigma.versionId || currentSession.version,
        productionMode: matchedPreviewMapping?.mode || 'demo-fixture',
        productionRoute: matchedPreviewMapping?.route || 'unmapped',
        reviewer: 'Elena Rostova (Design Reviewer)',
        reason: changesReason.trim(),
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);
    setChangesReason('');
    setIsChangesModalOpen(false);
    showToast('Changes requested with audit reason', 'amber');
  };

  // Interactive Checkout FSM simulator controls
  const handleStartPayment = () => {
    setFsmState('initiating');
    setTimeout(() => setFsmState('biometric-challenge'), 300);
  };
  const handleBiometricSuccess = () => {
    setFsmState('processing');
    setTimeout(() => setFsmState('success'), 500);
  };
  const handleBiometricFail = () => setFsmState('retry-fallback');
  const handleResetFSM = () => setFsmState('idle');

  const handleScrollSync = (source: 'left' | 'right') => {
    if (!syncScroll || !leftScrollRef.current || !rightScrollRef.current) return;
    const fromEl = source === 'left' ? leftScrollRef.current : rightScrollRef.current;
    const toEl = source === 'left' ? rightScrollRef.current : leftScrollRef.current;
    toEl.scrollTop = fromEl.scrollTop;
  };

  const viewportMaxWidthClass =
    viewport === 'mobile'
      ? 'max-w-[390px] mx-auto'
      : viewport === 'tablet'
      ? 'max-w-[768px] mx-auto'
      : 'w-full';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Session Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[#EBE5DC] pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-2.5 w-2.5 rounded-full bg-[#FF6039]" />
            <h1 className="type-page-title text-[#18181b]">Design Review Studio</h1>
            <span className="rounded bg-[#FAF7F2] px-2 py-0.5 text-xs font-mono text-[#18181b] border border-[#E4DDD2] font-semibold">
              {EXPANSION_FEATURE_FLAGS.designReview.figmaOAuthConfigured
                ? 'Figma OAuth Connected'
                : 'Official Embed 2.0 • OAuth Off'}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#52525b]">
            Compare exact targeted Figma frames (`node-id`) side-by-side with production previews, pin normalized discrepancies, and record auditable approvals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Validation session preset"
            value={selectedSessionId}
            onChange={(e) => setSelectedSessionId(e.target.value)}
            className="rounded-lg border border-[#E4DDD2] bg-white px-3 py-1.5 text-xs font-mono text-[#18181b]"
          >
            {validationSessions.map((session) => (
              <option key={session.id} value={session.id}>
                {session.featureTitle} ({session.version})
              </option>
            ))}
          </select>
          <MemoryTrigger
            entityType="validation"
            entityId={currentSession.id}
            variant="button"
            label="Why this changed"
          />
          <button
            type="button"
            onClick={() => setIsPinModeActive((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border cursor-pointer transition-colors ${
              isPinModeActive
                ? 'bg-[#18181b] text-white border-[#18181b]'
                : 'bg-white text-[#18181b] border-[#E4DDD2] hover:border-[#FF6039]'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPinModeActive ? 'Click Pane to Drop Pin' : 'Drop Pin'}</span>
          </button>
        </div>
      </div>

      {/* Figma URL Parser & Deep-Link Node-ID Bar */}
      <section
        aria-label="Figma Frame URL Targeting"
        className="rounded-xl border border-[#EBE5DC] bg-white p-4 space-y-3"
      >
        <form onSubmit={handleLoadFigmaUrl} className="flex flex-col md:flex-row gap-2.5">
          <div className="flex-1">
            <label htmlFor="figma-url-input" className="sr-only">
              Paste Figma design URL with node-id
            </label>
            <div className="relative flex items-center">
              <Link2 className="h-4 w-4 text-[#52525b] absolute left-3 pointer-events-none" aria-hidden="true" />
              <input
                id="figma-url-input"
                type="text"
                value={figmaInputUrl}
                onChange={(e) => setFigmaInputUrl(e.target.value)}
                placeholder="https://www.figma.com/design/<fileKey>/<name> (node-id optional)"
                className="w-full rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] pl-9 pr-3 py-2 text-xs font-mono text-[#18181b] focus:bg-white focus:border-[#FF6039] focus:outline-none"
              />
            </div>
          </div>
          <button type="submit" className="btn-primary-orange text-xs py-2 px-4 shrink-0">
            Load Figma Frame
          </button>
        </form>

        {/* Quick presets + status badges */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#52525b] font-medium">Quick targets:</span>
            <button
              type="button"
              onClick={() => handleSwitchPresetUrl(LIVE_FIGMA_PROJECTS_BASE_URL)}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                parsedFigma.valid && parsedFigma.fileKey === 'RNsq1KmSm8tEiNfECWmwNd'
                  ? 'border-[#FF6039] bg-orange-50 text-[#18181b]'
                  : 'border-[#E4DDD2] bg-[#FAF7F2] text-[#18181b] hover:border-[#FF6039]'
              }`}
            >
              Live: projects-base (0-1)
            </button>
            <button
              type="button"
              onClick={() => handleSwitchPresetUrl(SEEDED_CANDIDATE_URL)}
              className="rounded-md border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-medium text-[#18181b] hover:border-[#FF6039] cursor-pointer"
            >
              Demo Candidate Fixture (1-1)
            </button>
            <button
              type="button"
              onClick={() =>
                handleSwitchPresetUrl(
                  'https://www.figma.com/design/DEMO_FILE_KEY/Devatless-Design-Review-Demo?node-id=5-3'
                )
              }
              className="rounded-md border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-medium text-[#18181b] hover:border-[#FF6039] cursor-pointer"
            >
              Demo Node 5-3
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#52525b]">
            {parsedFigma.valid && (
              <>
                <span>File: {parsedFigma.fileKey}</span>
                <span>•</span>
                <span>
                  Node: <strong className="text-[#18181b]">{parsedFigma.nodeId || 'Unselected'}</strong>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Invalid URL or Missing node-id Handling */}
        {!parsedFigma.valid && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-700 mt-0.5" aria-hidden="true" />
            <div>
              <strong className="font-semibold">URL Rejected: </strong>
              <span>{parsedFigma.error}</span>
            </div>
          </div>
        )}

        {parsedFigma.valid && !parsedFigma.nodeId && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950"
          >
            <div>
              <p className="font-semibold">{accessGuidance.title}</p>
              <p className="text-[11px] mt-0.5">{accessGuidance.guidance}</p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="explicit-frame-selector" className="font-semibold">
                Select frame:
              </label>
              <select
                id="explicit-frame-selector"
                value={explicitSelectedFrameId}
                onChange={(e) => setExplicitSelectedFrameId(e.target.value)}
                className="rounded-md border border-amber-400 bg-white px-2.5 py-1 text-xs text-[#18181b]"
              >
                <option value="">Choose a frame...</option>
                {AVAILABLE_KNOWN_FRAMES.map((f) => (
                  <option key={f.nodeId} value={f.nodeId}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </section>

      {/* Toolbar: View Mode, Viewport Presets, Diff Controls, Approve / Request Changes */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBE5DC] bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            label={currentSession.status}
            variant={
              currentSession.status === 'Approved'
                ? 'green'
                : currentSession.status === 'Changes Requested'
                ? 'amber'
                : 'neutral'
            }
            dot
          />

          {/* Mode tabs */}
          <div className="flex items-center rounded-lg bg-[#FAF7F2] p-1 border border-[#E4DDD2] text-xs">
            {(
              [
                ['side-by-side', 'Side-by-Side'],
                ['overlay', 'Overlay'],
                ['figma-only', 'Figma'],
                ['live-only', 'Production'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  viewMode === mode
                    ? 'bg-[#18181b] text-white'
                    : 'text-[#52525b] hover:text-[#18181b]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Viewport switcher */}
          <div className="flex items-center rounded-lg bg-[#FAF7F2] p-1 border border-[#E4DDD2] text-xs">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              aria-label="Desktop viewport"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 cursor-pointer ${
                viewport === 'desktop' ? 'bg-white text-[#18181b] font-semibold shadow-sm' : 'text-[#52525b]'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setViewport('tablet')}
              aria-label="Tablet viewport"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 cursor-pointer ${
                viewport === 'tablet' ? 'bg-white text-[#18181b] font-semibold shadow-sm' : 'text-[#52525b]'
              }`}
            >
              <Tablet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tablet</span>
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              aria-label="Mobile viewport"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 cursor-pointer ${
                viewport === 'mobile' ? 'bg-white text-[#18181b] font-semibold shadow-sm' : 'text-[#52525b]'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mobile</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-[#3f3f46] cursor-pointer ml-1">
            <input
              type="checkbox"
              checked={syncScroll}
              onChange={(e) => setSyncScroll(e.target.checked)}
              className="accent-[#FF6039]"
            />
            <span>Sync Scroll</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsChangesModalOpen(true)}
            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
          >
            Request Changes
          </button>
          <button
            type="button"
            onClick={handleApproveReview}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#047857] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#065f46] cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Approve</span>
          </button>
        </div>
      </div>

      {/* Overlay opacity control */}
      {viewMode === 'overlay' && (
        <div className="rounded-xl border border-[#EBE5DC] bg-white px-4 py-2.5 flex items-center gap-4 text-xs">
          <label htmlFor="overlay-opacity-slider" className="font-semibold text-[#18181b]">
            Production Overlay Opacity ({overlayOpacity}%):
          </label>
          <input
            id="overlay-opacity-slider"
            type="range"
            min={0}
            max={100}
            value={overlayOpacity}
            onChange={(e) => setOverlayOpacity(Number(e.target.value))}
            className="w-48 accent-[#FF6039]"
          />
        </div>
      )}

      {/* Dual Comparison Panes */}
      <div
        className={`grid gap-6 ${
          viewMode === 'side-by-side' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {/* LEFT PANE: Figma design */}
        {(viewMode === 'side-by-side' || viewMode === 'figma-only' || viewMode === 'overlay') && (
          <section
            aria-label="Figma design pane"
            className="rounded-xl border border-[#EBE5DC] bg-white p-5 flex flex-col space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3EFE8] pb-2.5">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#0070f3]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#18181b]">Figma design</h2>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#E4DDD2] text-[#3f3f46]">
                  {parsedFigma.nodeId ? `node-id=${parsedFigma.nodeId}` : 'Full file preview'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {parsedFigma.valid && (
                  <a
                    href={parsedFigma.rawUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#C2410C] hover:underline font-medium"
                  >
                    <span>Open in Figma</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
                {showLiveEmbed && (
                  <button
                    type="button"
                    onClick={() => setSimulatedAccessOverride('private-403')}
                    className="rounded border border-[#E4DDD2] px-2 py-0.5 text-[#52525b] hover:text-[#18181b] cursor-pointer"
                  >
                    Test Private State
                  </button>
                )}
                {(simulatedAccessOverride === 'private-403' ||
                  simulatedAccessOverride === 'unavailable') && (
                  <button
                    type="button"
                    onClick={() => setSimulatedAccessOverride('none')}
                    className="rounded border border-[#E4DDD2] px-2 py-0.5 text-[#18181b] font-semibold cursor-pointer"
                  >
                    Retry Embed
                  </button>
                )}
                <input
                  ref={fallbackUploadRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadFallbackScreenshot}
                  className="hidden"
                  aria-label="Upload authorised Figma snapshot"
                />
                <button
                  type="button"
                  onClick={() => fallbackUploadRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded border border-[#E4DDD2] px-2 py-0.5 text-[#3f3f46] hover:border-[#FF6039] cursor-pointer"
                >
                  <ImagePlus className="h-3 w-3" aria-hidden="true" />
                  <span>Import Snapshot</span>
                </button>
              </div>
            </div>

            <div
              ref={leftScrollRef}
              onScroll={() => handleScrollSync('left')}
              onClick={handleCanvasClick}
              className={`relative rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] p-4 min-h-[380px] overflow-auto ${
                isPinModeActive ? 'cursor-crosshair border-[#FF6039]' : ''
              }`}
            >
              <div className={`${viewportMaxWidthClass} relative`}>
                {/* Official Embed 2.0 Iframe for any valid public Figma link (node-id optional) */}
                {showLiveEmbed && parsedFigma.embedUrl && (
                  <div className="space-y-2">
                    <iframe
                      key={parsedFigma.embedUrl}
                      data-testid="figma-embed-iframe"
                      title={
                        parsedFigma.nodeId
                          ? `Figma Design Frame ${parsedFigma.nodeId}`
                          : `Figma Design File ${parsedFigma.fileName}`
                      }
                      src={parsedFigma.embedUrl}
                      className={`w-full h-[520px] rounded-lg border border-[#E4DDD2] bg-white ${
                        isPinModeActive ? 'pointer-events-none' : ''
                      }`}
                      allowFullScreen
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52525b] px-1">
                      <span className="font-mono">
                        Official Embed 2.0 • {parsedFigma.fileName}
                        {parsedFigma.nodeId ? ` (node ${parsedFigma.nodeId})` : ' (full file)'}
                      </span>
                      <span>
                        If Figma prompts for access, share the file as &ldquo;Anyone with the link can view&rdquo; or use Import Snapshot.
                      </span>
                    </div>
                  </div>
                )}

                {/* Authorised uploaded snapshot fallback */}
                {authorizedFallbackImage && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#3f3f46]">
                      <span>Authorised Figma Image Fallback</span>
                      <button
                        type="button"
                        onClick={() => setAuthorizedFallbackImage(null)}
                        className="text-[#C2410C] hover:underline cursor-pointer"
                      >
                        Clear Image
                      </button>
                    </div>
                    <img
                      src={authorizedFallbackImage}
                      alt="Authorised Figma design snapshot"
                      className="w-full rounded-lg border border-[#E4DDD2] object-contain"
                    />
                  </div>
                )}

                {/* Private/Unavailable explicit access guidance */}
                {(figmaAccessState === 'private-access-required' || figmaAccessState === 'unavailable') &&
                  !authorizedFallbackImage && (
                    <div
                      data-testid="figma-private-state"
                      className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-xs text-amber-950 space-y-3"
                    >
                      <div className="flex items-center gap-2 font-semibold">
                        <Lock className="h-4 w-4 text-amber-800" aria-hidden="true" />
                        <span>{accessGuidance.title}</span>
                      </div>
                      <p className="text-pretty">{accessGuidance.guidance}</p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setSimulatedAccessOverride('none')}
                          className="rounded-md bg-white border border-amber-400 px-3 py-1 font-semibold cursor-pointer"
                        >
                          Retry Embed
                        </button>
                        <button
                          type="button"
                          onClick={() => fallbackUploadRef.current?.click()}
                          className="rounded-md bg-[#18181b] text-white px-3 py-1 font-semibold cursor-pointer"
                        >
                          Upload Authorised Screenshot
                        </button>
                      </div>
                    </div>
                  )}

                {/* Seeded Offline Hackathon Figma Frame Fixture (`DEMO_FILE_KEY`) */}
                {figmaAccessState === 'fixture-only' && !authorizedFallbackImage && (
                  <div
                    data-testid="figma-seeded-frame-fixture"
                    className="rounded-xl border border-[#E4DDD2] bg-white p-5 space-y-4 shadow-sm"
                  >
                    <div className="flex items-center justify-between border-b border-[#F3EFE8] pb-2.5 text-xs">
                      <span className="font-mono font-semibold text-[#0070f3]">
                        SEEDED FIGMA SPEC FIXTURE • {parsedFigma.nodeId} ({viewport})
                      </span>
                      <span className="font-mono text-[11px] text-[#52525b]">Version DEMO-V12</span>
                    </div>

                    <div className="rounded-lg border border-dashed border-[#D6CFC3] bg-[#FAF7F2] p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#18181b]">
                          {parsedFigma.nodeId === '5-3'
                            ? 'Candidate Document Checklist (Figma Frame 5-3)'
                            : 'Candidate Workspace Frame (Figma Node 1-1)'}
                        </span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-sky-50 text-sky-900 border border-sky-200">
                          Spec Target
                        </span>
                      </div>
                      <p className="text-xs text-[#3f3f46]">
                        Spec requires helper guidance directly below missing checklist item and primary action anchored flush to card footer (12px padding).
                      </p>
                      <div className="rounded bg-white border border-[#EBE5DC] p-3 text-xs text-[#3f3f46] space-y-1">
                        <div className="font-semibold text-[#18181b]">Figma Upload Helper Spec</div>
                        <div className="text-[11px] text-[#52525b]">
                          Accepted formats: PDF or DOCX up to 10 MB via expiring upload link.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Normalized coordinate pins rendered on Figma pane */}
                {activePinsForTarget.map((pin, idx) => (
                  <div
                    key={`left-pin-${pin.id}`}
                    style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
                    title={`${pin.id}: ${pin.comment}`}
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-bold text-white shadow ${
                        pin.status === 'resolved' ? 'bg-emerald-700' : 'bg-[#C2410C]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </div>
                ))}

                {/* Overlay mode renders right pane translucent over left pane */}
                {viewMode === 'overlay' && matchedPreviewMapping?.fixtureComponentKey === 'spotify-mix-mobile' && (
                  <div
                    className="mt-4 rounded-xl border border-[#FF6039]"
                    style={{ opacity: overlayOpacity / 100 }}
                  >
                    <SpotifyMixMobilePreview viewport={viewport} />
                  </div>
                )}
                {viewMode === 'overlay' && matchedPreviewMapping?.fixtureComponentKey === 'candidate-workspace' && (
                  <div
                    className="mt-4 rounded-xl border border-[#FF6039]"
                    style={{ opacity: overlayOpacity / 100 }}
                  >
                    <DemoCandidateWorkspacePreview
                      viewport={viewport}
                      isInteractiveDiscrepancyFixed={isCandidateDiscrepancyFixed}
                      onToggleDiscrepancyFix={() =>
                        setIsCandidateDiscrepancyFixed((v) => !v)
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* RIGHT PANE: Distinct Production Implementation Preview */}
        {(viewMode === 'side-by-side' || viewMode === 'live-only') && (
          <section
            aria-label="Production implementation pane"
            className="rounded-xl border border-[#EBE5DC] bg-white p-5 flex flex-col space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3EFE8] pb-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[#18181b]">
                  Production implementation
                </h2>
                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300">
                  {matchedPreviewMapping ? matchedPreviewMapping.label : 'UNMAPPED ROUTE'}
                </span>
              </div>

              <select
                aria-label="Select production implementation mapping"
                value={selectedRouteOverrideId || matchedPreviewMapping?.id || ''}
                onChange={(e) => setSelectedRouteOverrideId(e.target.value)}
                className="rounded-md border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-1 text-xs text-[#18181b]"
              >
                <option value="">Auto-resolve from Figma node</option>
                {ProductionPreviewRegistry.listMappings().map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.route} — {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div
              ref={rightScrollRef}
              onScroll={() => handleScrollSync('right')}
              onClick={handleCanvasClick}
              data-testid="production-implementation-canvas"
              className={`relative rounded-xl border border-[#EBE5DC] bg-[#FAF7F2] p-4 min-h-[380px] overflow-auto ${
                isPinModeActive ? 'cursor-crosshair border-[#FF6039]' : ''
              }`}
            >
              <div className={`${viewportMaxWidthClass} relative`}>
                {matchedPreviewMapping?.fixtureComponentKey === 'spotify-mix-mobile' ? (
                  <SpotifyMixMobilePreview viewport={viewport} />
                ) : matchedPreviewMapping?.fixtureComponentKey === 'candidate-workspace' ? (
                  <DemoCandidateWorkspacePreview
                    viewport={viewport}
                    isInteractiveDiscrepancyFixed={isCandidateDiscrepancyFixed}
                    onToggleDiscrepancyFix={() => setIsCandidateDiscrepancyFixed((v) => !v)}
                  />
                ) : matchedPreviewMapping?.fixtureComponentKey === 'streamflow-checkout' ||
                  currentSession.id === 'val-checkout-01' ? (
                  <div className="rounded-xl border border-[#E4DDD2] bg-white p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-[#F3EFE8] pb-2">
                      <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300">
                        DEMO PRODUCTION PREVIEW
                      </span>
                      <span className="font-mono text-xs text-[#52525b]">
                        /demo/validation-checkout ({viewport})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">StreamFlow VIP Pass</span>
                      <span className="font-mono text-xs">₹799/mo</span>
                    </div>
                    {fsmState === 'idle' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartPayment();
                        }}
                        className={`w-full rounded-full bg-[#FF6039] font-mono text-xs font-bold text-[#161616] cursor-pointer ${
                          isSimulatedTokenPaddingFixed ? 'py-3.5 min-h-[48px]' : 'py-2.5 min-h-[38px]'
                        }`}
                      >
                        Pay ₹799 with UPI / Google Pay
                      </button>
                    )}
                    {fsmState === 'initiating' && <p className="text-xs font-mono">Creating intent...</p>}
                    {fsmState === 'biometric-challenge' && (
                      <div className="rounded-lg bg-amber-50 border border-amber-300 p-3 space-y-2 text-xs">
                        <div className="flex items-center gap-1.5 font-semibold text-amber-950">
                          <Fingerprint className="h-4 w-4" aria-hidden="true" />
                          <span>Biometric Verification</span>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBiometricSuccess();
                            }}
                            className="rounded bg-emerald-700 text-white px-3 py-1 font-semibold"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBiometricFail();
                            }}
                            className="rounded bg-rose-100 text-rose-900 px-3 py-1 font-semibold"
                          >
                            Abort
                          </button>
                        </div>
                      </div>
                    )}
                    {fsmState === 'processing' && <p className="text-xs font-mono">Settling...</p>}
                    {fsmState === 'success' && (
                      <div className="flex items-center justify-between text-xs text-emerald-800 font-semibold">
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Activated!
                        </span>
                        <button type="button" onClick={handleResetFSM} className="underline">
                          Reset
                        </button>
                      </div>
                    )}
                    {fsmState === 'retry-fallback' && (
                      <div className="text-xs text-rose-800 flex justify-between">
                        <span>Aborted safely</span>
                        <button type="button" onClick={handleStartPayment} className="underline font-semibold">
                          Retry
                        </button>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-[#F3EFE8]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsSimulatedTokenPaddingFixed((v) => !v);
                        }}
                        className="rounded border border-[#E4DDD2] px-2.5 py-1 text-[11px] font-mono cursor-pointer"
                      >
                        {isSimulatedTokenPaddingFixed ? '✓ 48px Height Fixed' : 'Simulate 48px Fix'}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleResetFSM();
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-[#52525b]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Reset
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <DemoCandidateWorkspacePreview
                      viewport={viewport}
                      isInteractiveDiscrepancyFixed={isCandidateDiscrepancyFixed}
                      onToggleDiscrepancyFix={() => setIsCandidateDiscrepancyFixed((v) => !v)}
                    />
                    <div className="text-[11px] text-[#52525b] px-1">
                      Showing sample faux UI preview for unmapped link — select another route above to switch.
                    </div>
                  </div>
                )}

                {/* Normalized coordinate pins rendered identically via relative 0..1% */}
                {activePinsForTarget.map((pin, idx) => (
                  <div
                    key={`right-pin-${pin.id}`}
                    style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-20"
                  >
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-bold text-white shadow ${
                        pin.status === 'resolved' ? 'bg-emerald-700' : 'bg-[#C2410C]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Discrepancy Pins & Comments Rail + Audit History */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section
          aria-label="Design discrepancy pins and comments"
          className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3EFE8] pb-2.5">
            <h3 className="type-card-title text-[#18181b]">
              Anchored Pins &amp; Comments ({activePinsForTarget.length})
            </h3>
            <span className="text-[11px] text-[#52525b]">
              Saved as Devatless review comments (Figma OAuth write disabled)
            </span>
          </div>

          <ul className="space-y-2.5">
            {activePinsForTarget.map((pin, idx) => (
              <li
                key={pin.id}
                className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] p-3 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#18181b]">
                      #{idx + 1} {pin.id}
                    </span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white border border-[#E4DDD2] text-[#3f3f46]">
                      ({pin.x}, {pin.y}) • {pin.viewport}
                    </span>
                    <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                      {pin.severity}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-white text-[#52525b] border border-[#E4DDD2]">
                      Devatless review comment
                    </span>
                  </div>
                  <span
                    className={`font-semibold ${
                      pin.status === 'resolved' ? 'text-emerald-800' : 'text-[#C2410C]'
                    }`}
                  >
                    {pin.status === 'resolved' ? 'Resolved' : 'Open'}
                  </span>
                </div>
                <p className="text-[#18181b] text-pretty">{pin.comment}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#52525b]">
                  <span>
                    Author: <strong className="text-[#18181b]">{pin.author}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleLinkPinToTask(pin)}
                      className="font-semibold text-[#C2410C] hover:underline cursor-pointer"
                    >
                      {pin.linkedTaskId ? `Task ${pin.linkedTaskId}` : 'Link / Create Task'}
                    </button>
                    {pin.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => handleResolvePin(pin.id)}
                        className="font-semibold text-emerald-800 hover:underline cursor-pointer"
                      >
                        Resolve Comment
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-label="Design review audit history"
          className="rounded-xl border border-[#EBE5DC] bg-white p-5 space-y-3"
        >
          <div className="flex items-center gap-2 border-b border-[#F3EFE8] pb-2.5">
            <History className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            <h3 className="type-card-title text-[#18181b]">
              Immutable Review History ({auditHistory.length})
            </h3>
          </div>
          <ul className="space-y-2 max-h-[320px] overflow-auto">
            {auditHistory.map((ev) => (
              <li
                key={ev.id}
                className="rounded-lg border border-[#EBE5DC] bg-[#FAF7F2] px-3 py-2 text-xs space-y-0.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[#18181b]">{ev.action}</span>
                  <span className="font-mono tabular-nums text-[11px] text-[#52525b]">
                    {ev.figmaFileKey} • node {ev.nodeId || 'unselected'}
                  </span>
                </div>
                <p className="text-[#3f3f46]">{ev.reason}</p>
                <p className="text-[11px] text-[#52525b]">
                  {ev.reviewer} • {ev.productionMode} ({ev.productionRoute})
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Role Memory Context Widget preserved */}
      <RoleMemoryWidget role="designer" />

      {/* Drop Normalized Pin Modal */}
      {newPinNormalized && (
        <Modal
          isOpen={true}
          onClose={() => setNewPinNormalized(null)}
          title="Add Anchored Design Review Pin"
          subtitle={`Normalized (${newPinNormalized.x}, ${newPinNormalized.y}) • Viewport: ${viewport}`}
        >
          <form onSubmit={handleSavePin} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[#3f3f46] mb-1">Category</label>
                <select
                  value={pinType}
                  onChange={(e) => setPinType(e.target.value as DesignAnnotation['type'])}
                  className="w-full rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-2 text-[#18181b]"
                >
                  <option value="spacing">Spacing / Alignment</option>
                  <option value="typography">Typography</option>
                  <option value="color">Color Contrast</option>
                  <option value="state">Component State</option>
                  <option value="responsive">Responsive</option>
                  <option value="general">General</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#3f3f46] mb-1">Severity</label>
                <select
                  value={pinSeverity}
                  onChange={(e) => setPinSeverity(e.target.value as DesignReviewPin['severity'])}
                  className="w-full rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-2 text-[#18181b]"
                >
                  <option value="minor">Minor</option>
                  <option value="major">Major</option>
                  <option value="blocker">Blocker</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#3f3f46] mb-1">Author</label>
                <select
                  value={pinAuthorRole}
                  onChange={(e) =>
                    setPinAuthorRole(e.target.value as 'Designer' | 'Developer' | 'PM' | 'QA')
                  }
                  className="w-full rounded-lg border border-[#E4DDD2] bg-[#FAF7F2] px-2.5 py-2 text-[#18181b]"
                >
                  <option value="Designer">Designer</option>
                  <option value="Developer">Developer</option>
                  <option value="PM">PM</option>
                  <option value="QA">QA</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="pin-comment-input" className="block font-semibold text-[#3f3f46] mb-1">
                Review Comment (stored as Devatless review comment)
              </label>
              <textarea
                id="pin-comment-input"
                rows={3}
                required
                value={pinText}
                onChange={(e) => setPinText(e.target.value)}
                placeholder="Describe discrepancy against Figma node specification..."
                className="w-full rounded-lg border border-[#E4DDD2] bg-white px-3 py-2 text-xs text-[#18181b]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#EBE5DC]">
              <button
                type="button"
                onClick={() => setNewPinNormalized(null)}
                className="btn-secondary-dark text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary-orange text-xs">
                Save Pin
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Request Changes Modal (Requires reason) */}
      <Modal
        isOpen={isChangesModalOpen}
        onClose={() => setIsChangesModalOpen(false)}
        title="Request Changes"
        subtitle={`Target node: ${parsedFigma.nodeId || 'Unselected'} • ${
          matchedPreviewMapping?.route || 'Demo Preview'
        }`}
      >
        <form onSubmit={handleConfirmRequestChanges} className="space-y-4 text-xs">
          <div>
            <label htmlFor="request-changes-reason" className="block font-semibold text-[#3f3f46] mb-1">
              Reason required for requesting implementation changes
            </label>
            <textarea
              id="request-changes-reason"
              rows={3}
              required
              value={changesReason}
              onChange={(e) => setChangesReason(e.target.value)}
              placeholder="Explain exact design discrepancies or missing helper text to fix before approval..."
              className="w-full rounded-lg border border-[#E4DDD2] bg-white px-3 py-2 text-xs text-[#18181b]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#EBE5DC]">
            <button
              type="button"
              onClick={() => setIsChangesModalOpen(false)}
              className="btn-secondary-dark text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!changesReason.trim()}
              className="rounded-lg bg-amber-600 text-white px-4 py-2 text-xs font-semibold hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
            >
              Record Change Request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
