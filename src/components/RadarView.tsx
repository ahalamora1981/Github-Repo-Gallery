import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCheck,
  Clock,
  ExternalLink,
  GitCommitHorizontal,
  GitPullRequest,
  Pencil,
  Plus,
  Radar,
  RefreshCw,
  Tag,
  Trash2,
} from 'lucide-react';
import { useGallery } from '../store/useGalleryStore';
import type { GitHubRepo, WatchHit, WatchRule, WatchSource } from '../types/github';
import { formatRelativeTime } from '../utils/format';

interface RadarViewProps {
  onSelectRepo: (repo: GitHubRepo) => void;
  onOpenWatchModal: (repoFullName?: string) => void;
}

type RadarFilter = 'all' | 'hits' | 'unread';

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedText(text: string, keywords: string[]): React.ReactNode {
  const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
  if (cleaned.length === 0) return text;
  const pattern = new RegExp(`(${cleaned.map(escapeRegex).join('|')})`, 'gi');
  const parts = text.split(pattern);
  return parts.map((part, idx) => {
    const isMatch = cleaned.some((kw) => kw.toLowerCase() === part.toLowerCase());
    if (!isMatch) return <React.Fragment key={idx}>{part}</React.Fragment>;
    return (
      <mark
        key={idx}
        className="px-1 py-0.2 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
      >
        {part}
      </mark>
    );
  });
}

function isHitUnread(hit: WatchHit, rule: WatchRule): boolean {
  if (rule.lastSeenAt) {
    const pubMs = Date.parse(hit.publishedAt);
    const seenMs = Date.parse(rule.lastSeenAt);
    if (!Number.isNaN(pubMs) && !Number.isNaN(seenMs)) {
      return pubMs > seenMs;
    }
  }
  return hit.isUnread;
}

function sourceIcon(source: WatchSource) {
  if (source === 'releases') return <Tag className="w-3 h-3" />;
  if (source === 'prs') return <GitPullRequest className="w-3 h-3" />;
  return <GitCommitHorizontal className="w-3 h-3" />;
}

