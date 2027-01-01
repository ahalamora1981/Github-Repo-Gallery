import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, FolderGit2, KeyRound, Plus, Sparkles, Star } from 'lucide-react';
import { AddRepoModal } from './components/AddRepoModal';
import { AutoClassifyModal } from './components/AutoClassifyModal';
import { CategoryModal } from './components/CategoryModal';
import { CommandSearch } from './components/CommandSearch';
import { GraphView } from './components/GraphView';
import { HeaderBar } from './components/HeaderBar';
import { RadarView } from './components/RadarView';
import { RepoCard } from './components/RepoCard';
import { RepoDetailDrawer } from './components/RepoDetailDrawer';
import { RepoDetailPanel } from './components/RepoDetailPanel';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { SyncConflictModal } from './components/SyncConflictModal';
import { ToastBar } from './components/ToastBar';
import { TrendingView } from './components/TrendingView';
import { WatchRuleModal } from './components/WatchRuleModal';
import { GalleryProvider, useGallery } from './store/useGalleryStore';
import type {
  ActiveView,
  Category,
  GitHubRepo,
  RepoStatusFilter,
  SortOption,
  ViewMode,
} from './types/github';

function useIsWideScreen(): boolean {
  const [isWide, setIsWide] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1280px)').matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    const onChange = (e: MediaQueryListEvent) => setIsWide(e.matches);
    setIsWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isWide;
}

