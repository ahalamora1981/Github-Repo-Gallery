import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Loader2, Plus, Radar, Trash2, X } from 'lucide-react';
import { useGallery } from '../store/useGalleryStore';
import type { WatchRule, WatchRuleFilters, WatchScanMode, WatchSource } from '../types/github';

interface WatchRuleModalProps {
  open: boolean;
  initialRepoFullName?: string;
  onClose: () => void;
}

const SOURCE_OPTIONS: Array<{ key: WatchSource; label: string; hint: string }> = [
  { key: 'releases', label: 'Releases', hint: '正式版 / 预发布说明' },
  { key: 'prs', label: 'Pull Requests', hint: '已合并或进行中的 PR（适合高频大库）' },
  { key: 'commits', label: 'Commits', hint: '最新提交记录' },
];

export const WatchRuleModal: React.FC<WatchRuleModalProps> = ({
  open,
  initialRepoFullName,
  onClose,
}) => {
  const {
    collectionRepos,
    myRepos,
    watchRules,
    upsertWatchRule,
    removeWatchRule,
  } = useGallery();

  const [repoInput, setRepoInput] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [keywords, setKeywords] = useState<string[]>([]);
  const [sources, setSources] = useState<WatchSource[]>(['releases', 'prs']);
  const [filters, setFilters] = useState<WatchRuleFilters>({
    mergedPrOnly: false,
    ignoreBots: true,
    ignoreDocsChore: false,
  });
  const [scanMode, setScanMode] = useState<WatchScanMode>('auto');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const normalizedRepo = repoInput.trim().toLowerCase();
  const existingRule: WatchRule | undefined = useMemo(
    () => watchRules.find((r) => r.repoFullName === normalizedRepo),
    [watchRules, normalizedRepo]
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitting(false);
    setKeywordInput('');
    setShowSuggestions(false);

    if (initialRepoFullName) {
      const key = initialRepoFullName.toLowerCase();
      setRepoInput(initialRepoFullName);
      const found = watchRules.find((r) => r.repoFullName === key);
      if (found) {
        setKeywords(found.keywords);
        setSources(found.sources.length > 0 ? found.sources : ['releases', 'prs']);
        setFilters({
          mergedPrOnly: Boolean(found.filters?.mergedPrOnly),
          ignoreBots: Boolean(found.filters?.ignoreBots),
          ignoreDocsChore: Boolean(found.filters?.ignoreDocsChore),
        });
        setScanMode(found.scanMode === 'manual' ? 'manual' : 'auto');
      } else {
        setKeywords([]);
        setSources(['releases', 'prs']);
        setFilters({ mergedPrOnly: false, ignoreBots: true, ignoreDocsChore: false });
        setScanMode('auto');
      }
    } else {
      setRepoInput('');
      setKeywords([]);
      setSources(['releases', 'prs']);
      setFilters({ mergedPrOnly: false, ignoreBots: true, ignoreDocsChore: false });
      setScanMode('auto');
    }
  }, [open, initialRepoFullName, watchRules]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const repoSuggestions = useMemo(() => {
    if (initialRepoFullName) return [];
    const seen = new Set<string>();
    const pool = [...collectionRepos, ...myRepos].filter((r) => {
      const key = r.full_name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const q = repoInput.trim().toLowerCase();
    if (!q) return pool.slice(0, 6);
    return pool
      .filter(
        (r) =>
          r.full_name.toLowerCase().includes(q) ||
          (r.description ?? '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [initialRepoFullName, collectionRepos, myRepos, repoInput]);

  if (!open) return null;

  const commitKeywordDraft = (raw: string) => {
    const parts = raw
      .split(/[,，\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setKeywords((prev) => {
      const lowerSet = new Set(prev.map((k) => k.toLowerCase()));
      const additions = parts.filter((p) => !lowerSet.has(p.toLowerCase()));
      return [...prev, ...additions];
    });
    setKeywordInput('');
  };

  const toggleSource = (src: WatchSource) => {
    setSources((prev) => {
      if (prev.includes(src)) {
        if (prev.length === 1) return prev; // Keep at least one source enabled
        return prev.filter((s) => s !== src);
      }
      return [...prev, src];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoInput.trim()) {
      setError('请填写要追踪的仓库（如 vllm-project/vllm 或 GitHub 链接）');
      return;
    }

    const finalKeywords = [...keywords];
    if (keywordInput.trim()) {
      for (const part of keywordInput.split(/[,，\n]+/).map((s) => s.trim()).filter(Boolean)) {
        if (!finalKeywords.some((k) => k.toLowerCase() === part.toLowerCase())) {
          finalKeywords.push(part);
        }
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      await upsertWatchRule(repoInput.trim(), finalKeywords, sources, { filters, scanMode });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存追踪规则失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = () => {
    if (!existingRule) return;
    removeWatchRule(existingRule.repoFullName);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-label="配置更新雷达追踪规则"
        className="relative z-10 w-full max-w-[520px] rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 space-y-5 animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-[11px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <Radar className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-[16.5px] font-semibold text-[var(--ink-primary)]">
                {existingRule ? '编辑雷达追踪规则' : '添加仓库到更新雷达'}
              </h2>
              <p className="text-[12.5px] text-[var(--ink-muted)] mt-0.5">
                追踪新版本 Release 或特定关键词（如 Qwen3.6），规则自动同步至私有 Gist
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Repo input */}
          <div className="space-y-1.5 relative">
            <label className="block text-[12.5px] font-medium text-[var(--ink-primary)]">
              目标仓库（支持直接粘贴任意 GitHub 链接或 owner/repo）
            </label>
            <input
              type="text"
              value={repoInput}
              disabled={Boolean(initialRepoFullName)}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => window.setTimeout(() => setShowSuggestions(false), 160)}
              onChange={(e) => {
                setRepoInput(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="例如：vllm-project/vllm 或 https://github.com/ollama/ollama"
              className="w-full h-10 px-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] text-[13.5px] font-mono-code text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none disabled:opacity-75"
            />

            {showSuggestions && !initialRepoFullName && repoSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-[68px] z-20 rounded-[11px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-lg py-1 max-h-[200px] overflow-y-auto">
                {repoSuggestions.map((repo) => (
                  <button
                    key={repo.full_name}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setRepoInput(repo.full_name);
                      const found = watchRules.find(
                        (r) => r.repoFullName === repo.full_name.toLowerCase()
                      );
                      if (found) {
                        setKeywords(found.keywords);
                        setSources(found.sources);
                        setFilters({
                          mergedPrOnly: Boolean(found.filters?.mergedPrOnly),
                          ignoreBots: Boolean(found.filters?.ignoreBots),
                          ignoreDocsChore: Boolean(found.filters?.ignoreDocsChore),
                        });
                        setScanMode(found.scanMode === 'manual' ? 'manual' : 'auto');
                      }
                      setShowSuggestions(false);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-[var(--bg-subtle)] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="text-[13px] font-medium text-[var(--ink-primary)] truncate">
                      {repo.full_name}
                    </span>
                    {repo.language && (
                      <span className="text-[11px] text-[var(--ink-muted)] shrink-0">
                        {repo.language}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Keywords input */}
          <div className="space-y-1.5">
            <label className="block text-[12.5px] font-medium text-[var(--ink-primary)]">
              追踪关键词（可选，支持多个别名，按回车添加）
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    commitKeywordDraft(keywordInput);
                  }
                }}
                placeholder="如 Qwen3.6、Qwen-3.6、MCP（留空则追踪全部新版本）"
                className="flex-1 h-9 px-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => commitKeywordDraft(keywordInput)}
                disabled={!keywordInput.trim()}
                className="h-9 px-3 rounded-[10px] bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] hover:text-[var(--accent)] text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                添加
              </button>
            </div>

            {keywords.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {keywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-[var(--accent-soft)] text-[var(--accent)]"
                  >
                    <span>{kw}</span>
                    <button
                      type="button"
                      onClick={() => setKeywords((prev) => prev.filter((k) => k !== kw))}
                      aria-label={`移除关键词 ${kw}`}
                      className="hover:opacity-70 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11.5px] text-[var(--ink-muted)]">
                未填关键词时，雷达将默认追踪该仓库的最新 Release 与动态。
              </p>
            )}
          </div>

          {/* Sources */}
          <div className="space-y-1.5">
            <label className="block text-[12.5px] font-medium text-[var(--ink-primary)]">
              监测范围
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {SOURCE_OPTIONS.map((opt) => {
                const active = sources.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => toggleSource(opt.key)}
                    className={`p-2.5 rounded-[10px] border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
                        : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="text-[12.5px] font-semibold">{opt.label}</div>
                    <div className="text-[11px] opacity-80 mt-0.5 leading-snug">{opt.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Noise Reduction Filters */}
          <div className="space-y-1.5">
            <label className="block text-[12.5px] font-medium text-[var(--ink-primary)]">
              降噪过滤（可选，减少大仓库噪音）
            </label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: 'mergedPrOnly', label: '仅看已合并 PR' },
                  { key: 'ignoreBots', label: '忽略 Bot 自动提交' },
                  { key: 'ignoreDocsChore', label: '忽略 docs/chore/ci 杂项' },
                ] as const
              ).map((item) => {
                const checked = Boolean(filters[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                    }
                    className={`h-8 px-3 rounded-[9px] text-[12px] font-medium border transition-colors cursor-pointer ${
                      checked
                        ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
                        : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {checked ? '✓ ' : ''}
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scan Strategy */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div>
              <div className="text-[12.5px] font-medium text-[var(--ink-primary)]">扫描策略</div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                低频仓库设为「仅手动」可节省一键全量扫描额度
              </div>
            </div>
            <div className="inline-flex rounded-[9px] bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-hairline)]">
              {(
                [
                  { key: 'auto', label: '参与全量扫描' },
                  { key: 'manual', label: '仅手动扫描' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setScanMode(opt.key)}
                  className={`px-2.5 py-1 rounded-[7px] text-[12px] font-medium transition-colors cursor-pointer ${
                    scanMode === opt.key
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-[10px] bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer actions */}
          <div className="pt-1 flex items-center justify-between gap-2">
            {existingRule ? (
              <button
                type="button"
                onClick={handleDelete}
                className="h-9 px-3 rounded-[10px] bg-[var(--bg-surface)] hover:bg-[var(--danger-soft)] text-[var(--ink-secondary)] hover:text-[var(--danger)] border border-[var(--border-hairline)] hover:border-transparent text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                取消追踪
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 rounded-[10px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] text-[13px] font-medium cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-9 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Radar className="w-3.5 h-3.5" />
                )}
                <span>保存并立即扫描</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
