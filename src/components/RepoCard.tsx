import React from 'react';
import {
  Archive,
  Clock,
  ExternalLink,
  GitFork,
  Globe,
  Lock,
  Star,
  StickyNote,
} from 'lucide-react';
import type { Category, GitHubRepo, ViewMode } from '../types/github';
import {
  CATEGORY_PALETTE,
  formatCompactNumber,
  formatRelativeTime,
  getLanguageColor,
} from '../utils/format';

interface RepoCardProps {
  repo: GitHubRepo;
  viewMode: ViewMode;
  categories: Category[];
  assignedCategoryIds: string[];
  onSelect: (repo: GitHubRepo) => void;
  showVisibility?: boolean;
  isActive?: boolean;
  compactSplit?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: (repo: GitHubRepo) => void;
  notePreview?: string;
  actionSlot?: React.ReactNode;
}

export const RepoCard: React.FC<RepoCardProps> = ({
  repo,
  viewMode,
  categories,
  assignedCategoryIds,
  onSelect,
  showVisibility = false,
  isActive = false,
  compactSplit = false,
  isFavorite = false,
  onToggleFavorite,
  notePreview,
  actionSlot,
}) => {
  const assignedCategories = React.useMemo(
    () => categories.filter((c) => assignedCategoryIds.includes(c.id)),
    [categories, assignedCategoryIds]
  );

  const visibleTopics = React.useMemo(() => {
    const raw = repo.topics ?? [];
    if (raw.length === 0) return [];
    const maxTopics = assignedCategories.length > 0 ? Math.max(0, 3 - assignedCategories.length) : 3;
    return raw.slice(0, maxTopics);
  }, [repo.topics, assignedCategories.length]);

  const primaryCatColor = assignedCategories[0]
    ? CATEGORY_PALETTE[assignedCategories[0].color]?.dot
    : undefined;

  if (viewMode === 'list') {
    if (compactSplit) {
      return (
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelect(repo)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect(repo);
            }
          }}
          className={`group relative overflow-hidden px-3.5 py-3 rounded-[13px] border transition-colors cursor-pointer ${
            isActive
              ? 'bg-[var(--accent-soft)]/75 border-[var(--accent)]/45'
              : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]'
          }`}
        >
          {isActive && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[12px]"
              style={{ boxShadow: 'inset 3px 0 0 0 var(--accent)' }}
            />
          )}

          <div className="flex items-start gap-2.5">
            <img
              src={repo.owner.avatar_url}
              alt={repo.owner.login}
              loading="lazy"
              className="w-7 h-7 rounded-full border border-[var(--border-hairline)] bg-[var(--accent-soft)] shrink-0 mt-0.5"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[13.5px] font-semibold truncate transition-colors ${
                    isActive
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--ink-primary)] group-hover:text-[var(--accent)]'
                  }`}
                >
                  {repo.owner.login}/{repo.name}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {onToggleFavorite && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(repo);
                      }}
                      className={`p-1 rounded-md transition-all cursor-pointer ${
                        isFavorite
                          ? 'text-amber-500 hover:bg-amber-500/10 opacity-100'
                          : 'text-[var(--ink-muted)] hover:text-amber-500 hover:bg-[var(--bg-subtle)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                      }`}
                      title={isFavorite ? '取消星标' : '加入「我的星标」'}
                      aria-label={isFavorite ? '取消星标' : '加入我的星标'}
                      aria-pressed={isFavorite}
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-400 text-amber-500' : ''}`}
                      />
                    </button>
                  )}
                  <span className="text-[11.5px] text-[var(--ink-muted)]">
                    {formatRelativeTime(repo.pushed_at)}
                  </span>
                </div>
              </div>

              <p className="text-[12px] text-[var(--ink-secondary)] line-clamp-1 mt-0.5">
                {repo.description || '暂无简介，点击右侧查看详情'}
              </p>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ink-muted)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  {repo.language && (
                    <span className="inline-flex items-center gap-1 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: getLanguageColor(repo.language) }}
                      />
                      <span className="truncate">{repo.language}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-0.5 font-mono-code shrink-0">
                    <Star className="w-3 h-3" />
                    {formatCompactNumber(repo.stargazers_count)}
                  </span>
                  {notePreview && (
                    <span
                      className="inline-flex items-center gap-0.5 text-[var(--accent)] shrink-0"
                      title={`个人备注：${notePreview.slice(0, 120)}`}
                    >
                      <StickyNote className="w-3 h-3" />
                    </span>
                  )}
                  {showVisibility && (
                    <span className="inline-flex items-center gap-0.5">
                      {repo.private ? <Lock className="w-2.5 h-2.5" /> : <Globe className="w-2.5 h-2.5" />}
                      {repo.private ? '私有' : '公开'}
                    </span>
                  )}
                </div>

                {assignedCategories.length > 0 && (
                  <div className="flex items-center gap-1">
                    {assignedCategories.slice(0, 2).map((cat) => {
                      const token = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
                      return (
                        <span
                          key={cat.id}
                          className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10.5px] font-medium border leading-none"
                          style={{
                            backgroundColor: token.softBg,
                            color: token.softText,
                            borderColor: token.softBorder,
                          }}
                        >
                          {cat.name}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(repo)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(repo);
          }
        }}
        className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          <img
            src={repo.owner.avatar_url}
            alt={repo.owner.login}
            loading="lazy"
            className="w-8 h-8 rounded-full border border-[var(--border-hairline)] bg-[var(--accent-soft)] shrink-0 mt-0.5 sm:mt-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition-colors truncate">
                {repo.owner.login} / {repo.name}
              </span>
              {showVisibility && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
                  {repo.private ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                  {repo.private ? '私有' : '公开'}
                </span>
              )}
              {repo.archived && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
                  <Archive className="w-3 h-3" />
                  已归档
                </span>
              )}
              {assignedCategories.map((cat) => {
                const token = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
                return (
                  <span
                    key={cat.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border"
                    style={{
                      backgroundColor: token.softBg,
                      color: token.softText,
                      borderColor: token.softBorder,
                    }}
                  >
                    {cat.name}
                  </span>
                );
              })}
            </div>
            <p className="text-[12.5px] text-[var(--ink-secondary)] truncate mt-0.5">
              {repo.description || '暂无仓库简介'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4 text-[12px] text-[var(--ink-muted)] shrink-0 pl-11 sm:pl-0">
          {repo.language && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: getLanguageColor(repo.language) }}
              />
              <span>{repo.language}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-mono-code">
            <Star className="w-3.5 h-3.5" />
            {formatCompactNumber(repo.stargazers_count)}
          </span>
          {notePreview && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] text-[11px]"
              title={`个人备注：${notePreview.slice(0, 140)}`}
            >
              <StickyNote className="w-3 h-3" />
              <span>备注</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {formatRelativeTime(repo.pushed_at)}
          </span>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(repo);
              }}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                isFavorite
                  ? 'text-amber-500 hover:bg-amber-500/10 opacity-100'
                  : 'text-[var(--ink-muted)] hover:text-amber-500 hover:bg-[var(--bg-subtle)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
              }`}
              title={isFavorite ? '取消星标' : '加入「我的星标」'}
              aria-label={isFavorite ? '取消星标' : '加入我的星标'}
              aria-pressed={isFavorite}
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-400 text-amber-500' : ''}`} />
            </button>
          )}
          {actionSlot}
        </div>
      </div>
    );
  }

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onSelect(repo)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(repo);
        }
      }}
      className="group relative flex flex-col justify-between p-5 rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-card)] hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-card-hover)] transition-[border-color,box-shadow] duration-200 cursor-pointer overflow-hidden"
    >
      {/* Curved top-edge accent hugging the card's rounded corners */}
      {primaryCatColor && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[15px]"
          style={{ boxShadow: `inset 0 3px 0 0 ${primaryCatColor}` }}
        />
      )}

      <div>
        {/* Repo Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={repo.owner.avatar_url}
              alt={repo.owner.login}
              loading="lazy"
              className="w-8 h-8 rounded-full border border-[var(--border-hairline)] bg-[var(--accent-soft)] shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[11.5px] text-[var(--ink-muted)] truncate leading-tight">
                {repo.owner.login}
              </div>
              <h3 className="text-[15px] font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition-colors truncate leading-snug">
                {repo.name}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {showVisibility && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
                title={repo.private ? '私有仓库' : '公开仓库'}
              >
                {repo.private ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                {repo.private ? '私有' : '公开'}
              </span>
            )}
            <a
              href={repo.html_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] opacity-0 group-hover:opacity-100 transition-all"
              title="直接打开 GitHub 页面"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(repo);
                }}
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  isFavorite
                    ? 'text-amber-500 hover:bg-amber-500/10 opacity-100'
                    : 'text-[var(--ink-muted)] hover:text-amber-500 hover:bg-[var(--bg-subtle)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                }`}
                title={isFavorite ? '取消星标' : '加入「我的星标」'}
                aria-label={isFavorite ? '取消星标' : '加入我的星标'}
                aria-pressed={isFavorite}
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-400 text-amber-500' : ''}`} />
              </button>
            )}
          </div>
        </div>

        {/* Description */}
        <p className="mt-3 text-[13px] leading-relaxed text-[var(--ink-secondary)] line-clamp-3 min-h-[62px]">
          {repo.description || '这个仓库暂时还没有写简介，点击可查看最新 README 与提交动态。'}
        </p>

        {/* Category Pills + Subtle GitHub Topics */}
        {(assignedCategories.length > 0 || visibleTopics.length > 0) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {assignedCategories.map((cat) => {
              const token = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
              return (
                <span
                  key={cat.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border"
                  style={{
                    backgroundColor: token.softBg,
                    color: token.softText,
                    borderColor: token.softBorder,
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: token.dot }}
                  />
                  {cat.name}
                </span>
              );
            })}
            {visibleTopics.map((topic) => (
              <span
                key={topic}
                className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
              >
                #{topic}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Footer Meta */}
      <div className="mt-4 pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2 text-[12px] text-[var(--ink-muted)]">
        <div className="flex items-center gap-3 min-w-0">
          {repo.language && (
            <span className="inline-flex items-center gap-1.5 truncate">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: getLanguageColor(repo.language) }}
              />
              <span className="truncate">{repo.language}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1 font-mono-code shrink-0">
            <Star className="w-3.5 h-3.5" />
            {formatCompactNumber(repo.stargazers_count)}
          </span>
          {notePreview && (
            <span
              className="inline-flex items-center gap-1 text-[var(--accent)] shrink-0"
              title={`个人备注：${notePreview.slice(0, 140)}`}
            >
              <StickyNote className="w-3.5 h-3.5" />
            </span>
          )}
          {showVisibility && (
            <span className="inline-flex items-center gap-1 font-mono-code shrink-0">
              <GitFork className="w-3.5 h-3.5" />
              {formatCompactNumber(repo.forks_count)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1" title={`最近更新：${repo.pushed_at}`}>
            <Clock className="w-3 h-3" />
            {formatRelativeTime(repo.pushed_at)}
          </span>
          {actionSlot}
        </div>
      </div>
    </article>
  );
};