const GalleryAppShell: React.FC = () => {
  const {
    token,
    categories,
    repoCategories,
    collectionRepos,
    favoriteRepos,
    favoriteRepoSet,
    toggleFavoriteRepo,
    repoNotes,
    myRepos,
    watchRules,
    aiGraph,
    isLoadingData,
  } = useGallery();

  const isWideScreen = useIsWideScreen();

  const [activeView, setActiveView] = useState<ActiveView>('collections');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortBy, setSortBy] = useState<SortOption>('pushed');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<RepoStatusFilter>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'public' | 'private'>('all');

  const [drawerRepo, setDrawerRepo] = useState<GitHubRepo | null>(null);
  const [splitRepoKey, setSplitRepoKey] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [addRepoOpen, setAddRepoOpen] = useState(false);
  const [autoClassifyOpen, setAutoClassifyOpen] = useState(false);
  const [watchModalOpen, setWatchModalOpen] = useState(false);
  const [watchModalRepo, setWatchModalRepo] = useState<string | undefined>(undefined);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Global Ctrl/Cmd + K shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSelectView = (view: ActiveView, categoryId: string | null = null) => {
    setActiveView(view);
    setSelectedCategoryId(categoryId);
    setSelectedLanguage('All');
    setStatusFilter('all');
  };

  // Determine active repo list for collections / favorites / my-repos
  const baseRepos = useMemo(() => {
    if (activeView === 'favorites') {
      return favoriteRepos;
    }
    if (activeView === 'my-repos') {
      return myRepos;
    }
    if (activeView === 'collections') {
      if (selectedCategoryId === '__uncategorized__') {
        return collectionRepos.filter(
          (r) => (repoCategories[r.full_name.toLowerCase()] ?? []).length === 0
        );
      }
      if (selectedCategoryId) {
        return collectionRepos.filter((r) =>
          (repoCategories[r.full_name.toLowerCase()] ?? []).includes(selectedCategoryId)
        );
      }
      return collectionRepos;
    }
    return [];
  }, [activeView, selectedCategoryId, collectionRepos, favoriteRepos, myRepos, repoCategories]);

  const availableLanguages = useMemo(() => {
    const counts = new Map<string, number>();
    baseRepos.forEach((r) => {
      if (r.language) {
        counts.set(r.language, (counts.get(r.language) ?? 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([lang]) => lang);
  }, [baseRepos]);

  const statusCounts = useMemo(() => {
    const now = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;
    let archived = 0;
    let stale1y = 0;
    let active90d = 0;
    let hasNotes = 0;
    baseRepos.forEach((r) => {
      if (r.archived) archived += 1;
      if (repoNotes[r.full_name.toLowerCase()]?.content?.trim()) hasNotes += 1;
      const pushedMs = Date.parse(r.pushed_at || r.updated_at || '');
      if (!Number.isNaN(pushedMs)) {
        const ageDays = (now - pushedMs) / DAY_MS;
        if (ageDays > 365) stale1y += 1;
        if (ageDays <= 90 && !r.archived) active90d += 1;
      }
    });
    return { archived, stale1y, active90d, hasNotes };
  }, [baseRepos, repoNotes]);

  const displayedRepos = useMemo(() => {
    let list = [...baseRepos];

    if (activeView === 'my-repos' && visibilityFilter !== 'all') {
      list = list.filter((r) => (visibilityFilter === 'private' ? r.private : !r.private));
    }

    if (selectedLanguage !== 'All') {
      list = list.filter((r) => r.language === selectedLanguage);
    }

    if (statusFilter !== 'all') {
      const now = Date.now();
      const DAY_MS = 24 * 60 * 60 * 1000;
      list = list.filter((r) => {
        if (statusFilter === 'archived') return Boolean(r.archived);
        if (statusFilter === 'has-notes') {
          return Boolean(repoNotes[r.full_name.toLowerCase()]?.content?.trim());
        }
        const pushedMs = Date.parse(r.pushed_at || r.updated_at || '');
        if (Number.isNaN(pushedMs)) return false;
        const ageDays = (now - pushedMs) / DAY_MS;
        if (statusFilter === 'stale-1y') return ageDays > 365;
        if (statusFilter === 'active-90d') return ageDays <= 90 && !r.archived;
        return true;
      });
    }

    list.sort((a, b) => {
      if (sortBy === 'stars') return b.stargazers_count - a.stargazers_count;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return Date.parse(b.pushed_at || '0') - Date.parse(a.pushed_at || '0');
    });

    return list;
  }, [baseRepos, activeView, visibilityFilter, selectedLanguage, statusFilter, sortBy, repoNotes]);

  // Master-Detail split mode activates in List view on wide screens (>= 1280px)
  const isSplitListActive =
    viewMode === 'list' &&
    activeView !== 'trending' &&
    activeView !== 'radar' &&
    activeView !== 'graph' &&
    isWideScreen &&
    displayedRepos.length > 0 &&
    !(activeView === 'my-repos' && !token);

  const PAGE_BATCH_SIZE = 60;
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_BATCH_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(PAGE_BATCH_SIZE);
  }, [activeView, selectedCategoryId, selectedLanguage, statusFilter, sortBy, visibilityFilter, viewMode]);

  const renderedRepos = useMemo(
    () => displayedRepos.slice(0, visibleCount),
    [displayedRepos, visibleCount]
  );
  const hasMoreRepos = visibleCount < displayedRepos.length;

  useEffect(() => {
    if (!hasMoreRepos) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((prev) => Math.min(displayedRepos.length, prev + PAGE_BATCH_SIZE));
        }
      },
      { rootMargin: '360px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreRepos, displayedRepos.length, isSplitListActive]);

  const activeSplitRepo = useMemo(() => {
    if (!isSplitListActive) return null;
    if (splitRepoKey) {
      const found = displayedRepos.find(
        (r) => r.full_name.toLowerCase() === splitRepoKey.toLowerCase()
      );
      if (found) return found;
    }
    return displayedRepos[0] ?? null;
  }, [isSplitListActive, splitRepoKey, displayedRepos]);

  const handleSelectRepoCard = (repo: GitHubRepo) => {
    if (isSplitListActive) {
      setSplitRepoKey(repo.full_name.toLowerCase());
    } else {
      setDrawerRepo(repo);
    }
  };

  const handleSelectRepoFromSearch = (repo: GitHubRepo) => {
    if (
      isSplitListActive &&
      displayedRepos.some((r) => r.full_name.toLowerCase() === repo.full_name.toLowerCase())
    ) {
      setSplitRepoKey(repo.full_name.toLowerCase());
    } else {
      setDrawerRepo(repo);
    }
  };

  const handleOpenWatchModal = (repoFullName?: string) => {
    setWatchModalRepo(repoFullName);
    setWatchModalOpen(true);
  };

  // Header Title & Subtitle
  const { pageTitle, pageSubtitle } = useMemo(() => {
    if (activeView === 'graph') {
      return {
        pageTitle: '仓库关系图谱',
        pageSubtitle: aiGraph?.edges.length
          ? `共 ${collectionRepos.length} 个收藏节点 · 已融合 ${aiGraph.edges.length} 条 AI 语义关系，支持拖拽与聚焦探索`
          : `共 ${collectionRepos.length} 个收藏节点 · 当前为本地快速图谱，配置模型后可一键 AI 深度挖掘语义关系`,
      };
    }
    if (activeView === 'radar') {
      return {
        pageTitle: '更新雷达',
        pageSubtitle:
          watchRules.length > 0
            ? `正在追踪 ${watchRules.length} 个重点仓库的新版本 Release 与关键词动态`
            : '追踪重点仓库的新版本 Release、PR 与 Commit 关键词动态',
      };
    }
    if (activeView === 'trending') {
      return {
        pageTitle: '发现流行仓库',
        pageSubtitle: '实时追踪 GitHub 近期上升最快的开源项目，一键收进个人画廊',
      };
    }
    if (activeView === 'favorites') {
      return {
        pageTitle: '我的星标',
        pageSubtitle:
          favoriteRepos.length > 0
            ? `共 ${displayedRepos.length} 个应用内重点星标仓库，跨设备自动同步`
            : '点击任意仓库卡片或详情页右上角的星星，即可将重点仓库收进这里',
      };
    }
    if (activeView === 'my-repos') {
      return {
        pageTitle: '我的 GitHub 仓库',
        pageSubtitle: token
          ? `共 ${myRepos.length} 个仓库，含公开与私有项目`
          : '登录 GitHub 账号后即可统一查看你的公开与私有仓库',
      };
    }
    if (selectedCategoryId === '__uncategorized__') {
      return {
        pageTitle: '未分类收藏',
        pageSubtitle: `共 ${displayedRepos.length} 个尚未归类的仓库，点开即可快捷归类`,
      };
    }
    if (selectedCategoryId) {
      const cat = categories.find((c) => c.id === selectedCategoryId);
      return {
        pageTitle: cat?.name ?? '收藏分类',
        pageSubtitle: `当前分类下共 ${displayedRepos.length} 个仓库`,
      };
    }
    return {
      pageTitle: '全部收藏',
      pageSubtitle: token
        ? `共 ${displayedRepos.length} 个收藏仓库，已与你的 GitHub 账号同步`
        : `已为你预置 ${displayedRepos.length} 个精选开源示例，点击即可实时浏览 README 与动态`,
    };
  }, [
    activeView,
    selectedCategoryId,
    categories,
    displayedRepos.length,
    favoriteRepos.length,
    myRepos.length,
    watchRules.length,
    collectionRepos.length,
    aiGraph?.edges.length,
    token,
  ]);

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <Sidebar
        activeView={activeView}
        selectedCategoryId={selectedCategoryId}
        onSelectView={handleSelectView}
        onCreateCategory={() => {
          setEditingCategory(null);
          setCategoryModalOpen(true);
        }}
        onEditCategory={(cat) => {
          setEditingCategory(cat);
          setCategoryModalOpen(true);
        }}
        onOpenAutoClassify={() => setAutoClassifyOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <HeaderBar
          title={pageTitle}
          subtitle={pageSubtitle}
          activeView={activeView}
          viewMode={viewMode}
          alignCentered
          onChangeViewMode={(mode) => {
            setViewMode(mode);
            if (mode === 'list') {
              setDrawerRepo(null);
            }
          }}
          sortBy={sortBy}
          onChangeSort={setSortBy}
          languages={availableLanguages}
          selectedLanguage={selectedLanguage}
          onChangeLanguage={setSelectedLanguage}
          statusFilter={statusFilter}
          onChangeStatusFilter={setStatusFilter}
          statusCounts={statusCounts}
          visibilityFilter={visibilityFilter}
          onChangeVisibilityFilter={setVisibilityFilter}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenAddRepo={() => setAddRepoOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {activeView === 'graph' ? (
          <GraphView
            onSelectRepo={setDrawerRepo}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        ) : isSplitListActive && activeSplitRepo ? (
          /* Master-Detail Split Layout for Wide-Screen List View (aligned with card grid max width) */
          <div className="flex-1 min-h-0 overflow-hidden px-4 sm:px-8 lg:px-10 xl:px-12 py-4">
            <div className="w-full max-w-[1848px] mx-auto h-full flex rounded-[16px] border border-[var(--border-hairline)] overflow-hidden bg-[var(--bg-surface)]">
              <div className="w-[410px] 2xl:w-[460px] shrink-0 h-full overflow-y-auto px-3.5 py-3.5 space-y-2 border-r border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                {renderedRepos.map((repo) => {
                  const isSelected =
                    repo.full_name.toLowerCase() === activeSplitRepo.full_name.toLowerCase();
                  return (
                    <RepoCard
                      key={repo.full_name}
                      repo={repo}
                      viewMode="list"
                      compactSplit
                      isActive={isSelected}
                      isFavorite={favoriteRepoSet.has(repo.full_name.toLowerCase())}
                      onToggleFavorite={toggleFavoriteRepo}
                      notePreview={repoNotes[repo.full_name.toLowerCase()]?.content}
                      categories={categories}
                      assignedCategoryIds={repoCategories[repo.full_name.toLowerCase()] ?? []}
                      onSelect={handleSelectRepoCard}
                      showVisibility={activeView === 'my-repos'}
                    />
                  );
                })}
                {hasMoreRepos && (
                  <div ref={loadMoreRef} className="pt-2 pb-1 flex justify-center">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount((prev) => Math.min(displayedRepos.length, prev + PAGE_BATCH_SIZE))
                      }
                      className="h-8 px-3.5 rounded-[9px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] text-[12px] font-medium cursor-pointer"
                    >
                      加载更多（剩余 {displayedRepos.length - visibleCount} 个）
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 h-full overflow-hidden">
                <RepoDetailPanel
                  repo={activeSplitRepo}
                  mode="split"
                  onOpenSettings={() => setSettingsOpen(true)}
                  onOpenWatchRule={handleOpenWatchModal}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-4 sm:px-8 lg:px-10 xl:px-12 py-6">
            {activeView === 'radar' ? (
              <RadarView
                onSelectRepo={setDrawerRepo}
                onOpenWatchModal={handleOpenWatchModal}
              />
            ) : activeView === 'trending' ? (
              <TrendingView onSelectRepo={setDrawerRepo} />
            ) : activeView === 'my-repos' && !token ? (
              <div className="max-w-md mx-auto mt-14 p-7 rounded-[18px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-center">
                <div className="w-12 h-12 rounded-[14px] bg-[var(--accent-soft)] text-[var(--accent)] mx-auto flex items-center justify-center">
                  <FolderGit2 className="w-6 h-6" />
                </div>
                <h2 className="mt-4 text-[16px] font-semibold text-[var(--ink-primary)]">
                  连接你的 GitHub 账号
                </h2>
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                  支持 GitHub SSO 一键登录或个人 Token 连接，登录后可统一管理你的公开与私有仓库，并自动开启私有 Gist 跨设备同步。
                </p>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="mt-5 inline-flex items-center gap-2 h-9 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium transition-colors cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  连接 GitHub 账号
                </button>
              </div>
            ) : isLoadingData && displayedRepos.length === 0 ? (
              <div className="w-full max-w-[1848px] mx-auto grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[212px] rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 animate-pulse space-y-3"
                  >
                    <div className="h-4 w-1/2 rounded bg-[var(--bg-subtle)]" />
                    <div className="h-3.5 w-full rounded bg-[var(--bg-subtle)]" />
                    <div className="h-3.5 w-2/3 rounded bg-[var(--bg-subtle)]" />
                  </div>
                ))}
              </div>
            ) : displayedRepos.length === 0 ? (
              selectedLanguage !== 'All' || statusFilter !== 'all' ? (
                <div className="max-w-md mx-auto mt-14 p-7 rounded-[18px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-center">
                  <div className="w-12 h-12 rounded-[14px] bg-[var(--accent-soft)] text-[var(--accent)] mx-auto flex items-center justify-center">
                    <Bookmark className="w-5 h-5" />
                  </div>
                  <h2 className="mt-4 text-[16px] font-semibold text-[var(--ink-primary)]">
                    当前筛选条件下暂无匹配仓库
                  </h2>
                  <p className="mt-1.5 text-[13px] text-[var(--ink-secondary)]">
                    试试重置语言或活跃状态筛选条件，查看全部 {baseRepos.length} 个仓库。
                  </p>
                  <div className="mt-5 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLanguage('All');
                        setStatusFilter('all');
                      }}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium cursor-pointer"
                    >
                      重置筛选条件
                    </button>
                  </div>
                </div>
              ) : activeView === 'favorites' && favoriteRepos.length === 0 ? (
                <div className="max-w-md mx-auto mt-14 p-7 rounded-[18px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-center">
                  <div className="w-12 h-12 rounded-[14px] bg-amber-500/12 text-amber-500 mx-auto flex items-center justify-center">
                    <Star className="w-5 h-5 fill-amber-400" />
                  </div>
                  <h2 className="mt-4 text-[16px] font-semibold text-[var(--ink-primary)]">
                    还没有星标仓库
                  </h2>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                    点击任意仓库卡片右上角或详情页右上角的星星，就能把最常用、最值得重点关注的仓库集中到这里。
                  </p>
                  <div className="mt-5 flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSelectView('collections', null)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium cursor-pointer"
                    >
                      去全部收藏看看
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectView('trending', null)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] text-[13px] font-medium cursor-pointer"
                    >
                      逛逛流行榜
                    </button>
                  </div>
                </div>
              ) : (
                <div className="max-w-md mx-auto mt-14 p-7 rounded-[18px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-center">
                  <div className="w-12 h-12 rounded-[14px] bg-[var(--accent-soft)] text-[var(--accent)] mx-auto flex items-center justify-center">
                    <Bookmark className="w-5 h-5" />
                  </div>
                  <h2 className="mt-4 text-[16px] font-semibold text-[var(--ink-primary)]">
                    这里还没有仓库
                  </h2>
                  <p className="mt-1.5 text-[13px] text-[var(--ink-secondary)]">
                    你可以直接粘贴 GitHub 链接收藏，或者去「发现流行」挑几个有趣的项目。
                  </p>
                  <div className="mt-5 flex items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setAddRepoOpen(true)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      添加仓库
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectView('trending', null)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] text-[13px] font-medium cursor-pointer"
                    >
                      逛逛流行榜
                    </button>
                  </div>
                </div>
              )
            ) : (
              <>
                {activeView === 'collections' &&
                  selectedCategoryId === '__uncategorized__' &&
                  displayedRepos.length > 0 && (
                    <div className="w-full max-w-[1848px] mx-auto mb-5 px-4 py-3 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-[13px] text-[var(--ink-secondary)]">
                        <span className="w-7 h-7 rounded-[9px] bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center shrink-0">
                          <Sparkles className="w-3.5 h-3.5" />
                        </span>
                        <span>
                          当前有 <strong className="text-[var(--ink-primary)]">{displayedRepos.length}</strong>{' '}
                          个未分类仓库，可按主题与关键词一键智能归类（支持预览微调并自动同步私有 Gist）
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAutoClassifyOpen(true)}
                        className="h-8 px-3.5 rounded-[9px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>一键智能分类</span>
                      </button>
                    </div>
                  )}

                <div
                  className={
                    viewMode === 'grid'
                      ? 'w-full max-w-[1848px] mx-auto grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4'
                      : 'w-full max-w-[1848px] mx-auto space-y-2.5'
                  }
                >
                  {renderedRepos.map((repo) => (
                    <RepoCard
                      key={repo.full_name}
                      repo={repo}
                      viewMode={viewMode}
                      isFavorite={favoriteRepoSet.has(repo.full_name.toLowerCase())}
                      onToggleFavorite={toggleFavoriteRepo}
                      notePreview={repoNotes[repo.full_name.toLowerCase()]?.content}
                      categories={categories}
                      assignedCategoryIds={repoCategories[repo.full_name.toLowerCase()] ?? []}
                      onSelect={handleSelectRepoCard}
                      showVisibility={activeView === 'my-repos'}
                    />
                  ))}
                </div>
                {hasMoreRepos && (
                  <div ref={loadMoreRef} className="w-full max-w-[1848px] mx-auto mt-6 pb-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCount((prev) => Math.min(displayedRepos.length, prev + PAGE_BATCH_SIZE))
                      }
                      className="h-9 px-4 rounded-[10px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] text-[13px] font-medium transition-colors cursor-pointer"
                    >
                      加载更多仓库（已显示 {renderedRepos.length} / {displayedRepos.length}）
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {/* Detail Slide-over Drawer (for Grid view, Trending, Radar, and narrow screens) */}
      <RepoDetailDrawer
        repo={drawerRepo}
        onClose={() => setDrawerRepo(null)}
        onRepoUpdated={setDrawerRepo}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenWatchRule={handleOpenWatchModal}
      />

      {/* Global Search (Ctrl/Cmd + K) */}
      <CommandSearch
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectRepo={handleSelectRepoFromSearch}
        onSelectCategory={(catId) => handleSelectView('collections', catId)}
      />

      {/* Add Repo Modal */}
      <AddRepoModal
        open={addRepoOpen}
        defaultCategoryId={selectedCategoryId}
        onClose={() => setAddRepoOpen(false)}
      />

      {/* Auto Classify Modal */}
      <AutoClassifyModal
        open={autoClassifyOpen}
        onClose={() => setAutoClassifyOpen(false)}
      />

      {/* Watch Rule Modal */}
      <WatchRuleModal
        open={watchModalOpen}
        initialRepoFullName={watchModalRepo}
        onClose={() => setWatchModalOpen(false)}
      />

      {/* Category Modal */}
      <CategoryModal
        open={categoryModalOpen}
        editingCategory={editingCategory}
        onClose={() => setCategoryModalOpen(false)}
      />

      {/* Settings Modal */}
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      {/* Gist Sync Conflict Modal */}
      <SyncConflictModal />

      {/* Toasts */}
      <ToastBar />
    </div>
  );
};

export function App() {
  return (
    <GalleryProvider>
      <GalleryAppShell />
    </GalleryProvider>
  );
}

export default App;
