import React, { useMemo } from 'react';
import { ArrowRight, Calendar, Network, Sparkles, Zap } from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { useAI } from '../../context/AIContext';
import {
  buildRoleNeedsAttentionData,
  SpecialistRoleType,
} from '../../services/actionCenterService';
import { getRoleNavigationConfig } from '../../services/routeRegistry';
import { NeedsAttentionCard } from '../action-cards/NeedsAttentionCard';

const ROLE_HOME_CONFIG: Record<
  SpecialistRoleType,
  { title: string; subtitle: string }
> = {
  pm: {
    title: 'Product Home',
    subtitle:
      'Feedback clusters awaiting prioritization, active requirements, and product meeting outcomes.',
  },
  designer: {
    title: 'Design Home',
    subtitle:
      'Validation discrepancies against Figma specs, component design reviews, and usability findings.',
  },
  dev: {
    title: 'Developer Home',
    subtitle:
      'Priority engineering tasks, failing builds, codebase impact relationships, and technical ADRs.',
  },
  qa: {
    title: 'QA & Security Home',
    subtitle:
      'Failing automated test suites, security findings awaiting retest, and release-gating defects.',
  },
  ops: {
    title: 'Operations Home',
    subtitle:
      'Active production incidents, staging rollouts, maintenance schedules, and reliability postmortems.',
  },
  memory: {
    title: 'Memory Home',
    subtitle:
      'Decision provenance lineage, meeting rationale records, architecture invariants, and unrefined notes.',
  },
};

export const RoleHomeView: React.FC = () => {
  const {
    activeRole,
    activeWorkspace,
    setActiveSection,
    feedback,
    problemClusters,
    prds,
    validationSessions,
    uxFindings,
    designReviews,
    figmaSpecs,
    devTasks,
    sprintFeatures,
    sandboxBuilds,
    decisions,
    qaTestCases,
    bugs,
    securityFindings,
    readinessChecks,
    incidents,
    releases,
    maintenanceTasks,
    secondBrainNotes,
    meetings,
    contextBlocks,
  } = useProject();
  const { openStudio } = useAI();

  const role: SpecialistRoleType =
    activeRole === 'all' || activeRole === 'hr' ? 'pm' : activeRole;
  const cfg = ROLE_HOME_CONFIG[role];
  const roleNav = getRoleNavigationConfig(role);

  const actionCardModel = useMemo(
    () =>
      buildRoleNeedsAttentionData(role, {
        feedback,
        problemClusters,
        prds,
        validationSessions,
        uxFindings,
        designReviews,
        figmaSpecs,
        devTasks,
        sprintFeatures,
        sandboxBuilds,
        decisions,
        qaTestCases,
        bugs,
        securityFindings,
        readinessChecks,
        incidents,
        releases,
        maintenanceTasks,
        secondBrainNotes,
        meetings,
        contextBlocks,
      }),
    [
      role,
      feedback,
      problemClusters,
      prds,
      validationSessions,
      uxFindings,
      designReviews,
      figmaSpecs,
      devTasks,
      sprintFeatures,
      sandboxBuilds,
      decisions,
      qaTestCases,
      bugs,
      securityFindings,
      readinessChecks,
      incidents,
      releases,
      maintenanceTasks,
      secondBrainNotes,
      meetings,
      contextBlocks,
    ]
  );

  // Quick links strictly derived from this role's own navigation matrix (excluding Home itself)
  const roleDestinationLinks = useMemo(
    () =>
      roleNav.groups
        .flatMap((g) => g.items)
        .filter((item) => item.section !== 'overview')
        .slice(0, 6),
    [roleNav]
  );

  const roleRelevantMeetingsCount = useMemo(
    () =>
      meetings.filter((m) => (m.roles ? m.roles.includes(role) : m.roleTag === role)).length,
    [meetings, role]
  );

  return (
    <div className="space-y-6 motion-safe:animate-fade-in">
      {/* Header */}
      <header className="border-b border-surface-border pb-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-mono text-ink-muted mb-1">
            <span>{activeWorkspace.code}</span>
            <span className="mx-1.5">·</span>
            <span>{activeWorkspace.name}</span>
          </div>
          <h1 className="type-page-title text-ink-primary break-words min-w-0">
            {cfg.title}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-ink-secondary max-w-2xl text-pretty leading-relaxed">{cfg.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {role === 'dev' && (
            <>
              <button
                type="button"
                onClick={() => setActiveSection('knowledge-graph')}
                className="btn-secondary-dark text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange-text focus-visible:ring-offset-2 active:scale-[0.98]"
              >
                <Network className="h-3.5 w-3.5 text-brand-orange-text" aria-hidden="true" />
                <span>Graphify & Impact</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('prompts')}
                className="btn-primary-orange text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange-text focus-visible:ring-offset-2 active:scale-[0.98]"
              >
                <Zap className="h-3.5 w-3.5 text-[#161616]" aria-hidden="true" />
                <span>Prompt AI (@ Files)</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => openStudio(role === 'memory' ? 'all' : role)}
            className="btn-secondary-dark text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange-text focus-visible:ring-offset-2 active:scale-[0.98]"
          >
            <Sparkles className="h-3.5 w-3.5 text-brand-orange-text" aria-hidden="true" />
            <span>Ask DevAtlas</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('meetings')}
            className="btn-secondary-dark text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange-text focus-visible:ring-offset-2 active:scale-[0.98]"
          >
            <Calendar className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            <span>Role Meetings ({roleRelevantMeetingsCount})</span>
          </button>
        </div>
      </header>

      {/* Primary Work Surface: Role-Specific Needs Attention Card with Bespoke Visual */}
      <NeedsAttentionCard model={actionCardModel} onNavigate={setActiveSection} />

      {/* Focused Role Destinations */}
      <section aria-label="Role destinations" className="space-y-2.5 pt-1">
        <h2 className="type-section-title text-ink-primary">Focused workflows in this view</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {roleDestinationLinks.map((dest) => (
            <button
              key={dest.section}
              type="button"
              onClick={() => setActiveSection(dest.section)}
              className="group text-left rounded-xl border border-surface-border bg-surface-card p-4 hover:border-brand-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange-text focus-visible:ring-offset-2 active:scale-[0.98] transition-colors cursor-pointer flex items-center justify-between gap-2 disabled:opacity-50"
            >
              <span className="text-sm font-semibold text-ink-primary group-hover:text-brand-orange-text transition-colors truncate">
                {dest.label}
              </span>
              <ArrowRight
                className="h-3.5 w-3.5 text-ink-muted group-hover:text-brand-orange-text shrink-0"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
