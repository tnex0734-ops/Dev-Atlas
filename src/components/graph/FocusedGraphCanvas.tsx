import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutGrid,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Scan,
  Table2,
} from 'lucide-react';
import {
  CodeGraph,
  CodeGraphEdge,
  CodeGraphNode,
  GraphEdgeType,
  GraphNodeType,
} from '../../types/graphTypes';

interface FocusedGraphCanvasProps {
  graph: CodeGraph;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  edgeFilter: GraphEdgeType | 'all';
  searchQuery: string;
  highlightedImpactIds?: Set<string>;
  seedIds?: Set<string>;
  isExplorerCollapsed?: boolean;
  onToggleExplorer?: () => void;
}

type GraphScopeMode = 'whole' | '1-hop' | '2-hop';

interface ScatterPoint {
  node: CodeGraphNode;
  x: number;
  y: number;
  radius: number;
  role: 'center' | 'caller' | 'dependency' | 'both' | 'cluster';
}

interface ClusterZone {
  name: string;
  count: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

const FOCUSED_WIDTH = 920;
const FOCUSED_HEIGHT = 560;
const WHOLE_WIDTH = 1640;
const WHOLE_HEIGHT = 1020;

const MAX_FOCUSED_NODES = 34;
const MAX_WHOLE_NODES = 420;

function nodeMonogram(node: CodeGraphNode): string {
  if (node.type === 'test') return 'TST';
  if (node.type === 'database') return 'DB';
  if (node.type === 'api' || node.type === 'package') return 'EXT';
  if (node.type === 'function' || node.type === 'method') return 'FN';
  if (node.type === 'class') return 'CLS';
  if (node.type === 'module') return 'MOD';
  if (node.sourcePath?.includes('/views/')) return 'UI';
  if (node.sourcePath?.includes('/context/')) return 'CTX';
  if (node.sourcePath?.includes('/services/')) return 'SVC';
  return 'FIL';
}

function shortNodeName(node: CodeGraphNode, maxLen = 18): string {
  const raw = node.label.replace(/\(\)$/, '');
  if (raw.length <= maxLen) return raw;
  return `${raw.slice(0, maxLen - 2)}..`;
}

function circlePalette(
  node: CodeGraphNode,
  isSelected: boolean,
  isSeed: boolean,
  isImpacted: boolean,
  isDirectNeighbor: boolean
): {
  fill: string;
  stroke: string;
  text: string;
  ring: string;
  tag: string;
} {
  if (isSelected || isSeed) {
    return {
      fill: '#18181B',
      stroke: '#FF6039',
      text: '#FFFFFF',
      ring: 'rgba(255, 96, 57, 0.24)',
      tag: 'Selected',
    };
  }
  if (isImpacted) {
    return {
      fill: '#FFF7ED',
      stroke: '#C2410C',
      text: '#9A3412',
      ring: 'rgba(194, 65, 12, 0.16)',
      tag: 'Impacted',
    };
  }
  if (node.type === 'test') {
    return {
      fill: '#ECFDF5',
      stroke: isDirectNeighbor ? '#065F46' : '#047857',
      text: '#065F46',
      ring: 'rgba(4, 120, 87, 0.12)',
      tag: 'Test',
    };
  }
  if (node.type === 'database' || node.type === 'api' || node.type === 'package') {
    return {
      fill: '#FEF3C7',
      stroke: '#B45309',
      text: '#78350F',
      ring: 'rgba(180, 83, 9, 0.12)',
      tag: 'External',
    };
  }
  if (node.type === 'function' || node.type === 'class' || node.type === 'method') {
    return {
      fill: '#EFF6FF',
      stroke: '#0369A1',
      text: '#0C4A6E',
      ring: 'rgba(3, 105, 161, 0.12)',
      tag: 'Symbol',
    };
  }
  return {
    fill: '#FFFFFF',
    stroke: isDirectNeighbor ? '#C2410C' : '#71717A',
    text: '#18181B',
    ring: 'rgba(24, 24, 27, 0.08)',
    tag: 'File',
  };
}

function isSymbolType(type: GraphNodeType): boolean {
  return type === 'function' || type === 'class' || type === 'method' || type === 'module';
}

function isBoundaryType(type: GraphNodeType): boolean {
  return type === 'database' || type === 'api' || type === 'package';
}

export const FocusedGraphCanvas: React.FC<FocusedGraphCanvasProps> = ({
  graph,
  selectedNodeId,
  onSelectNode,
  edgeFilter,
  searchQuery,
  highlightedImpactIds,
  seedIds,
  isExplorerCollapsed,
  onToggleExplorer,
}) => {
  const [viewMode, setViewMode] = useState<'graph' | 'table'>('graph');
  const [scopeMode, setScopeMode] = useState<GraphScopeMode>('whole');
  const [clusterFilter, setClusterFilter] = useState<string>('all');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragOverrides, setDragOverrides] = useState<Record<string, { x: number; y: number }>>({});
  const [selectedEdge, setSelectedEdge] = useState<CodeGraphEdge | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [panStart, setPanStart] = useState<{
    clientX: number;
    clientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Scatter layer checkboxes
  const [includeFiles, setIncludeFiles] = useState(true);
  const [includeCallers, setIncludeCallers] = useState(true);
  const [includeDependencies, setIncludeDependencies] = useState(true);
  const [includeTests, setIncludeTests] = useState(true);
  const [includeSymbols, setIncludeSymbols] = useState(false);
  const [includeExternal, setIncludeExternal] = useState(true);
  const [showEdgeLabels, setShowEdgeLabels] = useState(false);

  const canvasWidth = scopeMode === 'whole' ? WHOLE_WIDTH : FOCUSED_WIDTH;
  const canvasHeight = scopeMode === 'whole' ? WHOLE_HEIGHT : FOCUSED_HEIGHT;
  const centerX = canvasWidth / 2;
  const centerY = canvasHeight / 2;

  const centerNode = useMemo(() => {
    if (selectedNodeId) {
      const found = graph.nodes.find((n) => n.id === selectedNodeId);
      if (found) return found;
    }
    return graph.nodes.find((n) => n.type === 'file') || graph.nodes[0] || null;
  }, [graph.nodes, selectedNodeId]);

  const clusterOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of graph.nodes) {
      if (n.type !== 'file' && n.type !== 'test' && !isBoundaryType(n.type) && !includeSymbols) {
        continue;
      }
      const name = n.communityName || 'Workspace Root';
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    return Array.from(counts.entries()).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
    );
  }, [graph.nodes, includeSymbols]);

  useEffect(() => {
    setDragOverrides({});
    setSelectedEdge(null);
  }, [centerNode?.id, graph.projectId, scopeMode, clusterFilter]);

  useEffect(() => {
    if (clusterFilter !== 'all' && !clusterOptions.some(([name]) => name === clusterFilter)) {
      setClusterFilter('all');
    }
  }, [clusterFilter, clusterOptions]);

  useEffect(() => {
    if (!isFullscreen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isFullscreen]);

  const degreeMap = useMemo(() => {
    const dMap = new Map<string, number>();
    for (const e of graph.edges) {
      dMap.set(e.sourceNodeId, (dMap.get(e.sourceNodeId) || 0) + 1);
      dMap.set(e.targetNodeId, (dMap.get(e.targetNodeId) || 0) + 1);
    }
    return dMap;
  }, [graph.edges]);

  // Compute visible nodes and edges respecting scopeMode + layer checkboxes
  const { visibleNodes, totalEligibleCount, visibleEdges, roleMap, directNeighborIds } = useMemo(() => {
    if (!centerNode) {
      return {
        visibleNodes: [] as CodeGraphNode[],
        totalEligibleCount: 0,
        visibleEdges: [] as CodeGraphEdge[],
        roleMap: new Map<string, ScatterPoint['role']>(),
        directNeighborIds: new Set<string>(),
      };
    }

    const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
    const activeEdges =
      edgeFilter === 'all' ? graph.edges : graph.edges.filter((e) => e.type === edgeFilter);

    const directNeighbors = new Set<string>();
    for (const e of activeEdges) {
      if (e.sourceNodeId === centerNode.id) directNeighbors.add(e.targetNodeId);
      if (e.targetNodeId === centerNode.id) directNeighbors.add(e.sourceNodeId);
    }

    const passesLayerCheckboxes = (n: CodeGraphNode, forceCenter = true): boolean => {
      if (forceCenter && n.id === centerNode.id) return true;
      if (n.type === 'test') return includeTests;
      if (isSymbolType(n.type)) return includeSymbols;
      if (isBoundaryType(n.type)) return includeExternal;
      return includeFiles;
    };

    if (scopeMode === 'whole') {
      const searchLower = searchQuery.trim().toLowerCase();
      const eligible = graph.nodes.filter((n) => {
        if (clusterFilter !== 'all' && (n.communityName || 'Workspace Root') !== clusterFilter) {
          return false;
        }
        return passesLayerCheckboxes(n, n.id === centerNode.id && clusterFilter === 'all');
      });

      // Rank so selected node, direct neighbors, search matches, files, and highest-degree hubs come first if capped
      const prioritized = [...eligible].sort((a, b) => {
        const score = (n: CodeGraphNode) => {
          let s = degreeMap.get(n.id) || 0;
          if (n.id === centerNode.id) s += 10000;
          if (directNeighbors.has(n.id)) s += 3000;
          if (
            searchLower &&
            (n.label.toLowerCase().includes(searchLower) ||
              (n.sourcePath || '').toLowerCase().includes(searchLower))
          ) {
            s += 2000;
          }
          if (n.type === 'file' || n.type === 'test') s += 500;
          return s;
        };
        return score(b) - score(a);
      });

      const cappedNodes = prioritized.slice(0, MAX_WHOLE_NODES);
      const cappedSet = new Set(cappedNodes.map((n) => n.id));
      const rMap = new Map<string, ScatterPoint['role']>();
      for (const n of cappedNodes) {
        rMap.set(n.id, n.id === centerNode.id ? 'center' : 'cluster');
      }
      const vEdges = activeEdges.filter(
        (e) => cappedSet.has(e.sourceNodeId) && cappedSet.has(e.targetNodeId)
      );

      return {
        visibleNodes: cappedNodes,
        totalEligibleCount: eligible.length,
        visibleEdges: vEdges,
        roleMap: rMap,
        directNeighborIds: directNeighbors,
      };
    }

    // Neighborhood modes (1-hop / 2-hop)
    const hops = scopeMode === '2-hop' ? 2 : 1;
    const callerVisited = new Set<string>([centerNode.id]);
    const depVisited = new Set<string>([centerNode.id]);

    if (includeCallers) {
      let frontier = [centerNode.id];
      for (let h = 0; h < hops; h += 1) {
        const next: string[] = [];
        for (const id of frontier) {
          for (const e of activeEdges) {
            if (e.targetNodeId === id && !callerVisited.has(e.sourceNodeId)) {
              const cand = nodeMap.get(e.sourceNodeId);
              if (!cand || !passesLayerCheckboxes(cand)) continue;
              callerVisited.add(e.sourceNodeId);
              next.push(e.sourceNodeId);
            }
          }
        }
        frontier = next.slice(0, 22);
      }
    }

    if (includeDependencies) {
      let frontier = [centerNode.id];
      for (let h = 0; h < hops; h += 1) {
        const next: string[] = [];
        for (const id of frontier) {
          for (const e of activeEdges) {
            if (e.sourceNodeId === id && !depVisited.has(e.targetNodeId)) {
              const cand = nodeMap.get(e.targetNodeId);
              if (!cand || !passesLayerCheckboxes(cand)) continue;
              depVisited.add(e.targetNodeId);
              next.push(e.targetNodeId);
            }
          }
        }
        frontier = next.slice(0, 22);
      }
    }

    const rMap = new Map<string, ScatterPoint['role']>();
    rMap.set(centerNode.id, 'center');

    const unionIds = Array.from(new Set<string>([centerNode.id, ...callerVisited, ...depVisited]));
    const cappedIds = unionIds.slice(0, MAX_FOCUSED_NODES);
    const cappedSet = new Set(cappedIds);

    const vNodes = cappedIds
      .map((id) => nodeMap.get(id))
      .filter((n): n is CodeGraphNode => Boolean(n));

    for (const n of vNodes) {
      if (n.id === centerNode.id) continue;
      const isCaller = callerVisited.has(n.id);
      const isDep = depVisited.has(n.id);
      rMap.set(n.id, isCaller && isDep ? 'both' : isCaller ? 'caller' : 'dependency');
    }

    const vEdges = activeEdges.filter(
      (e) => cappedSet.has(e.sourceNodeId) && cappedSet.has(e.targetNodeId)
    );

    return {
      visibleNodes: vNodes,
      totalEligibleCount: unionIds.length,
      visibleEdges: vEdges,
      roleMap: rMap,
      directNeighborIds: directNeighbors,
    };
  }, [
    centerNode,
    graph.nodes,
    graph.edges,
    edgeFilter,
    scopeMode,
    clusterFilter,
    searchQuery,
    degreeMap,
    includeFiles,
    includeCallers,
    includeDependencies,
    includeTests,
    includeSymbols,
    includeExternal,
  ]);

  // Compute spatial points & cluster zones
  const { scatterPoints, clusterZones } = useMemo(() => {
    if (!centerNode) {
      return { scatterPoints: [] as ScatterPoint[], clusterZones: [] as ClusterZone[] };
    }

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    // Whole Graph Mode: Clean subsystem-clustered constellation across the canvas
    if (scopeMode === 'whole') {
      const grouped = new Map<string, CodeGraphNode[]>();
      for (const n of visibleNodes) {
        const key = n.communityName || 'Workspace Root';
        const arr = grouped.get(key) || [];
        arr.push(n);
        grouped.set(key, arr);
      }

      const clusters = Array.from(grouped.entries()).sort(
        (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])
      );
      const k = clusters.length;
      const cols = k <= 1 ? 1 : k === 2 ? 2 : k <= 6 ? 3 : 4;
      const rows = Math.max(1, Math.ceil(k / cols));

      const padX = 56;
      const padY = 58;
      const cellW = (WHOLE_WIDTH - padX * 2) / cols;
      const cellH = (WHOLE_HEIGHT - padY * 2) / rows;

      const zones: ClusterZone[] = [];
      const points: ScatterPoint[] = [];

      clusters.forEach(([clusterName, cNodes], cIdx) => {
        const row = Math.floor(cIdx / cols);
        const col = cIdx % cols;
        // Center partial last row cleanly
        const itemsInThisRow = row === rows - 1 ? k - row * cols : cols;
        const rowOffset = itemsInThisRow < cols ? ((cols - itemsInThisRow) * cellW) / 2 : 0;

        const cx = padX + rowOffset + (col + 0.5) * cellW;
        const cy = padY + (row + 0.5) * cellH;
        const rx = Math.max(85, cellW * 0.45);
        const ry = Math.max(75, cellH * 0.43);

        zones.push({ name: clusterName, count: cNodes.length, cx, cy, rx, ry });

        const localPts: ScatterPoint[] = cNodes.map((node, idx) => {
          const deg = degreeMap.get(node.id) || 0;
          const isSel = node.id === centerNode.id;
          const r = isSel
            ? 20
            : node.type === 'test'
              ? 10.5
              : isBoundaryType(node.type)
                ? 13.5
                : Math.min(16, 11 + Math.floor(deg / 12));

          const ratio = cNodes.length === 1 ? 0 : Math.sqrt((idx + 0.5) / cNodes.length);
          const theta = idx * goldenAngle + cIdx * 0.85;
          const usableRx = Math.max(20, rx - 30);
          const usableRy = Math.max(20, ry - 36);

          return {
            node,
            x: cx + Math.cos(theta) * usableRx * ratio,
            y: cy + 10 + Math.sin(theta) * usableRy * ratio,
            radius: r,
            role: isSel ? 'center' : 'cluster',
          };
        });

        // Intra-cluster minimum spacing relaxation so node circles don't stack
        const minSep = visibleNodes.length <= 45 ? 74 : 38;
        for (let iter = 0; iter < 18; iter += 1) {
          for (let i = 0; i < localPts.length; i += 1) {
            const a = localPts[i];
            for (let j = i + 1; j < localPts.length; j += 1) {
              const b = localPts[j];
              const dx = a.x - b.x;
              const dy = a.y - b.y;
              const dist = Math.hypot(dx, dy) || 0.5;
              if (dist < minSep) {
                const push = ((minSep - dist) / dist) * 0.25;
                a.x += dx * push;
                a.y += dy * push;
                b.x -= dx * push;
                b.y -= dy * push;
              }
            }
            a.x = Math.max(cx - rx + 24, Math.min(cx + rx - 24, a.x));
            a.y = Math.max(cy - ry + 34, Math.min(cy + ry - 18, a.y));
          }
        }

        points.push(...localPts);
      });

      const finalPoints = points.map((pt) => {
        const override = dragOverrides[pt.node.id];
        return override ? { ...pt, x: override.x, y: override.y } : pt;
      });

      return { scatterPoints: finalPoints, clusterZones: zones };
    }

    // Focused Mode (1-hop / 2-hop): Radial organic constellation centered on selected node
    const others = visibleNodes.filter((n) => n.id !== centerNode.id);
    const initial: ScatterPoint[] = [
      {
        node: centerNode,
        x: FOCUSED_WIDTH / 2,
        y: FOCUSED_HEIGHT / 2,
        radius: 30,
        role: 'center',
      },
    ];

    others.forEach((node, idx) => {
      const role = roleMap.get(node.id) || 'dependency';
      const degree = degreeMap.get(node.id) || 1;
      const r =
        node.type === 'test'
          ? 16
          : isBoundaryType(node.type)
            ? 18
            : Math.min(24, 17 + Math.floor(degree / 6));

      const frac = others.length > 0 ? idx / others.length : 0;
      let baseAngle = idx * goldenAngle + frac * 1.4;
      if (role === 'caller') {
        baseAngle = Math.PI + (idx % 2 === 0 ? 1 : -1) * (0.25 + (idx % 5) * 0.24);
      }
      if (role === 'dependency') {
        baseAngle = (idx % 2 === 0 ? 1 : -1) * (0.2 + (idx % 5) * 0.25);
      }

      const radialRing =
        role === 'both'
          ? 145
          : node.type === 'test'
            ? 220 + (idx % 2) * 35
            : 155 + (idx % 3) * 48;

      const x = FOCUSED_WIDTH / 2 + Math.cos(baseAngle) * radialRing * 1.32;
      const y = FOCUSED_HEIGHT / 2 + Math.sin(baseAngle) * radialRing * 0.92;

      initial.push({
        node,
        x: Math.max(85, Math.min(FOCUSED_WIDTH - 85, x)),
        y: Math.max(68, Math.min(FOCUSED_HEIGHT - 68, y)),
        radius: r,
        role,
      });
    });

    for (let iter = 0; iter < 36; iter += 1) {
      for (let i = 1; i < initial.length; i += 1) {
        const a = initial[i];
        const dcx = a.x - FOCUSED_WIDTH / 2;
        const dcy = a.y - FOCUSED_HEIGHT / 2;
        const distC = Math.hypot(dcx, dcy) || 1;
        if (distC < 125) {
          const push = (125 - distC) * 0.28;
          a.x += (dcx / distC) * push;
          a.y += (dcy / distC) * push;
        }

        for (let j = i + 1; j < initial.length; j += 1) {
          const b = initial[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const minSepX = 112;
          const minSepY = 72;
          if (Math.abs(dx) < minSepX && Math.abs(dy) < minSepY) {
            const pushX = (dx >= 0 ? 1 : -1) * (minSepX - Math.abs(dx)) * 0.22;
            const pushY = (dy >= 0 ? 1 : -1) * (minSepY - Math.abs(dy)) * 0.22;
            a.x += pushX;
            a.y += pushY;
            b.x -= pushX;
            b.y -= pushY;
          }
        }
        a.x = Math.max(86, Math.min(FOCUSED_WIDTH - 86, a.x));
        a.y = Math.max(62, Math.min(FOCUSED_HEIGHT - 62, a.y));
      }
    }

    const finalFocused = initial.map((pt) => {
      const override = dragOverrides[pt.node.id];
      return override ? { ...pt, x: override.x, y: override.y } : pt;
    });
    return { scatterPoints: finalFocused, clusterZones: [] as ClusterZone[] };
  }, [centerNode, scopeMode, visibleNodes, roleMap, degreeMap, dragOverrides]);

  const pointMap = useMemo(
    () => new Map(scatterPoints.map((p) => [p.node.id, p])),
    [scatterPoints]
  );

  // Connected nodes of hovered or selected node (makes dense whole-graph topology effortless to read)
  const activeFocusId = hoveredNodeId || centerNode?.id || null;
  const activeConnectedIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeFocusId) return set;
    set.add(activeFocusId);
    for (const e of visibleEdges) {
      if (e.sourceNodeId === activeFocusId) set.add(e.targetNodeId);
      if (e.targetNodeId === activeFocusId) set.add(e.sourceNodeId);
    }
    return set;
  }, [activeFocusId, visibleEdges]);

  const searchLower = searchQuery.trim().toLowerCase();

  const handleReset = () => {
    setClusterFilter('all');
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDragOverrides({});
    setSelectedEdge(null);
  };

  if (!centerNode) {
    return (
      <div className="rounded-xl border border-surface-border bg-white p-10 text-center text-sm text-ink-secondary">
        No files indexed yet. Click <strong>Rescan Code</strong> above to scan your project.
      </div>
    );
  }

  return (
    <>
      {isFullscreen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px]"
          onClick={() => setIsFullscreen(false)}
          aria-hidden="true"
        />
      )}

      <section
        aria-label="Knowledge Graph Canvas"
        className={
          isFullscreen
            ? 'fixed inset-3 sm:inset-5 z-50 rounded-2xl border border-surface-border bg-white flex flex-col shadow-2xl overflow-hidden'
            : 'rounded-xl border border-surface-border bg-white flex flex-col min-h-[600px] shadow-xs'
        }
      >
        {/* Top Bar: Whole Graph / Neighborhood Switch, Subsystem Filter, Zoom & Full Screen */}
        <div className="border-b border-surface-border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-[#FAF7F2] rounded-t-xl">
          <div className="flex flex-wrap items-center gap-2">
            {onToggleExplorer && !isFullscreen && (
              <button
                type="button"
                onClick={onToggleExplorer}
                className="rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-primary hover:border-[#C2410C] cursor-pointer"
              >
                {isExplorerCollapsed ? 'Show file list' : 'Hide file list'}
              </button>
            )}

            <div className="inline-flex rounded-lg border border-surface-border bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setScopeMode('whole');
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  scopeMode === 'whole'
                    ? 'bg-[#18181b] text-white'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Whole graph
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeMode('1-hop');
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  scopeMode === '1-hop'
                    ? 'bg-[#18181b] text-white'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Direct links
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeMode('2-hop');
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  scopeMode === '2-hop'
                    ? 'bg-[#18181b] text-white'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                2nd-degree links
              </button>
            </div>

            {scopeMode === 'whole' && clusterOptions.length > 1 && (
              <select
                value={clusterFilter}
                onChange={(e) => {
                  setClusterFilter(e.target.value);
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                aria-label="Filter by subsystem cluster"
                className="rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-xs font-medium text-ink-primary focus:outline-none focus:ring-2 focus:ring-[#C2410C]"
              >
                <option value="all">All subsystems ({clusterOptions.length})</option>
                {clusterOptions.map(([name, cnt]) => (
                  <option key={name} value={name}>
                    {name} ({cnt})
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {viewMode === 'graph' && (
              <>
                <button
                  type="button"
                  aria-label="Zoom out graph"
                  onClick={() => setZoom((z) => Math.max(0.35, +(z - 0.15).toFixed(2)))}
                  className="rounded-lg border border-surface-border bg-white p-1.5 text-ink-secondary hover:text-ink-primary cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="font-mono text-[11px] text-ink-secondary min-w-[38px] text-center tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="Zoom in graph"
                  onClick={() => setZoom((z) => Math.min(2.6, +(z + 0.15).toFixed(2)))}
                  className="rounded-lg border border-surface-border bg-white p-1.5 text-ink-secondary hover:text-ink-primary cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Fit graph to view"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  title="Fit graph"
                  className="rounded-lg border border-surface-border bg-white p-1.5 text-ink-secondary hover:text-ink-primary cursor-pointer"
                >
                  <Scan className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsFullscreen((f) => !f)}
                  aria-label={isFullscreen ? 'Exit full screen' : 'Expand graph full screen'}
                  className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-primary hover:border-[#C2410C] cursor-pointer"
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Exit full screen</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Full screen</span>
                    </>
                  )}
                </button>
              </>
            )}

            <div className="flex rounded-lg border border-surface-border bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('graph')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  viewMode === 'graph' ? 'bg-[#18181b] text-white' : 'text-ink-secondary'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Scatter Graph</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  viewMode === 'table' ? 'bg-[#18181b] text-white' : 'text-ink-secondary'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Table ({visibleNodes.length})</span>
              </button>
            </div>
          </div>
        </div>

        {/* Include/Exclude Checkboxes Bar */}
        <div
          role="group"
          aria-label="Include in graph checkboxes"
          className="border-b border-surface-border bg-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex flex-wrap items-center gap-3.5">
            <span className="font-semibold text-ink-secondary">Include:</span>
            <label className="inline-flex items-center gap-1.5 text-ink-primary cursor-pointer">
              <input
                type="checkbox"
                checked={includeFiles}
                onChange={(e) => setIncludeFiles(e.target.checked)}
                className="accent-[#18181b] rounded"
              />
              <span>Files</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-ink-primary cursor-pointer">
              <input
                type="checkbox"
                checked={includeTests}
                onChange={(e) => setIncludeTests(e.target.checked)}
                className="accent-[#047857] rounded"
              />
              <span>Tests</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-ink-primary cursor-pointer">
              <input
                type="checkbox"
                checked={includeExternal}
                onChange={(e) => setIncludeExternal(e.target.checked)}
                className="accent-[#B45309] rounded"
              />
              <span>APIs & DB</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-ink-primary cursor-pointer">
              <input
                type="checkbox"
                checked={includeSymbols}
                onChange={(e) => setIncludeSymbols(e.target.checked)}
                className="accent-[#0369A1] rounded"
              />
              <span>Functions</span>
            </label>
            {scopeMode !== 'whole' && (
              <>
                <label className="inline-flex items-center gap-1.5 text-ink-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeCallers}
                    onChange={(e) => setIncludeCallers(e.target.checked)}
                    className="accent-[#18181b] rounded"
                  />
                  <span>Used by</span>
                </label>
                <label className="inline-flex items-center gap-1.5 text-ink-primary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeDependencies}
                    onChange={(e) => setIncludeDependencies(e.target.checked)}
                    className="accent-[#18181b] rounded"
                  />
                  <span>Imports</span>
                </label>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isFullscreen && (
              <span className="font-mono text-[11px] text-ink-primary bg-[#FAF7F2] border border-surface-border rounded px-2 py-0.5">
                Selected: <strong>{centerNode.label}</strong>
              </span>
            )}
            <label className="inline-flex items-center gap-1.5 text-ink-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={showEdgeLabels}
                onChange={(e) => setShowEdgeLabels(e.target.checked)}
                className="accent-[#C2410C] rounded"
              />
              <span>Show link labels</span>
            </label>
          </div>
        </div>

        {/* Interactive Circle Scatter Constellation Canvas OR Table */}
        {viewMode === 'graph' ? (
          <div className="relative flex-1 bg-[#FAF7F2]/40 overflow-hidden select-none flex flex-col">
            <svg
              viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
              className={`w-full ${
                isFullscreen ? 'flex-1 min-h-0' : 'h-[540px]'
              } cursor-grab active:cursor-grabbing`}
              role="img"
              aria-label={`Scatter dependency graph centered on ${centerNode.label}${
                scopeMode === 'whole' ? ' (whole codebase)' : ''
              }`}
              onWheel={(e) => {
                if (!e.ctrlKey && !e.metaKey && !isFullscreen) return;
                e.preventDefault();
                const delta = e.deltaY > 0 ? -0.1 : 0.1;
                setZoom((z) => Math.max(0.35, Math.min(2.6, +(z + delta).toFixed(2))));
              }}
              onMouseDown={(e) => {
                if (e.target === e.currentTarget || (e.target as SVGElement).dataset?.bg === 'true') {
                  setPanStart({
                    clientX: e.clientX,
                    clientY: e.clientY,
                    origX: pan.x,
                    origY: pan.y,
                  });
                }
              }}
              onMouseMove={(e) => {
                if (draggingNodeId) {
                  const svg = e.currentTarget;
                  const rect = svg.getBoundingClientRect();
                  const svgX = ((e.clientX - rect.left) / rect.width) * canvasWidth;
                  const svgY = ((e.clientY - rect.top) / rect.height) * canvasHeight;
                  setDragOverrides((prev) => ({
                    ...prev,
                    [draggingNodeId]: {
                      x: (svgX - centerX - pan.x) / zoom + centerX,
                      y: (svgY - centerY - pan.y) / zoom + centerY,
                    },
                  }));
                } else if (panStart) {
                  setPan({
                    x: panStart.origX + (e.clientX - panStart.clientX) * (canvasWidth / 900),
                    y: panStart.origY + (e.clientY - panStart.clientY) * (canvasWidth / 900),
                  });
                }
              }}
              onMouseUp={() => {
                setDraggingNodeId(null);
                setPanStart(null);
              }}
              onMouseLeave={() => {
                setDraggingNodeId(null);
                setPanStart(null);
              }}
            >
              <defs>
                <pattern
                  id="scatter-dot-grid"
                  width="24"
                  height="24"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="2" cy="2" r="1" fill="#DED7CB" />
                </pattern>
                <marker
                  id="scatter-arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#78716C" />
                </marker>
                <marker
                  id="scatter-arrow-hot"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#C2410C" />
                </marker>
              </defs>

              <rect width={canvasWidth} height={canvasHeight} fill="url(#scatter-dot-grid)" data-bg="true" />

              <g
                transform={`translate(${centerX + pan.x}, ${centerY + pan.y}) scale(${zoom}) translate(-${centerX}, -${centerY})`}
              >
                {/* Neighborhood Rings (Focused mode) OR Subsystem Zone Halos (Whole graph mode) */}
                {scopeMode !== 'whole' ? (
                  <>
                    <circle
                      cx={centerX}
                      cy={centerY}
                      r="145"
                      fill="none"
                      stroke="#EAE3D7"
                      strokeWidth="1"
                      strokeDasharray="4 5"
                    />
                    <circle
                      cx={centerX}
                      cy={centerY}
                      r="245"
                      fill="none"
                      stroke="#EAE3D7"
                      strokeWidth="1"
                      strokeDasharray="4 5"
                    />
                  </>
                ) : (
                  clusterZones.map((zone) => {
                    const pillW = Math.min(zone.rx * 1.85, zone.name.length * 7.2 + 46);
                    return (
                      <g key={zone.name} className="pointer-events-none">
                        <rect
                          x={zone.cx - zone.rx}
                          y={zone.cy - zone.ry}
                          width={zone.rx * 2}
                          height={zone.ry * 2}
                          rx="22"
                          fill="#FFFFFF"
                          fillOpacity="0.62"
                          stroke="#E4DDD2"
                          strokeWidth="1.2"
                          strokeDasharray="5 5"
                        />
                        <rect
                          x={zone.cx - pillW / 2}
                          y={zone.cy - zone.ry - 11}
                          width={pillW}
                          height="22"
                          rx="11"
                          fill="#FAF7F2"
                          stroke="#D6CFC2"
                          strokeWidth="1"
                        />
                        <text
                          x={zone.cx}
                          y={zone.cy - zone.ry + 3.5}
                          textAnchor="middle"
                          className="fill-[#3F3F46] text-[10.5px] font-sans font-semibold"
                        >
                          {zone.name} · {zone.count}
                        </text>
                      </g>
                    );
                  })
                )}

                {/* Curved Edges (Background edges quiet in Whole Graph mode, focus edges bright) */}
                {visibleEdges.map((edge, idx) => {
                  const src = pointMap.get(edge.sourceNodeId);
                  const tgt = pointMap.get(edge.targetNodeId);
                  if (!src || !tgt) return null;

                  const touchesActive =
                    src.node.id === activeFocusId || tgt.node.id === activeFocusId;
                  const isHighlighted =
                    selectedEdge?.id === edge.id || touchesActive;

                  const dx = tgt.x - src.x;
                  const dy = tgt.y - src.y;
                  const dist = Math.hypot(dx, dy) || 1;

                  const sx = src.x + (dx / dist) * (src.radius + 2);
                  const sy = src.y + (dy / dist) * (src.radius + 2);
                  const ex = tgt.x - (dx / dist) * (tgt.radius + 6);
                  const ey = tgt.y - (dy / dist) * (tgt.radius + 6);

                  const bend = idx % 2 === 0 ? 16 : -16;
                  const cx = (sx + ex) / 2 - (dy / dist) * bend;
                  const cy = (sy + ey) / 2 + (dx / dist) * bend;

                  const baseOpacity =
                    scopeMode === 'whole'
                      ? isHighlighted
                        ? 0.92
                        : 0.14
                      : hoveredNodeId && !touchesActive
                        ? 0.25
                        : 0.84;

                  const strokeColor = isHighlighted
                    ? edge.type === 'tests'
                      ? '#047857'
                      : '#C2410C'
                    : edge.type === 'tests'
                      ? '#10B981'
                      : '#B8B0A4';

                  return (
                    <g
                      key={edge.id}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEdge(edge);
                      }}
                    >
                      <path
                        d={`M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={isHighlighted ? 2.1 : 1.1}
                        strokeOpacity={baseOpacity}
                        strokeDasharray={
                          edge.type === 'tests' || edge.extractionState === 'inferred'
                            ? '5 4'
                            : undefined
                        }
                        markerEnd={
                          isHighlighted
                            ? 'url(#scatter-arrow-hot)'
                            : scopeMode !== 'whole'
                              ? 'url(#scatter-arrow)'
                              : undefined
                        }
                      />
                      {(showEdgeLabels || selectedEdge?.id === edge.id) &&
                        (scopeMode !== 'whole' || isHighlighted) && (
                          <g
                            transform={`translate(${(sx + 2 * cx + ex) / 4}, ${(sy + 2 * cy + ey) / 4})`}
                          >
                            <rect
                              x="-24"
                              y="-9"
                              width="48"
                              height="16"
                              rx="4"
                              fill="#FFFFFF"
                              stroke="#E4DDD2"
                              strokeWidth="0.9"
                            />
                            <text
                              y="2"
                              textAnchor="middle"
                              className="fill-[#3F3F46] text-[9px] font-mono font-medium"
                            >
                              {edge.type}
                            </text>
                          </g>
                        )}
                    </g>
                  );
                })}

                {/* Circular Scatter Nodes + Legible Labels */}
                {scatterPoints.map((pt) => {
                  const { node, x, y, radius } = pt;
                  const isSelected = node.id === centerNode.id;
                  const isHovered = hoveredNodeId === node.id;
                  const isDirectNeighbor = directNeighborIds.has(node.id);
                  const isSeed = Boolean(seedIds?.has(node.id));
                  const isImpacted = Boolean(highlightedImpactIds?.has(node.id));
                  const matchesSearch =
                    searchLower.length > 0 &&
                    (node.label.toLowerCase().includes(searchLower) ||
                      (node.sourcePath || '').toLowerCase().includes(searchLower));
                  const dimmedInWhole =
                    scopeMode === 'whole' &&
                    searchLower.length > 0 &&
                    !matchesSearch &&
                    !isSelected;

                  const pal = circlePalette(node, isSelected, isSeed, isImpacted, isDirectNeighbor);
                  const showFullPill =
                    scopeMode !== 'whole' ||
                    visibleNodes.length <= 45 ||
                    isSelected ||
                    isHovered ||
                    matchesSearch ||
                    (isDirectNeighbor && zoom >= 0.85);

                  const labelText =
                    node.label.length > 24 ? `${node.label.slice(0, 22)}...` : node.label;
                  const compactText = shortNodeName(node, 15);
                  const subTag = isSelected
                    ? 'Current target'
                    : pt.role === 'caller'
                      ? 'Uses this'
                      : pt.role === 'both'
                        ? 'Mutual link'
                        : node.communityName || pal.tag;
                  const pillWidth = Math.max(82, labelText.length * 6.3 + 18);

                  const showCompactLabel =
                    !showFullPill &&
                    (zoom >= 1.15 ||
                      (node.type === 'file' && (degreeMap.get(node.id) || 0) >= 5) ||
                      isDirectNeighbor ||
                      isBoundaryType(node.type));

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${x}, ${y})`}
                      className="cursor-pointer"
                      opacity={dimmedInWhole ? 0.35 : 1}
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() =>
                        setHoveredNodeId((cur) => (cur === node.id ? null : cur))
                      }
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setDraggingNodeId(node.id);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectNode(node.id);
                      }}
                    >
                      {(isSelected ||
                        isImpacted ||
                        matchesSearch ||
                        isHovered ||
                        activeConnectedIds.has(node.id)) && (
                        <circle
                          r={radius + (isSelected || isHovered ? 6 : 3.5)}
                          fill={pal.ring}
                          stroke={matchesSearch ? '#C2410C' : 'none'}
                          strokeWidth={matchesSearch ? 1.5 : 0}
                        />
                      )}

                      <circle
                        r={radius}
                        fill={pal.fill}
                        stroke={pal.stroke}
                        strokeWidth={isSelected || isHovered ? 2.6 : 1.5}
                      />

                      {radius >= 12.5 && (
                        <text
                          y="3"
                          textAnchor="middle"
                          fill={pal.text}
                          className={`${
                            isSelected ? 'text-[10.5px]' : 'text-[8.5px]'
                          } font-sans font-bold tracking-tight pointer-events-none`}
                        >
                          {nodeMonogram(node)}
                        </text>
                      )}

                      {showFullPill && (
                        <g transform={`translate(0, ${radius + 14})`} className="pointer-events-none">
                          <rect
                            x={-pillWidth / 2}
                            y="-10"
                            width={pillWidth}
                            height="26"
                            rx="6"
                            fill="#FFFFFF"
                            fillOpacity="0.97"
                            stroke={isSelected ? '#18181B' : '#E4DDD2'}
                            strokeWidth={isSelected ? 1.3 : 0.9}
                          />
                          <text
                            y="2"
                            textAnchor="middle"
                            className="fill-[#18181B] text-[10.5px] font-sans font-semibold"
                          >
                            {labelText}
                          </text>
                          <text
                            y="12.5"
                            textAnchor="middle"
                            className="fill-[#52525B] text-[8.5px] font-sans"
                          >
                            {subTag}
                          </text>
                        </g>
                      )}

                      {showCompactLabel && (
                        <text
                          y={radius + 11}
                          textAnchor="middle"
                          className="fill-[#27272A] text-[9px] font-sans font-medium pointer-events-none"
                        >
                          {compactText}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Compact Legend, Whole Graph Count & Clicked Edge Provenance */}
            <div className="border-t border-surface-border bg-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3.5 text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-[#18181B] border-2 border-[#FF6039]" />
                  <strong className="text-ink-primary">
                    {scatterPoints.length}
                    {totalEligibleCount > scatterPoints.length ? ` / ${totalEligibleCount}` : ''} visible
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-white border-2 border-[#71717A]" />
                  File
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-[#ECFDF5] border-2 border-[#047857]" />
                  Test
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-[#FEF3C7] border-2 border-[#B45309]" />
                  API / DB
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-[#EFF6FF] border-2 border-[#0369A1]" />
                  Function
                </span>
              </div>

              {selectedEdge ? (
                <span className="font-mono text-[11px] text-[#C2410C] truncate max-w-md">
                  {selectedEdge.evidence ||
                    `${selectedEdge.sourceNodeId} -> ${selectedEdge.targetNodeId}`}
                </span>
              ) : (
                <span className="text-[11px] text-ink-muted">
                  Click any circle to inspect links · Drag canvas to pan · Use Full screen to inspect all clusters
                </span>
              )}
            </div>
          </div>
        ) : (
          /* Accessible Table View across all visible nodes (whole codebase or neighborhood) */
          <div className="overflow-auto p-4 max-h-[600px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-surface-border text-ink-secondary">
                  <th className="py-2 pr-3 font-semibold">Item</th>
                  <th className="py-2 pr-3 font-semibold">Subsystem / Role</th>
                  <th className="py-2 pr-3 font-semibold">Type</th>
                  <th className="py-2 pr-3 font-semibold">Location</th>
                  <th className="py-2 font-semibold">Focus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border/60">
                {visibleNodes.map((n) => {
                  const role = roleMap.get(n.id);
                  const roleLabel =
                    role === 'center'
                      ? 'Current target'
                      : role === 'caller'
                        ? 'Uses target'
                        : role === 'both'
                          ? 'Mutual link'
                          : role === 'cluster'
                            ? n.communityName || 'Workspace'
                            : 'Imported by target';
                  return (
                    <tr key={n.id} className="hover:bg-[#FAF7F2]">
                      <td className="py-2 pr-3 font-semibold text-ink-primary">{n.label}</td>
                      <td className="py-2 pr-3 text-ink-secondary">{roleLabel}</td>
                      <td className="py-2 pr-3 font-mono text-ink-secondary">{n.type}</td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-ink-muted">
                        {n.sourcePath || '-'}
                        {n.lineStart ? `:${n.lineStart}` : ''}
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectNode(n.id);
                            setViewMode('graph');
                          }}
                          className="rounded-md border border-surface-border bg-white px-2.5 py-1 text-xs font-semibold text-[#C2410C] hover:bg-orange-50 cursor-pointer"
                        >
                          Focus
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
};
