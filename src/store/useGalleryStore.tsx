import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CATEGORIES,
  STARTER_MANUAL_REPOS,
  STARTER_REPO_CACHE,
  STARTER_REPO_CATEGORIES,
} from '../data/starterRepos';
import { pullGalleryFromGist, pushGalleryToGist } from '../services/gistSync';
import { consumeGitHubOAuthCallback } from '../services/githubOAuth';
import {
  fetchCurrentUser,
  fetchMyRepos,
  fetchRepoByFullName,
  fetchStarredRepos,
  getLatestRateLimit,
  starRepo,
  subscribeRateLimit,
  unstarRepo,
} from '../services/githubApi';
import type {
  Category,
  CategoryColor,
  GallerySyncPayload,
  GitHubRepo,
  GitHubUser,
  RateLimitInfo,
  ThemeMode,
} from '../types/github';
import { parseGitHubRepoInput } from '../utils/format';

const STORAGE_KEYS = {
  token: 'rg_github_token',
  theme: 'rg_theme',
  payload: 'rg_gallery_payload_v1',
  repoCache: 'rg_repo_cache_v1',
  gistId: 'rg_gist_id',
  autoSync: 'rg_auto_sync',
  lastSyncedAt: 'rg_last_synced_at',
};

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'info' | 'error';
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface GalleryContextValue {
  token: string;
  user: GitHubUser | null;
  isConnecting: boolean;
  rateLimit: RateLimitInfo | null;
  connectToken: (nextToken: string) => Promise<void>;
  disconnectToken: () => void;

  theme: ThemeMode;
  toggleTheme: () => void;

  categories: Category[];
  repoCategories: Record<string, string[]>;
  collectionRepos: GitHubRepo[];
  myRepos: GitHubRepo[];
  starredSet: Set<string>;
  isLoadingData: boolean;
  refreshGitHubData: () => Promise<void>;

  addCategory: (name: string, color: CategoryColor) => Category;
  updateCategory: (id: string, name: string, color: CategoryColor) => void;
  deleteCategory: (id: string) => void;
  setRepoCategories: (fullName: string, categoryIds: string[]) => void;
  toggleRepoCategory: (fullName: string, categoryId: string) => void;
  applyBatchClassification: (
    newCategories: Category[],
    assignments: Record<string, string[]>
  ) => void;

  addRepoByInput: (rawInput: string, categoryIds: string[], alsoStar?: boolean) => Promise<GitHubRepo>;
  saveTrendingRepo: (repo: GitHubRepo, categoryIds: string[], alsoStar?: boolean) => Promise<void>;
  removeRepoFromGallery: (fullName: string, alsoUnstar?: boolean) => Promise<void>;
  refreshSingleRepo: (fullName: string) => Promise<GitHubRepo>;
  isRepoInGallery: (fullName: string) => boolean;

  gistId: string | null;
  autoSync: boolean;
  setAutoSync: (enabled: boolean) => void;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  syncWithGist: (mode?: 'smart' | 'pull' | 'push') => Promise<void>;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => Promise<void>;

  toasts: ToastItem[];
  notify: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const GalleryContext = createContext<GalleryContextValue | null>(null);

function loadInitialPayload(): GallerySyncPayload {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.payload);
    if (raw) {
      const parsed = JSON.parse(raw) as GallerySyncPayload;
      if (parsed && Array.isArray(parsed.categories)) {
        return {
          version: 1,
          updatedAt: parsed.updatedAt ?? new Date().toISOString(),
          categories: parsed.categories,
          repoCategories: parsed.repoCategories ?? {},
          manualRepos: parsed.manualRepos ?? [],
          hiddenRepos: parsed.hiddenRepos ?? [],
        };
      }
    }
  } catch {
    // fallback to starter payload
  }

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    categories: DEFAULT_CATEGORIES,
    repoCategories: STARTER_REPO_CATEGORIES,
    manualRepos: STARTER_MANUAL_REPOS,
    hiddenRepos: [],
  };
}

function loadInitialCache(): Record<string, GitHubRepo> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.repoCache);
    if (raw) {
      return { ...STARTER_REPO_CACHE, ...(JSON.parse(raw) as Record<string, GitHubRepo>) };
    }
  } catch {
    // ignore
  }
  return { ...STARTER_REPO_CACHE };
}

