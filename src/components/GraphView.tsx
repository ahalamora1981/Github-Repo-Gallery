import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph, { type LinkObject, type NodeObject } from 'force-graph';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CloudUpload,
  ExternalLink,
  EyeOff,
  Filter,
  GitBranch,
  Info,
  Loader2,
  Maximize2,
  Network,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { buildLocalGraphEdges } from '../services/localGraphBuilder';
import { useGallery } from '../store/useGalleryStore';
import type { GitHubRepo, GraphEdge, GraphMode, GraphRelationType } from '../types/github';
import { CATEGORY_PALETTE, formatCompactNumber, formatRelativeTime } from '../utils/format';
import { FilterDropdown } from './FilterDropdown';

interface GraphViewProps {
  onSelectRepo: (repo: GitHubRepo) => void;
  onOpenSettings: () => void;
}

interface CanvasNode extends NodeObject {
  id: string;
  repo: GitHubRepo;
  radius: number;
  color: string;
  primaryCategoryId: string;
  isFavorite: boolean;
  degree: number;
}

interface CanvasLink extends LinkObject<CanvasNode> {
  id: string;
  source: string | CanvasNode;
  target: string | CanvasNode;
  edge: GraphEdge;
}

interface RelationMeta {
  label: string;
  colorLight: string;
  colorDark: string;
  dashed?: number[];
  particles?: boolean;
}

const RELATION_META: Record<GraphRelationType, RelationMeta> = {
  alternative: {
    label: '同类竞品',
    colorLight: '#c26b6e',
    colorDark: '#e08b8f',
    dashed: [4, 3],
  },
  ecosystem: {
    label: '生态配套',
    colorLight: '#3f7a5c',
    colorDark: '#78be9a',
    particles: true,
  },
  complementary: {
    label: '上下游协同',
    colorLight: '#3c7a96',
    colorDark: '#73b8d6',
    particles: true,
  },
  evolution: {
    label: '技术演进',
    colorLight: '#7360a8',
    colorDark: '#aba0dc',
  },
  learning: {
    label: '学习对应',
    colorLight: '#b38739',
    colorDark: '#deb566',
    dashed: [2, 3],
  },
  note_ref: {
    label: '笔记关联',
    colorLight: '#2f6d52',
    colorDark: '#82d1aa',
    particles: true,
  },
  same_owner: {
    label: '同作者',
    colorLight: '#728d96',
    colorDark: '#8baeb9',
    dashed: [5, 3],
  },
  similar_topic: {
    label: '共同主题',
    colorLight: '#8ea396',
    colorDark: '#647d70',
  },
};

type GraphDensityTier = 'concise' | 'balanced' | 'panoramic';

interface GraphTierMeta {
  id: GraphDensityTier;
  label: string;
  description: string;
  minStrength: number;
}

const GRAPH_TIERS: GraphTierMeta[] = [
  {
    id: 'concise',
    label: '精简',
    description: '只留核心配套、一线竞品与强上下游（强度 ≥ 4）',
    minStrength: 4,
  },
  {
    id: 'balanced',
    label: '均衡',
    description: '完整呈现技术生态与工具链互联（强度 ≥ 3）',
    minStrength: 3,
  },
  {
    id: 'panoramic',
    label: '全景',
    description: '放宽至跨领域潜在组合与弱关联（强度 ≥ 2）',
    minStrength: 1,
  },
];

interface SlidingSegmentedProps<T extends string> {
  value: T;
  options: Array<{ id: T; label: string; title?: string }>;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel: string;
}

function SlidingSegmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  fullWidth = false,
  className = '',
  style,
  ariaLabel,
}: SlidingSegmentedProps<T>) {
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.id === value)
  );
  const count = options.length;
  const isMd = size === 'md';

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`relative grid p-1 rounded-[12px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] select-none ${
        isMd ? 'h-10' : 'h-9'
      } ${fullWidth ? 'w-full' : 'inline-grid'} ${className}`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`, ...style }}
    >
      {/* Animated sliding thumb */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-hairline)]/70"
        style={{
          width: `calc((100% - 8px) / ${count})`,
          transform: `translateX(${activeIdx * 100}%)`,
          transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
          boxShadow: '0 1px 3px rgba(20, 36, 27, 0.1)',
        }}
      />
      {options.map((opt) => {
        const isActive = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={isActive}
            title={opt.title}
            onClick={() => onChange(opt.id)}
            className={`relative z-10 inline-flex items-center justify-center h-full rounded-[8px] font-medium transition-colors duration-200 cursor-pointer ${
              isMd ? 'px-3 min-w-[72px] text-[13px]' : 'px-2.5 text-[12px]'
            } ${
              isActive
                ? 'text-[var(--accent)] font-semibold'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function getEndpointId(endpoint: string | number | CanvasNode | undefined): string {
  if (!endpoint) return '';
  if (typeof endpoint === 'string') return endpoint;
  if (typeof endpoint === 'number') return String(endpoint);
  return String(endpoint.id ?? '');
}

/**
 * Non-linear logarithmic radius mapping from GitHub stars -> [6.5px, 24.8px].
 * Preserves comfortable minimum size while keeping star tiers clearly distinguishable.
 */
function computeStarRadius(stars: number, minLog: number, maxLog: number): number {
  const val = Math.log10(Math.max(0, stars) + 10);
  const span = Math.max(1.5, maxLog - minLog);
  const t = Math.max(0, Math.min(1, (val - minLog) / span));
  return 6.5 + Math.pow(t, 1.2) * 18.3;
}

export const GraphView: React.FC<GraphViewProps> = ({ onSelectRepo, onOpenSettings }) => {
  const {
    theme,
    token,
    categories,
    repoCategories,
    collectionRepos,
    favoriteRepoSet,
    repoNotes,
    llmConfig,
    aiGraph,
    isAnalyzingGraph,
    graphProgress,
    graphError,
    dismissGraphError,
    analyzeAiGraph,
    cancelGraphAnalysis,
    clearAiGraph,
    syncGraphToGist,
  } = useGallery();

  const isDark = theme === 'dark';
  const hasLlmConfig = Boolean(
    llmConfig.baseUrl.trim() && llmConfig.apiKey.trim() && llmConfig.model.trim()
  );
  const hasAiEdges = Boolean(aiGraph && aiGraph.edges.length > 0);

  const [graphMode, setGraphMode] = useState<GraphMode>('blended');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedRelType, setSelectedRelType] = useState<GraphRelationType | 'all'>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [hideIsolated, setHideIsolated] = useState(false);
  const [densityTier, setDensityTier] = useState<GraphDensityTier>('balanced');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const filterPopoverRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const activeTierMeta = useMemo(
    () => GRAPH_TIERS.find((t) => t.id === densityTier) ?? GRAPH_TIERS[1],
    [densityTier]
  );
  const minStrength = activeTierMeta.minStrength;
  const activeFilterCount =
    (selectedCategoryId !== 'all' ? 1 : 0) +
    (selectedRelType !== 'all' ? 1 : 0) +
    (favoritesOnly ? 1 : 0) +
    (hideIsolated ? 1 : 0);

  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [legendExpanded, setLegendExpanded] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  useEffect(() => {
    if (!filterPopoverOpen && !moreMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (filterPopoverOpen && filterPopoverRef.current && !filterPopoverRef.current.contains(target)) {
        setFilterPopoverOpen(false);
      }
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFilterPopoverOpen(false);
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [filterPopoverOpen, moreMenuOpen]);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredLinkId, setHoveredLinkId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const graphInstanceRef = useRef<ForceGraph<CanvasNode, CanvasLink> | null>(null);
  const posMemoryRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const selectedNodeRef = useRef<string | null>(null);
  const hoveredNodeRef = useRef<string | null>(null);
  const hoveredLinkRef = useRef<string | null>(null);
  const neighborMapRef = useRef<Map<string, Set<string>>>(new Map());
  const themeDarkRef = useRef<boolean>(isDark);
  const visibleNodeCountRef = useRef<number>(0);

  selectedNodeRef.current = selectedNodeId;
  hoveredNodeRef.current = hoveredNodeId;
  hoveredLinkRef.current = hoveredLinkId;
  themeDarkRef.current = isDark;

  const repoByKey = useMemo(() => {
    const map = new Map<string, GitHubRepo>();
    collectionRepos.forEach((r) => map.set(r.full_name.toLowerCase(), r));
    return map;
  }, [collectionRepos]);

  const categoryById = useMemo(() => {
    const map = new Map(categories.map((c) => [c.id, c]));
    return map;
  }, [categories]);

  // Count repos not yet analyzed by AI for incremental CTA
  const unanalyzedCount = useMemo(() => {
    if (!aiGraph) return collectionRepos.length;
    const analyzed = new Set(aiGraph.analyzedRepos.map((k) => k.toLowerCase()));
    return collectionRepos.filter((r) => !analyzed.has(r.full_name.toLowerCase())).length;
  }, [aiGraph, collectionRepos]);

  // Layer 1: Instant zero-cost local metadata graph
  const localEdges = useMemo(
    () => buildLocalGraphEdges(collectionRepos, repoCategories, repoNotes),
    [collectionRepos, repoCategories, repoNotes]
  );

  // Combine AI + Local edges according to mode
  const activeEdges = useMemo(() => {
    const aiEdges = (aiGraph?.edges ?? []).filter(
      (e) => repoByKey.has(e.source) && repoByKey.has(e.target)
    );

    if (graphMode === 'ai') return aiEdges;
    if (graphMode === 'local') return localEdges;

    // Blended mode: AI semantic edges take precedence over local edges for the same pair
    const pairMap = new Map<string, GraphEdge>();
    for (const e of localEdges) {
      const pair = e.source < e.target ? `${e.source}::${e.target}` : `${e.target}::${e.source}`;
      pairMap.set(pair, e);
    }
    for (const e of aiEdges) {
      const pair = e.source < e.target ? `${e.source}::${e.target}` : `${e.target}::${e.source}`;
      pairMap.set(pair, e);
    }
    return Array.from(pairMap.values());
  }, [aiGraph, localEdges, graphMode, repoByKey]);

  // Filter nodes & edges for canvas rendering
  const { nodes, links, neighborMap, edgesByNode, activeRelTypes } = useMemo(() => {
    const filteredRepos = collectionRepos.filter((repo) => {
      const key = repo.full_name.toLowerCase();
      if (favoritesOnly && !favoriteRepoSet.has(key)) return false;
      if (selectedCategoryId !== 'all') {
        const cats = repoCategories[key] ?? [];
        if (selectedCategoryId === '__uncategorized__') {
          if (cats.length > 0) return false;
        } else if (!cats.includes(selectedCategoryId)) {
          return false;
        }
      }
      return true;
    });

    const allowedKeys = new Set(filteredRepos.map((r) => r.full_name.toLowerCase()));

    const filteredEdges = activeEdges.filter((e) => {
      if (!allowedKeys.has(e.source) || !allowedKeys.has(e.target)) return false;
      if (e.strength < minStrength) return false;
      if (selectedRelType !== 'all' && e.type !== selectedRelType) return false;
      return true;
    });

    const degMap = new Map<string, number>();
    const nMap = new Map<string, Set<string>>();
    const eByNode = new Map<string, GraphEdge[]>();
    const relTypeSet = new Set<GraphRelationType>();

    for (const e of filteredEdges) {
      relTypeSet.add(e.type);
      degMap.set(e.source, (degMap.get(e.source) ?? 0) + 1);
      degMap.set(e.target, (degMap.get(e.target) ?? 0) + 1);

      if (!nMap.has(e.source)) nMap.set(e.source, new Set());
      if (!nMap.has(e.target)) nMap.set(e.target, new Set());
      nMap.get(e.source)!.add(e.target);
      nMap.get(e.target)!.add(e.source);

      if (!eByNode.has(e.source)) eByNode.set(e.source, []);
      if (!eByNode.has(e.target)) eByNode.set(e.target, []);
      eByNode.get(e.source)!.push(e);
      eByNode.get(e.target)!.push(e);
    }

    const finalRepos = hideIsolated
      ? filteredRepos.filter((r) => (degMap.get(r.full_name.toLowerCase()) ?? 0) > 0)
      : filteredRepos;

    // Logarithmic bounds derived from actual visible collection for clearer tier separation
    const logs = finalRepos.map((r) => Math.log10(Math.max(0, r.stargazers_count) + 10));
    const minLog = logs.length ? Math.min(...logs) : 2.5;
    const maxLog = logs.length ? Math.max(minLog + 1.5, Math.max(...logs)) : 5.5;

    const canvasNodes: CanvasNode[] = finalRepos.map((repo) => {
      const key = repo.full_name.toLowerCase();
      const primaryCatId = repoCategories[key]?.[0] ?? '__uncategorized__';
      const cat = categoryById.get(primaryCatId);
      const color = cat ? CATEGORY_PALETTE[cat.color].dot : '#8da095';
      const prevPos = posMemoryRef.current.get(key);

      return {
        id: key,
        repo,
        radius: computeStarRadius(repo.stargazers_count, minLog, maxLog),
        color,
        primaryCategoryId: primaryCatId,
        isFavorite: favoriteRepoSet.has(key),
        degree: degMap.get(key) ?? 0,
        ...(prevPos ? { x: prevPos.x, y: prevPos.y } : {}),
      };
    });

    const finalNodeKeys = new Set(canvasNodes.map((n) => n.id));
    const canvasLinks: CanvasLink[] = filteredEdges
      .filter((e) => finalNodeKeys.has(e.source) && finalNodeKeys.has(e.target))
      .map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        edge,
      }));

    return {
      nodes: canvasNodes,
      links: canvasLinks,
      neighborMap: nMap,
      edgesByNode: eByNode,
      activeRelTypes: Array.from(relTypeSet),
    };
  }, [
    collectionRepos,
    favoritesOnly,
    favoriteRepoSet,
    selectedCategoryId,
    repoCategories,
    activeEdges,
    minStrength,
    selectedRelType,
    hideIsolated,
    categoryById,
  ]);

  neighborMapRef.current = neighborMap;
  visibleNodeCountRef.current = nodes.length;

  // Clear selection if selected node got filtered out
  useEffect(() => {
    if (selectedNodeId && !nodes.some((n) => n.id === selectedNodeId)) {
      setSelectedNodeId(null);
    }
  }, [selectedNodeId, nodes]);

  // Search suggestions inside visible graph nodes
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return nodes
      .filter(
        (n) =>
          n.repo.full_name.toLowerCase().includes(q) ||
          (n.repo.description ?? '').toLowerCase().includes(q) ||
          (n.repo.topics ?? []).some((t) => t.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [searchQuery, nodes]);

  const focusNodeOnCanvas = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    const fg = graphInstanceRef.current;
    if (!fg) return;
    const data = fg.graphData();
    const target = data.nodes.find((n) => n.id === nodeId);
    if (target && typeof target.x === 'number' && typeof target.y === 'number') {
      fg.centerAt(target.x, target.y, 480);
      const currentZoom = fg.zoom();
      if (currentZoom < 1.8) {
        fg.zoom(2.1, 480);
      }
    }
  }, []);

  // Initialize ForceGraph canvas instance once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const fg = new ForceGraph<CanvasNode, CanvasLink>(container);
    graphInstanceRef.current = fg;

    fg.nodeId('id')
      .backgroundColor('rgba(0,0,0,0)')
      .autoPauseRedraw(true)
      .cooldownTicks(180)
      .warmupTicks(40)
      .d3AlphaDecay(0.028)
      .d3VelocityDecay(0.32)
      .minZoom(0.25)
      .maxZoom(8)
      .linkHoverPrecision(6)
      .enableNodeDrag(true)
      .showPointerCursor((obj) => Boolean(obj))
      .nodeLabel(() => '')
      .linkLabel(() => '')
      .onRenderFramePre((ctx, globalScale) => {
        // Adaptive two-tier engineering grid (major hairlines + intersection crosshairs + minor dots)
        // Always adapts spacing to zoom level so the grid stays crisp and never disappears on wide views
        const dark = themeDarkRef.current;
        const dpr = window.devicePixelRatio || 1;
        const w = ctx.canvas.clientWidth || ctx.canvas.width / dpr;
        const h = ctx.canvas.clientHeight || ctx.canvas.height / dpr;
        if (w <= 0 || h <= 0) return;

        let minorStep = 24;
        while (minorStep * globalScale < 24) minorStep *= 2;
        while (minorStep * globalScale > 56) minorStep /= 2;
        const majorEvery = 4;
        const majorStep = minorStep * majorEvery;

        const topLeft = fg.screen2GraphCoords(0, 0);
        const bottomRight = fg.screen2GraphCoords(w, h);

        const startMajorIx = Math.floor(topLeft.x / majorStep);
        const endMajorIx = Math.ceil(bottomRight.x / majorStep);
        const startMajorIy = Math.floor(topLeft.y / majorStep);
        const endMajorIy = Math.ceil(bottomRight.y / majorStep);

        ctx.save();

        // 1. Major grid hairlines (~96px–220px apart on screen)
        ctx.beginPath();
        for (let ix = startMajorIx; ix <= endMajorIx; ix += 1) {
          const x = ix * majorStep;
          ctx.moveTo(x, topLeft.y);
          ctx.lineTo(x, bottomRight.y);
        }
        for (let iy = startMajorIy; iy <= endMajorIy; iy += 1) {
          const y = iy * majorStep;
          ctx.moveTo(topLeft.x, y);
          ctx.lineTo(bottomRight.x, y);
        }
        ctx.strokeStyle = dark ? 'rgba(138, 184, 158, 0.068)' : 'rgba(70, 115, 91, 0.072)';
        ctx.lineWidth = 1 / globalScale;
        ctx.stroke();

        // 2. Minor subdivision dots (skip major intersections where crosshairs live)
        const startMinorIx = Math.floor(topLeft.x / minorStep);
        const endMinorIx = Math.ceil(bottomRight.x / minorStep);
        const startMinorIy = Math.floor(topLeft.y / minorStep);
        const endMinorIy = Math.ceil(bottomRight.y / minorStep);
        const dotCount = (endMinorIx - startMinorIx + 1) * (endMinorIy - startMinorIy + 1);
        if (dotCount <= 6000) {
          const dotR = 0.9 / globalScale;
          ctx.beginPath();
          for (let ix = startMinorIx; ix <= endMinorIx; ix += 1) {
            const isMajorX = ix % majorEvery === 0;
            const x = ix * minorStep;
            for (let iy = startMinorIy; iy <= endMinorIy; iy += 1) {
              if (isMajorX && iy % majorEvery === 0) continue;
              const y = iy * minorStep;
              ctx.moveTo(x + dotR, y);
              ctx.arc(x, y, dotR, 0, Math.PI * 2);
            }
          }
          ctx.fillStyle = dark ? 'rgba(138, 184, 158, 0.135)' : 'rgba(70, 115, 91, 0.14)';
          ctx.fill();
        }

        // 3. Crisp micro-crosshairs (+) at major grid intersections
        const arm = 3.2 / globalScale;
        ctx.beginPath();
        for (let ix = startMajorIx; ix <= endMajorIx; ix += 1) {
          const x = ix * majorStep;
          for (let iy = startMajorIy; iy <= endMajorIy; iy += 1) {
            const y = iy * majorStep;
            ctx.moveTo(x - arm, y);
            ctx.lineTo(x + arm, y);
            ctx.moveTo(x, y - arm);
            ctx.lineTo(x, y + arm);
          }
        }
        ctx.strokeStyle = dark ? 'rgba(138, 184, 158, 0.21)' : 'rgba(70, 115, 91, 0.21)';
        ctx.lineWidth = 1 / globalScale;
        ctx.stroke();

        ctx.restore();
      })
      .nodeCanvasObject((node, ctx, globalScale) => {
        const x = node.x ?? 0;
        const y = node.y ?? 0;
        const r = node.radius || 10;
        const dark = themeDarkRef.current;
        const focusId = hoveredNodeRef.current ?? selectedNodeRef.current;
        const isFocused = focusId === node.id;
        const isSelected = selectedNodeRef.current === node.id;
        const isNeighbor = Boolean(focusId && neighborMapRef.current.get(focusId)?.has(node.id));
        const isDimmed = Boolean(focusId && !isFocused && !isNeighbor);

        ctx.save();
        ctx.globalAlpha = isDimmed ? 0.17 : 1;

        // Ambient glow for focused or selected node
        if (isFocused || isSelected) {
          ctx.beginPath();
          ctx.arc(x, y, r + 5.5, 0, Math.PI * 2);
          ctx.fillStyle = dark ? 'rgba(122, 176, 147, 0.22)' : 'rgba(70, 115, 91, 0.18)';
          ctx.fill();
        }

        // Golden halo for starred ("我的星标") repos
        if (node.isFavorite) {
          ctx.beginPath();
          ctx.arc(x, y, r + 2.6, 0, Math.PI * 2);
          ctx.strokeStyle = dark ? 'rgba(245, 198, 86, 0.85)' : 'rgba(217, 152, 24, 0.85)';
          ctx.lineWidth = 1.6 / Math.max(0.7, Math.sqrt(globalScale));
          ctx.stroke();
        }

        // Main node disc
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = node.color;
        ctx.fill();

        // Crisp rim stroke
        ctx.lineWidth = (isFocused || isSelected ? 2.4 : 1.4) / Math.max(0.7, Math.sqrt(globalScale));
        ctx.strokeStyle =
          isFocused || isSelected
            ? dark
              ? '#e6efe9'
              : '#1e2d24'
            : dark
              ? '#18201c'
              : '#ffffff';
        ctx.stroke();

        // Repo label below node (auto-decluttered when zoomed out on huge graphs)
        const showLabel =
          isFocused ||
          isSelected ||
          isNeighbor ||
          globalScale >= 0.85 ||
          (visibleNodeCountRef.current <= 80 && globalScale >= 0.5) ||
          r >= 19;

        if (showLabel) {
          const fontSize = Math.max(9.5, Math.min(13.5, 11.5 / Math.pow(globalScale, 0.35)));
          ctx.font = `${isFocused || isSelected ? '600' : '500'} ${fontSize}px "Plus Jakarta Sans", "Noto Sans SC", sans-serif`;
          const text = node.repo.name;
          const textWidth = ctx.measureText(text).width;
          const padX = 4;
          const padY = 1.8;
          const boxW = textWidth + padX * 2;
          const boxH = fontSize + padY * 2;
          const labelY = y + r + 4;

          // Subtle frosted pill behind label for clean contrast over links
          ctx.fillStyle =
            isFocused || isSelected
              ? dark
                ? 'rgba(29, 39, 34, 0.94)'
                : 'rgba(255, 255, 255, 0.94)'
              : dark
                ? 'rgba(19, 25, 22, 0.72)'
                : 'rgba(244, 247, 244, 0.78)';
          ctx.beginPath();
          ctx.roundRect(x - boxW / 2, labelY, boxW, boxH, 4);
          ctx.fill();

          if (isFocused || isSelected) {
            ctx.strokeStyle = dark ? 'rgba(122, 176, 147, 0.55)' : 'rgba(70, 115, 91, 0.45)';
            ctx.lineWidth = 0.8 / Math.max(0.7, Math.sqrt(globalScale));
            ctx.stroke();
          }

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle =
            isFocused || isSelected
              ? dark
                ? '#e6efe9'
                : '#1e2d24'
              : dark
                ? '#bfd0c5'
                : '#2d4034';
          ctx.fillText(text, x, labelY + boxH / 2 + 0.3);
        }

        ctx.restore();
      })
      .nodePointerAreaPaint((node, paintColor, ctx) => {
        const x = node.x ?? 0;
        const y = node.y ?? 0;
        const r = (node.radius || 10) + 5;
        ctx.fillStyle = paintColor;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      })
      .linkColor((link) => {
        const dark = themeDarkRef.current;
        const meta = RELATION_META[link.edge.type] ?? RELATION_META.similar_topic;
        const base = dark ? meta.colorDark : meta.colorLight;
        const focusId = hoveredNodeRef.current ?? selectedNodeRef.current;
        const sId = getEndpointId(link.source);
        const tId = getEndpointId(link.target);
        const isLinkHover = hoveredLinkRef.current === link.id;
        if (isLinkHover) return base;
        if (focusId) {
          const connected = sId === focusId || tId === focusId;
          return connected ? base : dark ? 'rgba(111, 133, 120, 0.08)' : 'rgba(127, 148, 135, 0.1)';
        }
        return link.edge.origin === 'ai' ? `${base}b8` : `${base}82`;
      })
      .linkWidth((link) => {
        const focusId = hoveredNodeRef.current ?? selectedNodeRef.current;
        const sId = getEndpointId(link.source);
        const tId = getEndpointId(link.target);
        const connected = focusId && (sId === focusId || tId === focusId);
        const isLinkHover = hoveredLinkRef.current === link.id;
        const base = 0.75 + link.edge.strength * 0.35;
        if (isLinkHover || connected) return base + 1.1;
        return base;
      })
      .linkLineDash((link) => {
        const meta = RELATION_META[link.edge.type];
        return meta?.dashed ?? null;
      })
      .linkDirectionalArrowLength((link) => (link.edge.directed ? 4.2 : 0))
      .linkDirectionalArrowRelPos(0.86)
      .linkDirectionalParticles((link) => {
        const focusId = hoveredNodeRef.current ?? selectedNodeRef.current;
        const sId = getEndpointId(link.source);
        const tId = getEndpointId(link.target);
        const meta = RELATION_META[link.edge.type];
        if (focusId && (sId === focusId || tId === focusId) && meta?.particles) {
          return 2;
        }
        return 0;
      })
      .linkDirectionalParticleWidth(2.6)
      .linkDirectionalParticleSpeed(0.0055)
      .linkCanvasObjectMode(() => 'after')
      .linkCanvasObject((link, ctx, globalScale) => {
        const focusId = hoveredNodeRef.current ?? selectedNodeRef.current;
        const sNode = link.source as CanvasNode;
        const tNode = link.target as CanvasNode;
        if (typeof sNode?.x !== 'number' || typeof tNode?.x !== 'number') return;

        const isConnected = Boolean(focusId && (sNode.id === focusId || tNode.id === focusId));
        const isLinkHover = hoveredLinkRef.current === link.id;

        // Hovered edge label is rendered crisp and opaque in onRenderFramePost above all nodes
        if (isLinkHover) return;
        // When a node is focused, hide unrelated edge labels completely to avoid visual clutter
        if (focusId && !isConnected) return;
        // When no node is focused, only whisper edge labels when deeply zoomed in
        if (!focusId && globalScale < 2.2) return;

        const text = link.edge.label;
        if (!text) return;

        // Offset label slightly away from the focused hub so fan-out labels separate cleanly
        const labelT = focusId === sNode.id ? 0.6 : focusId === tNode.id ? 0.4 : 0.5;
        const midX = sNode.x + (tNode.x - sNode.x) * labelT;
        const midY = sNode.y! + (tNode.y! - sNode.y!) * labelT;
        const dark = themeDarkRef.current;
        const meta = RELATION_META[link.edge.type] ?? RELATION_META.similar_topic;

        ctx.save();
        const fontSize = Math.max(8.5, Math.min(11, 10 / Math.pow(globalScale, 0.35)));
        ctx.font = `500 ${fontSize}px "Plus Jakarta Sans", "Noto Sans SC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = isConnected ? 0.36 : 0.24;
        ctx.fillStyle = dark ? meta.colorDark : meta.colorLight;
        ctx.fillText(text, midX, midY);
        ctx.restore();
      })
      .onRenderFramePost((ctx, globalScale) => {
        const hoverId = hoveredLinkRef.current;
        if (!hoverId) return;
        const hovered = (fg.graphData().links as CanvasLink[]).find((l) => l.id === hoverId);
        if (!hovered || !hovered.edge.label) return;

        const sNode = hovered.source as CanvasNode;
        const tNode = hovered.target as CanvasNode;
        if (typeof sNode?.x !== 'number' || typeof tNode?.x !== 'number') return;

        const focusId = hoveredNodeRef.current ?? selectedNodeRef.current;
        const labelT = focusId === sNode.id ? 0.6 : focusId === tNode.id ? 0.4 : 0.5;
        const midX = sNode.x + (tNode.x - sNode.x) * labelT;
        const midY = sNode.y! + (tNode.y! - sNode.y!) * labelT;
        const dark = themeDarkRef.current;
        const meta = RELATION_META[hovered.edge.type] ?? RELATION_META.similar_topic;
        const text = hovered.edge.label;

        ctx.save();
        const fontSize = Math.max(9, Math.min(11.5, 10.5 / Math.pow(globalScale, 0.35)));
        ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", "Noto Sans SC", sans-serif`;
        const w = ctx.measureText(text).width + 10;
        const h = fontSize + 5;

        ctx.fillStyle = dark ? 'rgba(24, 32, 28, 0.94)' : 'rgba(255, 255, 255, 0.94)';
        ctx.strokeStyle = dark ? `${meta.colorDark}aa` : `${meta.colorLight}aa`;
        ctx.lineWidth = 0.9 / Math.max(0.7, Math.sqrt(globalScale));
        ctx.beginPath();
        ctx.roundRect(midX - w / 2, midY - h / 2, w, h, 4.5);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = dark ? meta.colorDark : meta.colorLight;
        ctx.fillText(text, midX, midY + 0.3);
        ctx.restore();
      })
      .onNodeHover((node) => {
        hoveredNodeRef.current = node ? node.id : null;
        setHoveredNodeId(node ? node.id : null);
      })
      .onLinkHover((link) => {
        hoveredLinkRef.current = link ? link.id : null;
        setHoveredLinkId(link ? link.id : null);
      })
      .onNodeClick((node) => {
        setSelectedNodeId((prev) => (prev === node.id ? null : node.id));
      })
      .onNodeDragEnd((node) => {
        // Release pin so connected neighbors settle smoothly with organic physics
        node.fx = undefined;
        node.fy = undefined;
      })
      .onBackgroundClick(() => {
        setSelectedNodeId(null);
      })
      .onEngineStop(() => {
        const current = fg.graphData().nodes;
        for (const n of current) {
          if (typeof n.x === 'number' && typeof n.y === 'number') {
            posMemoryRef.current.set(n.id, { x: n.x, y: n.y });
          }
        }
      });

    // Tune physics forces for airy, non-overlapping clusters
    const chargeForce = fg.d3Force('charge');
    if (chargeForce && typeof chargeForce.strength === 'function') {
      chargeForce.strength(-360);
      if (typeof chargeForce.distanceMax === 'function') {
        chargeForce.distanceMax(460);
      }
    }
    const linkForce = fg.d3Force('link');
    if (linkForce && typeof linkForce.distance === 'function') {
      linkForce.distance((link: CanvasLink) => 154 - (link.edge?.strength ?? 3) * 11);
    }

    // Gentle category-based spatial clustering force
    let cachedNodes: CanvasNode[] = [];
    const clusterForce = (alpha: number) => {
      const catGroups = Array.from(new Set(cachedNodes.map((n) => n.primaryCategoryId)));
      const ringRadius = Math.min(290, 135 + catGroups.length * 18);
      const anchors = new Map<string, { x: number; y: number }>();
      catGroups.forEach((catId, idx) => {
        const angle = (idx / Math.max(1, catGroups.length)) * Math.PI * 2 - Math.PI / 2;
        anchors.set(catId, {
          x: Math.cos(angle) * ringRadius,
          y: Math.sin(angle) * ringRadius,
        });
      });

      const k = 0.045 * alpha;
      for (const node of cachedNodes) {
        if (typeof node.x !== 'number' || typeof node.y !== 'number') continue;
        const anchor = anchors.get(node.primaryCategoryId);
        if (!anchor) continue;
        node.vx = (node.vx ?? 0) + (anchor.x - node.x) * k;
        node.vy = (node.vy ?? 0) + (anchor.y - node.y) * k;
      }
    };
    clusterForce.initialize = (ns: CanvasNode[]) => {
      cachedNodes = ns;
    };
    fg.d3Force('cluster', clusterForce);

    // Gentle collision separation based on node radius
    const collideForce = () => {
      const pad = 26;
      for (let i = 0; i < cachedNodes.length; i += 1) {
        const a = cachedNodes[i];
        if (typeof a.x !== 'number' || typeof a.y !== 'number') continue;
        for (let j = i + 1; j < cachedNodes.length; j += 1) {
          const b = cachedNodes[j];
          if (typeof b.x !== 'number' || typeof b.y !== 'number') continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const minDist = (a.radius || 10) + (b.radius || 10) + pad;
          if (dist < minDist) {
            const push = ((minDist - dist) / dist) * 0.35;
            a.x -= dx * push;
            a.y -= dy * push;
            b.x += dx * push;
            b.y += dy * push;
          }
        }
      }
    };
    fg.d3Force('collide', collideForce);

    const resize = () => {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        fg.width(rect.width).height(rect.height);
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    return () => {
      ro.disconnect();
      fg._destructor();
      graphInstanceRef.current = null;
    };
  }, []);

  // Push updated graph data to ForceGraph
  const hasFittedRef = useRef(false);
  useEffect(() => {
    const fg = graphInstanceRef.current;
    if (!fg) return;

    fg.graphData({
      nodes: nodes.map((n) => ({ ...n })),
      links: links.map((l) => ({ ...l })),
    });

    if (!hasFittedRef.current && nodes.length > 0) {
      hasFittedRef.current = true;
      window.setTimeout(() => {
        graphInstanceRef.current?.zoomToFit(550, 64);
      }, 420);
    }
  }, [nodes, links]);

  // Trigger clean redraw on hover / selection / theme change without restarting physics
  useEffect(() => {
    const fg = graphInstanceRef.current;
    if (!fg) return;
    // Refresh color accessors while paused
    fg.nodeColor(fg.nodeColor());
  }, [selectedNodeId, hoveredNodeId, hoveredLinkId, isDark]);

  const selectedNode = useMemo(
    () => (selectedNodeId ? nodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [selectedNodeId, nodes]
  );

  const selectedNodeRelations = useMemo(() => {
    if (!selectedNodeId) return [];
    const list = edgesByNode.get(selectedNodeId) ?? [];
    return [...list]
      .sort((a, b) => {
        if (a.origin !== b.origin) return a.origin === 'ai' ? -1 : 1;
        return b.strength - a.strength;
      })
      .map((edge) => {
        const otherKey = edge.source === selectedNodeId ? edge.target : edge.source;
        return {
          edge,
          otherKey,
          otherRepo: repoByKey.get(otherKey) ?? null,
        };
      });
  }, [selectedNodeId, edgesByNode, repoByKey]);

  const handlePrimaryAiClick = () => {
    if (!hasLlmConfig) {
      onOpenSettings();
      return;
    }
    if (hasAiEdges && unanalyzedCount > 0) {
      void analyzeAiGraph('incremental');
    } else {
      void analyzeAiGraph('full');
    }
  };

  const handleFitView = () => {
    graphInstanceRef.current?.zoomToFit(450, 64);
  };

  const handleRelayout = () => {
    posMemoryRef.current.clear();
    const fg = graphInstanceRef.current;
    if (!fg) return;
    fg.d3ReheatSimulation();
    window.setTimeout(() => {
      graphInstanceRef.current?.zoomToFit(500, 64);
    }, 650);
  };

  const handleResetFilters = () => {
    setSelectedCategoryId('all');
    setSelectedRelType('all');
    setFavoritesOnly(false);
    setHideIsolated(false);
  };

  return (
    <div className="flex-1 min-h-0 overflow-hidden px-4 sm:px-8 lg:px-10 xl:px-12 py-4 bg-[var(--bg-canvas)]">
      <div
        className="relative w-full max-w-[1848px] mx-auto h-full rounded-[16px] border border-[var(--border-strong)]/70 overflow-hidden"
        style={{
          background: 'var(--bg-graph-stage)',
          boxShadow: 'var(--shadow-graph-stage)',
        }}
      >
        {/* Interactive Canvas */}
        <div ref={containerRef} className="w-full h-full" />

      {/* 1. Top-Left Floating Micro-Island: Source Switcher */}
      <div className="absolute left-4 top-4 z-20 w-[288px] sm:w-[308px]">
        <SlidingSegmented<GraphMode>
          ariaLabel="选择图谱关系来源"
          size="md"
          fullWidth
          className="bg-[var(--bg-subtle)]/95 backdrop-blur-md"
          style={{ boxShadow: 'var(--shadow-card-hover)' }}
          value={graphMode}
          onChange={setGraphMode}
          options={[
            { id: 'blended', label: '融合图谱' },
            {
              id: 'ai',
              label: hasAiEdges ? `AI (${aiGraph!.edges.length})` : 'AI 语义',
            },
            { id: 'local', label: `本地 (${localEdges.length})` },
          ]}
        />
      </div>

      {/* 2. Top-Right Unified Floating Command Bar: Search | Filter | AI Mining */}
      <div className="absolute right-4 top-4 z-30 w-[332px] max-w-[calc(100%-2rem)] flex flex-col items-end gap-2">
        <div
          ref={filterPopoverRef}
          className="relative z-30 w-full flex items-center h-10 rounded-[12px] bg-[var(--bg-surface)]/92 backdrop-blur-md border border-[var(--border-hairline)] p-1"
          style={{ boxShadow: 'var(--shadow-card-hover)' }}
        >
          {/* In-graph search to focus */}
          <div className="flex-1 min-w-0 flex items-center gap-1.5 h-8 px-2 rounded-[8px] focus-within:bg-[var(--bg-canvas)] transition-colors">
            <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => {
                setFilterPopoverOpen(false);
                setMoreMenuOpen(false);
                setSearchDropdownOpen(true);
              }}
              onBlur={() => window.setTimeout(() => setSearchDropdownOpen(false), 160)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setFilterPopoverOpen(false);
                setMoreMenuOpen(false);
                setSearchDropdownOpen(true);
              }}
              placeholder="定位仓库..."
              className="no-focus-ring w-full min-w-0 bg-transparent text-[12.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
                aria-label="清空搜索"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="h-4 w-px bg-[var(--border-hairline)] mx-1 shrink-0" />

          {/* Filter Popover Trigger */}
          <button
            type="button"
            onClick={() => {
              setSearchDropdownOpen(false);
              setMoreMenuOpen(false);
              setFilterPopoverOpen((v) => !v);
            }}
            aria-expanded={filterPopoverOpen}
            className={`h-8 px-2.5 rounded-[8px] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
              filterPopoverOpen || activeFilterCount > 0
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>筛选</span>
            {activeFilterCount > 0 && (
              <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-[10.5px] font-semibold inline-flex items-center justify-center tabular-nums leading-none">
                {activeFilterCount}
              </span>
            )}
          </button>

          <div className="h-4 w-px bg-[var(--border-hairline)] mx-1 shrink-0" />

          {/* AI Mining Dropdown Trigger */}
          <div ref={moreMenuRef} className="relative shrink-0">
            <button
              type="button"
              disabled={isAnalyzingGraph}
              onClick={() => {
                setSearchDropdownOpen(false);
                setFilterPopoverOpen(false);
                setMoreMenuOpen((v) => !v);
              }}
              aria-label="AI 挖掘"
              aria-expanded={moreMenuOpen}
              className={`h-8 px-2.5 rounded-[8px] text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait ${
                moreMenuOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--accent)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <span>{isAnalyzingGraph ? '挖掘中' : 'AI 挖掘'}</span>
              {!isAnalyzingGraph && hasLlmConfig && hasAiEdges && unanalyzedCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[10.5px] font-semibold tabular-nums leading-none">
                  +{unanalyzedCount}
                </span>
              )}
            </button>

            {moreMenuOpen && !isAnalyzingGraph && (
              <div
                className="absolute -right-1 top-full mt-3 w-56 rounded-[13px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-1.5 z-50 animate-modal-in space-y-0.5"
                style={{ boxShadow: 'var(--shadow-modal)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    handlePrimaryAiClick();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[8px] text-[12.5px] font-medium text-[var(--accent)] bg-[var(--accent-soft)]/70 hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {!hasLlmConfig
                      ? '配置模型并开始 AI 挖掘'
                      : hasAiEdges && unanalyzedCount > 0
                        ? `增量 AI 挖掘 (+${unanalyzedCount})`
                        : hasAiEdges
                          ? '重新 AI 挖掘'
                          : '开始 AI 深度挖掘'}
                  </span>
                </button>

                {hasLlmConfig && hasAiEdges && unanalyzedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      void analyzeAiGraph('full');
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[8px] text-[12.5px] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    <span>全量重新 AI 挖掘</span>
                  </button>
                )}

                <div className="my-1 border-t border-[var(--border-hairline)]" />

                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[8px] text-[12.5px] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  <span>模型与 API 设置</span>
                </button>

                {token && hasAiEdges && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      void syncGraphToGist();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[8px] text-[12.5px] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <CloudUpload className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    <span>同步图谱到 Gist</span>
                  </button>
                )}

                {hasAiEdges && (
                  <>
                    <div className="my-1 border-t border-[var(--border-hairline)]" />
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        clearAiGraph();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[8px] text-[12.5px] text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>清除 AI 关系缓存</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Search Autocomplete Dropdown (flush-aligned to Row 1 edges, above Row 2) */}
          {searchDropdownOpen && searchMatches.length > 0 && (
            <div
              className="absolute left-0 right-0 top-full mt-2 rounded-[13px] bg-[var(--bg-surface)] border border-[var(--border-strong)] py-1.5 z-50 animate-modal-in"
              style={{ boxShadow: 'var(--shadow-modal)' }}
            >
              {searchMatches.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    focusNodeOnCanvas(item.id);
                    setSearchDropdownOpen(false);
                    setSearchQuery('');
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-[var(--bg-subtle)] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-[12.5px] font-medium text-[var(--ink-primary)] truncate">
                      {item.repo.full_name}
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--ink-muted)] tabular-nums shrink-0">
                    ★ {formatCompactNumber(item.repo.stargazers_count)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Filter Popover (right-aligned to Row 1, above Row 2) */}
          {filterPopoverOpen && (
            <div
              className="absolute right-0 top-full mt-2 w-[276px] rounded-[15px] bg-[var(--bg-surface)]/98 backdrop-blur-md border border-[var(--border-strong)] p-4 space-y-3.5 z-50 animate-modal-in"
              style={{ boxShadow: 'var(--shadow-modal)' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[var(--ink-primary)]">
                  图谱筛选
                </span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="text-[12px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    重置全部
                  </button>
                )}
              </div>

              {/* Category + Relation Type Dropdowns */}
              <div className="grid grid-cols-1 gap-2.5">
                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-medium text-[var(--ink-muted)]">
                    仓库分类
                  </div>
                  <FilterDropdown
                    ariaLabel="按分类筛选节点"
                    fullWidth
                    value={selectedCategoryId}
                    onChange={setSelectedCategoryId}
                    icon={<Filter className="w-3.5 h-3.5" />}
                    options={[
                      { value: 'all', label: '全部分类' },
                      ...categories.map((cat) => ({
                        value: cat.id,
                        label: cat.name,
                        dotColor: (CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage).dot,
                      })),
                      { value: '__uncategorized__', label: '未分类', dotColor: '#8da095' },
                    ]}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-medium text-[var(--ink-muted)]">
                    关系类型
                  </div>
                  <FilterDropdown
                    ariaLabel="按关系类型筛选"
                    fullWidth
                    value={selectedRelType}
                    onChange={(val) => setSelectedRelType(val as GraphRelationType | 'all')}
                    icon={<GitBranch className="w-3.5 h-3.5" />}
                    options={[
                      { value: 'all', label: '全部关系' },
                      ...(Object.keys(RELATION_META) as GraphRelationType[]).map((rt) => ({
                        value: rt,
                        label: RELATION_META[rt].label,
                        dotColor: isDark
                          ? RELATION_META[rt].colorDark
                          : RELATION_META[rt].colorLight,
                      })),
                    ]}
                  />
                </div>
              </div>

              {/* Quick Toggles */}
              <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFavoritesOnly((v) => !v)}
                  className={`flex-1 h-8 px-2.5 rounded-[9px] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    favoritesOnly
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400'
                      : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${favoritesOnly ? 'fill-amber-400' : ''}`} />
                  <span>仅看星标</span>
                </button>

                <button
                  type="button"
                  onClick={() => setHideIsolated((v) => !v)}
                  className={`flex-1 h-8 px-2.5 rounded-[9px] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    hideIsolated
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
                      : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>隐藏孤立点</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Progress Pill (only shown while AI mining is actively running) */}
        {isAnalyzingGraph && (
          <div
            className="relative z-20 inline-flex items-center justify-between gap-2.5 max-w-[380px] h-10 px-3.5 rounded-[12px] bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--accent)]/35 text-[var(--accent)] text-[12.5px] font-medium"
            style={{ boxShadow: 'var(--shadow-card-hover)' }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span className="truncate">
                {graphProgress?.message || '正在分析仓库关系...'}
              </span>
            </div>
            <button
              type="button"
              onClick={cancelGraphAnalysis}
              className="px-2 py-1 rounded-[7px] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--danger)] text-[11.5px] cursor-pointer shrink-0"
            >
              取消
            </button>
          </div>
        )}
      </div>

      {/* Persistent AI Error Banner */}
      {graphError && !isAnalyzingGraph && (
        <div className="absolute left-4 right-4 top-16 z-30 flex justify-center pointer-events-none">
          <div
            className="pointer-events-auto max-w-xl w-full px-4 py-3 rounded-[12px] bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--danger)]/40 text-[12.5px] text-[var(--danger)] flex items-start justify-between gap-3"
            style={{ boxShadow: 'var(--shadow-modal)' }}
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-1">
                <div className="font-semibold">AI 关系挖掘未成功</div>
                <div className="leading-relaxed break-words text-[var(--ink-secondary)]">
                  {graphError}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissGraphError}
              className="p-1 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer shrink-0"
              aria-label="关闭错误提示"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Empty state when AI-only mode has no AI data yet */}
      {graphMode === 'ai' && !hasAiEdges && !isAnalyzingGraph && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-4 z-10">
          <div
            className="pointer-events-auto max-w-md w-full p-6 rounded-[18px] bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-strong)] text-center space-y-3"
            style={{ boxShadow: 'var(--shadow-modal)' }}
          >
            <div className="w-11 h-11 rounded-[13px] bg-[var(--accent-soft)] text-[var(--accent)] mx-auto flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-[15.5px] font-semibold text-[var(--ink-primary)]">
              尚未生成 AI 语义关系
            </h3>
            <p className="text-[12.5px] text-[var(--ink-secondary)] leading-relaxed">
              配置模型后即可自动挖掘同类竞品、生态配套与上下游协同关系，并按精简 / 均衡 / 全景实时切换。
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handlePrimaryAiClick}
                className="h-9 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{hasLlmConfig ? '立即开始 AI 挖掘' : '前往配置模型'}</span>
              </button>
              <button
                type="button"
                onClick={() => setGraphMode('blended')}
                className="h-9 px-3.5 rounded-[10px] bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] text-[13px] font-medium cursor-pointer"
              >
                先看融合图谱
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Bottom-Center Floating Sliding Dock: 3-Tier Density Control */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20">
        <div
          className="inline-flex items-center gap-2.5 p-1.5 pl-2.5 rounded-[15px] bg-[var(--bg-surface)]/92 backdrop-blur-md border border-[var(--border-hairline)]"
          style={{ boxShadow: 'var(--shadow-card-hover)' }}
        >
          <SlidingSegmented<GraphDensityTier>
            ariaLabel="调节图谱关联疏密档位"
            size="md"
            value={densityTier}
            onChange={setDensityTier}
            options={GRAPH_TIERS.map((t) => ({
              id: t.id,
              label: t.label,
              title: `${t.label}：${t.description}`,
            }))}
          />
          <div className="hidden sm:flex items-center pr-2 text-[11.5px] text-[var(--ink-muted)] tabular-nums select-none whitespace-nowrap">
            {links.length} 条关系
          </div>
        </div>
      </div>

      {/* 4. Bottom-Left Compact Legend & Telemetry Pill */}
      <div className="absolute left-4 bottom-4 z-10 max-w-[320px] hidden md:block">
        <div
          className="rounded-[13px] bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-hairline)] px-3 py-2 text-[11.5px] text-[var(--ink-secondary)] space-y-2"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-medium text-[var(--ink-primary)] tabular-nums">
              <Network className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span>
                {nodes.length} 仓库 · {links.length} 关系
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLegendExpanded((v) => !v)}
              className="text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Info className="w-3 h-3" />
              <span>{legendExpanded ? '收起' : '图例'}</span>
            </button>
          </div>

          {legendExpanded && (
            <>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 pt-0.5">
                {(activeRelTypes.length > 0
                  ? activeRelTypes
                  : (['alternative', 'ecosystem', 'complementary', 'similar_topic'] as GraphRelationType[])
                ).map((rt) => {
                  const meta = RELATION_META[rt];
                  const color = isDark ? meta.colorDark : meta.colorLight;
                  return (
                    <span key={rt} className="inline-flex items-center gap-1.5">
                      <span
                        className="w-4 h-0 border-t-2"
                        style={{
                          borderColor: color,
                          borderStyle: meta.dashed ? 'dashed' : 'solid',
                        }}
                      />
                      <span>{meta.label}</span>
                    </span>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-[var(--border-hairline)] text-[11px] text-[var(--ink-muted)]">
                <div className="inline-flex items-center gap-2">
                  <span>大小 ≈ log(Star)</span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[var(--accent)]/60" />
                    <span className="w-3 h-3 rounded-full bg-[var(--accent)]/75" />
                    <span className="w-4 h-4 rounded-full bg-[var(--accent)]" />
                  </span>
                </div>
                {aiGraph && (
                  <span className="truncate max-w-[125px]" title={`模型：${aiGraph.model || 'LLM'}`}>
                    AI · {formatRelativeTime(aiGraph.updatedAt)}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 5. Bottom-Right Floating Canvas Controls */}
      <div
        className={`absolute bottom-4 z-20 transition-all duration-200 ${
          selectedNode ? 'right-[360px] hidden sm:block' : 'right-4'
        }`}
      >
        <div
          className="inline-flex items-center h-10 rounded-[12px] bg-[var(--bg-surface)]/92 backdrop-blur-md border border-[var(--border-hairline)] p-1 gap-0.5"
          style={{ boxShadow: 'var(--shadow-card-hover)' }}
        >
          <button
            type="button"
            onClick={handleFitView}
            className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            title="自适应居中全部节点"
            aria-label="自适应居中全部节点"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRelayout}
            className="h-8 w-8 inline-flex items-center justify-center rounded-[8px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            title="重新舒展物理布局"
            aria-label="重新舒展物理布局"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Right Floating Node Relation Inspector (sits cleanly below top-right command bar) */}
      {selectedNode && (
        <aside
          className={`absolute right-4 bottom-4 w-[332px] max-w-[calc(100%-2rem)] z-20 rounded-[16px] bg-[var(--bg-surface)]/96 backdrop-blur-md border border-[var(--border-strong)] flex flex-col overflow-hidden animate-modal-in ${
            isAnalyzingGraph ? 'top-[116px]' : 'top-[68px]'
          }`}
          style={{ boxShadow: 'var(--shadow-drawer)' }}
        >
            {/* Header */}
            <div className="p-4 border-b border-[var(--border-hairline)] space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={selectedNode.repo.owner.avatar_url}
                    alt={selectedNode.repo.owner.login}
                    className="w-9 h-9 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[11.5px] text-[var(--ink-muted)] truncate">
                      {selectedNode.repo.owner.login}
                    </div>
                    <h3 className="text-[15px] font-semibold text-[var(--ink-primary)] truncate leading-tight">
                      {selectedNode.repo.name}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(null)}
                  className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer shrink-0"
                  aria-label="关闭节点面板"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-[12.5px] text-[var(--ink-secondary)] leading-relaxed line-clamp-3">
                {selectedNode.repo.description || '该仓库暂无简介，点击下方按钮可查看最新 README。'}
              </p>

              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--ink-primary)] font-medium">
                  <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                  {formatCompactNumber(selectedNode.repo.stargazers_count)}
                </span>
                {selectedNode.repo.language && (
                  <span className="px-2 py-0.5 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--ink-secondary)]">
                    {selectedNode.repo.language}
                  </span>
                )}
                {(repoCategories[selectedNode.id] ?? []).map((cid) => {
                  const cat = categoryById.get(cid);
                  if (!cat) return null;
                  const pal = CATEGORY_PALETTE[cat.color];
                  return (
                    <span
                      key={cid}
                      className="px-2 py-0.5 rounded-md text-[11px] font-medium border"
                      style={{
                        backgroundColor: pal.softBg,
                        color: pal.softText,
                        borderColor: pal.softBorder,
                      }}
                    >
                      {cat.name}
                    </span>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => onSelectRepo(selectedNode.repo)}
                  className="flex-1 h-8 px-3 rounded-[9px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>查看 README 与详情</span>
                </button>
                <a
                  href={selectedNode.repo.html_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-[9px] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] shrink-0"
                  title="在 GitHub 打开"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Connected Relations List */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[12px] font-medium text-[var(--ink-muted)] px-0.5">
                <span>关联仓库（{selectedNodeRelations.length}）</span>
                <span>点击跳转定位</span>
              </div>

              {selectedNodeRelations.length === 0 ? (
                <div className="p-4 rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[12.5px] text-[var(--ink-muted)] text-center leading-relaxed">
                  当前筛选条件下暂无关联边。
                  {!hasAiEdges && ' 点击上方「AI 深度挖掘关系」可发掘跨领域的隐藏联系。'}
                </div>
              ) : (
                selectedNodeRelations.map(({ edge, otherKey, otherRepo }) => {
                  const meta = RELATION_META[edge.type] ?? RELATION_META.similar_topic;
                  const relColor = isDark ? meta.colorDark : meta.colorLight;
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => focusNodeOnCanvas(otherKey)}
                      className="w-full text-left p-3 rounded-[12px] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-colors space-y-1.5 cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="px-1.5 py-0.5 rounded text-[10.5px] font-medium shrink-0"
                            style={{
                              backgroundColor: `${relColor}1f`,
                              color: relColor,
                            }}
                          >
                            {edge.label || meta.label}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--ink-muted)] border border-[var(--border-hairline)] shrink-0">
                            {edge.origin === 'ai' ? 'AI' : '本地'}
                          </span>
                        </div>
                        <span className="text-[11px] text-[var(--ink-muted)] shrink-0">
                          {'●'.repeat(edge.strength)}
                          <span className="opacity-25">{'●'.repeat(Math.max(0, 5 - edge.strength))}</span>
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[var(--ink-primary)] truncate group-hover:text-[var(--accent)] transition-colors">
                          {otherRepo?.full_name ?? otherKey}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--ink-muted)] group-hover:text-[var(--accent)] shrink-0" />
                      </div>

                      {edge.reason && (
                        <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed">
                          {edge.reason}
                        </p>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
