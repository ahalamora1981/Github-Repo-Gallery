import React from 'react';
import {
  LayoutGrid,
  List,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react';
import { useGallery } from '../store/useGalleryStore';
import type { ActiveView, RepoStatusFilter, SortOption, ViewMode } from '../types/github';
import { FilterDropdown } from './FilterDropdown';

interface HeaderBarProps {
  title: string;
  subtitle?: string;
  activeView: ActiveView;
  viewMode: ViewMode;
  alignCentered?: boolean;
  onChangeViewMode: (mode: ViewMode) => void;
  sortBy: SortOption;
  onChangeSort: (sort: SortOption) => void;
  languages: string[];
  selectedLanguage: string;
  onChangeLanguage: (lang: string) => void;
  statusFilter: RepoStatusFilter;
  onChangeStatusFilter: (status: RepoStatusFilter) => void;
  statusCounts?: { archived: number; stale1y: number; active90d: number; hasNotes: number };
  visibilityFilter?: 'all' | 'public' | 'private';
  onChangeVisibilityFilter?: (v: 'all' | 'public' | 'private') => void;
  onOpenSearch: () => void;
  onOpenAddRepo: () => void;
  onOpenMobileMenu: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  title,
  subtitle,
  activeView,
  viewMode,
  alignCentered = true,
  onChangeViewMode,
  sortBy,
  onChangeSort,
  languages,
  selectedLanguage,
  onChangeLanguage,
  statusFilter,
  onChangeStatusFilter,
  statusCounts,
  visibilityFilter,
  onChangeVisibilityFilter,
  onOpenSearch,
  onOpenAddRepo,
  onOpenMobileMenu,
}) => {
  const { theme, toggleTheme, isLoadingData, refreshGitHubData } = useGallery();
  const rowContainerClass = alignCentered
    ? 'px-4 sm:px-8 lg:px-10 xl:px-12'
    : 'px-4 sm:px-7';
  const innerWidthClass = alignCentered ? 'w-full max-w-[1848px] mx-auto' : 'w-full';

  return (
    <header className="sticky top-0 z-20 bg-[var(--bg-canvas)]/90 backdrop-blur-md border-b border-[var(--border-hairline)]">
      <div className={`${rowContainerClass} py-3.5`}>
        <div className={`${innerWidthClass} flex flex-wrap items-center justify-between gap-3`}>
        {/* Left: Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
            aria-label="打开菜单"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-[19px] font-semibold tracking-tight text-[var(--ink-primary)] truncate">
              {title}
            </h1>
            {subtitle && (
              <p className="text-[12.5px] text-[var(--ink-muted)] truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>

        {/* Right: Quick Search + Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex items-center gap-2.5 h-9 px-3 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[13px] text-[var(--ink-muted)] transition-colors cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">搜索仓库或分类</span>
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono-code rounded bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)]">
              Ctrl K
            </kbd>
          </button>

          {activeView !== 'trending' && activeView !== 'radar' && activeView !== 'graph' && (
            <button
              type="button"
              onClick={refreshGitHubData}
              disabled={isLoadingData}
              className="h-9 w-9 inline-flex items-center justify-center rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:border-[var(--border-strong)] transition-colors cursor-pointer disabled:opacity-50"
              title="刷新仓库最新动态"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingData ? 'animate-spin' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            className="h-9 w-9 inline-flex items-center justify-center rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            title={theme === 'light' ? '切换至深色模式' : '切换至晨雾浅色模式'}
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenAddRepo}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>添加仓库</span>
          </button>
        </div>
        </div>
      </div>

      {/* Sub-filter strip for Collections and My Repos */}
      {activeView !== 'trending' && activeView !== 'radar' && activeView !== 'graph' && (
        <div className={`${rowContainerClass} pb-3`}>
          <div className={`${innerWidthClass} flex flex-wrap items-center justify-between gap-2.5`}>
          <div className="flex flex-wrap items-center gap-2">
            {activeView === 'my-repos' && onChangeVisibilityFilter && (
              <div className="inline-flex items-center h-8 rounded-[9px] bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-hairline)]">
                {(
                  [
                    { key: 'all', label: '全部' },
                    { key: 'public', label: '公开' },
                    { key: 'private', label: '私有' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onChangeVisibilityFilter(item.key)}
                    className={`h-full inline-flex items-center px-2.5 rounded-[7px] text-[12.5px] leading-none font-medium transition-colors cursor-pointer ${
                      visibilityFilter === item.key
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            {languages.length > 0 && (
              <FilterDropdown
                ariaLabel="按编程语言筛选"
                value={selectedLanguage}
                onChange={onChangeLanguage}
                options={[
                  { value: 'All', label: '全部语言' },
                  ...languages.map((lang) => ({ value: lang, label: lang })),
                ]}
              />
            )}

            <FilterDropdown
              ariaLabel="按活跃状态筛选"
              value={statusFilter}
              onChange={(val) => onChangeStatusFilter(val as RepoStatusFilter)}
              options={[
                { value: 'all', label: '全部状态' },
                {
                  value: 'active-90d',
                  label: statusCounts
                    ? `近期活跃 · 90 天内 (${statusCounts.active90d})`
                    : '近期活跃 · 90 天内',
                },
                {
                  value: 'stale-1y',
                  label: statusCounts
                    ? `超过 1 年未更新 (${statusCounts.stale1y})`
                    : '超过 1 年未更新',
                },
                {
                  value: 'archived',
                  label: statusCounts
                    ? `已归档 Archived (${statusCounts.archived})`
                    : '已归档 Archived',
                },
                {
                  value: 'has-notes',
                  label: statusCounts
                    ? `有个人备注 (${statusCounts.hasNotes})`
                    : '有个人备注',
                },
              ]}
            />

            <FilterDropdown
              ariaLabel="排序方式"
              value={sortBy}
              onChange={(val) => onChangeSort(val as SortOption)}
              options={[
                { value: 'pushed', label: '按最近更新' },
                { value: 'stars', label: '按 Star 数量' },
                { value: 'name', label: '按名称排序' },
              ]}
            />

            {(selectedLanguage !== 'All' || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  onChangeLanguage('All');
                  onChangeStatusFilter('all');
                }}
                className="h-8 px-2.5 rounded-[9px] text-[12px] font-medium text-[var(--accent)] bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] transition-colors cursor-pointer"
              >
                重置筛选
              </button>
            )}
          </div>

          <div className="inline-flex items-center h-8 rounded-[9px] bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => onChangeViewMode('grid')}
              className={`h-full inline-flex items-center justify-center gap-1.5 px-3 rounded-[7px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
              title="画廊卡片视图"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>卡片</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('list')}
              className={`h-full inline-flex items-center justify-center gap-1.5 px-3 rounded-[7px] text-[12.5px] font-medium transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
              title="精简列表视图"
            >
              <List className="w-3.5 h-3.5" />
              <span>列表</span>
            </button>
          </div>
          </div>
        </div>
      )}
    </header>
  );
};
