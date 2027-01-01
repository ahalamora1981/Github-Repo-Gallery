import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Clock,
  Flame,
  RefreshCw,
  Sparkles,
  Star,
  TrendingUp,
} from 'lucide-react';
import { fetchOfficialTrendingRepos, fetchTrendingRepos } from '../services/githubApi';
import { useGallery } from '../store/useGalleryStore';
import type { GitHubRepo, TrendingPeriod, TrendingSource } from '../types/github';
import {
  CATEGORY_PALETTE,
  formatCompactNumber,
  formatRelativeTime,
  getLanguageColor,
} from '../utils/format';

interface TrendingViewProps {
  onSelectRepo: (repo: GitHubRepo) => void;
}

const POPULAR_LANGUAGES = [
  'All',
  'TypeScript',
  'Python',
  'Rust',
  'Go',
  'JavaScript',
  'Vue',
  'Swift',
  'C++',
  'Java',
];

const OFFICIAL_PERIOD_OPTIONS: { value: TrendingPeriod; label: string; deltaLabel: string }[] = [
  { value: 'daily', label: '今日', deltaLabel: '今日' },
  { value: 'weekly', label: '本周', deltaLabel: '本周' },
  { value: 'monthly', label: '本月', deltaLabel: '本月' },
];

const NEW_REPO_PERIOD_OPTIONS: { value: TrendingPeriod; label: string }[] = [
  { value: 'daily', label: '近 3 天热飙' },
  { value: 'weekly', label: '本周新星' },
  { value: 'monthly', label: '本月流行' },
];