function loadInitialTheme(): ThemeMode {
  const saved = localStorage.getItem(STORAGE_KEYS.theme);
  if (saved === 'light' || saved === 'dark') return saved;
  return 'light';
}

export const GalleryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string>(() => localStorage.getItem(STORAGE_KEYS.token) ?? '');
  const [user, setUser] = useState<GitHubUser | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(() => getLatestRateLimit());

  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [payload, setPayload] = useState<GallerySyncPayload>(loadInitialPayload);
  const [repoCache, setRepoCache] = useState<Record<string, GitHubRepo>>(loadInitialCache);
  const [starredRepoKeys, setStarredRepoKeys] = useState<string[]>([]);
  const [myRepos, setMyRepos] = useState<GitHubRepo[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);

  const [gistId, setGistId] = useState<string | null>(() => localStorage.getItem(STORAGE_KEYS.gistId));
  const [autoSync, setAutoSyncState] = useState<boolean>(
    () => localStorage.getItem(STORAGE_KEYS.autoSync) !== 'false'
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(
    () => localStorage.getItem(STORAGE_KEYS.lastSyncedAt)
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dirtyRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'info' | 'error' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3400);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  }, [theme]);

  useEffect(() => {
    return subscribeRateLimit(setRateLimit);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.payload, JSON.stringify(payload));
    } catch {
      // storage quota exceeded
    }
  }, [payload]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.repoCache, JSON.stringify(repoCache));
    } catch {
      // storage quota exceeded
    }
  }, [repoCache]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setAutoSync = useCallback((enabled: boolean) => {
    setAutoSyncState(enabled);
    localStorage.setItem(STORAGE_KEYS.autoSync, String(enabled));
  }, []);

  const mutatePayload = useCallback((updater: (prev: GallerySyncPayload) => GallerySyncPayload) => {
    dirtyRef.current = true;
    setPayload((prev) => {
      const next = updater(prev);
      return {
        ...next,
        version: 1,
        updatedAt: new Date().toISOString(),
      };
    });
  }, []);

  const hydrateMissingManualRepos = useCallback(
    async (keys: string[], activeToken?: string) => {
      const missing = keys.filter((k) => !repoCache[k]);
      if (missing.length === 0) return;

      const settled = await Promise.allSettled(
        missing.slice(0, 20).map((key) => fetchRepoByFullName(key, activeToken))
      );
      const additions: Record<string, GitHubRepo> = {};
      settled.forEach((result) => {
        if (result.status === 'fulfilled') {
          additions[result.value.full_name.toLowerCase()] = result.value;
        }
      });
      if (Object.keys(additions).length > 0) {
        setRepoCache((prev) => ({ ...prev, ...additions }));
      }
    },
    [repoCache]
  );

  const loadGitHubAccountData = useCallback(
    async (activeToken: string, initialPullGist: boolean) => {
      setIsLoadingData(true);
      try {
        const [profile, starred, owned] = await Promise.all([
          fetchCurrentUser(activeToken),
          fetchStarredRepos(activeToken),
          fetchMyRepos(activeToken),
        ]);

        setUser(profile);
        setMyRepos(owned);
        setStarredRepoKeys(starred.map((r) => r.full_name.toLowerCase()));

        setRepoCache((prev) => {
          const next = { ...prev };
          starred.forEach((r) => {
            next[r.full_name.toLowerCase()] = r;
          });
          owned.forEach((r) => {
            next[r.full_name.toLowerCase()] = r;
          });
          return next;
        });

        if (initialPullGist) {
          try {
            setSyncStatus('syncing');
            const remote = await pullGalleryFromGist(activeToken, localStorage.getItem(STORAGE_KEYS.gistId));
            if (remote) {
              setGistId(remote.gistId);
              localStorage.setItem(STORAGE_KEYS.gistId, remote.gistId);
              setPayload(remote.payload);
              dirtyRef.current = false;
              const nowIso = new Date().toISOString();
              setLastSyncedAt(nowIso);
              localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
              setSyncStatus('synced');
              setSyncError(null);
              await hydrateMissingManualRepos(remote.payload.manualRepos ?? [], activeToken);
            } else {
              setSyncStatus('idle');
            }
          } catch (gistErr) {
            setSyncStatus('error');
            setSyncError(gistErr instanceof Error ? gistErr.message : 'Gist 同步检查失败');
          }
        }
      } finally {
        setIsLoadingData(false);
      }
    },
    [hydrateMissingManualRepos]
  );

  // Handle GitHub OAuth callback or auto-connect stored token on boot
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;

    consumeGitHubOAuthCallback()
      .then((oauthToken) => {
        if (oauthToken) {
          setIsConnecting(true);
          localStorage.setItem(STORAGE_KEYS.token, oauthToken);
          setToken(oauthToken);
          return loadGitHubAccountData(oauthToken, true)
            .then(() => {
              notify('GitHub SSO 登录成功，已为你加载仓库与私有 Gist', 'success');
            })
            .finally(() => setIsConnecting(false));
        }
        if (token) {
          return loadGitHubAccountData(token, true);
        }
        return undefined;
      })
      .catch((err) => {
        notify(err instanceof Error ? err.message : 'GitHub 账号连接失败', 'error');
      });
  }, [token, loadGitHubAccountData, notify]);

  const syncWithGist = useCallback(
    async (mode: 'smart' | 'pull' | 'push' = 'smart') => {
      if (!token) {
        notify('请先在设置中配置 GitHub Token 才能启用私有 Gist 同步', 'info');
        return;
      }

      setSyncStatus('syncing');
      setSyncError(null);
      try {
        if (mode === 'pull') {
          const remote = await pullGalleryFromGist(token, gistId);
          if (!remote) {
            setSyncStatus('idle');
            notify('云端还没有私有 Gist 记录，请先点击「推送到 Gist」初始化', 'info');
            return;
          }
          setGistId(remote.gistId);
          localStorage.setItem(STORAGE_KEYS.gistId, remote.gistId);
          setPayload(remote.payload);
          dirtyRef.current = false;
          const nowIso = new Date().toISOString();
          setLastSyncedAt(nowIso);
          localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
          setSyncStatus('synced');
          await hydrateMissingManualRepos(remote.payload.manualRepos ?? [], token);
          notify('已从私有 Gist 拉取最新分类配置', 'success');
          return;
        }

        if (mode === 'smart') {
          const remote = await pullGalleryFromGist(token, gistId);
          if (remote && !dirtyRef.current) {
            const remoteTime = Date.parse(remote.payload.updatedAt || '0');
            const localTime = Date.parse(payload.updatedAt || '0');
            if (remoteTime > localTime) {
              setGistId(remote.gistId);
              localStorage.setItem(STORAGE_KEYS.gistId, remote.gistId);
              setPayload(remote.payload);
              const nowIso = new Date().toISOString();
              setLastSyncedAt(nowIso);
              localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
              setSyncStatus('synced');
              await hydrateMissingManualRepos(remote.payload.manualRepos ?? [], token);
              notify('已从私有 Gist 同步最新数据', 'success');
              return;
            }
          }
        }

        const saved = await pushGalleryToGist(token, payload, gistId);
        setGistId(saved.gistId);
        localStorage.setItem(STORAGE_KEYS.gistId, saved.gistId);
        dirtyRef.current = false;
        const nowIso = new Date().toISOString();
        setLastSyncedAt(nowIso);
        localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
        setSyncStatus('synced');
        notify('分类与收藏已同步至你的私有 Gist', 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : '同步私有 Gist 失败';
        setSyncStatus('error');
        setSyncError(msg);
        notify(msg, 'error');
      }
    },
    [token, gistId, payload, hydrateMissingManualRepos, notify]
  );

  // Debounced auto-sync when payload changes locally
  useEffect(() => {
    if (!token || !autoSync || !dirtyRef.current) return;
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      if (!dirtyRef.current) return;
      setSyncStatus('syncing');
      pushGalleryToGist(token, payload, gistId)
        .then((saved) => {
          setGistId(saved.gistId);
          localStorage.setItem(STORAGE_KEYS.gistId, saved.gistId);
          dirtyRef.current = false;
          const nowIso = new Date().toISOString();
          setLastSyncedAt(nowIso);
          localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
          setSyncStatus('synced');
          setSyncError(null);
        })
        .catch((err) => {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : '自动同步失败');
        });
    }, 1800);

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [payload, token, autoSync, gistId]);

  const connectToken = useCallback(
    async (nextToken: string) => {
      const cleaned = nextToken.trim();
      if (!cleaned) return;
      setIsConnecting(true);
      try {
        await fetchCurrentUser(cleaned);
        localStorage.setItem(STORAGE_KEYS.token, cleaned);
        setToken(cleaned);
        await loadGitHubAccountData(cleaned, true);
        notify('已连接 GitHub 账号，正在为你呈现真实仓库与收藏', 'success');
      } finally {
        setIsConnecting(false);
      }
    },
    [loadGitHubAccountData, notify]
  );

  const disconnectToken = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.token);
    localStorage.removeItem(STORAGE_KEYS.gistId);
    setToken('');
    setUser(null);
    setMyRepos([]);
    setStarredRepoKeys([]);
    setGistId(null);
    setSyncStatus('idle');
    setSyncError(null);
    notify('已断开 GitHub Token，已切换为本地模式', 'info');
  }, [notify]);

  const refreshGitHubData = useCallback(async () => {
    if (!token) {
      // Refresh starter / manual repos publicly
      setIsLoadingData(true);
      try {
        const keys = payload.manualRepos.slice(0, 15);
        const settled = await Promise.allSettled(keys.map((k) => fetchRepoByFullName(k)));
        const updates: Record<string, GitHubRepo> = {};
        settled.forEach((r) => {
          if (r.status === 'fulfilled') {
            updates[r.value.full_name.toLowerCase()] = r.value;
          }
        });
        setRepoCache((prev) => ({ ...prev, ...updates }));
        notify('已刷新收藏仓库近况', 'success');
      } finally {
        setIsLoadingData(false);
      }
      return;
    }
    try {
      await loadGitHubAccountData(token, false);
      notify('已刷新 GitHub 仓库与 Stars 最新状态', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '刷新失败', 'error');
    }
  }, [token, payload.manualRepos, loadGitHubAccountData, notify]);

  const addCategory = useCallback(
    (name: string, color: CategoryColor): Category => {
      const cat: Category = {
        id: `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        name: name.trim(),
        color,
        createdAt: new Date().toISOString(),
      };
      mutatePayload((prev) => ({
        ...prev,
        categories: [...prev.categories, cat],
      }));
      notify(`已新建分类「${cat.name}」`, 'success');
      return cat;
    },
    [mutatePayload, notify]
  );

  const updateCategory = useCallback(
    (id: string, name: string, color: CategoryColor) => {
      mutatePayload((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === id ? { ...c, name: name.trim(), color } : c
        ),
      }));
      notify('分类已更新', 'success');
    },
    [mutatePayload, notify]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      mutatePayload((prev) => {
        const nextRepoCats: Record<string, string[]> = {};
        Object.entries(prev.repoCategories).forEach(([repoKey, catIds]) => {
          const filtered = catIds.filter((cid) => cid !== id);
          if (filtered.length > 0) {
            nextRepoCats[repoKey] = filtered;
          }
        });
        return {
          ...prev,
          categories: prev.categories.filter((c) => c.id !== id),
          repoCategories: nextRepoCats,
        };
      });
      notify('分类已删除，其中的仓库仍保留在全部收藏中', 'info');
    },
    [mutatePayload, notify]
  );

  const setRepoCategories = useCallback(
    (fullName: string, categoryIds: string[]) => {
      const key = fullName.toLowerCase();
      mutatePayload((prev) => {
        const nextRepoCats = { ...prev.repoCategories };
        if (categoryIds.length === 0) {
          delete nextRepoCats[key];
        } else {
          nextRepoCats[key] = Array.from(new Set(categoryIds));
        }
        return { ...prev, repoCategories: nextRepoCats };
      });
    },
    [mutatePayload]
  );

  const toggleRepoCategory = useCallback(
    (fullName: string, categoryId: string) => {
      const key = fullName.toLowerCase();
      mutatePayload((prev) => {
        const current = prev.repoCategories[key] ?? [];
        const exists = current.includes(categoryId);
        const nextList = exists
          ? current.filter((c) => c !== categoryId)
          : [...current, categoryId];
        const nextRepoCats = { ...prev.repoCategories };
        if (nextList.length === 0) {
          delete nextRepoCats[key];
        } else {
          nextRepoCats[key] = nextList;
        }
        return { ...prev, repoCategories: nextRepoCats };
      });
    },
    [mutatePayload]
  );

  const applyBatchClassification = useCallback(
    (newCategories: Category[], assignments: Record<string, string[]>) => {
      const existingIds = new Set(payload.categories.map((c) => c.id));
      const toAdd = newCategories.filter((c) => !existingIds.has(c.id));
      const nextValidCatIds = new Set([
        ...payload.categories.map((c) => c.id),
        ...toAdd.map((c) => c.id),
      ]);

      let classifiedCount = 0;
      const cleanedEntries: Array<[string, string[]]> = [];
      for (const [rawKey, catIds] of Object.entries(assignments)) {
        const cleaned = Array.from(new Set(catIds.filter((cid) => nextValidCatIds.has(cid))));
        if (cleaned.length > 0) {
          cleanedEntries.push([rawKey.toLowerCase(), cleaned]);
          classifiedCount += 1;
        }
      }

      if (classifiedCount === 0 && toAdd.length === 0) return;

      mutatePayload((prev) => {
        const prevExistingIds = new Set(prev.categories.map((c) => c.id));
        const safeAdd = toAdd.filter((c) => !prevExistingIds.has(c.id));
        const nextCategories = [...prev.categories, ...safeAdd];
        const validCatIds = new Set(nextCategories.map((c) => c.id));
        const nextRepoCats = { ...prev.repoCategories };

        for (const [key, catIds] of cleanedEntries) {
          const valid = catIds.filter((cid) => validCatIds.has(cid));
          if (valid.length > 0) {
            nextRepoCats[key] = valid;
          }
        }

        return {
          ...prev,
          categories: nextCategories,
          repoCategories: nextRepoCats,
        };
      });

      const parts: string[] = [];
      if (toAdd.length > 0) parts.push(`新增 ${toAdd.length} 个分类`);
      if (classifiedCount > 0) parts.push(`为 ${classifiedCount} 个仓库完成智能归类`);
      notify(`已${parts.join('，并')}`, 'success');
    },
    [payload.categories, mutatePayload, notify]
  );

  const addRepoByInput = useCallback(
    async (rawInput: string, categoryIds: string[], alsoStar = false): Promise<GitHubRepo> => {
      const parsed = parseGitHubRepoInput(rawInput);
      if (!parsed) {
        throw new Error('请输入有效的 GitHub 仓库链接或 owner/repo 格式');
      }
      const repo = await fetchRepoByFullName(parsed, token || undefined);
      const key = repo.full_name.toLowerCase();

      setRepoCache((prev) => ({ ...prev, [key]: repo }));

      if (alsoStar && token) {
        try {
          await starRepo(repo.full_name, token);
          setStarredRepoKeys((prev) => (prev.includes(key) ? prev : [key, ...prev]));
        } catch {
          notify('仓库已入库，但同步 GitHub Star 失败（请检查 Token 权限）', 'info');
        }
      }

      mutatePayload((prev) => ({
        ...prev,
        manualRepos: prev.manualRepos.includes(key)
          ? prev.manualRepos
          : [key, ...prev.manualRepos],
        hiddenRepos: (prev.hiddenRepos ?? []).filter((h) => h !== key),
        repoCategories:
          categoryIds.length > 0
            ? { ...prev.repoCategories, [key]: Array.from(new Set(categoryIds)) }
            : prev.repoCategories,
      }));

      notify(`已收藏 ${repo.full_name}`, 'success');
      return repo;
    },
    [token, mutatePayload, notify]
  );

  const saveTrendingRepo = useCallback(
    async (repo: GitHubRepo, categoryIds: string[], alsoStar = false) => {
      const key = repo.full_name.toLowerCase();
      setRepoCache((prev) => ({ ...prev, [key]: repo }));

      if (alsoStar && token) {
        try {
          await starRepo(repo.full_name, token);
          setStarredRepoKeys((prev) => (prev.includes(key) ? prev : [key, ...prev]));
        } catch {
          notify('已加入收藏画廊，但同步 GitHub Star 失败', 'info');
        }
      }

      mutatePayload((prev) => ({
        ...prev,
        manualRepos: prev.manualRepos.includes(key)
          ? prev.manualRepos
          : [key, ...prev.manualRepos],
        hiddenRepos: (prev.hiddenRepos ?? []).filter((h) => h !== key),
        repoCategories:
          categoryIds.length > 0
            ? { ...prev.repoCategories, [key]: Array.from(new Set(categoryIds)) }
            : prev.repoCategories,
      }));

      notify(`已将 ${repo.full_name} 收进画廊`, 'success');
    },
    [token, mutatePayload, notify]
  );

  const removeRepoFromGallery = useCallback(
    async (fullName: string, alsoUnstar = false) => {
      const key = fullName.toLowerCase();
      if (alsoUnstar && token) {
        try {
          await unstarRepo(fullName, token);
          setStarredRepoKeys((prev) => prev.filter((k) => k !== key));
        } catch {
          notify('已从画廊移出，但取消 GitHub Star 失败', 'info');
        }
      }
      mutatePayload((prev) => {
        const nextRepoCats = { ...prev.repoCategories };
        delete nextRepoCats[key];
        const nextHidden = starredRepoKeys.includes(key) && !alsoUnstar
          ? Array.from(new Set([...(prev.hiddenRepos ?? []), key]))
          : (prev.hiddenRepos ?? []).filter((h) => h !== key);
        return {
          ...prev,
          manualRepos: prev.manualRepos.filter((k) => k !== key),
          hiddenRepos: nextHidden,
          repoCategories: nextRepoCats,
        };
      });
      notify(`已从画廊移出 ${fullName}`, 'info');
    },
    [token, starredRepoKeys, mutatePayload, notify]
  );

  const refreshSingleRepo = useCallback(
    async (fullName: string): Promise<GitHubRepo> => {
      const fresh = await fetchRepoByFullName(fullName, token || undefined);
      setRepoCache((prev) => ({ ...prev, [fresh.full_name.toLowerCase()]: fresh }));
      return fresh;
    },
    [token]
  );

  const starredSet = useMemo(() => new Set(starredRepoKeys), [starredRepoKeys]);

  const collectionRepos = useMemo(() => {
    const hidden = new Set(payload.hiddenRepos ?? []);
    const orderedKeys: string[] = [];
    const seen = new Set<string>();

    const pushKey = (k: string) => {
      if (!hidden.has(k) && !seen.has(k) && repoCache[k]) {
        seen.add(k);
        orderedKeys.push(k);
      }
    };

    payload.manualRepos.forEach(pushKey);
    starredRepoKeys.forEach(pushKey);

    return orderedKeys.map((k) => repoCache[k]);
  }, [payload.manualRepos, payload.hiddenRepos, starredRepoKeys, repoCache]);

  const collectionKeySet = useMemo(
    () => new Set(collectionRepos.map((r) => r.full_name.toLowerCase())),
    [collectionRepos]
  );

  const isRepoInGallery = useCallback(
    (fullName: string) => collectionKeySet.has(fullName.toLowerCase()),
    [collectionKeySet]
  );

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(payload, null, 2);
  }, [payload]);

  const importBackupJson = useCallback(
    async (jsonText: string) => {
      const parsed = JSON.parse(jsonText) as GallerySyncPayload;
      if (!parsed || !Array.isArray(parsed.categories)) {
        throw new Error('备份文件格式不正确，缺少 categories 字段。');
      }
      const nextPayload: GallerySyncPayload = {
        version: 1,
        updatedAt: new Date().toISOString(),
        categories: parsed.categories,
        repoCategories: parsed.repoCategories ?? {},
        manualRepos: parsed.manualRepos ?? [],
        hiddenRepos: parsed.hiddenRepos ?? [],
      };
      dirtyRef.current = true;
      setPayload(nextPayload);
      await hydrateMissingManualRepos(nextPayload.manualRepos, token || undefined);
      notify('已导入本地备份数据', 'success');
    },
    [hydrateMissingManualRepos, token, notify]
  );

  const value: GalleryContextValue = {
    token,
    user,
    isConnecting,
    rateLimit,
    connectToken,
    disconnectToken,
    theme,
    toggleTheme,
    categories: payload.categories,
    repoCategories: payload.repoCategories,
    collectionRepos,
    myRepos,
    starredSet,
    isLoadingData,
    refreshGitHubData,
    addCategory,
    updateCategory,
    deleteCategory,
    setRepoCategories,
    toggleRepoCategory,
    applyBatchClassification,
    addRepoByInput,
    saveTrendingRepo,
    removeRepoFromGallery,
    refreshSingleRepo,
    isRepoInGallery,
    gistId,
    autoSync,
    setAutoSync,
    syncStatus,
    syncError,
    lastSyncedAt,
    syncWithGist,
    exportBackupJson,
    importBackupJson,
    toasts,
    notify,
  };

  return <GalleryContext.Provider value={value}>{children}</GalleryContext.Provider>;
};

export function useGallery(): GalleryContextValue {
  const ctx = useContext(GalleryContext);
  if (!ctx) {
    throw new Error('useGallery must be used inside GalleryProvider');
  }
  return ctx;
}
