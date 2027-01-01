import React from 'react';
import {
  Bookmark,
  Cloud,
  CloudOff,
  Flame,
  FolderGit2,
  Leaf,
  Network,
  Pencil,
  Plus,
  Radar,
  RefreshCw,
  Settings,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useGallery } from '../store/useGalleryStore';
import type { ActiveView, Category } from '../types/github';
import { CATEGORY_PALETTE } from '../utils/format';
import { ConfirmModal } from './ConfirmModal';

interface SidebarProps {
  activeView: ActiveView;
  selectedCategoryId: string | null;
  onSelectView: (view: ActiveView, categoryId?: string | null) => void;
  onCreateCategory: () => void;
  onEditCategory: (category: Category) => void;
  onOpenAutoClassify: () => void;
  onOpenSettings: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  selectedCategoryId,
  onSelectView,
  onCreateCategory,
  onEditCategory,
  onOpenAutoClassify,
  onOpenSettings,
  mobileOpen,
  onCloseMobile,
}) => {
  const {
    user,
    token,
    categories,
    collectionRepos,
    favoriteRepos,
    myRepos,
    repoCategories,
    watchRules,
    radarUnreadCount,
    deleteCategory,
    syncStatus,
    syncWithGist,
  } = useGallery();

  const [pendingDeleteCat, setPendingDeleteCat] = React.useState<Category | null>(null);

  const categoryCounts = React.useMemo(() => {
    const map: Record<string, number> = {};
    let uncategorized = 0;
    collectionRepos.forEach((repo) => {
      const cats = repoCategories[repo.full_name.toLowerCase()] ?? [];
      if (cats.length === 0) {
        uncategorized += 1;
      } else {
        cats.forEach((cid) => {
          map[cid] = (map[cid] ?? 0) + 1;
        });
      }
    });
    return { map, uncategorized };
  }, [collectionRepos, repoCategories]);

  const navItemClass = (isActive: boolean) =>
    `w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-[10px] text-[13.5px] font-medium transition-colors cursor-pointer ${
      isActive
        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
        : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--ink-primary)]'
    }`;

  const content = (
    <aside className="flex flex-col h-full w-[252px] bg-[var(--bg-sidebar)] border-r border-[var(--border-hairline)] select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[10px] bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center shadow-xs">
            <Leaf className="w-4 h-4" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold tracking-tight text-[var(--ink-primary)] leading-tight truncate">
              GitHub Repo Gallery
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)]"
          aria-label="关闭侧边栏"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Views */}
      <nav className="px-3 space-y-1">
        <button
          type="button"
          onClick={() => {
            onSelectView('collections', null);
            onCloseMobile();
          }}
          className={navItemClass(activeView === 'collections' && selectedCategoryId === null)}
        >
          <span className="flex items-center gap-2.5">
            <Bookmark className="w-4 h-4" />
            <span>全部收藏</span>
          </span>
          <span className="text-[12px] opacity-75">{collectionRepos.length}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectView('favorites', null);
            onCloseMobile();
          }}
          className={navItemClass(activeView === 'favorites')}
        >
          <span className="flex items-center gap-2.5">
            <Star
              className={`w-4 h-4 ${
                activeView === 'favorites' ? 'fill-amber-400 text-amber-500' : ''
              }`}
            />
            <span>我的星标</span>
          </span>
          <span className="text-[12px] opacity-75">{favoriteRepos.length}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectView('my-repos', null);
            onCloseMobile();
          }}
          className={navItemClass(activeView === 'my-repos')}
        >
          <span className="flex items-center gap-2.5">
            <FolderGit2 className="w-4 h-4" />
            <span>我的仓库</span>
          </span>
          {token ? (
            <span className="text-[12px] opacity-75">{myRepos.length}</span>
          ) : (
            <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-[var(--bg-canvas)] text-[var(--ink-muted)]">
              未连接
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectView('graph', null);
            onCloseMobile();
          }}
          className={navItemClass(activeView === 'graph')}
        >
          <span className="flex items-center gap-2.5">
            <Network className="w-4 h-4" />
            <span>关系图谱</span>
          </span>
          <span className="text-[11px] text-[var(--ink-muted)]">Graph</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectView('trending', null);
            onCloseMobile();
          }}
          className={navItemClass(activeView === 'trending')}
        >
          <span className="flex items-center gap-2.5">
            <Flame className="w-4 h-4" />
            <span>发现流行</span>
          </span>
          <span className="text-[11px] text-[var(--ink-muted)]">Trending</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectView('radar', null);
            onCloseMobile();
          }}
          className={navItemClass(activeView === 'radar')}
        >
          <span className="flex items-center gap-2.5">
            <Radar className="w-4 h-4" />
            <span>更新雷达</span>
          </span>
          {radarUnreadCount > 0 ? (
            <span className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-ink)] leading-none">
              {radarUnreadCount}
            </span>
          ) : watchRules.length > 0 ? (
            <span className="text-[12px] opacity-75">0</span>
          ) : (
            <span className="text-[11px] text-[var(--ink-muted)]">Radar</span>
          )}
        </button>
      </nav>

      {/* Divider */}
      <div className="mx-4 my-4 border-t border-[var(--border-hairline)]" />

      {/* Custom Categories */}
      <div className="flex-1 overflow-y-auto px-3 pb-3">
        <div className="flex items-center justify-between px-2 mb-2">
          <span className="text-[12px] font-medium text-[var(--ink-muted)]">收藏分类</span>
          <button
            type="button"
            onClick={onCreateCategory}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-canvas)] transition-colors cursor-pointer"
            title="新建分类"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新建</span>
          </button>
        </div>

        <div className="space-y-0.5">
          {categories.map((cat) => {
            const palette = CATEGORY_PALETTE[cat.color] ?? CATEGORY_PALETTE.sage;
            const isActive = activeView === 'collections' && selectedCategoryId === cat.id;
            const count = categoryCounts.map[cat.id] ?? 0;

            return (
              <div
                key={cat.id}
                className={`group flex items-center justify-between rounded-[10px] pr-1.5 transition-colors ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectView('collections', cat.id);
                    onCloseMobile();
                  }}
                  className="flex-1 flex items-center gap-2.5 px-3 py-2 text-[13.5px] font-medium text-left truncate cursor-pointer"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: palette.dot }}
                  />
                  <span className="truncate">{cat.name}</span>
                </button>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onEditCategory(cat)}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-opacity cursor-pointer"
                    title="编辑分类"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteCat(cat)}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-[var(--danger-soft)] text-[var(--ink-muted)] hover:text-[var(--danger)] transition-opacity cursor-pointer"
                    title="删除分类"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                  <span className="text-[12px] opacity-70 min-w-[18px] text-right pr-1">
                    {count}
                  </span>
                </div>
              </div>
            );
          })}

          {categoryCounts.uncategorized > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  onSelectView('collections', '__uncategorized__');
                  onCloseMobile();
                }}
                className={navItemClass(
                  activeView === 'collections' && selectedCategoryId === '__uncategorized__'
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full border border-dashed border-[var(--ink-muted)]" />
                  <span>未分类</span>
                </span>
                <span className="text-[12px] opacity-70">{categoryCounts.uncategorized}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenAutoClassify();
                  onCloseMobile();
                }}
                className="mt-1.5 w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[12.5px] font-medium bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] text-[var(--accent)] transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>一键智能分类</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Account & Gist Sync Footer */}
      <div className="p-3 border-t border-[var(--border-hairline)] space-y-2">
        {token ? (
          <div className="flex items-center justify-between px-2.5 py-2 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
            <div className="flex items-center gap-2 min-w-0">
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.login}
                  className="w-6 h-6 rounded-full shrink-0 border border-[var(--border-hairline)]"
                />
              ) : (
                <div className="w-6 h-6 rounded-full bg-[var(--accent-soft)] shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-[12.5px] font-medium text-[var(--ink-primary)] truncate">
                  {user?.name || user?.login || '已连接 GitHub'}
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] flex items-center gap-1">
                  {syncStatus === 'syncing' ? (
                    <span>正在同步 Gist...</span>
                  ) : syncStatus === 'error' ? (
                    <span className="text-[var(--danger)]">Gist 同步异常</span>
                  ) : (
                    <span>私有 Gist 已就绪</span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => syncWithGist('smart')}
                disabled={syncStatus === 'syncing'}
                className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer disabled:opacity-50"
                title="立即同步私有 Gist"
              >
                {syncStatus === 'syncing' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Cloud className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
                title="账号与同步设置"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] hover:border-[var(--accent)] transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CloudOff className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
              <div className="min-w-0">
                <div className="text-[12.5px] font-medium text-[var(--ink-primary)]">
                  连接 GitHub 账号
                </div>
                <div className="text-[11px] text-[var(--ink-muted)] truncate">
                  解锁私有库与 Gist 跨设备同步
                </div>
              </div>
            </div>
            <Settings className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
          </button>
        )}
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block shrink-0 h-full">{content}</div>
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDeleteCat)}
        title="删除分类"
        description={
          pendingDeleteCat
            ? `确定删除分类「${pendingDeleteCat.name}」吗？该分类下的仓库不会被删除，仍会保留在「全部收藏」中。`
            : ''
        }
        confirmText="确认删除"
        tone="danger"
        onCancel={() => setPendingDeleteCat(null)}
        onConfirm={() => {
          if (pendingDeleteCat) {
            if (selectedCategoryId === pendingDeleteCat.id) {
              onSelectView('collections', null);
            }
            deleteCategory(pendingDeleteCat.id);
          }
          setPendingDeleteCat(null);
        }}
      />
    </>
  );
};
