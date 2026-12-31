import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CornerDownLeft,
  FolderGit2,
  Search,
  Star,
  Tag,
  X,
} from 'lucide-react';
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
  | { kind: 'repo'; repo: GitHubRepo; source: '收藏' | '我的仓库' };

export const CommandSearch: React.FC<CommandSearchProps> = ({
  open,
  onClose,
  onSelectRepo,
  onSelectCategory,
}) => {
  const { categories, collectionRepos, myRepos } = useGallery();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    const items: SearchResultItem[] = [];

    // Matching categories
    categories.forEach((cat) => {
      if (!q || cat.name.toLowerCase().includes(q)) {
        items.push({ kind: 'category', category: cat });
      }
    });

    // Deduplicated repos (collections + myRepos)
    const seen = new Set<string>();
    const matchRepo = (repo: GitHubRepo) => {
      if (!q) return true;
      return (
        repo.full_name.toLowerCase().includes(q) ||
        (repo.description ?? '').toLowerCase().includes(q) ||
        (repo.language ?? '').toLowerCase().includes(q) ||
        (repo.topics ?? []).some((t) => t.toLowerCase().includes(q))
      );
    };

    collectionRepos.forEach((repo) => {
      const key = repo.full_name.toLowerCase();
      if (!seen.has(key) && matchRepo(repo)) {
        seen.add(key);
        items.push({ kind: 'repo', repo, source: '收藏' });
      }
    });

    myRepos.forEach((repo) => {
      const key = repo.full_name.toLowerCase();
      if (!seen.has(key) && matchRepo(repo)) {
        seen.add(key);
        items.push({ kind: 'repo', repo, source: '我的仓库' });
      }
    });

    return items.slice(0, 18);
  }, [query, categories, collectionRepos, myRepos]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const triggerItem = (item: SearchResultItem) => {
    if (item.kind === 'category') {
      onSelectCategory(item.category.id);
    } else {
      onSelectRepo(item.repo);
    }
    onClose();
  };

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
  }, [open, results, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4">
      <div
        className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-label="全局快捷搜索"
        className="relative z-10 w-full max-w-[580px] rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-strong)] overflow-hidden animate-modal-in"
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
            placeholder="搜索仓库名、描述、语言、或分类..."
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
        <div className="max-h-[380px] overflow-y-auto p-2">
          {results.length === 0 ? (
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
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-muted)] shrink-0">
                          {item.source}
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
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 flex items-center justify-between text-[11.5px] text-[var(--ink-muted)]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <FolderGit2 className="w-3.5 h-3.5" />
              共索引 {collectionRepos.length + myRepos.length} 个仓库
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span>↑↓ 选择</span>
            <span>Enter 打开详情</span>
          </div>
        </div>
      </div>
    </div>
  );
};
