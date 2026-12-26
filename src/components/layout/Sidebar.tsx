import React, { useState, useRef, useEffect } from 'react';
import {
  Home,
  FolderKanban,
  BrainCircuit,
  Network,
  ShieldAlert,
  RadioTower,
  LayoutGrid,
  Activity,
  Milestone,
  Calendar,
  Layers,
  FileText,
  MessageSquare,
  AlertTriangle,
  Flame,
  Microscope,
  Eye,
  Users,
  CheckCircle,
  Palette,
  MessageSquareMore,
  Kanban,
  GitBranch,
  Terminal,
  ShieldCheck,
  Gauge,
  Server,
  Database,
  BookOpen,
  FolderOpen,
  Scale,
  PenTool,
  Sparkles,
  Zap,
  X,
  PanelLeftClose,
  Compass,
  FolderLock,
  Mail,
  FileSpreadsheet,
  LogOut,
  UserCircle,
  ChevronUp,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { useAI } from '../../context/AIContext';
import { useAuth } from '../../context/AuthContext';
import { AuthModal } from '../auth/AuthModal';
import { NavSection, RoleType } from '../../types';
import {
  getRoleNavigationConfig,
  getRouteEntry,
  RoleSidebarItemConfig,
} from '../../services/routeRegistry';

interface SidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

function getSectionIcon(section: NavSection): React.ReactNode {
  switch (section) {
    case 'overview':
      return <Home className="h-4 w-4" />;
    case 'projects':
      return <FolderKanban className="h-4 w-4" />;
    case 'memory':
    case 'project-memory':
      return <BrainCircuit className="h-4 w-4" />;
    case 'knowledge-graph':
      return <Network className="h-4 w-4" />;
    case 'engineering-intel':
    case 'incidents':
    case 'bugs':
    case 'security':
      return <ShieldAlert className="h-4 w-4" />;
    case 'sources':
    case 'connectors':
      return <RadioTower className="h-4 w-4" />;
    case 'all-capabilities':
      return <LayoutGrid className="h-4 w-4" />;
    case 'product-health':
      return <Activity className="h-4 w-4" />;
    case 'roadmap':
      return <Milestone className="h-4 w-4" />;
    case 'meetings':
      return <Calendar className="h-4 w-4" />;
    case 'features':
      return <Layers className="h-4 w-4" />;
    case 'requirements':
      return <FileText className="h-4 w-4" />;
    case 'feedback':
      return <MessageSquare className="h-4 w-4" />;
    case 'user-issues':
      return <AlertTriangle className="h-4 w-4" />;
    case 'feature-requests':
      return <Flame className="h-4 w-4" />;
    case 'insights':
      return <Sparkles className="h-4 w-4" />;
    case 'competitors':
      return <Compass className="h-4 w-4" />;
    case 'hr-jobs':
      return <Layers className="h-4 w-4" />;
    case 'hr-intake':
      return <FileSpreadsheet className="h-4 w-4" />;
    case 'hr-candidates':
      return <Users className="h-4 w-4" />;
    case 'hr-vault':
      return <FolderLock className="h-4 w-4" />;
    case 'hr-communications':
      return <Mail className="h-4 w-4" />;
    case 'hr-audit':
      return <ShieldCheck className="h-4 w-4" />;
    case 'research':
      return <Microscope className="h-4 w-4" />;
    case 'findings':
      return <Eye className="h-4 w-4" />;
    case 'user-patterns':
      return <Users className="h-4 w-4" />;
    case 'validation':
      return <CheckCircle className="h-4 w-4" />;
    case 'designs':
      return <Palette className="h-4 w-4" />;
    case 'figma':
      return <Layers className="h-4 w-4" />;
    case 'reviews':
      return <MessageSquareMore className="h-4 w-4" />;
    case 'tasks':
      return <Kanban className="h-4 w-4" />;
    case 'dev-features':
      return <GitBranch className="h-4 w-4" />;
    case 'builds':
      return <Terminal className="h-4 w-4" />;
    case 'prompts':
      return <Zap className="h-4 w-4" />;
    case 'qa-status':
      return <ShieldCheck className="h-4 w-4" />;
    case 'release-readiness':
      return <Gauge className="h-4 w-4" />;
    case 'releases':
      return <Server className="h-4 w-4" />;
    case 'maintenance':
      return <Database className="h-4 w-4" />;
    case 'context':
      return <BookOpen className="h-4 w-4" />;
    case 'notes':
      return <PenTool className="h-4 w-4" />;
    case 'files':
      return <FolderOpen className="h-4 w-4" />;
    case 'decisions':
      return <Scale className="h-4 w-4" />;
    default:
      return <LayoutGrid className="h-4 w-4" />;
  }
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpenMobile, onCloseMobile }) => {
  const {
    activeSection,
    setActiveSection,
    activeRole,
    selectRole,
    isSidebarOpen,
    setSidebarOpen,
    activeWorkspace,
    meetings,
    securityFindings,
    bugs,
    qaTestCases,
    incidents,
    problemClusters,
    validationSessions,
    secondBrainNotes,
  } = useProject();
  const { openStudio } = useAI();
  const { user, profile, projectRole, allowedRoleLenses, isDemoMode, signOut } = useAuth();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isUserMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsUserMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isUserMenuOpen]);

  const roleConfig = getRoleNavigationConfig(activeRole);
  const activeRoute = getRouteEntry(activeSection);
  const effectiveParentSection: NavSection =
    activeRole === 'all' ? (activeRoute?.consolidatedInto || activeSection) : activeSection;

  const openIncidentsCount =
    incidents.filter((i) => i.status !== 'Resolved').length +
    securityFindings.filter((f) => f.status !== 'verified-fixed' && f.status !== 'accepted-risk').length +
    bugs.filter((b) => b.status !== 'Verified Resolved').length +
    qaTestCases.filter((t) => t.status === 'Failed').length;

  const criticalClusterCount = problemClusters.filter(
    (c) => c.severity === 'critical' && c.status !== 'resolved'
  ).length;
  const openPinsCount = validationSessions.reduce(
    (sum, s) => sum + s.annotations.filter((a) => !a.resolved).length,
    0
  );
  const unrefinedNotesCount = secondBrainNotes.filter((n) => !n.isRefined).length;
  const openBugsCount = bugs.filter((b) => b.status !== 'Verified Resolved').length;
  const failedQACount = qaTestCases.filter((tc) => tc.status === 'Failed').length;
  const criticalSecCount = securityFindings.filter(
    (f) => f.severity === 'critical' && f.status !== 'verified-fixed' && f.status !== 'accepted-risk'
  ).length;

  const resolveBadge = (
    badgeKey?: RoleSidebarItemConfig['badgeKey']
  ): { text: string; style: string } | null => {
    switch (badgeKey) {
      case 'meetings':
        return meetings.length > 0
          ? {
            text: `${meetings.length}`,
            style: 'bg-[#FFF0EC] text-[#C2410C] border-[#FFD6CC]',
          }
          : null;
      case 'openIncidents':
        return openIncidentsCount > 0
          ? {
            text: `${openIncidentsCount} open`,
            style: 'bg-rose-50 text-rose-800 border-rose-200',
          }
          : null;
      case 'criticalClusters':
        return criticalClusterCount > 0
          ? {
            text: `${criticalClusterCount} critical`,
            style: 'bg-rose-50 text-rose-800 border-rose-200',
          }
          : null;
      case 'openPins':
        return openPinsCount > 0
          ? {
            text: `${openPinsCount} pins`,
            style: 'bg-amber-50 text-amber-800 border-amber-200',
          }
          : null;
      case 'unrefinedNotes':
        return unrefinedNotesCount > 0
          ? {
            text: `${unrefinedNotesCount} drafts`,
            style: 'bg-amber-50 text-amber-800 border-amber-200',
          }
          : null;
      case 'openBugs':
        return openBugsCount > 0
          ? {
            text: `${openBugsCount} open`,
            style: 'bg-rose-50 text-rose-800 border-rose-200',
          }
          : null;
      case 'failedQA':
        return failedQACount > 0
          ? {
            text: `${failedQACount} fail`,
            style: 'bg-rose-50 text-rose-800 border-rose-200',
          }
          : null;
      case 'criticalSecurity':
        return criticalSecCount > 0
          ? {
            text: `${criticalSecCount} critical`,
            style: 'bg-rose-50 text-rose-800 border-rose-200',
          }
          : null;
      default:
        return null;
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-y-auto p-3.5">
      <div className="space-y-4">
        {/* Role Perspective Indicator */}
        <div className="rounded-xl border border-[#E4DDD2] bg-white p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[11px] font-semibold text-[#52525b]">
              Active perspective
            </span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded border border-[#E4DDD2] bg-[#FAF7F2] text-[#18181b]">
                {activeRole === 'all' ? 'All' : activeRole}
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Hide left navigation bar"
                title="Hide left navigation bar"
                className="hidden lg:flex p-1 rounded text-[#52525b] hover:text-[#18181b] hover:bg-[#FAF7F2] cursor-pointer"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <p className="mt-1.5 font-semibold text-xs text-[#18181b]">{roleConfig.lensTitle}</p>
          <p className="mt-0.5 text-[11px] text-[#52525b] leading-snug">{roleConfig.lensSubtitle}</p>
        </div>

        {/* Role-Derived Navigation Groups */}
        <nav aria-label="Primary destinations" className="space-y-4">
          {roleConfig.groups.map((group) => (
            <div key={group.id} className="space-y-1">
              <div className="px-2 pb-0.5">
                <span className="text-[11px] font-semibold text-[#52525b]">
                  {group.label}
                </span>
              </div>

              {group.items.map((item) => {
                const isActive =
                  activeSection === item.section ||
                  (item.section !== 'overview' && effectiveParentSection === item.section);
                const badge = resolveBadge(item.badgeKey);

                return (
                  <button
                    key={item.section}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.section);
                      if (isOpenMobile) onCloseMobile();
                    }}
                    aria-current={activeSection === item.section ? 'page' : undefined}
                    className={`group flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] transition-colors cursor-pointer ${isActive
                      ? 'bg-white text-[#18181b] font-bold border border-[#FF6039]/60'
                      : 'text-[#3f3f46] hover:bg-white hover:text-[#18181b] border border-transparent font-medium'
                      }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={
                          isActive
                            ? 'text-[#C2410C]'
                            : 'text-[#52525b] group-hover:text-[#18181b]'
                        }
                      >
                        {getSectionIcon(item.section)}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </div>

                    {badge && (
                      <span
                        className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 tabular-nums ${badge.style}`}
                      >
                        {badge.text}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          {/* Developer Contextual Ask Action (replaces clutter of standalone Prompt Generator in dev lens) */}
          {activeRole === 'dev' && (
            <div className="pt-1 border-t border-[#E4DDD2]">
              <button
                type="button"
                onClick={() => {
                  openStudio('dev');
                  if (isOpenMobile) onCloseMobile();
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] font-semibold text-[#C2410C] bg-[#FFF0EC] border border-[#FFD6CC] hover:bg-[#FFE5DD] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4" />
                  <span>Ask DevAtlas (Dev Context)</span>
                </span>
              </button>
            </div>
          )}
        </nav>

        {/* Sub-route indicator when viewing a consolidated legacy route directly in All mode */}
        {activeRole === 'all' && activeRoute?.consolidatedInto && (
          <div className="rounded-xl border border-[#E4DDD2] bg-white p-3 text-xs space-y-1.5">
            <div className="text-[11px] font-semibold text-[#52525b]">
              Viewing legacy route
            </div>
            <div className="font-semibold text-[#18181b]">{activeRoute.label}</div>
            <button
              type="button"
              onClick={() => setActiveSection(activeRoute.consolidatedInto!)}
              className="text-[11px] font-semibold text-[#C2410C] hover:underline cursor-pointer"
            >
              Open unified {activeRoute.group} view
            </button>
          </div>
        )}
      </div>

      {/* Workspace & Account Footer (pinned at bottom-left) */}
      <div className="mt-6 pt-3 border-t border-[#E4DDD2] space-y-2.5">
        <div className="rounded-xl border border-[#E4DDD2] bg-white p-3 text-[11px] text-[#52525b]">
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span className="font-bold text-[#18181b]">{activeWorkspace.code}</span>
            <span className="text-[#52525b]">{activeWorkspace.version}</span>
          </div>
          <p className="mt-1 text-[#3f3f46] text-xs font-medium truncate">
            {activeWorkspace.name}
          </p>
        </div>

        {/* Bottom-left Alex / User Auth & Profile Control */}
        <div className="relative" ref={userMenuRef}>
          {isUserMenuOpen && user && (
            <div
              role="menu"
              aria-label="User profile actions"
              className="absolute bottom-full left-0 right-0 mb-2 rounded-2xl border border-[#EBE5DC] bg-white p-2 shadow-xl z-50 animate-scale-in"
            >
              <div className="px-3 py-2 border-b border-[#EBE5DC] mb-1">
                <p className="text-xs font-semibold text-[#161616] truncate">
                  {profile?.displayName || 'DevAtlas User'}
                </p>
                <p className="text-[11px] font-mono text-[#52525b] truncate">{user.email}</p>
                <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-mono font-semibold bg-[#FAF7F2] border border-[#EBE5DC] px-1.5 py-0.5 rounded text-[#C2410C]">
                  Role: {projectRole.toUpperCase()}
                </div>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsUserMenuOpen(false);
                  setIsAuthModalOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-xs text-[#161616] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
              >
                <UserCircle className="h-3.5 w-3.5 text-[#52525b]" />
                <span>Switch Profile / Demo</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={async () => {
                  setIsUserMenuOpen(false);
                  await signOut();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}

          {user ? (
            <button
              type="button"
              onClick={() => setIsUserMenuOpen((prev) => !prev)}
              aria-expanded={isUserMenuOpen}
              aria-haspopup="menu"
              aria-label={`Account menu for ${profile?.displayName || user.email} (${projectRole.toUpperCase()})`}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#EBE5DC] bg-white px-3 py-2 shadow-2xs hover:border-[#FF6039]/50 transition-all cursor-pointer"
              title={`Signed in as ${profile?.displayName || user.email} (${projectRole.toUpperCase()})`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 shrink-0 rounded-full bg-[#18181b] text-white flex items-center justify-center text-[11px] font-bold">
                  {(profile?.displayName || user.email || 'U')[0].toUpperCase()}
                </div>
                <div className="min-w-0 text-left">
                  <div className="text-xs font-semibold text-[#18181b] truncate">
                    {profile?.displayName?.split(' ')[0] || user.email?.split('@')[0] || 'User'}
                  </div>
                  <div className="text-[10px] font-mono font-semibold text-[#C2410C]">
                    {projectRole.toUpperCase()}
                  </div>
                </div>
              </div>
              <ChevronUp
                className={`h-3.5 w-3.5 shrink-0 text-[#52525b] transition-transform ${isUserMenuOpen ? 'rotate-180' : ''
                  }`}
                aria-hidden="true"
              />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#18181b] bg-[#18181b] hover:bg-[#333333] px-3 py-2 text-xs font-bold text-white shadow-xs transition-all cursor-pointer"
              title="Sign In with Firebase"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#FF6039]" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {isSidebarOpen && (
        <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-[#E4DDD2] bg-[#FAF7F2] sticky top-[76px] h-[calc(100vh-4.75rem)] overflow-hidden">
          {sidebarContent}
        </aside>
      )}

      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation drawer">
          <div onClick={onCloseMobile} className="fixed inset-0 bg-black/35 backdrop-blur-sm" />
          <div className="fixed inset-y-0 left-0 w-80 max-w-[85vw] bg-[#FAF7F2] border-r border-[#E4DDD2] shadow-2xl z-10 flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-[#E4DDD2] bg-white">
              <span className="font-sans font-bold text-[#18181b] text-sm">DevAtlas Navigation</span>
              <button
                type="button"
                onClick={onCloseMobile}
                className="p-1.5 rounded-lg text-[#52525b] hover:text-[#18181b] hover:bg-[#FAF7F2] cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-3 bg-white border-b border-[#E4DDD2]">
              <div className="text-[11px] font-semibold text-[#52525b] mb-1.5">
                Role Lens
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'pm', label: 'Product' },
                    { id: 'designer', label: 'Designer' },
                    { id: 'dev', label: 'Dev' },
                    { id: 'qa', label: 'QA' },
                    { id: 'ops', label: 'Ops' },
                    { id: 'memory', label: 'Memory' },
                    { id: 'hr', label: 'HR' },
                  ] as Array<{ id: RoleType; label: string }>
                ).map((r) => {
                  const canSwitch = isDemoMode || allowedRoleLenses.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      disabled={!canSwitch}
                      onClick={() => {
                        selectRole(r.id);
                        onCloseMobile();
                      }}
                      className={`rounded-md py-1.5 px-2 text-xs font-semibold transition-colors ${activeRole === r.id
                        ? 'bg-[#18181b] text-white'
                        : canSwitch
                          ? 'bg-[#FAF7F2] text-[#3f3f46] hover:bg-[#EBE5DC]'
                          : 'bg-[#FAF7F2] text-[#52525b] opacity-65 cursor-not-allowed'
                        }`}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">{sidebarContent}</div>
          </div>
        </div>
      )}

      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    </>
  );
};
