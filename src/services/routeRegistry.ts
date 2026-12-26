// Single authoritative route registry for DevAtlas.
// Powers AllCapabilitiesView, CommandPalette, breadcrumbs, and route-completeness tests.

import { NavSection, RoleType } from '../types';

export type PrimaryDestinationGroup =
  | 'Home'
  | 'Projects'
  | 'Memory'
  | 'Knowledge Graph'
  | 'Engineering Intelligence'
  | 'Sources'
  | 'All Capabilities';

export interface RouteEntry {
  id: NavSection;
  label: string;
  description: string;
  group: PrimaryDestinationGroup;
  domainCategory: string;
  primaryRoles: RoleType[];
  keywords: string;
  isPrimaryDestination?: boolean;
  consolidatedInto?: NavSection;
}

export const PRIMARY_DESTINATION_IDS: NavSection[] = [
  'overview',
  'projects',
  'memory',
  'knowledge-graph',
  'engineering-intel',
  'sources',
  'all-capabilities',
];

export const ROUTE_REGISTRY: RouteEntry[] = [
  // Primary 7 Destinations
  {
    id: 'overview',
    label: 'Home',
    description: 'Role-adaptive workspace home; All lens shows the full existing product overview.',
    group: 'Home',
    domainCategory: 'Workspace Home',
    primaryRoles: ['all', 'pm', 'designer', 'dev', 'qa', 'ops', 'memory'],
    keywords: 'home overview dashboard pulse health telemetry all',
    isPrimaryDestination: true,
  },
  {
    id: 'projects',
    label: 'Projects',
    description: 'Unified project delivery workspace combining PRDs, design validation, engineering tasks, roadmap, and customer signals.',
    group: 'Projects',
    domainCategory: 'Project Delivery',
    primaryRoles: ['all', 'pm', 'designer', 'dev'],
    keywords: 'projects delivery prd tasks validation roadmap features feedback',
    isPrimaryDestination: true,
  },
  {
    id: 'memory',
    label: 'Memory',
    description: 'Connected team memory: Meeting Intelligence, Project Memory timeline, Decisions Log (ADRs), Second Brain, and Context Blocks.',
    group: 'Memory',
    domainCategory: 'Team & Institutional Memory',
    primaryRoles: ['all', 'pm', 'designer', 'dev', 'qa', 'ops', 'memory'],
    keywords: 'memory meetings decisions adr second brain notes context timeline',
    isPrimaryDestination: true,
  },
  {
    id: 'knowledge-graph',
    label: 'Knowledge Graph',
    description: 'Codebase structure, symbol provenance, dependencies, bounded change-impact traversal, and Graphify JSON adapter.',
    group: 'Knowledge Graph',
    domainCategory: 'Code & Architecture Graph',
    primaryRoles: ['all', 'dev', 'ops', 'memory'],
    keywords: 'graph graphify ast code symbols callers impact provenance dependencies',
    isPrimaryDestination: true,
  },
  {
    id: 'engineering-intel',
    label: 'Engineering Intelligence',
    description: 'Incident-centric lifecycle uniting QA test failures, security findings, bugs, runtime incidents, and prevention steps.',
    group: 'Engineering Intelligence',
    domainCategory: 'QA, Security & SRE',
    primaryRoles: ['all', 'qa', 'ops', 'dev'],
    keywords: 'incidents qa security vulnerabilities bugs root cause remediation retest prevention',
    isPrimaryDestination: true,
  },
  {
    id: 'sources',
    label: 'Sources',
    description: 'Connected repositories, transcript sources, files, sync status, and honest integration readiness.',
    group: 'Sources',
    domainCategory: 'Sources & Ingestion',
    primaryRoles: ['all', 'dev', 'pm', 'ops'],
    keywords: 'sources connectors github meet zoom teams figma files sync',
    isPrimaryDestination: true,
  },
  {
    id: 'all-capabilities',
    label: 'All Capabilities',
    description: 'Searchable directory preserving every specialized DevAtlas page, workflow, and legacy route.',
    group: 'All Capabilities',
    domainCategory: 'Directory',
    primaryRoles: ['all', 'pm', 'designer', 'dev', 'qa', 'ops', 'memory'],
    keywords: 'all capabilities pages directory catalog legacy routes',
    isPrimaryDestination: true,
  },

  // Legacy & Specialized Routes (100% preserved)
  {
    id: 'product-health',
    label: 'Product Health Radar',
    description: 'Platform performance, crash telemetry, and regression tracking across Web, iOS, Android, and Backend.',
    group: 'Projects',
    domainCategory: 'Executive & Health',
    primaryRoles: ['all', 'ops', 'pm'],
    keywords: 'health radar metrics stability platforms',
    consolidatedInto: 'projects',
  },
  {
    id: 'roadmap',
    label: 'Strategic Roadmap',
    description: 'Quarterly epics, milestone progress, and deliverable ownership.',
    group: 'Projects',
    domainCategory: 'Product Strategy',
    primaryRoles: ['all', 'pm'],
    keywords: 'roadmap epics quarters milestones',
    consolidatedInto: 'projects',
  },
  {
    id: 'meetings',
    label: 'Meeting Intelligence',
    description: 'Canonical speaker-attributed transcripts, confirmed vs proposed decisions, action ownership, and reports.',
    group: 'Memory',
    domainCategory: 'Team Memory',
    primaryRoles: ['all', 'pm', 'designer', 'dev', 'qa', 'ops', 'memory'],
    keywords: 'meetings transcripts speakers decisions action items summary report',
    consolidatedInto: 'memory',
  },
  {
    id: 'features',
    label: 'Features Directory',
    description: 'Feature progress inventory, owners, target releases, and linked PRDs.',
    group: 'Projects',
    domainCategory: 'Product Strategy',
    primaryRoles: ['all', 'pm'],
    keywords: 'features catalog progress',
    consolidatedInto: 'projects',
  },
  {
    id: 'requirements',
    label: 'Requirements & PRDs',
    description: 'Living PRDs with user stories, acceptance criteria, and problem-cluster lineage.',
    group: 'Projects',
    domainCategory: 'Product Strategy',
    primaryRoles: ['all', 'pm'],
    keywords: 'prd requirements user stories acceptance criteria',
    consolidatedInto: 'projects',
  },
  {
    id: 'feedback',
    label: 'Customer Feedback Stream',
    description: 'Multi-channel customer reviews and sentiment signals across stores and communities.',
    group: 'Projects',
    domainCategory: 'User Signals',
    primaryRoles: ['all', 'pm'],
    keywords: 'feedback reviews sentiment play store app store reddit discord',
    consolidatedInto: 'projects',
  },
  {
    id: 'user-issues',
    label: 'Problem Clusters & Triage',
    description: 'Grouped customer friction clusters with severity and PRD promotion.',
    group: 'Projects',
    domainCategory: 'User Signals',
    primaryRoles: ['all', 'pm'],
    keywords: 'clusters issues triage promote prd',
    consolidatedInto: 'projects',
  },
  {
    id: 'feature-requests',
    label: 'Feature Requests Board',
    description: 'Community feature requests ranked by demand and target quarter.',
    group: 'Projects',
    domainCategory: 'User Signals',
    primaryRoles: ['all', 'pm'],
    keywords: 'feature requests upvotes community',
    consolidatedInto: 'projects',
  },
  {
    id: 'insights',
    label: 'Strategic Insights',
    description: 'Competitive signals, behavior shifts, and strategic product opportunities.',
    group: 'Projects',
    domainCategory: 'User Signals',
    primaryRoles: ['all', 'pm'],
    keywords: 'insights strategy market',
    consolidatedInto: 'projects',
  },
  {
    id: 'competitors',
    label: 'Competitor Intelligence',
    description: 'Source-backed public changelog updates, before/after snapshots, and verified vs inferred signals.',
    group: 'Projects',
    domainCategory: 'User Signals',
    primaryRoles: ['all', 'pm'],
    keywords: 'competitors changelog linear notion releases watchlist snapshot diff',
    consolidatedInto: 'projects',
  },
  {
    id: 'hr-jobs',
    label: 'HR Jobs & Criteria',
    description: 'Versioned job-related hiring scorecards with excluded sensitive attributes.',
    group: 'All Capabilities',
    domainCategory: 'Isolated HR Domain',
    primaryRoles: ['hr'],
    keywords: 'hr jobs criteria scorecard rubric hiring',
  },
  {
    id: 'hr-intake',
    label: 'HR Candidate Intake',
    description: 'CSV mapping/dedupe and authorised Google Forms candidate intake.',
    group: 'All Capabilities',
    domainCategory: 'Isolated HR Domain',
    primaryRoles: ['hr'],
    keywords: 'hr intake csv google forms candidates',
  },
  {
    id: 'hr-candidates',
    label: 'HR Candidates & ATS Fit',
    description: 'Explainable criteria evidence and isolated resume prompt-injection inspection.',
    group: 'All Capabilities',
    domainCategory: 'Isolated HR Domain',
    primaryRoles: ['hr'],
    keywords: 'hr candidates ats fit prompt injection security',
  },
  {
    id: 'hr-vault',
    label: 'HR Candidate Document Vault',
    description: 'Private per-candidate document checklist, expiring invites, and versioning.',
    group: 'All Capabilities',
    domainCategory: 'Isolated HR Domain',
    primaryRoles: ['hr'],
    keywords: 'hr vault candidate documents upload invite',
  },
  {
    id: 'hr-communications',
    label: 'HR Email Outbox',
    description: 'Per-candidate email preview, explicit confirmation, and simulated demo outbox.',
    group: 'All Capabilities',
    domainCategory: 'Isolated HR Domain',
    primaryRoles: ['hr'],
    keywords: 'hr email gmail graph outbox templates rejection',
  },
  {
    id: 'hr-audit',
    label: 'HR Privacy & Audit Log',
    description: 'Retention policies, deletion requests, and isolated HR audit trail.',
    group: 'All Capabilities',
    domainCategory: 'Isolated HR Domain',
    primaryRoles: ['hr'],
    keywords: 'hr audit privacy retention deletion',
  },
  {
    id: 'research',
    label: 'UX Research Sessions',
    description: 'User interviews, usability observations, and participant quotes.',
    group: 'Projects',
    domainCategory: 'Design & UX Research',
    primaryRoles: ['designer', 'pm'],
    keywords: 'research interviews usability sessions quotes',
    consolidatedInto: 'projects',
  },
  {
    id: 'findings',
    label: 'Usability Findings',
    description: 'Observed UX friction points, severity ratings, and recommended fixes.',
    group: 'Projects',
    domainCategory: 'Design & UX Research',
    primaryRoles: ['designer', 'pm'],
    keywords: 'findings usability friction fixes',
    consolidatedInto: 'projects',
  },
  {
    id: 'user-patterns',
    label: 'Personas & Behavioral Patterns',
    description: 'Target user archetypes, frustration triggers, and design treatments.',
    group: 'Projects',
    domainCategory: 'Design & UX Research',
    primaryRoles: ['designer', 'pm'],
    keywords: 'personas patterns archetypes',
    consolidatedInto: 'projects',
  },
  {
    id: 'validation',
    label: 'Validation Studio',
    description: 'Side-by-side Figma specs vs live UI with interactive discrepancy pins.',
    group: 'Projects',
    domainCategory: 'Design Engineering',
    primaryRoles: ['designer', 'dev'],
    keywords: 'validation studio figma pins mismatch parity',
    consolidatedInto: 'projects',
  },
  {
    id: 'designs',
    label: 'Design Tokens Library',
    description: 'Color, typography, spacing, and elevation tokens with CSS variables.',
    group: 'Projects',
    domainCategory: 'Design Engineering',
    primaryRoles: ['designer', 'dev'],
    keywords: 'design tokens colors spacing css variables',
    consolidatedInto: 'projects',
  },
  {
    id: 'figma',
    label: 'Figma Frame Specs',
    description: 'Component dimension, padding, and typography specifications.',
    group: 'Projects',
    domainCategory: 'Design Engineering',
    primaryRoles: ['designer', 'dev'],
    keywords: 'figma specs frames padding',
    consolidatedInto: 'projects',
  },
  {
    id: 'reviews',
    label: 'Design Review Threads',
    description: 'Threaded component critiques and design-to-dev sign-offs.',
    group: 'Projects',
    domainCategory: 'Design Engineering',
    primaryRoles: ['designer', 'dev', 'pm'],
    keywords: 'design reviews threads comments',
    consolidatedInto: 'projects',
  },
  {
    id: 'tasks',
    label: 'Developer Kanban Board',
    description: 'Sprint tasks with rationale chains linking back to ADRs and meetings.',
    group: 'Projects',
    domainCategory: 'Engineering Delivery',
    primaryRoles: ['dev', 'pm', 'all'],
    keywords: 'tasks kanban sprint rationale chain',
    consolidatedInto: 'projects',
  },
  {
    id: 'dev-features',
    label: 'Shipping & Pull Requests',
    description: 'Active Git branches, PR review states, and linked task progress.',
    group: 'Projects',
    domainCategory: 'Engineering Delivery',
    primaryRoles: ['dev', 'all'],
    keywords: 'branches pull requests pr shipping',
    consolidatedInto: 'projects',
  },
  {
    id: 'builds',
    label: 'Builds & Sandbox',
    description: 'CI/CD build status, bundle size, and preview sandbox links.',
    group: 'Projects',
    domainCategory: 'Engineering Delivery',
    primaryRoles: ['dev', 'qa'],
    keywords: 'builds ci cd sandbox artifacts',
    consolidatedInto: 'projects',
  },
  {
    id: 'prompts',
    label: 'Prompt AI Engine',
    description: 'Model-specific AI prompt writer with @ file mentions, searchable source/.md tick-untick selection, and Undo.',
    group: 'All Capabilities',
    domainCategory: 'AI & Context Tools',
    primaryRoles: ['dev', 'all'],
    keywords: 'prompt ai compiler generator @ file search markdown md ts tsx undo xml json cot tokens cost',
  },
  {
    id: 'security',
    label: 'Security Command Center',
    description: 'Vulnerability findings, scan evidence, retest verification, and risk acceptance.',
    group: 'Engineering Intelligence',
    domainCategory: 'QA, Security & SRE',
    primaryRoles: ['qa', 'dev', 'all'],
    keywords: 'security owasp vulnerabilities cwe findings retest gate',
    consolidatedInto: 'engineering-intel',
  },
  {
    id: 'qa-status',
    label: 'Acceptance Test Matrix',
    description: 'Automated E2E, integration, and exploratory tests mapped to PRD acceptance criteria.',
    group: 'Engineering Intelligence',
    domainCategory: 'QA, Security & SRE',
    primaryRoles: ['qa', 'dev'],
    keywords: 'qa test cases acceptance matrix pass fail',
    consolidatedInto: 'engineering-intel',
  },
  {
    id: 'bugs',
    label: 'Bug Tracker',
    description: 'Defect queue with P0–P3 severity and Figma visual mismatch flags.',
    group: 'Engineering Intelligence',
    domainCategory: 'QA, Security & SRE',
    primaryRoles: ['qa', 'dev', 'pm'],
    keywords: 'bugs defects p0 regressions',
    consolidatedInto: 'engineering-intel',
  },
  {
    id: 'release-readiness',
    label: 'Release Readiness Gate',
    description: 'Weighted go/no-go checklist for shipping builds.',
    group: 'Engineering Intelligence',
    domainCategory: 'QA, Security & SRE',
    primaryRoles: ['qa', 'ops', 'pm'],
    keywords: 'release readiness gate checklist',
    consolidatedInto: 'engineering-intel',
  },
  {
    id: 'releases',
    label: 'Releases & Sentiment Delta',
    description: 'Production deployments and pre/post-release sentiment comparisons.',
    group: 'Engineering Intelligence',
    domainCategory: 'Operations & SRE',
    primaryRoles: ['ops', 'pm', 'all'],
    keywords: 'releases deployments changelog sentiment',
    consolidatedInto: 'engineering-intel',
  },
  {
    id: 'incidents',
    label: 'Production Incidents Log',
    description: 'Outages, affected users, and post-mortem root cause records.',
    group: 'Engineering Intelligence',
    domainCategory: 'Operations & SRE',
    primaryRoles: ['ops', 'qa', 'all'],
    keywords: 'incidents outages rca postmortem',
    consolidatedInto: 'engineering-intel',
  },
  {
    id: 'maintenance',
    label: 'Maintenance & Runbooks',
    description: 'Scheduled database, cache, edge CDN, and security maintenance.',
    group: 'Engineering Intelligence',
    domainCategory: 'Operations & SRE',
    primaryRoles: ['ops', 'dev'],
    keywords: 'maintenance runbooks sla',
    consolidatedInto: 'engineering-intel',
  },
  {
    id: 'context',
    label: 'Context Blocks',
    description: 'Architectural invariants, API contracts, and token policy cards.',
    group: 'Memory',
    domainCategory: 'Team & Institutional Memory',
    primaryRoles: ['memory', 'dev', 'all'],
    keywords: 'context blocks architecture invariants contracts',
    consolidatedInto: 'memory',
  },
  {
    id: 'notes',
    label: 'Second Brain Scratchpad',
    description: 'Quick engineering scratchpad with AI note synthesis.',
    group: 'Memory',
    domainCategory: 'Team & Institutional Memory',
    primaryRoles: ['memory', 'dev', 'pm'],
    keywords: 'notes second brain scratchpad refine',
    consolidatedInto: 'memory',
  },
  {
    id: 'files',
    label: 'Project Files & Vault',
    description: 'Uploaded specifications, OpenAPI schemas, and architecture assets.',
    group: 'Sources',
    domainCategory: 'Sources & Ingestion',
    primaryRoles: ['memory', 'all', 'dev'],
    keywords: 'files documents vault openapi',
    consolidatedInto: 'sources',
  },
  {
    id: 'decisions',
    label: 'Decisions Log (ADRs)',
    description: 'Architectural decisions and team agreements with supersession lineage.',
    group: 'Memory',
    domainCategory: 'Team & Institutional Memory',
    primaryRoles: ['memory', 'dev', 'pm', 'all'],
    keywords: 'decisions adr lineage superseded',
    consolidatedInto: 'memory',
  },
  {
    id: 'project-memory',
    label: 'Project Memory Ledger',
    description: 'Chronological change rationale, field diffs, and observed impact history.',
    group: 'Memory',
    domainCategory: 'Team & Institutional Memory',
    primaryRoles: ['memory', 'all', 'pm', 'dev', 'designer', 'qa', 'ops'],
    keywords: 'project memory change ledger diffs rationale',
    consolidatedInto: 'memory',
  },
  {
    id: 'connectors',
    label: 'Data Connectors Hub',
    description: 'GitHub, Google Meet, Zoom, Teams, Figma, and feedback source connections.',
    group: 'Sources',
    domainCategory: 'Sources & Ingestion',
    primaryRoles: ['all', 'dev', 'pm'],
    keywords: 'connectors integrations sync',
    consolidatedInto: 'sources',
  },
];

