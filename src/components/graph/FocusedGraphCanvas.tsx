import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutGrid,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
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

interface ScatterPoint {
  node: CodeGraphNode;
  x: number;
  y: number;
  radius: number;
  role: 'center' | 'caller' | 'dependency' | 'both';
}

const WIDTH = 920;
const HEIGHT = 560;
const CENTER_X = WIDTH / 2;
const CENTER_Y = HEIGHT / 2;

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

function circlePalette(
  node: CodeGraphNode,
  isSelected: boolean,
  isSeed: boolean,
  isImpacted: boolean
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
      ring: 'rgba(255, 96, 57, 0.22)',
      tag: 'Selected',
    };
  }
  if (isImpacted) {
    return {
      fill: '#FFF7ED',
      stroke: '#C2410C',
      text: '#9A3412',
      ring: 'rgba(194, 65, 12, 0.14)',
      tag: 'Impacted',
    };
  }
  if (node.type === 'test') {
    return {
      fill: '#ECFDF5',
      stroke: '#047857',
      text: '#065F46',
      ring: 'rgba(4, 120, 87, 0.10)',
      tag: 'Test',
    };
  }
  if (node.type === 'database' || node.type === 'api' || node.type === 'package') {
    return {
      fill: '#FEF3C7',
      stroke: '#B45309',
      text: '#78350F',
      ring: 'rgba(180, 83, 9, 0.10)',
      tag: 'External',
    };
  }
  if (node.type === 'function' || node.type === 'class' || node.type === 'method') {
    return {
      fill: '#EFF6FF',
      stroke: '#0369A1',
      text: '#0C4A6E',
      ring: 'rgba(3, 105, 161, 0.10)',
      tag: 'Symbol',
    };
  }
  return {
    fill: '#FFFFFF',
    stroke: '#71717A',
    text: '#18181B',
    ring: 'rgba(24, 24, 27, 0.07)',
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
  const [hops, setHops] = useState<1 | 2>(1);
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

  // Intuitive scatter checkboxes: developers check what should appear in the view
  const [includeCallers, setIncludeCallers] = useState(true);
  const [includeDependencies, setIncludeDependencies] = useState(true);
  const [includeTests, setIncludeTests] = useState(true);
  const [includeSymbols, setIncludeSymbols] = useState(false);
  const [includeExternal, setIncludeExternal] = useState(true);
  const [showEdgeLabels, setShowEdgeLabels] = useState(false);

  const centerNode = useMemo(() => {
    if (selectedNodeId) {
      const found = graph.nodes.find((n) => n.id === selectedNodeId);
      if (found) return found;
    }
    return graph.nodes.find((n) => n.type === 'file') || graph.nodes[0] || null;
  }, [graph.nodes, selectedNodeId]);

  useEffect(() => {
    setDragOverrides({});
    setSelectedEdge(null);
  }, [centerNode?.id, graph.projectId]);

  // Extract neighborhood respecting the user's checkboxes
  const { visibleNodes, visibleEdges, roleMap, degreeMap } = useMemo(() => {
    if (!centerNode) {
      return {
        visibleNodes: [] as CodeGraphNode[],
        visibleEdges: [] as CodeGraphEdge[],
        roleMap: new Map<string, ScatterPoint['role']>(),
        degreeMap: new Map<string, number>(),
      };
    }

    const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
    const activeEdges =
      edgeFilter === 'all' ? graph.edges : graph.edges.filter((e) => e.type === edgeFilter);

    const callerVisited = new Set<string>([centerNode.id]);
    const depVisited = new Set<string>([centerNode.id]);

    const passesLayerCheckboxes = (n: CodeGraphNode): boolean => {
      if (n.id === centerNode.id) return true;
      if (n.type === 'test') return includeTests;
      if (isSymbolType(n.type)) return includeSymbols;
      if (isBoundaryType(n.type)) return includeExternal;
      return true;
    };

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
        frontier = next.slice(0, 18);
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
        frontier = next.slice(0, 18);
      }
    }

    const rMap = new Map<string, ScatterPoint['role']>();
    rMap.set(centerNode.id, 'center');

    const unionIds = new Set<string>([centerNode.id, ...callerVisited, ...depVisited]);
    const cappedIds = Array.from(unionIds).slice(0, 28);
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

    const dMap = new Map<string, number>();
    for (const e of graph.edges) {
      dMap.set(e.sourceNodeId, (dMap.get(e.sourceNodeId) || 0) + 1);
      dMap.set(e.targetNodeId, (dMap.get(e.targetNodeId) || 0) + 1);
    }

    return {
      visibleNodes: vNodes,
      visibleEdges: vEdges,
      roleMap: rMap,
      degreeMap: dMap,
    };
  }, [
    centerNode,
    graph.nodes,
    graph.edges,
    edgeFilter,
    hops,
    includeCallers,
    includeDependencies,
    includeTests,
    includeSymbols,
    includeExternal,
  ]);

  // Deterministic organic 360-degree scatter constellation with iterative overlap relaxation
  const scatterPoints = useMemo<ScatterPoint[]>(() => {
    if (!centerNode) return [];
    const others = visibleNodes.filter((n) => n.id !== centerNode.id);

    const initial: ScatterPoint[] = [
      {
        node: centerNode,
        x: CENTER_X,
        y: CENTER_Y,
        radius: 30,
        role: 'center',
      },
    ];

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    others.forEach((node, idx) => {
      const role = roleMap.get(node.id) || 'dependency';
      const degree = degreeMap.get(node.id) || 1;
      const r = node.type === 'test' ? 16 : isBoundaryType(node.type) ? 18 : Math.min(24, 17 + Math.floor(degree / 6));

      // Spread callers somewhat left/upper-left, dependencies right/lower-right, tests outer ring, with organic scatter jitter
      const frac = others.length > 0 ? idx / others.length : 0;
      let baseAngle = idx * goldenAngle + frac * 1.4;
      if (role === 'caller') baseAngle = Math.PI + (idx % 2 === 0 ? 1 : -1) * (0.25 + (idx % 5) * 0.24);
      if (role === 'dependency') baseAngle = (idx % 2 === 0 ? 1 : -1) * (0.2 + (idx % 5) * 0.25);

      const radialRing =
        role === 'both'
          ? 145
          : node.type === 'test'
            ? 220 + (idx % 2) * 35
            : 155 + (idx % 3) * 48;

      const x = CENTER_X + Math.cos(baseAngle) * radialRing * 1.32;
      const y = CENTER_Y + Math.sin(baseAngle) * radialRing * 0.92;

      initial.push({
        node,
        x: Math.max(85, Math.min(WIDTH - 85, x)),
        y: Math.max(68, Math.min(HEIGHT - 68, y)),
        radius: r,
        role,
      });
    });

    // Light deterministic repulsion iterations so circles & pill labels never overlap
    for (let iter = 0; iter < 36; iter += 1) {
      for (let i = 1; i < initial.length; i += 1) {
        const a = initial[i];
        // Keep comfortable distance from center
        const dcx = a.x - CENTER_X;
        const dcy = a.y - CENTER_Y;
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
            const pushX = ((dx >= 0 ? 1 : -1) * (minSepX - Math.abs(dx))) * 0.22;
            const pushY = ((dy >= 0 ? 1 : -1) * (minSepY - Math.abs(dy))) * 0.22;
            a.x += pushX;
            a.y += pushY;
            b.x -= pushX;
            b.y -= pushY;
          }
        }
        a.x = Math.max(86, Math.min(WIDTH - 86, a.x));
        a.y = Math.max(62, Math.min(HEIGHT - 62, a.y));
      }
    }

    return initial.map((pt) => {
      const override = dragOverrides[pt.node.id];
      return override ? { ...pt, x: override.x, y: override.y } : pt;
    });
  }, [centerNode, visibleNodes, roleMap, degreeMap, dragOverrides]);

  const pointMap = useMemo(
    () => new Map(scatterPoints.map((p) => [p.node.id, p])),
    [scatterPoints]
  );

  const searchLower = searchQuery.trim().toLowerCase();

  const handleReset = () => {
    setHops(1);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDragOverrides({});
    setSelectedEdge(null);
  };

  if (!centerNode) {
    return (
      <div className="rounded-xl border border-surface-border bg-white p-10 text-center text-sm text-ink-secondary">
        No files indexed yet. Click <strong>Re-index Repository</strong> above to scan your project.
      </div>
    );
  }

  return (
    <section
      aria-label="Focused Dependency Graph"
      className="rounded-xl border border-surface-border bg-white flex flex-col min-h-[580px] shadow-xs"
    >
      {/* Top Bar: Plain-English Controls & View Switch */}
      <div className="border-b border-surface-border px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-[#FAF7F2] rounded-t-xl">
        <div className="flex flex-wrap items-center gap-2">
          {onToggleExplorer && (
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
              onClick={() => setHops(1)}
              className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                hops === 1 ? 'bg-[#18181b] text-white' : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              Direct links
            </button>
            <button
              type="button"
              onClick={() => setHops(2)}
              className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                hops === 2 ? 'bg-[#18181b] text-white' : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              2nd-degree links
            </button>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-lg border border-surface-border bg-white px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset view</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {viewMode === 'graph' && (
            <>
              <button
                type="button"
                aria-label="Zoom out graph"
                onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
                className="rounded-lg border border-surface-border bg-white p-1.5 text-ink-secondary hover:text-ink-primary cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Zoom in graph"
                onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}
                className="rounded-lg border border-surface-border bg-white p-1.5 text-ink-secondary hover:text-ink-primary cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Center graph"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="rounded-lg border border-surface-border bg-white p-1.5 text-ink-secondary hover:text-ink-primary cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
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
              <span>Table</span>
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
              checked={includeCallers}
              onChange={(e) => setIncludeCallers(e.target.checked)}
              className="accent-[#18181b] rounded"
            />
            <span>Used by (callers)</span>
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
        </div>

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

      {/* Interactive Circle Scatter Constellation Canvas OR Table */}
      {viewMode === 'graph' ? (
        <div className="relative flex-1 bg-[#FAF7F2]/40 overflow-hidden select-none">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="w-full h-[500px] cursor-grab active:cursor-grabbing"
            role="img"
            aria-label={`Scatter dependency graph centered on ${centerNode.label}`}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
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
                const svgX = ((e.clientX - rect.left) / rect.width) * WIDTH;
                const svgY = ((e.clientY - rect.top) / rect.height) * HEIGHT;
                setDragOverrides((prev) => ({
                  ...prev,
                  [draggingNodeId]: {
                    x: (svgX - CENTER_X - pan.x) / zoom + CENTER_X,
                    y: (svgY - CENTER_Y - pan.y) / zoom + CENTER_Y,
                  },
                }));
              } else if (panStart) {
                setPan({
                  x: panStart.origX + (e.clientX - panStart.clientX),
                  y: panStart.origY + (e.clientY - panStart.clientY),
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
            </defs>

            <rect width={WIDTH} height={HEIGHT} fill="url(#scatter-dot-grid)" />

            <g
              transform={`translate(${CENTER_X + pan.x}, ${CENTER_Y + pan.y}) scale(${zoom}) translate(-${CENTER_X}, -${CENTER_Y})`}
            >
              {/* Soft Orbit Guide Rings */}
              <circle
                cx={CENTER_X}
                cy={CENTER_Y}
                r="145"
                fill="none"
                stroke="#EAE3D7"
                strokeWidth="1"
                strokeDasharray="4 5"
              />
              <circle
                cx={CENTER_X}
                cy={CENTER_Y}
                r="245"
                fill="none"
                stroke="#EAE3D7"
                strokeWidth="1"
                strokeDasharray="4 5"
              />

              {/* Curved Edges */}
              {visibleEdges.map((edge, idx) => {
                const src = pointMap.get(edge.sourceNodeId);
                const tgt = pointMap.get(edge.targetNodeId);
                if (!src || !tgt) return null;

                const isHighlighted =
                  selectedEdge?.id === edge.id ||
                  hoveredNodeId === src.node.id ||
                  hoveredNodeId === tgt.node.id;

                const dx = tgt.x - src.x;
                const dy = tgt.y - src.y;
                const dist = Math.hypot(dx, dy) || 1;

                // Start/end precisely at circle borders
                const sx = src.x + (dx / dist) * (src.radius + 2);
                const sy = src.y + (dy / dist) * (src.radius + 2);
                const ex = tgt.x - (dx / dist) * (tgt.radius + 7);
                const ey = tgt.y - (dy / dist) * (tgt.radius + 7);

                // Subtle organic arc offset
                const bend = idx % 2 === 0 ? 18 : -18;
                const cx = (sx + ex) / 2 - (dy / dist) * bend;
                const cy = (sy + ey) / 2 + (dx / dist) * bend;

                const strokeColor =
                  isHighlighted
                    ? '#C2410C'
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
                      strokeWidth={isHighlighted ? 2.2 : 1.3}
                      strokeOpacity={hoveredNodeId && !isHighlighted ? 0.35 : 0.85}
                      strokeDasharray={
                        edge.type === 'tests' || edge.extractionState === 'inferred'
                          ? '5 4'
                          : undefined
                      }
                      markerEnd="url(#scatter-arrow)"
                    />
                    {(showEdgeLabels || selectedEdge?.id === edge.id) && (
                      <g transform={`translate(${(sx + 2 * cx + ex) / 4}, ${(sy + 2 * cy + ey) / 4})`}>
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

              {/* Circular Scatter Nodes + High-Contrast Label Pills */}
              {scatterPoints.map((pt) => {
                const { node, x, y, radius } = pt;
                const isSelected = node.id === centerNode.id;
                const isSeed = Boolean(seedIds?.has(node.id));
                const isImpacted = Boolean(highlightedImpactIds?.has(node.id));
                const matchesSearch =
                  searchLower.length > 0 &&
                  (node.label.toLowerCase().includes(searchLower) ||
                    (node.sourcePath || '').toLowerCase().includes(searchLower));

                const pal = circlePalette(node, isSelected, isSeed, isImpacted);
                const labelText =
                  node.label.length > 22 ? `${node.label.slice(0, 20)}...` : node.label;
                const subTag =
                  isSelected
                    ? 'Current target'
                    : pt.role === 'caller'
                      ? 'Uses this'
                      : pt.role === 'both'
                        ? 'Mutual link'
                        : pal.tag;
                const pillWidth = Math.max(76, labelText.length * 6.4 + 16);

                return (
                  <g
                    key={node.id}
                    transform={`translate(${x}, ${y})`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      setDraggingNodeId(node.id);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectNode(node.id);
                    }}
                  >
                    {/* Halo Ring for selected, search match, or hovered */}
                    {(isSelected || isImpacted || matchesSearch || hoveredNodeId === node.id) && (
                      <circle
                        r={radius + 6}
                        fill={pal.ring}
                        stroke={matchesSearch ? '#C2410C' : 'none'}
                        strokeWidth={matchesSearch ? 1.5 : 0}
                      />
                    )}

                    {/* Node Circle */}
                    <circle
                      r={radius}
                      fill={pal.fill}
                      stroke={pal.stroke}
                      strokeWidth={isSelected ? 2.8 : 1.8}
                    />

                    {/* Monogram Inside Circle */}
                    <text
                      y={isSelected ? '3' : '3'}
                      textAnchor="middle"
                      fill={pal.text}
                      className={`${
                        isSelected ? 'text-[11px]' : 'text-[9.5px]'
                      } font-sans font-bold tracking-tight pointer-events-none`}
                    >
                      {nodeMonogram(node)}
                    </text>

                    {/* Visible High-Contrast Label Pill Underneath */}
                    <g transform={`translate(0, ${radius + 14})`} className="pointer-events-none">
                      <rect
                        x={-pillWidth / 2}
                        y="-10"
                        width={pillWidth}
                        height="26"
                        rx="6"
                        fill="#FFFFFF"
                        fillOpacity="0.96"
                        stroke={isSelected ? '#18181B' : '#E4DDD2'}
                        strokeWidth={isSelected ? 1.2 : 0.9}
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
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Compact Legend & Optional Clicked Edge Provenance */}
          <div className="border-t border-surface-border bg-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-4 text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full bg-[#18181B] border-2 border-[#FF6039]" />
                <strong className="text-ink-primary">Selected ({scatterPoints.length} visible)</strong>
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
                Function / Class
              </span>
            </div>

            {selectedEdge ? (
              <span className="font-mono text-[11px] text-[#C2410C] truncate max-w-md">
                {selectedEdge.evidence ||
                  `${selectedEdge.sourceNodeId} -> ${selectedEdge.targetNodeId}`}
              </span>
            ) : (
              <span className="text-[11px] text-ink-muted">
                Click a circle to refocus · Drag nodes or background to pan
              </span>
            )}
          </div>
        </div>
      ) : (
        /* Accessible Table View */
        <div className="overflow-x-auto p-4">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-surface-border text-ink-secondary">
                <th className="py-2 pr-3 font-semibold">Item</th>
                <th className="py-2 pr-3 font-semibold">Relationship</th>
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
                        onClick={() => onSelectNode(n.id)}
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
  );
};
