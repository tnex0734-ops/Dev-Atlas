import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Database,
  FileCode2,
  FlaskConical,
  FolderTree,
  FunctionSquare,
} from 'lucide-react';
import {
  CodeGraph,
  CodeGraphNode,
  GraphEdgeType,
  GraphNodeType,
} from '../../types/graphTypes';

interface RepositoryExplorerPanelProps {
  graph: CodeGraph;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  searchQuery: string;
  edgeFilter: GraphEdgeType | 'all';
  onEdgeFilterChange: (edge: GraphEdgeType | 'all') => void;
}

type NodeCategoryFilter = 'all' | 'file' | 'symbol' | 'test' | 'boundary';

const EDGE_FILTER_LABELS: Array<{ value: GraphEdgeType | 'all'; label: string }> = [
  { value: 'all', label: 'All connections' },
  { value: 'imports', label: 'Imports' },
  { value: 'calls', label: 'Function calls' },
  { value: 'tests', label: 'Tests' },
  { value: 'defines', label: 'Defines' },
  { value: 'uses', label: 'External uses' },
];

function nodeIcon(type: GraphNodeType) {
  if (type === 'test') {
    return <FlaskConical className="h-3.5 w-3.5 text-emerald-700 shrink-0" aria-hidden="true" />;
  }
  if (type === 'database' || type === 'api' || type === 'package') {
    return <Database className="h-3.5 w-3.5 text-[#B45309] shrink-0" aria-hidden="true" />;
  }
  if (type === 'function' || type === 'class' || type === 'method' || type === 'module') {
    return <FunctionSquare className="h-3.5 w-3.5 text-sky-700 shrink-0" aria-hidden="true" />;
  }
  return <FileCode2 className="h-3.5 w-3.5 text-ink-secondary shrink-0" aria-hidden="true" />;
}

export const RepositoryExplorerPanel: React.FC<RepositoryExplorerPanelProps> = ({
  graph,
  selectedNodeId,
  onSelectNode,
  searchQuery,
  edgeFilter,
  onEdgeFilterChange,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<NodeCategoryFilter>('file');
  const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({});

  const filteredNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return graph.nodes.filter((n) => {
      if (categoryFilter === 'file' && n.type !== 'file') return false;
      if (
        categoryFilter === 'symbol' &&
        n.type !== 'function' &&
        n.type !== 'class' &&
        n.type !== 'method' &&
        n.type !== 'module'
      ) {
        return false;
      }
      if (categoryFilter === 'test' && n.type !== 'test') return false;
      if (
        categoryFilter === 'boundary' &&
        n.type !== 'database' &&
        n.type !== 'api' &&
        n.type !== 'package'
      ) {
        return false;
      }

      if (!q) return true;
      return (
        n.label.toLowerCase().includes(q) ||
        (n.sourcePath || '').toLowerCase().includes(q) ||
        (n.symbol || '').toLowerCase().includes(q) ||
        (n.communityName || '').toLowerCase().includes(q)
      );
    });
  }, [graph.nodes, categoryFilter, searchQuery]);

  const moduleGroups = useMemo(() => {
    const map = new Map<string, CodeGraphNode[]>();
    for (const n of filteredNodes) {
      const mod = n.communityName || 'Workspace Root';
      const arr = map.get(mod) || [];
      arr.push(n);
      map.set(mod, arr);
    }
    return Array.from(map.entries())
      .map(([moduleName, nodes]) => ({
        moduleName,
        nodes: [...nodes].sort((a, b) => a.label.localeCompare(b.label)),
      }))
      .sort((a, b) => b.nodes.length - a.nodes.length || a.moduleName.localeCompare(b.moduleName));
  }, [filteredNodes]);

  const toggleModule = (modName: string) => {
    setCollapsedModules((prev) => ({ ...prev, [modName]: !prev[modName] }));
  };

  return (
    <aside
      aria-label="Files & Code Explorer"
      className="rounded-xl border border-surface-border bg-white flex flex-col max-h-[650px] shadow-xs"
    >
      <div className="border-b border-surface-border p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <FolderTree className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink-primary">Code Files</h2>
          </div>
          <span className="font-mono text-xs text-ink-secondary tabular-nums">
            {filteredNodes.length} items
          </span>
        </div>

        {/* Clean Single-Row Category Switch */}
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter items by type">
          {(
            [
              ['file', 'Files'],
              ['symbol', 'Functions'],
              ['test', 'Tests'],
              ['boundary', 'APIs'],
              ['all', 'All'],
            ] as Array<[NodeCategoryFilter, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCategoryFilter(id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                categoryFilter === id
                  ? 'bg-[#18181b] text-white'
                  : 'bg-[#FAF7F2] text-ink-secondary hover:text-ink-primary border border-surface-border'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <label htmlFor="edge-filter-select" className="text-xs font-medium text-ink-secondary">
            Link type
          </label>
          <select
            id="edge-filter-select"
            value={edgeFilter}
            onChange={(e) => onEdgeFilterChange(e.target.value as GraphEdgeType | 'all')}
            className="rounded-md border border-surface-border bg-[#FAF7F2] px-2 py-1 text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-[#C2410C]"
          >
            {EDGE_FILTER_LABELS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Grouped Module List */}
      <div className="overflow-y-auto p-2 space-y-1.5 flex-1">
        {moduleGroups.length === 0 ? (
          <div className="p-6 text-center text-xs text-ink-secondary">
            No items match "{searchQuery}".
          </div>
        ) : (
          moduleGroups.map((grp) => {
            const isCollapsed = Boolean(collapsedModules[grp.moduleName]) && !searchQuery.trim();
            return (
              <div key={grp.moduleName} className="rounded-lg border border-surface-border/70">
                <button
                  type="button"
                  onClick={() => toggleModule(grp.moduleName)}
                  aria-expanded={!isCollapsed}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left bg-[#FAF7F2] hover:bg-[#F3EDE3] rounded-t-lg text-xs font-semibold text-ink-primary cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    {isCollapsed ? (
                      <ChevronRight className="h-3.5 w-3.5 text-ink-secondary shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-ink-secondary shrink-0" />
                    )}
                    <span className="truncate">{grp.moduleName}</span>
                  </span>
                  <span className="font-mono text-[11px] text-ink-secondary tabular-nums shrink-0">
                    {grp.nodes.length}
                  </span>
                </button>

                {!isCollapsed && (
                  <ul className="divide-y divide-surface-border/50 max-h-56 overflow-y-auto">
                    {grp.nodes.slice(0, 60).map((node) => {
                      const isSelected = node.id === selectedNodeId;
                      return (
                        <li key={node.id}>
                          <button
                            type="button"
                            onClick={() => onSelectNode(node.id)}
                            className={`w-full text-left px-3 py-2 flex items-center gap-2 text-xs transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-orange-50 text-[#18181b] font-semibold border-l-2 border-[#C2410C]'
                                : 'hover:bg-[#FAF7F2] text-ink-primary'
                            }`}
                          >
                            {nodeIcon(node.type)}
                            <span className="min-w-0 flex-1 truncate">{node.label}</span>
                          </button>
                        </li>
                      );
                    })}
                    {grp.nodes.length > 60 && (
                      <li className="px-3 py-1.5 text-[11px] text-ink-muted">
                        +{grp.nodes.length - 60} more — use search to filter
                      </li>
                    )}
                  </ul>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
