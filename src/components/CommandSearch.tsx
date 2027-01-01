import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CornerDownLeft,
  FolderGit2,
  Globe,
  Loader2,
  Search,
  Star,
  StickyNote,
  Tag,
  X,
} from 'lucide-react';
import { searchGitHubRepos } from '../services/githubApi';
import { useGallery } from '../store/useGalleryStore';
import type { Category, GitHubRepo } from '../types/github';
import { CATEGORY_PALETTE, formatCompactNumber } from '../utils/format';

interface CommandSearchProps {
  open: boolean;
  onClose: () => void;
  onSelectRepo: (repo: GitHubRepo) => void;
  onSelectCategory: (categoryId: string) => void;
}

type SearchResultItem =
  | { kind: 'category'; category: Category }
  | {
      kind: 'repo';
      repo: GitHubRepo;
      source: '星标' | '收藏' | '我的仓库' | '备注';
      matchedNoteSnippet?: string;
    }
  | { kind: 'github-trigger'; query: string }
  | { kind: 'github-repo'; repo: GitHubRepo; alreadySaved: boolean };

function extractNoteMatchSnippet(content: string, query: string): string {
  const cleaned = content.replace(/[#>*_`~[\]()]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!query) return cleaned.slice(0, 80);
  const idx = cleaned.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return cleaned.slice(0, 80);
  const start = Math.max(0, idx - 24);
  const end = Math.min(cleaned.length, idx + 76);
  return `${start > 0 ? '…' : ''}${cleaned.slice(start, end).trim()}${end < cleaned.length ? '…' : ''}`;
}

export const CommandSearch: React.FC<CommandSearchProps> = ({
  open,
  onClose,
  onSelectRepo,
  onSelectCategory,
}) => {
  const {
    token,
    categories,
    collectionRepos,
    favoriteRepos,
    favoriteRepoSet,
    repoNotes,
    getCachedRepo,
    myRepos,
    isRepoInGallery,
  } = useGallery();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [remoteQuery, setRemoteQuery] = useState('');
  const [remoteRepos, setRemoteRepos] = useState<GitHubRepo[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [remoteSearched, setRemoteSearched] = useState(false);
  const requestSeqRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setRemoteQuery('');
      setRemoteRepos([]);
      setRemoteLoading(false);
      setRemoteError(null);
      setRemoteSearched(false);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const trimmedQuery = query.trim();

  // Clear stale remote results when user edits query away from last searched keyword
  useEffect(() => {
    if (trimmedQuery.toLowerCase() !== remoteQuery.toLowerCase()) {
      setRemoteRepos([]);
      setRemoteError(null);
      setRemoteSearched(false);
    }
  }, [trimmedQuery, remoteQuery]);

  const runGitHubSearch = useCallback(
    async (targetQuery: string) => {
      const q = targetQuery.trim();
      if (q.length < 2) return;
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;
      setRemoteQuery(q);
      setRemoteLoading(true);
      setRemoteError(null);
      setRemoteSearched(true);

      try {
        const res = await searchGitHubRepos(
          { query: q, sort: 'stars', perPage: 10 },
          token || undefined
        );
        if (requestSeqRef.current !== seq) return;
        setRemoteRepos(res.items);
      } catch (err) {
        if (requestSeqRef.current !== seq) return;
        setRemoteRepos([]);
        setRemoteError(err instanceof Error ? err.message : 'GitHub 全站搜索失败，请稍后重试');
      } finally {
        if (requestSeqRef.current === seq) {
          setRemoteLoading(false);
        }
      }
    },
    [token]
  );

  const localResults = useMemo<SearchResultItem[]>(() => {
    const q = trimmedQuery.toLowerCase();
    const items: SearchResultItem[] = [];

    // Matching categories
    categories.forEach((cat) => {
      if (!q || cat.name.toLowerCase().includes(q)) {
        items.push({ kind: 'category', category: cat });
      }
    });

    // Deduplicated repos (favorites + collections + myRepos + noted repos)
    const seen = new Set<string>();
    const getMatchInfo = (repo: GitHubRepo): { matched: boolean; noteSnippet?: string } => {
      const noteText = repoNotes[repo.full_name.toLowerCase()]?.content ?? '';
      if (!q) return { matched: true };
      const metaMatched =
        repo.full_name.toLowerCase().includes(q) ||
        (repo.description ?? '').toLowerCase().includes(q) ||
        (repo.language ?? '').toLowerCase().includes(q) ||
        (repo.topics ?? []).some((t) => t.toLowerCase().includes(q));
      const noteMatched = Boolean(noteText && noteText.toLowerCase().includes(q));
      if (!metaMatched && !noteMatched) return { matched: false };
      return {
        matched: true,
        noteSnippet: noteMatched ? extractNoteMatchSnippet(noteText, q) : undefined,
      };
    };

    const pushCandidate = (repo: GitHubRepo, source: '星标' | '收藏' | '我的仓库' | '备注') => {
      const key = repo.full_name.toLowerCase();
      if (seen.has(key)) return;
      const { matched, noteSnippet } = getMatchInfo(repo);
      if (matched) {
        seen.add(key);
        items.push({ kind: 'repo', repo, source, matchedNoteSnippet: noteSnippet });
      }
    };

    favoriteRepos.forEach((repo) => pushCandidate(repo, '星标'));
    collectionRepos.forEach((repo) => pushCandidate(repo, '收藏'));
    myRepos.forEach((repo) => pushCandidate(repo, '我的仓库'));

    // Also include any cached repo with a private note (e.g. annotated from Trending/Search)
    Object.keys(repoNotes).forEach((noteRepoKey) => {
      if (seen.has(noteRepoKey)) return;
      const cached = getCachedRepo(noteRepoKey);
      if (cached) {
        pushCandidate(cached, '备注');
      }
    });

    return items.slice(0, 12);
  }, [trimmedQuery, categories, favoriteRepos, collectionRepos, myRepos, repoNotes, getCachedRepo]);

  const results = useMemo<SearchResultItem[]>(() => {
    const items: SearchResultItem[] = [...localResults];

    if (trimmedQuery.length >= 2) {
      if (!remoteSearched || trimmedQuery.toLowerCase() !== remoteQuery.toLowerCase()) {
        items.push({ kind: 'github-trigger', query: trimmedQuery });
      } else if (remoteRepos.length > 0) {
        const localSeen = new Set(
          localResults
            .filter(
              (
                i
              ): i is Extract<SearchResultItem, { kind: 'repo' }> => i.kind === 'repo'
            )
            .map((i) => i.repo.full_name.toLowerCase())
        );
        remoteRepos.forEach((repo) => {
          const key = repo.full_name.toLowerCase();
          if (!localSeen.has(key)) {
            items.push({
              kind: 'github-repo',
              repo,
              alreadySaved: isRepoInGallery(repo.full_name),
            });
          }
        });
      }
    }

    return items;
  }, [localResults, trimmedQuery, remoteSearched, remoteQuery, remoteRepos, isRepoInGallery]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const triggerItem = useCallback(
    (item: SearchResultItem) => {
      if (item.kind === 'category') {
        onSelectCategory(item.category.id);
        onClose();
      } else if (item.kind === 'github-trigger') {
        void runGitHubSearch(item.query);
      } else {
        onSelectRepo(item.repo);
        onClose();
      }
    },
    [onSelectCategory, onSelectRepo, onClose, runGitHubSearch]
  );

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (results.length === 0 ? 0 : (prev + 1) % results.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          results.length === 0 ? 0 : (prev - 1 + results.length) % results.length
        );
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        triggerItem(results[activeIndex]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, results, activeIndex, onClose, triggerItem]);

  if (!open) return null;

  const firstRemoteIndex = results.findIndex((i) => i.kind === 'github-repo');

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4">
      <div
        className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-label="全局快捷搜索"
        className="relative z-10 w-full max-w-[600px] rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-strong)] overflow-hidden animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-hairline)]">
          <Search className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索本地仓库、备注、分类，或按回车搜 GitHub 全站..."
            className="no-focus-ring flex-1 bg-transparent text-[14.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd className="px-1.5 py-0.5 text-[11px] font-mono-code rounded bg-[var(--bg-subtle)] text-[var(--ink-muted)] border border-[var(--border-hairline)]">
            Esc
          </kbd>
        </div>

        {/* Result List */}
        <div className="max-h-[430px] overflow-y-auto p-2">
          {results.length === 0 && !remoteLoading && !remoteError ? (
            <div className="py-12 text-center text-[13.5px] text-[var(--ink-muted)]">
              没有找到与「{query}」匹配的仓库或分类
            </div>
          ) : (
            results.map((item, idx) => {
              const isActive = idx === activeIndex;
              if (item.kind === 'category') {
                const palette = CATEGORY_PALETTE[item.category.color] ?? CATEGORY_PALETTE.sage;
                return (
                  <button
                    key={`cat-${item.category.id}`}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => triggerItem(item)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[10px] text-left transition-colors cursor-pointer ${
                      isActive ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Tag className="w-4 h-4 shrink-0" style={{ color: palette.dot }} />
                      <span className="text-[13.5px] font-medium text-[var(--ink-primary)] truncate">
                        {item.category.name}
                      </span>
                      <span className="text-[11.5px] text-[var(--ink-muted)]">分类</span>
                    </div>
                    {isActive && <CornerDownLeft className="w-3.5 h-3.5 text-[var(--accent)]" />}
                  </button>
                );
              }

              if (item.kind === 'github-trigger') {
                return (
                  <button
                    key="github-search-trigger"
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => triggerItem(item)}
                    className={`mt-1 w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[10px] text-left border border-dashed border-[var(--border-strong)] transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40'
                        : 'hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Globe className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <span className="text-[13px] font-medium text-[var(--ink-primary)] truncate">
                        在 GitHub 全站搜索「<span className="text-[var(--accent)]">{item.query}</span>」
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11.5px] text-[var(--ink-muted)] shrink-0">
                      {isActive && <CornerDownLeft className="w-3.5 h-3.5 text-[var(--accent)]" />}
                      <span>Search API</span>
                    </span>
                  </button>
                );
              }

              if (item.kind === 'github-repo') {
                return (
                  <React.Fragment key={`gh-${item.repo.full_name}`}>
                    {idx === firstRemoteIndex && (
                      <div className="mt-2 mb-1 px-3 pt-2 border-t border-[var(--border-hairline)] flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--ink-muted)]">
                        <Globe className="w-3.5 h-3.5 text-[var(--accent)]" />
                        <span>GitHub 全站搜索结果（点击预览 README 并收进画廊）</span>
                      </div>
                    )}
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => triggerItem(item)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[10px] text-left transition-colors cursor-pointer ${
                        isActive ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <img
                          src={item.repo.owner.avatar_url}
                          alt={item.repo.owner.login}
                          className="w-6 h-6 rounded-full border border-[var(--border-hairline)] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[13.5px] font-medium text-[var(--ink-primary)] truncate">
                              {item.repo.full_name}
                            </span>
                            <span
                              className={`text-[11px] px-1.5 py-0.5 rounded shrink-0 ${
                                item.alreadySaved
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)]'
                              }`}
                            >
                              {item.alreadySaved ? '已收藏' : item.repo.language || 'GitHub'}
                            </span>
                          </div>
                          {item.repo.description && (
                            <div className="text-[12px] text-[var(--ink-secondary)] truncate mt-0.5">
                              {item.repo.description}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 text-[12px] text-[var(--ink-muted)] shrink-0">
                        <span className="inline-flex items-center gap-1 font-mono-code">
                          <Star className="w-3 h-3" />
                          {formatCompactNumber(item.repo.stargazers_count)}
                        </span>
                        {isActive && <CornerDownLeft className="w-3.5 h-3.5 text-[var(--accent)]" />}
                      </div>
                    </button>
                  </React.Fragment>
                );
              }

              return (
                <button
                  key={`repo-${item.repo.full_name}`}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => triggerItem(item)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[10px] text-left transition-colors cursor-pointer ${
                    isActive ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <img
                      src={item.repo.owner.avatar_url}
                      alt={item.repo.owner.login}
                      className="w-6 h-6 rounded-full border border-[var(--border-hairline)] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[13.5px] font-medium text-[var(--ink-primary)] truncate">
                          {item.repo.full_name}
                        </span>
                        {favoriteRepoSet.has(item.repo.full_name.toLowerCase()) && (
                          <Star className="w-3 h-3 fill-amber-400 text-amber-500 shrink-0" />
                        )}
                        {repoNotes[item.repo.full_name.toLowerCase()]?.content?.trim() && (
                          <StickyNote className="w-3 h-3 text-[var(--accent)] shrink-0" />
                        )}
                        <span
                          className={`text-[11px] px-1.5 py-0.5 rounded shrink-0 ${
                            item.source === '星标'
                              ? 'bg-amber-500/12 text-amber-500'
                              : item.source === '备注'
                                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)]'
                          }`}
                        >
                          {item.source}
                        </span>
                      </div>
                      {item.matchedNoteSnippet ? (
                        <div className="text-[12px] text-[var(--accent)] truncate mt-0.5">
                          备注命中：{item.matchedNoteSnippet}
                        </div>
                      ) : (
                        item.repo.description && (
                          <div className="text-[12px] text-[var(--ink-secondary)] truncate mt-0.5">
                            {item.repo.description}
                          </div>
                        )
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 text-[12px] text-[var(--ink-muted)] shrink-0">
                    <span className="inline-flex items-center gap-1 font-mono-code">
                      <Star className="w-3 h-3" />
                      {formatCompactNumber(item.repo.stargazers_count)}
                    </span>
                    {isActive && <CornerDownLeft className="w-3.5 h-3.5 text-[var(--accent)]" />}
                  </div>
                </button>
              );
            })
          )}

          {remoteLoading && (
            <div className="py-5 flex items-center justify-center gap-2 text-[12.5px] text-[var(--ink-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
              <span>正在搜索 GitHub 全站仓库…</span>
            </div>
          )}

          {remoteError && (
            <div className="m-2 p-3 rounded-[10px] bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{remoteError}</span>
            </div>
          )}

          {!remoteLoading &&
            !remoteError &&
            remoteSearched &&
            trimmedQuery.toLowerCase() === remoteQuery.toLowerCase() &&
            remoteRepos.length === 0 && (
              <div className="py-4 text-center text-[12.5px] text-[var(--ink-muted)] border-t border-[var(--border-hairline)] mt-2">
                GitHub 全站也没有找到与「{remoteQuery}」匹配的仓库
              </div>
            )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 flex items-center justify-between text-[11.5px] text-[var(--ink-muted)]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <FolderGit2 className="w-3.5 h-3.5" />
              本地索引 {collectionRepos.length + myRepos.length} 个仓库
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span>↑↓ 选择</span>
            <span>Enter 确认 / 搜全站</span>
          </div>
        </div>
      </div>
    </div>
  );
};
