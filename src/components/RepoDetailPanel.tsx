import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import {
  AlertCircle,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  GitCommitHorizontal,
  GitFork,
  Globe,
  PanelRightOpen,
  Radar,
  RefreshCw,
  Scale,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  fetchRepoCommits,
  fetchRepoReadme,
  fetchRepoReleases,
  type ReadmeResult,
} from '../services/githubApi';
import { useGallery } from '../store/useGalleryStore';
import type { GitHubCommit, GitHubRelease, GitHubRepo } from '../types/github';
import {
  CATEGORY_PALETTE,
  formatCompactNumber,
  formatRelativeTime,
  getLanguageColor,
  openCompanionWindow,
} from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

export interface RepoDetailPanelProps {
  repo: GitHubRepo;
  mode?: 'drawer' | 'split';
  onClose?: () => void;
  onRepoUpdated?: (repo: GitHubRepo) => void;
  onOpenSettings?: () => void;
  onOpenWatchRule?: (repoFullName: string) => void;
  onConfirmModalChange?: (open: boolean) => void;
}

type DetailTab = 'readme' | 'releases' | 'commits';

const SANITIZE_SCHEMA = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    img: [...(defaultSchema.attributes?.img ?? []), 'align', 'width', 'height', 'alt', 'src'],
    div: [...(defaultSchema.attributes?.div ?? []), 'align'],
    p: [...(defaultSchema.attributes?.p ?? []), 'align'],
    h1: [...(defaultSchema.attributes?.h1 ?? []), 'align'],
    h2: [...(defaultSchema.attributes?.h2 ?? []), 'align'],
    h3: [...(defaultSchema.attributes?.h3 ?? []), 'align'],
    a: [...(defaultSchema.attributes?.a ?? []), 'target', 'rel', 'href'],
  },
};

function resolveRelativeUrl(url: string | undefined, baseDirUrl: string): string | undefined {
  if (!url) return url;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('#')
  ) {
    return trimmed;
  }
  try {
    const clean = trimmed.replace(/^\.\//, '').replace(/^\//, '');
    return new URL(clean, baseDirUrl).toString();
  } catch {
    return trimmed;
  }
}