export const TrendingView: React.FC<TrendingViewProps> = ({ onSelectRepo }) => {
  const {
    token,
    categories,
    isRepoInGallery,
    saveTrendingRepo,
    favoriteRepoSet,
    toggleFavoriteRepo,
  } = useGallery();

  const [source, setSource] = useState<TrendingSource>('official');
  const [period, setPeriod] = useState<TrendingPeriod>('weekly');
  const [language, setLanguage] = useState<string>('All');
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [fallbackUsed, setFallbackUsed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pickerRepoKey, setPickerRepoKey] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const loadTrending = React.useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      setError(null);
      setFallbackUsed(false);
      try {
        if (source === 'official') {
          const res = await fetchOfficialTrendingRepos(period, language, forceRefresh);
          setRepos(res.items);
        } else {
          const res = await fetchTrendingRepos(period, language, token || undefined);
          setRepos(res.items);
          setFallbackUsed(res.fallbackUsed);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : '加载流行榜单失败');
      } finally {
        setLoading(false);
      }
    },
    [source, period, language, token]
  );

  useEffect(() => {
    void loadTrending(false);
  }, [loadTrending]);

  const handleSaveWithCategory = async (repo: GitHubRepo, categoryId?: string) => {
    const key = repo.full_name.toLowerCase();
    setSavingKey(key);
    try {
      await saveTrendingRepo(repo, categoryId ? [categoryId] : [], Boolean(token));
      setPickerRepoKey(null);
    } finally {
      setSavingKey(null);
    }
  };

  const periodOptions = source === 'official' ? OFFICIAL_PERIOD_OPTIONS : NEW_REPO_PERIOD_OPTIONS;

  return (
    <div className="w-full max-w-[1848px] mx-auto space-y-5">
      {/* Filter Bar */}
      <div className="bg-[var(--bg-surface)] p-3.5 rounded-[14px] border border-[var(--border-hairline)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Source Switcher: Official GitHub Trending vs Newly Created Hot Repos */}
            <div
              role="tablist"
              aria-label="榜单来源"
              className="inline-flex rounded-[10px] bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-hairline)]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={source === 'official'}
                onClick={() => setSource('official')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                  source === 'official'
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
                title="同步 GitHub 官网 Trending 页：按本周期新增 Star 数排名（含老牌项目）"
              >
                <Flame className="w-3.5 h-3.5" />
                <span>官方趋势</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={source === 'new-repos'}
                onClick={() => setSource('new-repos')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                  source === 'new-repos'
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
                title="搜索近期新创建的开源仓库：按总 Star 数排名"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>新创热榜</span>
              </button>
            </div>

            <span className="hidden sm:inline-block h-4 w-px bg-[var(--border-hairline)]" />

            {/* Time Range Switcher */}
            <div className="inline-flex rounded-[10px] bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-hairline)]">
              {periodOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPeriod(opt.value)}
                  className={`px-3 py-1.5 rounded-[8px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                    period === opt.value
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadTrending(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[12.5px] text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>刷新榜单</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {POPULAR_LANGUAGES.map((lang) => {
            const active = language === lang;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => setLanguage(lang)}
                className={`px-2.5 py-1 rounded-full text-[12px] transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-transparent font-medium'
                    : 'bg-transparent text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                }`}
              >
                {lang === 'All' ? '全部语言' : lang}
              </button>
            );
          })}
        </div>
      </div>

      {source === 'official' && !loading && !error && (
        <div className="text-[12px] text-[var(--ink-muted)] px-1">
          与 GitHub 官网 Trending 同步：按「{OFFICIAL_PERIOD_OPTIONS.find((o) => o.value === period)?.label}新增 Star」排名（包含成熟开源项目）。
        </div>
      )}

      {source === 'new-repos' && fallbackUsed && !loading && !error && (
        <div className="text-[12.5px] text-[var(--ink-muted)] px-1">
          当前筛选下近期新仓库较少，已为你展示近期活跃的高 Star 热门项目。
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[212px] rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-3 animate-pulse"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-[var(--bg-subtle)]" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3 w-20 rounded bg-[var(--bg-subtle)]" />
                  <div className="h-4 w-36 rounded bg-[var(--bg-subtle)]" />
                </div>
              </div>
              <div className="h-3.5 w-full rounded bg-[var(--bg-subtle)]" />
              <div className="h-3.5 w-4/5 rounded bg-[var(--bg-subtle)]" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="p-5 rounded-[14px] bg-[var(--danger-soft)] text-[var(--danger)] flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-[13.5px]">
            <div className="font-medium">未能获取流行榜单</div>
            <p className="mt-1 opacity-90">{error}</p>
            <button
              type="button"
              onClick={() => void loadTrending(true)}
              className="mt-3 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] text-[var(--ink-primary)] text-[12.5px] font-medium cursor-pointer"
            >
              重新加载
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {repos.map((repo) => {
            const key = repo.full_name.toLowerCase();
            const saved = isRepoInGallery(repo.full_name);
            const isFav = favoriteRepoSet.has(key);
            const pickerOpen = pickerRepoKey === key;
            const visibleTopics = (repo.topics ?? []).slice(0, 3);

            return (
              <article
                key={repo.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectRepo(repo)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectRepo(repo);
                  }
                }}
                className="group relative flex flex-col justify-between p-5 rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] transition-all cursor-pointer"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={repo.owner.avatar_url}
                        alt={repo.owner.login}
                        loading="lazy"
                        className="w-8 h-8 rounded-full border border-[var(--border-hairline)] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-[11.5px] text-[var(--ink-muted)] truncate">
                          {repo.owner.login}
                        </div>
                        <h3 className="text-[15px] font-semibold text-[var(--ink-primary)] truncate">
                          {repo.name}
                        </h3>
                      </div>
                    </div>

                    {/* Star + Save / Categorize Buttons */}
                    <div
                      className="relative flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => toggleFavoriteRepo(repo)}
                        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                          isFav
                            ? 'text-amber-500 hover:bg-amber-500/10 opacity-100'
                            : 'text-[var(--ink-muted)] hover:text-amber-500 hover:bg-[var(--bg-subtle)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                        }`}
                        title={isFav ? '取消星标' : '加入「我的星标」'}
                        aria-label={isFav ? '取消星标' : '加入我的星标'}
                        aria-pressed={isFav}
                      >
                        <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400 text-amber-500' : ''}`} />
                      </button>
                      {saved ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium bg-[var(--accent-soft)] text-[var(--accent)]">
                          <BookmarkCheck className="w-3.5 h-3.5" />
                          已收藏
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={savingKey === key}
                          onClick={() => {
                            if (categories.length === 0) {
                              handleSaveWithCategory(repo);
                            } else {
                              setPickerRepoKey(pickerOpen ? null : key);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          收进画廊
                        </button>
                      )}

                      {pickerOpen && (
                        <div
                          className="absolute right-0 mt-1.5 w-48 rounded-[12px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-1.5 z-30 animate-modal-in"
                          style={{ boxShadow: 'var(--shadow-modal)' }}
                        >
                          <div className="px-2 py-1 text-[11px] text-[var(--ink-muted)]">
                            选择要归入的分类
                          </div>
                          {categories.map((cat) => {
                            const palette = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => handleSaveWithCategory(repo, cat.id)}
                                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[8px] text-[12.5px] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors text-left cursor-pointer"
                              >
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: palette.dot }}
                                />
                                <span className="truncate">{cat.name}</span>
                              </button>
                            );
                          })}
                          <div className="my-1 border-t border-[var(--border-hairline)]" />
                          <button
                            type="button"
                            onClick={() => handleSaveWithCategory(repo)}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[8px] text-[12.5px] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] transition-colors text-left cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>暂不分类，直接收藏</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="mt-3 text-[13px] leading-relaxed text-[var(--ink-secondary)] line-clamp-3 min-h-[62px]">
                    {repo.description || '暂无简介，点击查看 README 详情。'}
                  </p>

                  {visibleTopics.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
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

                <div className="mt-4 pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between text-[12px] text-[var(--ink-muted)]">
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
                    <span className="inline-flex items-center gap-1 font-mono-code text-[var(--accent)] font-medium">
                      <Star className="w-3.5 h-3.5" />
                      {formatCompactNumber(repo.stargazers_count)}
                    </span>
                  </div>
                  {typeof repo.trending_stars_delta === 'number' && repo.trending_stars_delta > 0 ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-medium bg-[var(--accent-soft)] text-[var(--accent)] font-mono-code shrink-0">
                      <TrendingUp className="w-3 h-3" />
                      <span>
                        +{formatCompactNumber(repo.trending_stars_delta)}{' '}
                        {repo.trending_period === 'daily'
                          ? '今日'
                          : repo.trending_period === 'monthly'
                          ? '本月'
                          : '本周'}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatRelativeTime(repo.pushed_at)}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