export function getRouteEntry(section: NavSection): RouteEntry | undefined {
  return ROUTE_REGISTRY.find((r) => r.id === section);
}

// ==========================================
// Authoritative Role-to-Navigation Matrix
// Single source of truth driving Sidebar filtering, route allowlists,
// direct deep-link safety, and Command Palette filtering.
// ==========================================

export interface RoleSidebarItemConfig {
  section: NavSection;
  label: string;
  badgeKey?:
    | 'meetings'
    | 'openIncidents'
    | 'criticalClusters'
    | 'openPins'
    | 'unrefinedNotes'
    | 'openBugs'
    | 'failedQA'
    | 'criticalSecurity';
}

export interface RoleSidebarGroupConfig {
  id: string;
  label: string;
  items: RoleSidebarItemConfig[];
}

export interface RoleNavigationConfig {
  role: RoleType;
  lensTitle: string;
  lensSubtitle: string;
  defaultLandingSection: NavSection;
  allowedSections: NavSection[];
  groups: RoleSidebarGroupConfig[];
}

const ALL_ROUTE_IDS: NavSection[] = ROUTE_REGISTRY.filter((r) => !r.id.startsWith('hr-')).map((r) => r.id);

export const ROLE_NAVIGATION_MATRIX: Record<RoleType, RoleNavigationConfig> = {
  all: {
    role: 'all',
    lensTitle: 'All Capabilities Showcase',
    lensSubtitle: 'Full workspace overview & cross-discipline navigation across all 40 routes.',
    defaultLandingSection: 'overview',
    allowedSections: ALL_ROUTE_IDS,
    groups: [
      {
        id: 'all-primary',
        label: 'Workspace Showcase',
        items: [
          { section: 'overview', label: 'Overview Home' },
          { section: 'projects', label: 'Projects' },
          { section: 'memory', label: 'Memory', badgeKey: 'meetings' },
          { section: 'knowledge-graph', label: 'Knowledge Graph' },
          { section: 'engineering-intel', label: 'Engineering Intelligence', badgeKey: 'openIncidents' },
          { section: 'sources', label: 'Sources' },
          { section: 'all-capabilities', label: 'All Capabilities' },
        ],
      },
      {
        id: 'all-direct-demos',
        label: 'Quick Demo Views',
        items: [
          { section: 'meetings', label: 'Meeting Intelligence', badgeKey: 'meetings' },
          { section: 'decisions', label: 'Decisions & ADRs' },
          { section: 'project-memory', label: 'Project Memory Ledger' },
          { section: 'prompts', label: 'Prompt AI Engine' },
        ],
      },
    ],
  },
  pm: {
    role: 'pm',
    lensTitle: 'Product Strategy & Delivery',
    lensSubtitle: 'Customer feedback clusters, PRDs, roadmap priorities, and product meetings.',
    defaultLandingSection: 'overview',
    allowedSections: [
      'overview',
      'product-health',
      'roadmap',
      'features',
      'requirements',
      'feedback',
      'user-issues',
      'feature-requests',
      'insights',
      'competitors',
      'decisions',
      'meetings',
      'project-memory',
    ],
    groups: [
      {
        id: 'pm-core',
        label: 'Product Strategy',
        items: [
          { section: 'overview', label: 'Product Home' },
          { section: 'product-health', label: 'Product Health' },
          { section: 'roadmap', label: 'Roadmap' },
          { section: 'features', label: 'Features' },
          { section: 'requirements', label: 'Requirements & PRDs' },
        ],
      },
      {
        id: 'pm-signals',
        label: 'Customer Signals',
        items: [
          { section: 'feedback', label: 'Customer Feedback' },
          { section: 'user-issues', label: 'Problem Clusters', badgeKey: 'criticalClusters' },
          { section: 'feature-requests', label: 'Feature Requests' },
          { section: 'insights', label: 'Insights' },
          { section: 'competitors', label: 'Competitor Intelligence' },
        ],
      },
      {
        id: 'pm-memory',
        label: 'Decisions & Syncs',
        items: [
          { section: 'meetings', label: 'Meeting Intelligence', badgeKey: 'meetings' },
          { section: 'decisions', label: 'Decisions' },
          { section: 'project-memory', label: 'Project Memory' },
        ],
      },
    ],
  },
  designer: {
    role: 'designer',
    lensTitle: 'Design & UX Validation',
    lensSubtitle: 'Research findings, Validation Studio pins, design tokens, and design reviews.',
    defaultLandingSection: 'overview',
    allowedSections: [
      'overview',
      'research',
      'findings',
      'user-patterns',
      'validation',
      'designs',
      'figma',
      'reviews',
      'meetings',
    ],
    groups: [
      {
        id: 'des-research',
        label: 'UX Research',
        items: [
          { section: 'overview', label: 'Design Home' },
          { section: 'research', label: 'Research Sessions' },
          { section: 'findings', label: 'Usability Findings' },
          { section: 'user-patterns', label: 'User Patterns & Personas' },
        ],
      },
      {
        id: 'des-studio',
        label: 'Design & Validation',
        items: [
          { section: 'validation', label: 'Validation Studio', badgeKey: 'openPins' },
          { section: 'designs', label: 'Design Library & Tokens' },
          { section: 'figma', label: 'Figma Specs' },
          { section: 'reviews', label: 'Design Reviews' },
          { section: 'meetings', label: 'Meeting Intelligence', badgeKey: 'meetings' },
        ],
      },
    ],
  },
  dev: {
    role: 'dev',
    lensTitle: 'Engineering & Architecture',
    lensSubtitle: 'Tasks, PR progress, builds, codebase graph, technical syncs, and ADRs.',
    defaultLandingSection: 'overview',
    allowedSections: [
      'overview',
      'tasks',
      'dev-features',
      'builds',
      'knowledge-graph',
      'meetings',
      'prompts',
      'context',
      'decisions',
      'project-memory',
    ],
    groups: [
      {
        id: 'dev-build',
        label: 'Engineering Execution',
        items: [
          { section: 'overview', label: 'Developer Home' },
          { section: 'tasks', label: 'Dev Tasks' },
          { section: 'dev-features', label: 'Branches & PRs' },
          { section: 'builds', label: 'Builds & Sandbox' },
          { section: 'knowledge-graph', label: 'Codebase Knowledge Graph' },
          { section: 'prompts', label: 'Prompt AI Engine' },
        ],
      },
      {
        id: 'dev-arch',
        label: 'Architecture & Context',
        items: [
          { section: 'meetings', label: 'Meeting Intelligence', badgeKey: 'meetings' },
          { section: 'context', label: 'Context Blocks' },
          { section: 'decisions', label: 'Decisions & ADRs' },
          { section: 'project-memory', label: 'Project Memory' },
        ],
      },
    ],
  },
  qa: {
    role: 'qa',
    lensTitle: 'QA & Security Gating',
    lensSubtitle: 'Test coverage, bug queue, security findings, release gates, and incident follow-up.',
    defaultLandingSection: 'overview',
    allowedSections: [
      'overview',
      'qa-status',
      'bugs',
      'security',
      'release-readiness',
      'engineering-intel',
      'incidents',
      'meetings',
      'project-memory',
    ],
    groups: [
      {
        id: 'qa-gate',
        label: 'Quality & Security',
        items: [
          { section: 'overview', label: 'QA Home' },
          { section: 'qa-status', label: 'QA Test Cases', badgeKey: 'failedQA' },
          { section: 'bugs', label: 'Bug Tracker', badgeKey: 'openBugs' },
          { section: 'security', label: 'Security Command Center', badgeKey: 'criticalSecurity' },
          { section: 'release-readiness', label: 'Release Readiness' },
        ],
      },
      {
        id: 'qa-followups',
        label: 'Incidents & Syncs',
        items: [
          { section: 'engineering-intel', label: 'Incident Intelligence', badgeKey: 'openIncidents' },
          { section: 'meetings', label: 'Meeting Intelligence', badgeKey: 'meetings' },
          { section: 'project-memory', label: 'Project Memory' },
        ],
      },
    ],
  },
  ops: {
    role: 'ops',
    lensTitle: 'Operations & Reliability',
    lensSubtitle: 'System health, production releases, incident timelines, maintenance, and postmortems.',
    defaultLandingSection: 'overview',
    allowedSections: [
      'overview',
      'product-health',
      'releases',
      'engineering-intel',
      'incidents',
      'maintenance',
      'meetings',
      'project-memory',
    ],
    groups: [
      {
        id: 'ops-runtime',
        label: 'Production & SRE',
        items: [
          { section: 'overview', label: 'Operations Home' },
          { section: 'product-health', label: 'System & Product Health' },
          { section: 'releases', label: 'Releases & Deployments' },
          { section: 'engineering-intel', label: 'Incident Intelligence', badgeKey: 'openIncidents' },
          { section: 'maintenance', label: 'Maintenance & Runbooks' },
        ],
      },
      {
        id: 'ops-memory',
        label: 'Postmortems & History',
        items: [
          { section: 'meetings', label: 'Meeting Intelligence', badgeKey: 'meetings' },
          { section: 'project-memory', label: 'Project Memory' },
        ],
      },
    ],
  },
  memory: {
    role: 'memory',
    lensTitle: 'Institutional Project Memory',
    lensSubtitle: 'Decision lineage, meeting rationale, architecture context, notes, and project files.',
    defaultLandingSection: 'overview',
    allowedSections: [
      'overview',
      'project-memory',
      'decisions',
      'context',
      'notes',
      'files',
      'meetings',
    ],
    groups: [
      {
        id: 'mem-ledger',
        label: 'Memory & Lineage',
        items: [
          { section: 'overview', label: 'Memory Home' },
          { section: 'project-memory', label: 'Project Memory Ledger' },
          { section: 'decisions', label: 'Decisions & ADRs' },
          { section: 'context', label: 'Context Blocks' },
        ],
      },
      {
        id: 'mem-artifacts',
        label: 'Knowledge Artifacts',
        items: [
          { section: 'notes', label: 'Second Brain Notes', badgeKey: 'unrefinedNotes' },
          { section: 'files', label: 'File Vault' },
          { section: 'meetings', label: 'Meeting Intelligence', badgeKey: 'meetings' },
        ],
      },
    ],
  },
  hr: {
    role: 'hr',
    lensTitle: 'Isolated HR Workspace',
    lensSubtitle: 'Tenant-isolated candidate intake, explainable ATS evidence, prompt-injection defence, and private vault.',
    defaultLandingSection: 'overview',
    allowedSections: [
      'overview',
      'hr-jobs',
      'hr-intake',
      'hr-candidates',
      'hr-vault',
      'hr-communications',
      'hr-audit',
      'meetings',
    ],
    groups: [
      {
        id: 'hr-core',
        label: 'Hiring & Intake',
        items: [
          { section: 'overview', label: 'HR Home' },
          { section: 'hr-jobs', label: 'Jobs & Criteria' },
          { section: 'hr-intake', label: 'Candidate Intake' },
          { section: 'hr-candidates', label: 'Candidates & ATS Fit' },
        ],
      },
      {
        id: 'hr-security-comms',
        label: 'Vault, Email & Governance',
        items: [
          { section: 'hr-vault', label: 'Candidate Vault' },
          { section: 'hr-communications', label: 'Email Outbox & Comms' },
          { section: 'hr-audit', label: 'Privacy & Audit Log' },
          { section: 'meetings', label: 'Meeting Intelligence', badgeKey: 'meetings' },
        ],
      },
    ],
  },
};

export function getRoleNavigationConfig(role: RoleType): RoleNavigationConfig {
  return ROLE_NAVIGATION_MATRIX[role] || ROLE_NAVIGATION_MATRIX.all;
}

export function getRoleAllowlist(role: RoleType): NavSection[] {
  return getRoleNavigationConfig(role).allowedSections;
}

export function isSectionAllowedForRole(role: RoleType, section: NavSection): boolean {
  // Non-HR roles (including 'all') are strictly barred from HR candidate routes by default
  if (section.startsWith('hr-')) {
    return role === 'hr';
  }
  if (role === 'all') return true;
  return getRoleAllowlist(role).includes(section);
}

export function resolveSectionForRole(
  role: RoleType,
  section: NavSection
): { target: NavSection; redirected: boolean; fallbackUsed: boolean } {
  const cfg = getRoleNavigationConfig(role);
  if (isSectionAllowedForRole(role, section)) {
    return { target: section, redirected: false, fallbackUsed: false };
  }
  return {
    target: cfg.defaultLandingSection,
    redirected: true,
    fallbackUsed: true,
  };
}