export const RepoDetailPanel: React.FC<RepoDetailPanelProps> = ({
  repo,
  mode = 'drawer',
  onClose,
  onRepoUpdated,
  onOpenSettings,
  onOpenWatchRule,
  onConfirmModalChange,
}) => {
  const {
    token,
    categories,
    repoCategories,
    watchRules,
    toggleRepoCategory,
    isRepoInGallery,
    saveTrendingRepo,
    removeRepoFromGallery,
    refreshSingleRepo,
    starredSet,
    favoriteRepoSet,
    toggleFavoriteRepo,
    notify,
  } = useGallery();

  const [activeTab, setActiveTab] = useState<DetailTab>('readme');
  const [readme, setReadme] = useState<ReadmeResult | null>(null);
  const [releases, setReleases] = useState<GitHubRelease[]>([]);
  const [commits, setCommits] = useState<GitHubCommit[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshingMeta, setRefreshingMeta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateLimitHint, setRateLimitHint] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const catMenuRef = useRef<HTMLDivElement>(null);
  const [liveRepo, setLiveRepo] = useState<GitHubRepo>(repo);

  useEffect(() => {
    setLiveRepo(repo);
    setActiveTab('readme');
    setCatMenuOpen(false);
  }, [repo]);

  useEffect(() => {
    if (!catMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (catMenuRef.current && !catMenuRef.current.contains(e.target as Node)) {
        setCatMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setCatMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc, true);
    };
  }, [catMenuOpen]);

  useEffect(() => {
    onConfirmModalChange?.(confirmRemoveOpen);
  }, [confirmRemoveOpen, onConfirmModalChange]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setRateLimitHint(null);
    setReadme(null);
    setReleases([]);
    setCommits([]);

    const [owner, name] = repo.full_name.split('/');

    Promise.allSettled([
      fetchRepoReadme(owner, name, repo.default_branch || 'main', token || undefined),
      fetchRepoReleases(owner, name, token || undefined),
      fetchRepoCommits(owner, name, token || undefined),
    ])
      .then(([readmeRes, relRes, commitRes]) => {
        if (cancelled) return;
        if (readmeRes.status === 'fulfilled') {
          setReadme(readmeRes.value);
        } else {
          setError(readmeRes.reason instanceof Error ? readmeRes.reason.message : '加载 README 失败');
        }
        if (relRes.status === 'fulfilled') {
          setReleases(relRes.value);
        } else if (relRes.reason instanceof Error && relRes.reason.message.includes('上限')) {
          setRateLimitHint(relRes.reason.message);
        }
        if (commitRes.status === 'fulfilled') {
          setCommits(commitRes.value);
        } else if (commitRes.reason instanceof Error && commitRes.reason.message.includes('上限')) {
          setRateLimitHint(commitRes.reason.message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [repo.full_name, repo.default_branch, token]);

  const repoKey = liveRepo.full_name.toLowerCase();
  const inGallery = isRepoInGallery(liveRepo.full_name);
  const isStarred = starredSet.has(repoKey);
  const isFavorite = favoriteRepoSet.has(repoKey);
  const assignedCatIds = repoCategories[repoKey] ?? [];
  const activeWatchRule = watchRules.find((r) => r.repoFullName === repoKey);

  const handleCopyUrl = async () => {
    const url = liveRepo.html_url || `https://github.com/${liveRepo.full_name}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      notify('已复制仓库链接', 'success');
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      notify('复制失败，请手动复制仓库链接', 'error');
    }
  };

  const handleRefreshMeta = async () => {
    setRefreshingMeta(true);
    try {
      const fresh = await refreshSingleRepo(liveRepo.full_name);
      setLiveRepo(fresh);
      onRepoUpdated?.(fresh);
      notify('已更新仓库最新状态', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '刷新失败', 'error');
    } finally {
      setRefreshingMeta(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-[var(--bg-surface)]">
      {/* Header */}
      <div className="px-6 pt-5 pb-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] shrink-0">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={liveRepo.owner.avatar_url}
              alt={liveRepo.owner.login}
              className="w-10 h-10 rounded-full border border-[var(--border-hairline)] bg-[var(--accent-soft)] shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[12px] text-[var(--ink-muted)] truncate">
                {liveRepo.owner.login}
              </div>
              <h2 className="text-[18px] font-semibold text-[var(--ink-primary)] truncate">
                {liveRepo.name}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => toggleFavoriteRepo(liveRepo)}
              className={`p-2 rounded-[10px] border transition-colors cursor-pointer ${
                isFavorite
                  ? 'border-amber-400/50 bg-amber-500/10 text-amber-500 hover:bg-amber-500/15'
                  : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-amber-500 hover:bg-[var(--bg-subtle)]'
              }`}
              title={isFavorite ? '已加入「我的星标」（点击取消）' : '加入「我的星标」'}
              aria-label={isFavorite ? '取消星标' : '加入我的星标'}
              aria-pressed={isFavorite}
            >
              <Star className={`w-4 h-4 ${isFavorite ? 'fill-amber-400 text-amber-500' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleRefreshMeta}
              disabled={refreshingMeta}
              className="p-2 rounded-[10px] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer disabled:opacity-50"
              title="刷新仓库最新统计"
            >
              <RefreshCw className={`w-4 h-4 ${refreshingMeta ? 'animate-spin' : ''}`} />
            </button>
            {mode === 'drawer' && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-[10px] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                aria-label="关闭详情面板"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Meta stats strip */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-[var(--ink-secondary)]">
          {liveRepo.language && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: getLanguageColor(liveRepo.language) }}
              />
              {liveRepo.language}
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-mono-code">
            <Star className="w-3.5 h-3.5 text-[var(--accent)]" />
            {formatCompactNumber(liveRepo.stargazers_count)}
          </span>
          <span className="inline-flex items-center gap-1 font-mono-code">
            <GitFork className="w-3.5 h-3.5" />
            {formatCompactNumber(liveRepo.forks_count)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            更新于 {formatRelativeTime(liveRepo.pushed_at)}
          </span>
          {liveRepo.license?.spdx_id && liveRepo.license.spdx_id !== 'NOASSERTION' && (
            <span className="inline-flex items-center gap-1 font-mono-code">
              <Scale className="w-3.5 h-3.5" />
              {liveRepo.license.spdx_id}
            </span>
          )}
          {liveRepo.homepage && (
            <a
              href={liveRepo.homepage.startsWith('http') ? liveRepo.homepage : `https://${liveRepo.homepage}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline truncate max-w-[220px]"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{liveRepo.homepage.replace(/^https?:\/\//, '')}</span>
            </a>
          )}
        </div>

        {/* Primary Actions */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <a
            href={liveRepo.html_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[12.5px] font-medium transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            在 GitHub 打开
          </a>

          <button
            type="button"
            onClick={() => openCompanionWindow(liveRepo.html_url)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] text-[12.5px] font-medium border border-[var(--border-hairline)] transition-colors cursor-pointer"
            title="在右侧弹出独立小窗实时浏览真实 GitHub 页面，且复用同一窗口"
          >
            <PanelRightOpen className="w-3.5 h-3.5" />
            小窗打开
          </button>

          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-[12.5px] border border-[var(--border-hairline)] transition-colors cursor-pointer"
            title="复制仓库 GitHub 链接"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedUrl ? '已复制' : '复制链接'}
          </button>

          {onOpenWatchRule && (
            <button
              type="button"
              onClick={() => onOpenWatchRule(liveRepo.full_name)}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] text-[12.5px] font-medium border transition-colors cursor-pointer ${
                activeWatchRule
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-transparent hover:bg-[var(--accent-soft-hover)]'
                  : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)]'
              }`}
              title="加入更新雷达，追踪新 Release 或关键词（如 Qwen3.6）"
            >
              <Radar className="w-3.5 h-3.5" />
              <span>
                {activeWatchRule
                  ? activeWatchRule.keywords.length > 0
                    ? `雷达追踪中 (${activeWatchRule.keywords.length} 关键词)`
                    : '雷达追踪中'
                  : '雷达追踪'}
              </span>
            </button>
          )}

          {/* Compact Multi-select Category Dropdown */}
          {inGallery && categories.length > 0 && (() => {
            const assignedCats = categories.filter((c) => assignedCatIds.includes(c.id));
            const firstCat = assignedCats[0];
            const firstPalette = firstCat
              ? CATEGORY_PALETTE[firstCat.color] ?? CATEGORY_PALETTE.sage
              : null;

            return (
              <div className="relative" ref={catMenuRef}>
                <button
                  type="button"
                  onClick={() => setCatMenuOpen((prev) => !prev)}
                  aria-expanded={catMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] text-[12.5px] font-medium border transition-colors cursor-pointer"
                  style={
                    firstPalette
                      ? {
                          backgroundColor: firstPalette.softBg,
                          color: firstPalette.softText,
                          borderColor: firstPalette.softBorder,
                        }
                      : {
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--ink-secondary)',
                          borderColor: 'var(--border-hairline)',
                        }
                  }
                  title="选择归入的分类（支持多选）"
                >
                  {firstPalette ? (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: firstPalette.dot }}
                    />
                  ) : (
                    <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="max-w-[110px] truncate">
                    {assignedCats.length === 0
                      ? '归类'
                      : assignedCats.length === 1
                      ? firstCat.name
                      : `${firstCat.name} +${assignedCats.length - 1}`}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 opacity-80 transition-transform ${
                      catMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {catMenuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 top-[calc(100%+6px)] z-30 w-[216px] rounded-[12px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-1.5 space-y-0.5 animate-modal-in"
                    style={{ boxShadow: 'var(--shadow-modal)' }}
                  >
                    <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--ink-muted)]">
                      归类到（可多选）
                    </div>
                    {categories.map((cat) => {
                      const selected = assignedCatIds.includes(cat.id);
                      const palette = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={selected}
                          onClick={() => toggleRepoCategory(liveRepo.full_name, cat.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] text-[12.5px] text-left transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[var(--accent-soft)]/70 font-medium text-[var(--ink-primary)]'
                              : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: palette.dot }}
                            />
                            <span className="truncate">{cat.name}</span>
                          </span>
                          {selected && <BookmarkCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {inGallery ? (
            <button
              type="button"
              onClick={() => setConfirmRemoveOpen(true)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] bg-[var(--bg-surface)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] hover:border-transparent text-[var(--ink-secondary)] text-[12.5px] border border-[var(--border-hairline)] transition-colors cursor-pointer ml-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              移出画廊
            </button>
          ) : (
            <button
              type="button"
              onClick={() => saveTrendingRepo(liveRepo, [], Boolean(token))}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] text-[var(--accent)] text-[12.5px] font-medium transition-colors cursor-pointer ml-auto"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              收进画廊
            </button>
          )}
        </div>

        {/* Content Tabs */}
        <div className="mt-3.5 -mb-4 flex items-center gap-5">
          {(
            [
              { id: 'readme', label: 'README', icon: BookOpen },
              { id: 'releases', label: `Releases (${releases.length})`, icon: Tag },
              { id: 'commits', label: `近期提交 (${commits.length})`, icon: GitCommitHorizontal },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 pb-2.5 text-[13px] font-medium border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[var(--accent)] text-[var(--accent)]'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Content Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 bg-[var(--bg-canvas)]/55">
        {loading ? (
          <div className="space-y-3 py-6">
            <div className="h-5 w-1/3 rounded-md bg-[var(--bg-subtle)] animate-pulse" />
            <div className="h-4 w-full rounded-md bg-[var(--bg-subtle)] animate-pulse" />
            <div className="h-4 w-5/6 rounded-md bg-[var(--bg-subtle)] animate-pulse" />
            <div className="h-32 w-full rounded-xl bg-[var(--bg-subtle)] animate-pulse mt-4" />
          </div>
        ) : error ? (
          <div className="p-4 rounded-[14px] bg-[var(--danger-soft)] text-[var(--danger)] flex items-start gap-2.5 text-[13.5px]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-medium">无法拉取仓库最新内容</div>
              <p className="mt-1 opacity-90 text-[12.5px]">{error}</p>
            </div>
          </div>
        ) : activeTab === 'readme' ? (
          readme ? (
            <article className="readme-prose bg-[var(--bg-surface)] rounded-[14px] border border-[var(--border-hairline)] p-6">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeRaw, [rehypeSanitize, SANITIZE_SCHEMA]]}
                components={{
                  img: ({ src, alt, ...props }) => (
                    <img
                      {...props}
                      src={resolveRelativeUrl(src, readme.rawDirUrl)}
                      alt={alt ?? ''}
                      loading="lazy"
                    />
                  ),
                  a: ({ href, children, ...props }) => {
                    const resolved = resolveRelativeUrl(href, readme.blobDirUrl);
                    const isAnchor = resolved?.startsWith('#');
                    return (
                      <a
                        {...props}
                        href={resolved}
                        target={isAnchor ? undefined : '_blank'}
                        rel={isAnchor ? undefined : 'noopener noreferrer'}
                      >
                        {children}
                      </a>
                    );
                  },
                }}
              >
                {readme.markdown}
              </ReactMarkdown>
            </article>
          ) : (
            <div className="text-center py-14 text-[13.5px] text-[var(--ink-muted)]">
              这个仓库目前还没有 README 文档。
            </div>
          )
        ) : activeTab === 'releases' ? (
          releases.length > 0 ? (
            <div className="space-y-3.5">
              {releases.map((rel) => (
                <div
                  key={rel.id}
                  className="p-5 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[12px] font-mono-code font-medium bg-[var(--accent-soft)] text-[var(--accent)]">
                        {rel.tag_name}
                      </span>
                      <span className="text-[14.5px] font-semibold text-[var(--ink-primary)]">
                        {rel.name || rel.tag_name}
                      </span>
                      {rel.prerelease && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--cat-oat-bg)] text-[var(--cat-oat-text)]">
                          Pre-release
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-[12px] text-[var(--ink-muted)]">
                      <span>{formatRelativeTime(rel.published_at)}</span>
                      <a
                        href={rel.html_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--accent)] hover:underline inline-flex items-center gap-1"
                      >
                        原页面 <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                  {rel.body && (
                    <div className="readme-prose mt-3 pt-3 border-t border-[var(--border-hairline)] text-[13.5px]">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        rehypePlugins={[rehypeRaw, [rehypeSanitize, SANITIZE_SCHEMA]]}
                      >
                        {rel.body}
                      </ReactMarkdown>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-14 text-[13.5px] text-[var(--ink-muted)] space-y-2.5">
              <div>{rateLimitHint || '这个仓库暂无正式 Release 发布记录。'}</div>
              {rateLimitHint && onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="px-3 py-1.5 rounded-[9px] bg-[var(--accent-soft)] text-[var(--accent)] text-[12.5px] font-medium cursor-pointer"
                >
                  去配置 GitHub Token
                </button>
              )}
            </div>
          )
        ) : commits.length > 0 ? (
          <div className="rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] overflow-hidden">
            {commits.map((item) => {
              const firstLine = item.commit.message.split('\n')[0];
              return (
                <a
                  key={item.sha}
                  href={item.html_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start justify-between gap-4 px-4 py-3.5 hover:bg-[var(--bg-surface-hover)] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium text-[var(--ink-primary)] line-clamp-2">
                      {firstLine}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[12px] text-[var(--ink-muted)]">
                      {item.author?.avatar_url && (
                        <img
                          src={item.author.avatar_url}
                          alt={item.commit.author.name}
                          className="w-4 h-4 rounded-full"
                        />
                      )}
                      <span>{item.author?.login || item.commit.author.name}</span>
                      <span>·</span>
                      <span>{formatRelativeTime(item.commit.author.date)}</span>
                    </div>
                  </div>
                  <span className="font-mono-code text-[12px] px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--ink-secondary)] shrink-0">
                    {item.sha.slice(0, 7)}
                  </span>
                </a>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-14 text-[13.5px] text-[var(--ink-muted)] space-y-2.5">
            <div>{rateLimitHint || '暂无近期提交记录。'}</div>
            {rateLimitHint && onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-3 py-1.5 rounded-[9px] bg-[var(--accent-soft)] text-[var(--accent)] text-[12.5px] font-medium cursor-pointer"
              >
                去配置 GitHub Token
              </button>
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        open={confirmRemoveOpen}
        title="移出收藏画廊"
        description={
          isStarred
            ? `确定将 ${liveRepo.full_name} 从画廊中移出吗？你在 GitHub 上的 Star 记录会被保留，仅在画廊中隐藏。`
            : `确定将 ${liveRepo.full_name} 从收藏画廊中移出吗？移出后可随时重新添加。`
        }
        confirmText="确认移出"
        tone="danger"
        onCancel={() => setConfirmRemoveOpen(false)}
        onConfirm={() => {
          setConfirmRemoveOpen(false);
          removeRepoFromGallery(liveRepo.full_name, false);
        }}
      />
    </div>
  );
};
