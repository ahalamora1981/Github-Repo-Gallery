import React, { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Sparkles, X } from 'lucide-react';
import { useGallery } from '../store/useGalleryStore';
import type { Category, GitHubRepo } from '../types/github';
import { buildAutoClassifyPlan, extractFeedbackTerms } from '../utils/autoClassify';
import { CATEGORY_PALETTE } from '../utils/format';

interface AutoClassifyModalProps {
  open: boolean;
  onClose: () => void;
}

export const AutoClassifyModal: React.FC<AutoClassifyModalProps> = ({ open, onClose }) => {
  const {
    categories,
    collectionRepos,
    repoCategories,
    applyBatchClassification,
    appendCategoryMatchKeywords,
    token,
    autoSync,
  } = useGallery();

  const [includeMissingDefaults, setIncludeMissingDefaults] = useState(true);
  const [filterCatId, setFilterCatId] = useState<string>('all');
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [overrides, setOverrides] = useState<Record<string, string[]>>({});
  const [editingRepoKey, setEditingRepoKey] = useState<string | null>(null);
  const [feedbackHints, setFeedbackHints] = useState<
    Record<string, { catId: string; terms: string[] }>
  >({});
  const [learnedFeedbackKeys, setLearnedFeedbackKeys] = useState<Record<string, boolean>>({});
  const [pendingRuleKeywords, setPendingRuleKeywords] = useState<Record<string, string[]>>({});

  const uncategorizedRepos = useMemo(
    () =>
      collectionRepos.filter(
        (repo) => (repoCategories[repo.full_name.toLowerCase()] ?? []).length === 0
      ),
    [collectionRepos, repoCategories]
  );

  const plan = useMemo(
    () => buildAutoClassifyPlan(uncategorizedRepos, categories, includeMissingDefaults),
    [uncategorizedRepos, categories, includeMissingDefaults]
  );

  // Reset per-repo selection & overrides whenever modal opens or mode changes
  useEffect(() => {
    if (!open) return;
    const nextSelected: Record<string, boolean> = {};
    const nextOverrides: Record<string, string[]> = {};
    for (const item of plan.suggestions) {
      const key = item.repo.full_name.toLowerCase();
      nextSelected[key] = true;
      nextOverrides[key] = item.categoryIds;
    }
    setSelectedMap(nextSelected);
    setOverrides(nextOverrides);
    setFilterCatId('all');
    setEditingRepoKey(null);
    setFeedbackHints({});
    setLearnedFeedbackKeys({});
    setPendingRuleKeywords({});
  }, [open, includeMissingDefaults, plan.suggestions]);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const cat of plan.effectiveCategories) {
      map.set(cat.id, cat);
    }
    return map;
  }, [plan.effectiveCategories]);

  const existingCategoryIdSet = useMemo(
    () => new Set(categories.map((c) => c.id)),
    [categories]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of plan.suggestions) {
      const key = item.repo.full_name.toLowerCase();
      const catIds = overrides[key] ?? item.categoryIds;
      for (const cid of catIds) {
        counts[cid] = (counts[cid] ?? 0) + 1;
      }
    }
    return counts;
  }, [plan.suggestions, overrides]);

  const visibleSuggestions = useMemo(() => {
    if (filterCatId === 'all') return plan.suggestions;
    return plan.suggestions.filter((item) => {
      const key = item.repo.full_name.toLowerCase();
      const catIds = overrides[key] ?? item.categoryIds;
      return catIds.includes(filterCatId);
    });
  }, [plan.suggestions, filterCatId, overrides]);

  const selectedCount = useMemo(() => {
    let count = 0;
    for (const item of plan.suggestions) {
      const key = item.repo.full_name.toLowerCase();
      const catIds = overrides[key] ?? item.categoryIds;
      if (selectedMap[key] && catIds.length > 0) {
        count += 1;
      }
    }
    return count;
  }, [plan.suggestions, selectedMap, overrides]);

  if (!open) return null;

  const allVisibleSelected =
    visibleSuggestions.length > 0 &&
    visibleSuggestions.every((item) => selectedMap[item.repo.full_name.toLowerCase()]);

  const handleToggleAllVisible = () => {
    const nextVal = !allVisibleSelected;
    setSelectedMap((prev) => {
      const copy = { ...prev };
      for (const item of visibleSuggestions) {
        copy[item.repo.full_name.toLowerCase()] = nextVal;
      }
      return copy;
    });
  };

  const handleToggleRepoCategory = (
    repo: GitHubRepo,
    originalCatIds: string[],
    catId: string
  ) => {
    const repoKey = repo.full_name.toLowerCase();
    const current = overrides[repoKey] ?? originalCatIds;
    const exists = current.includes(catId);
    const next = exists ? current.filter((c) => c !== catId) : [...current, catId];

    setOverrides((prev) => ({ ...prev, [repoKey]: next }));
    if (next.length > 0) {
      setSelectedMap((s) => ({ ...s, [repoKey]: true }));
    }

    // If user added a category that wasn't originally suggested, offer one-click keyword feedback
    if (!exists && !originalCatIds.includes(catId)) {
      const terms = extractFeedbackTerms(repo);
      if (terms.length > 0) {
        setFeedbackHints((prev) => ({ ...prev, [repoKey]: { catId, terms } }));
      }
    }
  };

  const handleLearnKeyword = (repoKey: string, catId: string, term: string) => {
    const feedbackKey = `${repoKey}|${catId}|${term}`;
    if (learnedFeedbackKeys[feedbackKey]) return;
    setLearnedFeedbackKeys((prev) => ({ ...prev, [feedbackKey]: true }));

    if (existingCategoryIdSet.has(catId)) {
      appendCategoryMatchKeywords(catId, [term]);
    } else {
      // Missing default category will be created on Apply; attach keyword to it
      setPendingRuleKeywords((prev) => ({
        ...prev,
        [catId]: Array.from(new Set([...(prev[catId] ?? []), term])),
      }));
    }
  };

  const handleApply = () => {
    const assignments: Record<string, string[]> = {};
    const usedCategoryIds = new Set<string>();

    for (const item of plan.suggestions) {
      const key = item.repo.full_name.toLowerCase();
      const catIds = overrides[key] ?? item.categoryIds;
      if (selectedMap[key] && catIds.length > 0) {
        assignments[key] = catIds;
        catIds.forEach((cid) => usedCategoryIds.add(cid));
      }
    }

    const categoriesToAdd = includeMissingDefaults
      ? plan.missingDefaultCategories
          .filter((cat) => usedCategoryIds.has(cat.id) || plan.missingDefaultCategories.length > 0)
          .map((cat) => {
            const extraTerms = pendingRuleKeywords[cat.id];
            if (!extraTerms || extraTerms.length === 0) return cat;
            return {
              ...cat,
              matchKeywords: Array.from(new Set([...(cat.matchKeywords ?? []), ...extraTerms])),
            };
          })
      : [];

    applyBatchClassification(categoriesToAdd, assignments);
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
        aria-label="一键智能分类"
        className="relative z-10 w-full max-w-[720px] max-h-[86vh] flex flex-col rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-strong)] overflow-hidden animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-[11px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-[16.5px] font-semibold text-[var(--ink-primary)]">
                一键智能分类未分类仓库
              </h2>
              <p className="text-[12.5px] text-[var(--ink-muted)] mt-0.5">
                基于仓库主题标签、简介与项目特征自动匹配，当前共 {uncategorizedRepos.length} 个未分类，已匹配{' '}
                <strong className="text-[var(--ink-primary)]">{plan.suggestions.length}</strong> 个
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

        {/* Missing default categories banner */}
        {plan.missingDefaultCategories.length > 0 && (
          <div className="px-6 py-3 bg-[var(--bg-canvas)] border-b border-[var(--border-hairline)] shrink-0">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeMissingDefaults}
                onChange={(e) => setIncludeMissingDefaults(e.target.checked)}
                className="mt-1 accent-[var(--accent)]"
              />
              <div className="space-y-1.5 min-w-0">
                <div className="text-[13px] font-medium text-[var(--ink-primary)]">
                  自动补全 {plan.missingDefaultCategories.length} 个推荐默认分类
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {plan.missingDefaultCategories.map((cat) => {
                    const palette = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
                    return (
                      <span
                        key={cat.id}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11.5px] font-medium border"
                        style={{
                          backgroundColor: palette.softBg,
                          color: palette.softText,
                          borderColor: palette.softBorder,
                        }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: palette.dot }}
                        />
                        {cat.name}
                      </span>
                    );
                  })}
                </div>
              </div>
            </label>
          </div>
        )}

        {/* Filter bar */}
        <div className="px-6 py-3 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCatId('all')}
              className={`px-2.5 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer border ${
                filterCatId === 'all'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-transparent'
                  : 'bg-transparent text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
              }`}
            >
              全部 ({plan.suggestions.length})
            </button>
            {plan.effectiveCategories
              .filter((cat) => (categoryCounts[cat.id] ?? 0) > 0)
              .map((cat) => {
                const palette = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
                const active = filterCatId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFilterCatId(cat.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] transition-colors cursor-pointer border ${
                      active
                        ? 'font-medium border-transparent'
                        : 'bg-transparent text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: palette.softBg,
                            color: palette.softText,
                          }
                        : undefined
                    }
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: palette.dot }}
                    />
                    <span>{cat.name}</span>
                    <span className="opacity-75">{categoryCounts[cat.id]}</span>
                  </button>
                );
              })}
          </div>

          {visibleSuggestions.length > 0 && (
            <button
              type="button"
              onClick={handleToggleAllVisible}
              className="text-[12px] text-[var(--accent)] hover:underline cursor-pointer shrink-0"
            >
              {allVisibleSelected ? '取消当前全选' : '全选当前列表'}
            </button>
          )}
        </div>

        {/* Preview list */}
        <div className="flex-1 overflow-y-auto px-6 py-3 divide-y divide-[var(--border-hairline)]">
          {visibleSuggestions.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-[var(--ink-muted)]">
              当前没有可自动归类的未分类仓库。
            </div>
          ) : (
            visibleSuggestions.map((item) => {
              const key = item.repo.full_name.toLowerCase();
              const checked = Boolean(selectedMap[key]);
              const assignedIds = overrides[key] ?? item.categoryIds;
              const isEditing = editingRepoKey === key;

              return (
                <div key={key} className="py-3 flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSelectedMap((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="mt-1 accent-[var(--accent)] shrink-0 cursor-pointer"
                  />

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[13.5px] font-semibold text-[var(--ink-primary)] truncate">
                        {item.repo.full_name}
                      </div>
                      <span className="text-[11px] text-[var(--ink-muted)] truncate max-w-[260px]">
                        {item.reason}
                      </span>
                    </div>

                    {item.repo.description && (
                      <p className="text-[12px] text-[var(--ink-secondary)] line-clamp-1">
                        {item.repo.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {assignedIds.map((cid) => {
                        const cat = categoryById.get(cid);
                        if (!cat) return null;
                        const palette = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
                        return (
                          <span
                            key={cid}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-medium border"
                            style={{
                              backgroundColor: palette.softBg,
                              color: palette.softText,
                              borderColor: palette.softBorder,
                            }}
                          >
                            <span>{cat.name}</span>
                            <button
                              type="button"
                              onClick={() => handleToggleRepoCategory(item.repo, item.categoryIds, cid)}
                              aria-label={`移除 ${cat.name}`}
                              className="hover:opacity-70 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => setEditingRepoKey(isEditing ? null : key)}
                        className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11.5px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-dashed border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>调整</span>
                      </button>
                    </div>

                    {isEditing && (
                      <div className="mt-1.5 p-2 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex flex-wrap gap-1.5">
                        {plan.effectiveCategories.map((cat) => {
                          const active = assignedIds.includes(cat.id);
                          const palette = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => handleToggleRepoCategory(item.repo, item.categoryIds, cat.id)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] border transition-colors cursor-pointer"
                              style={
                                active
                                  ? {
                                      backgroundColor: palette.softBg,
                                      color: palette.softText,
                                      borderColor: palette.softBorder,
                                    }
                                  : {
                                      backgroundColor: 'var(--bg-surface)',
                                      color: 'var(--ink-secondary)',
                                      borderColor: 'var(--border-hairline)',
                                    }
                              }
                            >
                              {active ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <span
                                  className="w-1.5 h-1.5 rounded-full"
                                  style={{ backgroundColor: palette.dot }}
                                />
                              )}
                              <span>{cat.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {feedbackHints[key] && (() => {
                      const hint = feedbackHints[key];
                      const targetCat = categoryById.get(hint.catId);
                      if (!targetCat || !assignedIds.includes(hint.catId)) return null;
                      return (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-[var(--ink-muted)]">
                          <span>反哺规则到「{targetCat.name}」：</span>
                          {hint.terms.map((term) => {
                            const fKey = `${key}|${hint.catId}|${term}`;
                            const learned = Boolean(learnedFeedbackKeys[fKey]);
                            return (
                              <button
                                key={term}
                                type="button"
                                disabled={learned}
                                onClick={() => handleLearnKeyword(key, hint.catId, term)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border transition-colors ${
                                  learned
                                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-transparent cursor-default'
                                    : 'bg-[var(--bg-surface)] hover:bg-[var(--accent-soft)] text-[var(--ink-secondary)] hover:text-[var(--accent)] border-[var(--border-hairline)] cursor-pointer'
                                }`}
                              >
                                {learned ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                <span>{term}</span>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[12px] text-[var(--ink-muted)]">
            已选 <strong className="text-[var(--ink-primary)]">{selectedCount}</strong> /{' '}
            {plan.suggestions.length} 个仓库
            {plan.unmatched.length > 0 && ` · 另有 ${plan.unmatched.length} 个暂未匹配`}
            {token && autoSync && ' · 应用后自动同步私有 Gist'}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-[10px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] text-[13px] font-medium cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={selectedCount === 0 && !(includeMissingDefaults && plan.missingDefaultCategories.length > 0)}
              className="h-9 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>确认应用分类</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
