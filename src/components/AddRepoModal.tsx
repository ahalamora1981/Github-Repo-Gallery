import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  Check,
  Link2,
  Loader2,
  Search,
  Star,
  X,
} from 'lucide-react';
import { searchGitHubRepos } from '../services/githubApi';
import { useGallery } from '../store/useGalleryStore';
import type { GitHubRepo } from '../types/github';
import {
  CATEGORY_PALETTE,
  formatCompactNumber,
  parseGitHubRepoInput,
} from '../utils/format';

interface AddRepoModalProps {
  open: boolean;
  defaultCategoryId?: string | null;
  onClose: () => void;
}

export const AddRepoModal: React.FC<AddRepoModalProps> = ({
  open,
  defaultCategoryId,
  onClose,
}) => {
  const { token, categories, addRepoByInput, isRepoInGallery } = useGallery();
  const [input, setInput] = useState('');
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [alsoStar, setAlsoStar] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [candidates, setCandidates] = useState<GitHubRepo[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [pickedRepo, setPickedRepo] = useState<GitHubRepo | null>(null);
  const requestSeqRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setInput('');
      setError(null);
      setCandidates([]);
      setSearching(false);
      setSearchError(null);
      setHasSearched(false);
      setPickedRepo(null);
      setSelectedCats(
        defaultCategoryId && defaultCategoryId !== '__uncategorized__' ? [defaultCategoryId] : []
      );
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open, defaultCategoryId]);

  const trimmed = input.trim();
  const parsedDirect = parseGitHubRepoInput(trimmed);
  const isKeywordMode = trimmed.length >= 2 && !parsedDirect && !pickedRepo;

  // Debounced GitHub-wide keyword search when input is not a URL or owner/repo
  useEffect(() => {
    if (!open || !isKeywordMode) {
      setCandidates([]);
      setSearching(false);
      setSearchError(null);
      setHasSearched(false);
      return;
    }

    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;
    setSearching(true);
    setSearchError(null);

    const timer = window.setTimeout(async () => {
      try {
        const res = await searchGitHubRepos(
          { query: trimmed, sort: 'stars', perPage: 8 },
          token || undefined
        );
        if (requestSeqRef.current !== seq) return;
        setCandidates(res.items);
        setHasSearched(true);
      } catch (err) {
        if (requestSeqRef.current !== seq) return;
        setCandidates([]);
        setSearchError(err instanceof Error ? err.message : '搜索 GitHub 仓库失败');
        setHasSearched(true);
      } finally {
        if (requestSeqRef.current === seq) {
          setSearching(false);
        }
      }
    }, 450);

    return () => {
      window.clearTimeout(timer);
    };
  }, [open, isKeywordMode, trimmed, token]);

  if (!open) return null;

  const toggleCat = (id: string) => {
    setSelectedCats((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const handlePickCandidate = (repo: GitHubRepo) => {
    setPickedRepo(repo);
    setInput(repo.full_name);
    setCandidates([]);
    setSearchError(null);
    setHasSearched(false);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;

    if (!parsedDirect) {
      setError('请从下方搜索结果中点选一个仓库，或直接粘贴 GitHub 链接 / owner/repo。');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await addRepoByInput(parsedDirect, selectedCats, Boolean(token) && alsoStar);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加仓库失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-[2px]"
        onClick={onClose}
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-[520px] max-h-[88vh] flex flex-col rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 animate-modal-in overflow-y-auto"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-semibold text-[var(--ink-primary)]">添加 GitHub 仓库</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-1.5 text-[13px] text-[var(--ink-secondary)]">
          直接输入关键词搜 GitHub 全站，或粘贴完整链接 / <span className="font-mono-code">owner/repo</span>。
        </p>

        <div className="mt-4">
          <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)] mb-1.5">
            关键词或仓库地址
          </label>
          <div className="flex items-center gap-2 px-3 h-10 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus-within:border-[var(--accent)]">
            {parsedDirect ? (
              <Link2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
            ) : (
              <Search className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
            )}
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setPickedRepo(null);
                setError(null);
              }}
              placeholder="例如 vllm、langgraph，或 facebook/react"
              className="no-focus-ring flex-1 bg-transparent text-[13.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              required
            />
            {searching && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)] shrink-0" />}
            {input && !searching && (
              <button
                type="button"
                onClick={() => {
                  setInput('');
                  setPickedRepo(null);
                  setCandidates([]);
                  setSearchError(null);
                  setHasSearched(false);
                  inputRef.current?.focus();
                }}
                className="p-0.5 rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                aria-label="清空输入"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Selected candidate preview */}
        {pickedRepo && (
          <div className="mt-2.5 px-3 py-2 rounded-[10px] bg-[var(--accent-soft)]/70 border border-[var(--accent)]/25 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={pickedRepo.owner.avatar_url}
                alt={pickedRepo.owner.login}
                className="w-6 h-6 rounded-full border border-[var(--border-hairline)] shrink-0"
              />
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[var(--ink-primary)] truncate">
                  {pickedRepo.full_name}
                </div>
                {pickedRepo.description && (
                  <div className="text-[11.5px] text-[var(--ink-secondary)] truncate">
                    {pickedRepo.description}
                  </div>
                )}
              </div>
            </div>
            <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
          </div>
        )}

        {/* Keyword search candidates */}
        {isKeywordMode && (searching || searchError || hasSearched) && (
          <div className="mt-2.5 rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] overflow-hidden">
            {searching ? (
              <div className="py-5 flex items-center justify-center gap-2 text-[12.5px] text-[var(--ink-muted)]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                <span>正在搜索 GitHub 全站仓库…</span>
              </div>
            ) : searchError ? (
              <div className="p-3 text-[12.5px] text-[var(--danger)] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{searchError}</span>
              </div>
            ) : candidates.length === 0 ? (
              <div className="py-4 text-center text-[12.5px] text-[var(--ink-muted)]">
                未找到与「{trimmed}」匹配的仓库
              </div>
            ) : (
              <div className="max-h-[220px] overflow-y-auto divide-y divide-[var(--border-hairline)]">
                {candidates.map((repo) => {
                  const saved = isRepoInGallery(repo.full_name);
                  return (
                    <button
                      key={repo.id}
                      type="button"
                      onClick={() => handlePickCandidate(repo)}
                      className="w-full px-3 py-2.5 text-left hover:bg-[var(--bg-subtle)] transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <img
                          src={repo.owner.avatar_url}
                          alt={repo.owner.login}
                          className="w-6 h-6 rounded-full border border-[var(--border-hairline)] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[13px] font-medium text-[var(--ink-primary)] truncate">
                              {repo.full_name}
                            </span>
                            {saved && (
                              <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                                已收藏
                              </span>
                            )}
                          </div>
                          {repo.description && (
                            <div className="text-[11.5px] text-[var(--ink-secondary)] truncate mt-0.5">
                              {repo.description}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-mono-code text-[var(--ink-muted)] shrink-0">
                        <Star className="w-3 h-3" />
                        {formatCompactNumber(repo.stargazers_count)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {categories.length > 0 && (
          <div className="mt-4">
            <label className="block text-[12.5px] font-medium text-[var(--ink-secondary)] mb-2">
              归入分类（可多选）
            </label>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const selected = selectedCats.includes(cat.id);
                const palette = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCat(cat.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-medium border transition-all cursor-pointer ${
                      selected
                        ? ''
                        : 'bg-[var(--bg-canvas)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                    }`}
                    style={
                      selected
                        ? {
                            backgroundColor: palette.softBg,
                            color: palette.softText,
                            borderColor: palette.softBorder,
                          }
                        : undefined
                    }
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: palette.dot }}
                    />
                    <span>{cat.name}</span>
                    {selected && <BookmarkCheck className="w-3 h-3" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {token && (
          <label className="mt-4 flex items-center gap-2 text-[13px] text-[var(--ink-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={alsoStar}
              onChange={(e) => setAlsoStar(e.target.checked)}
              className="rounded accent-[var(--accent)]"
            />
            <span>同时在我的 GitHub 账号上 Star 该仓库</span>
          </label>
        )}

        {error && (
          <div className="mt-4 p-3 rounded-[10px] bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-[10px] text-[13px] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={submitting || !parsedDirect}
            className="h-9 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{submitting ? '正在拉取...' : '收进画廊'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