export const RadarView: React.FC<RadarViewProps> = ({ onSelectRepo, onOpenWatchModal }) => {
  const {
    watchRules,
    radarResults,
    isScanningRadar,
    scanningRepoKey,
    radarUnreadCount,
    scanRadar,
    removeWatchRule,
    markWatchRuleSeen,
    getCachedRepo,
    collectionRepos,
  } = useGallery();

  const [filter, setFilter] = useState<RadarFilter>('all');
  const [expandedRepos, setExpandedRepos] = useState<Record<string, boolean>>({});

  const enrichedRules = useMemo(() => {
    return watchRules.map((rule) => {
      const scan = radarResults[rule.repoFullName];
      const hits = scan?.hits ?? [];
      const unreadCount = hits.filter((h) => isHitUnread(h, rule)).length;
      return {
        rule,
        scan,
        hits,
        unreadCount,
        repo: getCachedRepo(rule.repoFullName),
      };
    });
  }, [watchRules, radarResults, getCachedRepo]);

  const counts = useMemo(() => {
    let withHits = 0;
    let withUnread = 0;
    for (const item of enrichedRules) {
      if (item.hits.length > 0) withHits += 1;
      if (item.unreadCount > 0) withUnread += 1;
    }
    return { total: enrichedRules.length, withHits, withUnread };
  }, [enrichedRules]);

  const visibleRules = useMemo(() => {
    if (filter === 'hits') return enrichedRules.filter((i) => i.hits.length > 0);
    if (filter === 'unread') return enrichedRules.filter((i) => i.unreadCount > 0);
    return enrichedRules;
  }, [enrichedRules, filter]);

  const quickPickRepos = useMemo(() => {
    const watched = new Set(watchRules.map((r) => r.repoFullName));
    return collectionRepos
      .filter((r) => !watched.has(r.full_name.toLowerCase()))
      .slice(0, 5);
  }, [collectionRepos, watchRules]);

  return (
    <div className="w-full max-w-[1848px] mx-auto space-y-5">
      {/* Control Strip */}
      <div className="bg-[var(--bg-surface)] p-3.5 rounded-[14px] border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[10px] bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-hairline)]">
          {(
            [
              { key: 'all', label: `全部追踪 (${counts.total})` },
              { key: 'hits', label: `有匹配动态 (${counts.withHits})` },
              { key: 'unread', label: `有未读 (${counts.withUnread})` },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setFilter(opt.key)}
              className={`px-3 py-1.5 rounded-[8px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                filter === opt.key
                  ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {radarUnreadCount > 0 && (
            <button
              type="button"
              onClick={() => markWatchRuleSeen()}
              className="h-8 px-3 rounded-[9px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>全部标为已读</span>
            </button>
          )}

          {watchRules.length > 0 && (
            <button
              type="button"
              onClick={() => scanRadar()}
              disabled={isScanningRadar}
              className="h-8 px-3 rounded-[9px] bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] text-[var(--accent)] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanningRadar ? 'animate-spin' : ''}`} />
              <span>
                {isScanningRadar
                  ? '扫描中…'
                  : watchRules.some((r) => r.scanMode === 'manual')
                    ? `扫描自动追踪 (${watchRules.filter((r) => r.scanMode !== 'manual').length})`
                    : '立即扫描全部'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenWatchModal()}
            className="h-8 px-3.5 rounded-[9px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>添加追踪</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {watchRules.length === 0 ? (
        <div className="max-w-xl mx-auto mt-10 p-7 rounded-[18px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-center space-y-4">
          <div className="w-12 h-12 rounded-[14px] bg-[var(--accent-soft)] text-[var(--accent)] mx-auto flex items-center justify-center">
            <Radar className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-[16.5px] font-semibold text-[var(--ink-primary)]">
              建立你的仓库更新与关键词雷达
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
              把重点关注的仓库（如 <code className="font-mono-code px-1 rounded bg-[var(--bg-subtle)]">vllm-project/vllm</code>）加入雷达，设置想盯的关键词（如 <code className="font-mono-code px-1 rounded bg-[var(--bg-subtle)]">Qwen3.6</code>），一键扫描 Releases、PRs 和 Commits，不再手动翻仓库。
            </p>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => onOpenWatchModal()}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              添加第一个追踪仓库
            </button>
          </div>

          {quickPickRepos.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
              <div className="text-[12px] text-[var(--ink-muted)]">或从你的收藏快速添加：</div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {quickPickRepos.map((repo) => (
                  <button
                    key={repo.full_name}
                    type="button"
                    onClick={() => onOpenWatchModal(repo.full_name)}
                    className="px-2.5 py-1 rounded-full text-[12px] bg-[var(--bg-canvas)] hover:bg-[var(--accent-soft)] text-[var(--ink-secondary)] hover:text-[var(--accent)] border border-[var(--border-hairline)] transition-colors cursor-pointer"
                  >
                    + {repo.full_name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : visibleRules.length === 0 ? (
        <div className="max-w-md mx-auto mt-10 p-6 rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-center text-[13px] text-[var(--ink-secondary)]">
          当前筛选下没有匹配的追踪项。
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {visibleRules.map(({ rule, scan, hits, unreadCount, repo }) => {
            const isScanningThis = isScanningRadar || scanningRepoKey === rule.repoFullName;
            const expanded = Boolean(expandedRepos[rule.repoFullName]);
            const visibleHits = expanded ? hits : hits.slice(0, 5);

            return (
              <section
                key={rule.id}
                className="rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden flex flex-col"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                {/* Card Header */}
                <div className="p-4 border-b border-[var(--border-hairline)] space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {repo?.owner?.avatar_url ? (
                        <img
                          src={repo.owner.avatar_url}
                          alt={repo.owner.login}
                          className="w-8 h-8 rounded-full border border-[var(--border-hairline)] shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                          <Radar className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          {repo ? (
                            <button
                              type="button"
                              onClick={() => onSelectRepo(repo)}
                              className="text-[14.5px] font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] truncate cursor-pointer text-left"
                            >
                              {repo.full_name}
                            </button>
                          ) : (
                            <a
                              href={`https://github.com/${rule.repoFullName}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[14.5px] font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] truncate"
                            >
                              {rule.repoFullName}
                            </a>
                          )}
                          {unreadCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-ink)] leading-none shrink-0">
                              {unreadCount} 新
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-[var(--ink-muted)] mt-0.5">
                          {scan?.latestReleaseTag ? (
                            <a
                              href={scan.latestReleaseUrl || `https://github.com/${rule.repoFullName}/releases`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[var(--ink-secondary)] hover:text-[var(--accent)]"
                            >
                              <Tag className="w-3 h-3" />
                              <span>
                                最新 {scan.latestReleaseTag}
                                {scan.latestReleaseDate && ` · ${formatRelativeTime(scan.latestReleaseDate)}`}
                              </span>
                            </a>
                          ) : (
                            <span>暂无 Release 信息</span>
                          )}
                          {scan?.checkedAt && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              扫描于 {formatRelativeTime(scan.checkedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Per-card controls */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => scanRadar(rule.repoFullName)}
                        disabled={isScanningThis}
                        title="立即扫描此仓库"
                        className="p-1.5 rounded-[8px] text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isScanningThis ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenWatchModal(repo?.full_name || rule.repoFullName)}
                        title="编辑关键词与监测范围"
                        className="p-1.5 rounded-[8px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markWatchRuleSeen(rule.repoFullName)}
                          title="标为已读"
                          className="p-1.5 rounded-[8px] text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeWatchRule(rule.repoFullName)}
                        title="取消追踪"
                        className="p-1.5 rounded-[8px] text-[var(--ink-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Rule Pills */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                    {rule.keywords.length > 0 ? (
                      rule.keywords.map((kw) => (
                        <span
                          key={kw}
                          className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                        >
                          关键词: {kw}
                        </span>
                      ))
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
                        模式: 全部新版本 / 动态
                      </span>
                    )}
                    {rule.scanMode === 'manual' && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-muted)] border border-[var(--border-hairline)]">
                        仅手动扫描
                      </span>
                    )}
                    {rule.filters?.mergedPrOnly && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
                        已合并 PR
                      </span>
                    )}
                    {rule.filters?.ignoreBots && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
                        去 Bot
                      </span>
                    )}
                    {rule.filters?.ignoreDocsChore && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
                        去杂项
                      </span>
                    )}
                    <span className="text-[var(--ink-muted)] ml-auto font-mono-code text-[11px]">
                      {rule.sources.map((s) => (s === 'prs' ? 'PRs' : s === 'releases' ? 'Releases' : 'Commits')).join(' · ')}
                    </span>
                  </div>
                </div>

                {/* Card Body: Hits */}
                <div className="p-4 flex-1 bg-[var(--bg-canvas)]/55">
                  {isScanningThis && !scan ? (
                    <div className="py-6 text-center text-[12.5px] text-[var(--ink-muted)] flex items-center justify-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                      <span>正在扫描 Releases / PRs / Commits…</span>
                    </div>
                  ) : scan?.error ? (
                    <div className="p-3 rounded-[10px] bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px] flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{scan.error}</span>
                    </div>
                  ) : !scan ? (
                    <div className="py-6 text-center text-[12.5px] text-[var(--ink-muted)]">
                      尚未扫描，点击右上角刷新按钮立即检查。
                    </div>
                  ) : hits.length === 0 ? (
                    <div className="py-5 text-center text-[12.5px] text-[var(--ink-muted)]">
                      {rule.keywords.length > 0 ? (
                        <>
                          暂未发现包含{' '}
                          <strong className="text-[var(--ink-secondary)]">
                            {rule.keywords.join(' / ')}
                          </strong>{' '}
                          的匹配项。
                        </>
                      ) : (
                        '近期暂无新的 Release 或动态。'
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {visibleHits.map((hit) => {
                        const unread = isHitUnread(hit, rule);
                        return (
                          <a
                            key={hit.id}
                            href={hit.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block p-3 rounded-[11px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-colors space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {unread && (
                                  <span
                                    className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0"
                                    title="未读"
                                  />
                                )}
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--ink-secondary)] font-mono-code text-[11px]">
                                  {sourceIcon(hit.source)}
                                  <span>{hit.badge}</span>
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 text-[var(--ink-muted)] shrink-0">
                                <span>{formatRelativeTime(hit.publishedAt)}</span>
                                <ExternalLink className="w-3 h-3" />
                              </span>
                            </div>

                            <div className="text-[13px] font-medium text-[var(--ink-primary)] leading-snug">
                              {renderHighlightedText(hit.title, hit.matchedKeywords)}
                            </div>

                            {hit.snippet && (
                              <p className="text-[12px] text-[var(--ink-secondary)] leading-relaxed line-clamp-2">
                                {renderHighlightedText(hit.snippet, hit.matchedKeywords)}
                              </p>
                            )}
                          </a>
                        );
                      })}

                      {hits.length > 5 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedRepos((prev) => ({
                              ...prev,
                              [rule.repoFullName]: !expanded,
                            }))
                          }
                          className="w-full py-1.5 text-[12px] text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          {expanded ? '收起部分匹配' : `展开其余 ${hits.length - 5} 条匹配`}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
