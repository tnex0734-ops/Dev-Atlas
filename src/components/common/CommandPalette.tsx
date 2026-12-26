import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  LayoutDashboard,
  Activity,
  Milestone,
  Calendar,
  Layers,
  FileText,
  MessageSquare,
  AlertTriangle,
  Flame,
  BrainCircuit,
  Eye,
  Microscope,
  Users,
  CheckCircle,
  Palette,
  GitBranch,
  Terminal,
  ShieldAlert,
  Server,
  Zap,
  BookOpen,
  Database,
  PenTool,
  FolderOpen,
  Scale,
  ArrowRight,
  UserCheck,
  FolderKanban,
  Cpu,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { NavSection, RoleType } from '../../types';
import { isSectionAllowedForRole, ROUTE_REGISTRY } from '../../services/routeRegistry';

interface CommandItem {
  id: string;
  title: string;
  category: 'Views' | 'Actions' | 'Roles' | 'Workspaces' | 'AI Models' | 'Memory';
  icon: React.ReactNode;
  shortcut?: string;
  action: () => void;
  keywords?: string;
}

export const CommandPalette: React.FC = () => {
  const {
    isCommandPaletteOpen,
    setCommandPaletteOpen,
    activeRole,
    setActiveSection,
    setActiveRole,
    showToast,
    workspaces,
    switchWorkspace,
    llmModels,
    setActiveLLMModel,
    openMemoryDrawer,
  } = useProject();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Global shortcut Cmd+K or Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!isCommandPaletteOpen);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCommandPaletteOpen, setCommandPaletteOpen]);

  const commandItems: CommandItem[] = useMemo(() => [
    ...ROUTE_REGISTRY.filter((route) => isSectionAllowedForRole(activeRole, route.id)).map((route) => ({
      id: `route-${route.id}`,
      title: route.label,
      category: (route.group === 'Memory' ? 'Memory' : 'Views') as CommandItem['category'],
      icon: route.group === 'Memory'
        ? <BrainCircuit className="h-4 w-4 text-[#C2410C]" />
        : <LayoutDashboard className="h-4 w-4 text-[#52525b]" />,
      action: () => {
        setActiveSection(route.id);
        setCommandPaletteOpen(false);
      },
      keywords: `${route.keywords} ${route.domainCategory} ${route.id}`,
    })),
    {
      id: 'memory-open-checkout',
      title: 'Why It Changed: Checkout CTA 16px Spacing',
      category: 'Memory',
      icon: <BrainCircuit className="h-4 w-4 text-[#c2410c]" />,
      action: () => { openMemoryDrawer({ eventId: 'mem-chk-02' }); setCommandPaletteOpen(false); },
      keywords: 'checkout cta 16px padding why changed usability finding android 14',
    },
    {
      id: 'memory-open-sec-tokens',
      title: 'Why It Changed: Session Expiry & Refresh Token Rotation',
      category: 'Memory',
      icon: <BrainCircuit className="h-4 w-4 text-purple-400" />,
      action: () => { openMemoryDrawer({ eventId: 'mem-sec-02' }); setCommandPaletteOpen(false); },
      keywords: 'session expiry 2fa refresh token rotation dec-101 dec-104 security xss',
    },
    {
      id: 'memory-open-pip',
      title: 'Why It Changed: Picture-in-Picture HUD Collision',
      category: 'Memory',
      icon: <BrainCircuit className="h-4 w-4 text-amber-400" />,
      action: () => { openMemoryDrawer({ eventId: 'mem-pip-01' }); setCommandPaletteOpen(false); },
      keywords: 'pip picture in picture hud safe area inset z-index figma spec validation pin 04',
    },
    {
      id: 'memory-open-offline',
      title: 'Why It Changed: Offline Replay Prioritization (Q3)',
      category: 'Memory',
      icon: <BrainCircuit className="h-4 w-4 text-blue-400" />,
      action: () => { openMemoryDrawer({ eventId: 'mem-off-01' }); setCommandPaletteOpen(false); },
      keywords: 'offline replay fr-01 feature request 4890 upvotes prd-108',
    },

    // Roles Switcher Actions
    {
      id: 'role-all',
      title: 'Switch Role: All Lifecycle (Lead Perspective)',
      category: 'Roles',
      icon: <UserCheck className="h-4 w-4 text-stone-300" />,
      action: () => { setActiveRole('all'); setCommandPaletteOpen(false); showToast('Switched to All Lifecycle View', 'info'); },
      keywords: 'role switch all lead executive',
    },
    {
      id: 'role-pm',
      title: 'Switch Role: Product Manager',
      category: 'Roles',
      icon: <UserCheck className="h-4 w-4 text-ember-400" />,
      action: () => { setActiveRole('pm'); setCommandPaletteOpen(false); showToast('Switched to Product Manager View', 'info'); },
      keywords: 'role switch pm product strategy prd',
    },
    {
      id: 'role-designer',
      title: 'Switch Role: Design & UX',
      category: 'Roles',
      icon: <UserCheck className="h-4 w-4 text-purple-400" />,
      action: () => { setActiveRole('designer'); setCommandPaletteOpen(false); showToast('Switched to Design & UX View', 'info'); },
      keywords: 'role switch design ux validation figma',
    },
    {
      id: 'role-dev',
      title: 'Switch Role: Developer Workspace',
      category: 'Roles',
      icon: <UserCheck className="h-4 w-4 text-sky-400" />,
      action: () => { setActiveRole('dev'); setCommandPaletteOpen(false); showToast('Switched to Developer View', 'info'); },
      keywords: 'role switch dev engineer code kanban prompts',
    },
    {
      id: 'role-qa',
      title: 'Switch Role: QA Engineer & Gating',
      category: 'Roles',
      icon: <UserCheck className="h-4 w-4 text-emerald-400" />,
      action: () => { setActiveRole('qa'); setCommandPaletteOpen(false); showToast('Switched to QA Engineer View', 'info'); },
      keywords: 'role switch qa tests bugs release readiness',
    },
    {
      id: 'role-ops',
      title: 'Switch Role: Production Operations',
      category: 'Roles',
      icon: <UserCheck className="h-4 w-4 text-rose-400" />,
      action: () => { setActiveRole('ops'); setCommandPaletteOpen(false); showToast('Switched to Operations View', 'info'); },
      keywords: 'role switch ops incidents releases maintenance',
    },
    {
      id: 'role-memory',
      title: 'Switch Role: Second Brain & Memory OS',
      category: 'Roles',
      icon: <UserCheck className="h-4 w-4 text-amberGold-400" />,
      action: () => { setActiveRole('memory'); setCommandPaletteOpen(false); showToast('Switched to Project Memory OS', 'info'); },
      keywords: 'role switch second brain memory context adr notes',
    },

    // Quick Actions (filtered by active role lens)
    ...(isSectionAllowedForRole(activeRole, 'notes')
      ? [
          {
            id: 'action-quick-note',
            title: 'Capture Quick Note to Second Brain',
            category: 'Actions' as const,
            icon: <PenTool className="h-4 w-4 text-amberGold-400" />,
            action: () => { setActiveSection('notes'); setCommandPaletteOpen(false); showToast('Opened Second Brain Scratchpad', 'amber'); },
            keywords: 'create new quick capture note scratchpad',
          },
        ]
      : []),
    ...(isSectionAllowedForRole(activeRole, 'prompts')
      ? [
          {
            id: 'action-generate-prompt',
            title: 'Build AI Coding Context Prompt',
            category: 'Actions' as const,
            icon: <Zap className="h-4 w-4 text-ember-400" />,
            action: () => { setActiveSection('prompts'); setCommandPaletteOpen(false); showToast('Opened AI Prompt Builder', 'info'); },
            keywords: 'generate prompt context ai payload code',
          },
        ]
      : []),
    ...(isSectionAllowedForRole(activeRole, 'validation')
      ? [
          {
            id: 'action-inspect-validation',
            title: 'Inspect Live Component in Validation Studio',
            category: 'Actions' as const,
            icon: <CheckCircle className="h-4 w-4 text-emerald-400" />,
            action: () => { setActiveSection('validation'); setCommandPaletteOpen(false); showToast('Opened Validation Studio', 'info'); },
            keywords: 'validation studio inspect figma live build pins',
          },
        ]
      : []),

    // Workspaces Switcher
    ...workspaces.map((ws) => ({
      id: `ws-${ws.id}`,
      title: `Switch Workspace: ${ws.name} (${ws.code})`,
      category: 'Workspaces' as const,
      icon: <FolderKanban className="h-4 w-4 text-[#0070f3]" />,
      action: () => {
        switchWorkspace(ws.id);
        setCommandPaletteOpen(false);
      },
      keywords: `workspace project switch ${ws.code} ${ws.name} ${ws.platform} tenant`,
    })),

    // AI LLM Models Target Selection
    ...llmModels.map((model) => ({
      id: `model-${model.id}`,
      title: `Set AI Target: ${model.name} (${model.providerName})`,
      category: 'AI Models' as const,
      icon: <Cpu className="h-4 w-4 text-[#7928ca]" />,
      action: () => {
        setActiveLLMModel(model);
        if (isSectionAllowedForRole(activeRole, 'prompts')) {
          setActiveSection('prompts');
        }
        setCommandPaletteOpen(false);
      },
      keywords: `llm model ai target prompt token ${model.name} ${model.provider} ${model.tag}`,
    })),
  ], [
    activeRole,
    setActiveSection,
    setActiveRole,
    setCommandPaletteOpen,
    showToast,
    workspaces,
    switchWorkspace,
    llmModels,
    setActiveLLMModel,
    openMemoryDrawer,
  ]);

  const filteredItems = useMemo(() => {
    if (!query.trim()) return commandItems;
    const lower = query.toLowerCase();
    return commandItems.filter((item) =>
      item.title.toLowerCase().includes(lower) ||
      item.category.toLowerCase().includes(lower) ||
      (item.keywords && item.keywords.toLowerCase().includes(lower))
    );
  }, [commandItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Keyboard navigation
  useEffect(() => {
    if (!isCommandPaletteOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % filteredItems.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredItems[selectedIndex]) {
          filteredItems[selectedIndex].action();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCommandPaletteOpen, filteredItems, selectedIndex, setCommandPaletteOpen]);

  if (!isCommandPaletteOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-20 sm:pt-28">
      <div
        onClick={() => setCommandPaletteOpen(false)}
        className="fixed inset-0 bg-black/25 backdrop-blur-sm transition-opacity animate-fade-in"
      />

      <div className="relative w-full max-w-2xl overflow-hidden rounded-[16px] bg-white border border-[#ebebeb] shadow-[0px_8px_30px_rgba(0,0,0,0.12)] z-10 animate-scale-in">
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 border-b border-[#ebebeb] px-4 py-3.5 bg-white">
          <Search className="h-4 w-4 text-[#52525b] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search routes, actions, roles, or context... (⌘K)"
            autoFocus
            className="w-full bg-transparent text-sm sm:text-base text-[#18181b] placeholder-[#52525b] focus:outline-none font-sans"
          />
          <kbd className="hidden sm:inline-flex items-center rounded-[4px] border border-[#ebebeb] px-2 py-0.5 text-[11px] font-mono text-[#52525b] bg-[#fafafa]">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="max-h-[60vh] overflow-y-auto p-2 divide-y divide-[#f2f2f2]">
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#52525b]">
              No matching commands or views found for <span className="text-[#18181b] font-semibold">"{query}"</span>
            </div>
          ) : (
            filteredItems.map((item, index) => {
              const isSelected = index === selectedIndex;
              return (
                <div
                  key={item.id}
                  onClick={item.action}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`flex items-center justify-between rounded-[8px] px-3 py-2.5 cursor-pointer transition-colors duration-100 ${
                    isSelected
                      ? 'bg-[#f5f5f5] text-[#18181b]'
                      : 'text-[#3f3f46] hover:bg-[#fafafa]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-1.5 rounded-[6px] bg-[#fafafa] border border-[#ebebeb] text-[#18181b]">
                      {item.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate text-[#18181b]">{item.title}</p>
                      <span className="text-xs font-sans font-medium text-[#52525b]">
                        {item.category}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isSelected && (
                      <ArrowRight className="h-4 w-4 text-[#171717]" />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer info */}
        <div className="flex items-center justify-between border-t border-[#ebebeb] px-4 py-2.5 bg-[#fafafa] text-xs text-[#52525b] font-mono">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>ESC Close</span>
          </div>
          <span className="text-[#171717] font-medium">Dev Atlas</span>
        </div>
      </div>
    </div>
  );
};
