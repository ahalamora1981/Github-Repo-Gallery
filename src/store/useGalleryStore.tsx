import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_CATEGORIES,
  STARTER_FAVORITE_REPOS,
  STARTER_MANUAL_REPOS,
  STARTER_PACK_VERSION,
  STARTER_REPO_CACHE,
  STARTER_REPO_CATEGORIES,
} from '../data/starterRepos';
import {
  checkRemoteGistDiverged,
  mergeGalleryPayloads,
  normalizePayload,
  pullGalleryFromGist,
  pushGalleryToGist,
  pushGraphToGist,
} from '../services/gistSync';
import { consumeGitHubOAuthCallback } from '../services/githubOAuth';
import {
  fetchCurrentUser,
  fetchLatestStarredPage,
  fetchMyRepos,
  fetchRepoByFullName,
  fetchStarredRepos,
  getLatestRateLimit,
  starRepo,
  subscribeRateLimit,
  unstarRepo,
} from '../services/githubApi';
import { analyzeRepoGraphWithLlm, type LlmGraphProgress } from '../services/llmGraphService';
import { scanWatchRule } from '../services/radarScan';
import type {
  AiGraphSnapshot,
  Category,
  CategoryColor,
  GallerySyncPayload,
  GitHubRepo,
  GitHubUser,
  LlmConfig,
  RateLimitInfo,
  RepoNote,
  SyncConflictState,
  ThemeMode,
  WatchRepoScanResult,
  WatchRule,
  WatchRuleFilters,
  WatchScanMode,
  WatchSource,
} from '../types/github';
import { parseGitHubRepoInput } from '../utils/format';
import {
  readAiGraphFromIdb,
  readRepoCacheFromIdb,
  writeAiGraphToIdb,
  writeRepoCacheToIdb,
} from '../utils/repoCacheDb';

const STORAGE_KEYS = {
  token: 'rg_github_token',
  theme: 'rg_theme',
  payload: 'rg_gallery_payload_v1',
  starterPackVer: 'rg_starter_pack_ver',
  catMlMigrated: 'rg_cat_ml_migrated_v1',
  repoCache: 'rg_repo_cache_v1',
  radarResults: 'rg_radar_results_v1',
  llmConfig: 'rg_llm_config_v1',
  gistId: 'rg_gist_id',
  gistRemoteUpdatedAt: 'rg_gist_remote_updated_at',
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
  favoriteRepos: GitHubRepo[];
  favoriteRepoSet: Set<string>;
  toggleFavoriteRepo: (repo: GitHubRepo) => void;
  repoNotes: Record<string, RepoNote>;
  saveRepoNote: (fullName: string, content: string, repo?: GitHubRepo) => void;
  myRepos: GitHubRepo[];
  starredSet: Set<string>;
  isLoadingData: boolean;
  refreshGitHubData: () => Promise<void>;

  addCategory: (name: string, color: CategoryColor, matchKeywords?: string[]) => Category;
  updateCategory: (id: string, name: string, color: CategoryColor, matchKeywords?: string[]) => void;
  appendCategoryMatchKeywords: (categoryId: string, keywords: string[]) => void;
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
  getCachedRepo: (fullName: string) => GitHubRepo | undefined;

  watchRules: WatchRule[];
  radarResults: Record<string, WatchRepoScanResult>;
  isScanningRadar: boolean;
  scanningRepoKey: string | null;
  radarUnreadCount: number;
  upsertWatchRule: (
    rawRepoInput: string,
    keywords: string[],
    sources: WatchSource[],
    options?: { filters?: WatchRuleFilters; scanMode?: WatchScanMode }
  ) => Promise<WatchRule>;
  removeWatchRule: (repoFullName: string) => void;
  markWatchRuleSeen: (repoFullName?: string) => void;
  scanRadar: (repoFullName?: string) => Promise<void>;

  gistId: string | null;
  autoSync: boolean;
  setAutoSync: (enabled: boolean) => void;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  syncConflict: SyncConflictState | null;
  resolveSyncConflict: (strategy: 'merge' | 'local' | 'remote') => Promise<void>;
  dismissSyncConflict: () => void;
  syncWithGist: (mode?: 'smart' | 'pull' | 'push') => Promise<void>;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => Promise<void>;

  llmConfig: LlmConfig;
  saveLlmConfig: (config: LlmConfig) => void;
  aiGraph: AiGraphSnapshot | null;
  isAnalyzingGraph: boolean;
  graphProgress: LlmGraphProgress | null;
  graphError: string | null;
  dismissGraphError: () => void;
  analyzeAiGraph: (mode?: 'incremental' | 'full') => Promise<void>;
  cancelGraphAnalysis: () => void;
  clearAiGraph: () => void;
  syncGraphToGist: () => Promise<void>;

  toasts: ToastItem[];
  notify: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const GalleryContext = createContext<GalleryContextValue | null>(null);

function loadInitialLlmConfig(): LlmConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.llmConfig);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LlmConfig>;
      return {
        baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
        model: typeof parsed.model === 'string' ? parsed.model : '',
        useServerProxy: Boolean(parsed.useServerProxy),
      };
    }
  } catch {
    // ignore
  }
  return { baseUrl: '', apiKey: '', model: '', useServerProxy: false };
}

function insertBuiltInMlCategory(
  payload: GallerySyncPayload,
  markMigrated: boolean
): { payload: GallerySyncPayload; added: boolean } {
  if (localStorage.getItem(STORAGE_KEYS.catMlMigrated) === '1') {
    return { payload, added: false };
  }

  const mlDef = DEFAULT_CATEGORIES.find((c) => c.id === 'cat-ml');
  if (!mlDef) {
    return { payload, added: false };
  }

  const alreadyExists = payload.categories.some(
    (c) => c.id === mlDef.id || c.name.trim() === mlDef.name
  );
  if (alreadyExists) {
    if (markMigrated) {
      localStorage.setItem(STORAGE_KEYS.catMlMigrated, '1');
    }
    return { payload, added: false };
  }

  const nextCategories = [...payload.categories];
  const llmIdx = nextCategories.findIndex((c) => c.id === 'cat-llm-infra');
  const aiIdx = nextCategories.findIndex((c) => c.id === 'cat-ai-agent');
  if (llmIdx >= 0) {
    nextCategories.splice(llmIdx + 1, 0, mlDef);
  } else if (aiIdx >= 0) {
    nextCategories.splice(aiIdx + 1, 0, mlDef);
  } else {
    nextCategories.push(mlDef);
  }

  if (markMigrated) {
    localStorage.setItem(STORAGE_KEYS.catMlMigrated, '1');
  }

  return {
    payload: {
      ...payload,
      updatedAt: new Date().toISOString(),
      categories: nextCategories,
    },
    added: true,
  };
}

function loadInitialPayload(): GallerySyncPayload {
  const hasToken = Boolean(localStorage.getItem(STORAGE_KEYS.token));
  const savedStarterVer = Number(localStorage.getItem(STORAGE_KEYS.starterPackVer) || '0');

  try {
    const raw = localStorage.getItem(STORAGE_KEYS.payload);
    if (raw) {
      const parsed = JSON.parse(raw) as GallerySyncPayload;
      if (parsed && Array.isArray(parsed.categories)) {
        const normalized = normalizePayload(parsed);
        // When in unauthenticated demo mode and upgrading to a richer starter pack, merge new starter repos smoothly
        if (!hasToken && savedStarterVer < STARTER_PACK_VERSION) {
          const mergedManual = Array.from(
            new Set([...STARTER_MANUAL_REPOS, ...normalized.manualRepos])
          );
          const mergedFavs = Array.from(
            new Set([...STARTER_FAVORITE_REPOS, ...(normalized.favoriteRepos ?? [])])
          );
          const mergedRepoCats: Record<string, string[]> = {
            ...STARTER_REPO_CATEGORIES,
            ...normalized.repoCategories,
          };
          const withMl = insertBuiltInMlCategory(normalized, false).payload;
          const existingCatIds = new Set(withMl.categories.map((c) => c.id));
          const mergedCats = [
            ...withMl.categories,
            ...DEFAULT_CATEGORIES.filter((c) => !existingCatIds.has(c.id)),
          ];
          localStorage.setItem(STORAGE_KEYS.starterPackVer, String(STARTER_PACK_VERSION));
          localStorage.setItem(STORAGE_KEYS.catMlMigrated, '1');
          return {
            ...normalized,
            categories: mergedCats,
            manualRepos: mergedManual,
            favoriteRepos: mergedFavs,
            repoCategories: mergedRepoCats,
          };
        }
        // One-time non-destructive addition of built-in "机器学习" category for existing users
        return insertBuiltInMlCategory(normalized, !hasToken).payload;
      }
    }
  } catch {
    // fallback to starter payload
  }

  localStorage.setItem(STORAGE_KEYS.starterPackVer, String(STARTER_PACK_VERSION));
  localStorage.setItem(STORAGE_KEYS.catMlMigrated, '1');
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    categories: DEFAULT_CATEGORIES,
    repoCategories: STARTER_REPO_CATEGORIES,
    manualRepos: STARTER_MANUAL_REPOS,
    hiddenRepos: [],
    watchRules: [],
    favoriteRepos: STARTER_FAVORITE_REPOS,
    repoNotes: {},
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

function loadInitialRadarResults(): Record<string, WatchRepoScanResult> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.radarResults);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, WatchRepoScanResult>;
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return {};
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
  const [radarResults, setRadarResults] = useState<Record<string, WatchRepoScanResult>>(
    loadInitialRadarResults
  );
  const [isScanningRadar, setIsScanningRadar] = useState(false);
  const [scanningRepoKey, setScanningRepoKey] = useState<string | null>(null);
  const [starredRepoKeys, setStarredRepoKeys] = useState<string[]>([]);
  const [myRepos, setMyRepos] = useState<GitHubRepo[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);

  const [gistId, setGistId] = useState<string | null>(() => localStorage.getItem(STORAGE_KEYS.gistId));
  const [autoSync, setAutoSyncState] = useState<boolean>(
    () => localStorage.getItem(STORAGE_KEYS.autoSync) !== 'false'
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncConflict, setSyncConflict] = useState<SyncConflictState | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(
    () => localStorage.getItem(STORAGE_KEYS.lastSyncedAt)
  );
  const [llmConfig, setLlmConfig] = useState<LlmConfig>(loadInitialLlmConfig);
  const [aiGraph, setAiGraph] = useState<AiGraphSnapshot | null>(null);
  const [isAnalyzingGraph, setIsAnalyzingGraph] = useState(false);
  const [graphProgress, setGraphProgress] = useState<LlmGraphProgress | null>(null);
  const [graphError, setGraphError] = useState<string | null>(null);
  const graphAbortRef = useRef<AbortController | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dirtyRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);
  const lastRemoteUpdatedAtRef = useRef<string | null>(
    localStorage.getItem(STORAGE_KEYS.gistRemoteUpdatedAt)
  );
  const lastRemoteEtagRef = useRef<string | null>(null);
  const lastStarCheckAtRef = useRef<number>(0);
  const silentSyncInFlightRef = useRef<boolean>(false);

  const notify = useCallback((message: string, type: 'success' | 'info' | 'error' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, type === 'error' ? 6500 : 3400);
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

  const idbHydratedRef = useRef(false);

  // Hydrate repoCache from IndexedDB on boot (smoothly supporting 2,000+ repos without 5MB localStorage limits)
  useEffect(() => {
    let cancelled = false;
    readRepoCacheFromIdb()
      .then((stored) => {
        if (cancelled) return;
        idbHydratedRef.current = true;
        if (stored && Object.keys(stored).length > 0) {
          setRepoCache((prev) => ({ ...STARTER_REPO_CACHE, ...stored, ...prev }));
        }
      })
      .catch(() => {
        idbHydratedRef.current = true;
      });
    readAiGraphFromIdb()
      .then((storedGraph) => {
        if (cancelled || !storedGraph) return;
        setAiGraph((prev) => {
          if (!prev) return storedGraph;
          return Date.parse(storedGraph.updatedAt || '0') > Date.parse(prev.updatedAt || '0')
            ? storedGraph
            : prev;
        });
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      writeRepoCacheToIdb(repoCache)
        .then((ok) => {
          if (ok) {
            // Free bulky legacy localStorage cache once safely stored in IndexedDB
            try {
              localStorage.removeItem(STORAGE_KEYS.repoCache);
            } catch {
              // ignore
            }
          } else {
            // Fallback for environments where IndexedDB is disabled (e.g. strict private mode)
            try {
              localStorage.setItem(STORAGE_KEYS.repoCache, JSON.stringify(repoCache));
            } catch {
              // storage quota exceeded
            }
          }
        })
        .catch(() => {
          // ignore
        });
    }, 450);

    return () => window.clearTimeout(timer);
  }, [repoCache]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.radarResults, JSON.stringify(radarResults));
    } catch {
      // storage quota exceeded
    }
  }, [radarResults]);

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
        lastStarCheckAtRef.current = Date.now();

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
              lastRemoteUpdatedAtRef.current = remote.remoteUpdatedAt;
              lastRemoteEtagRef.current = remote.etag;
              localStorage.setItem(STORAGE_KEYS.gistRemoteUpdatedAt, remote.remoteUpdatedAt);
              const normalizedRemote = normalizePayload(remote.payload);
              const { payload: migratedRemote, added: mlAdded } = insertBuiltInMlCategory(
                normalizedRemote,
                true
              );
              setPayload(migratedRemote);
              if (remote.graph) {
                setAiGraph((prev) => {
                  const nextGraph =
                    !prev ||
                    Date.parse(remote.graph!.updatedAt || '0') >= Date.parse(prev.updatedAt || '0')
                      ? remote.graph!
                      : prev;
                  void writeAiGraphToIdb(nextGraph);
                  return nextGraph;
                });
              }
              dirtyRef.current = mlAdded;
              const nowIso = new Date().toISOString();
              setLastSyncedAt(nowIso);
              localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
              setSyncStatus('synced');
              setSyncError(null);
              const watchKeys = (normalizedRemote.watchRules ?? []).map((w) => w.repoFullName);
              const favKeys = normalizedRemote.favoriteRepos ?? [];
              const noteKeys = Object.keys(normalizedRemote.repoNotes ?? {});
              await hydrateMissingManualRepos(
                Array.from(
                  new Set([
                    ...(normalizedRemote.manualRepos ?? []),
                    ...watchKeys,
                    ...favKeys,
                    ...noteKeys,
                  ])
                ),
                activeToken
              );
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

  // Silent incremental Star check when user switches back to this browser tab (2-min throttle)
  useEffect(() => {
    if (!token) return;
    const CHECK_COOLDOWN_MS = 2 * 60 * 1000;

    const checkLatestStars = async () => {
      if (document.visibilityState !== 'visible') return;
      if (silentSyncInFlightRef.current || isLoadingData) return;
      if (Date.now() - lastStarCheckAtRef.current < CHECK_COOLDOWN_MS) return;

      silentSyncInFlightRef.current = true;
      lastStarCheckAtRef.current = Date.now();
      try {
        const latestPage = await fetchLatestStarredPage(token);
        if (!latestPage.length) return;

        const existing = new Set(starredRepoKeys);
        const freshKeys = latestPage
          .map((r) => r.full_name.toLowerCase())
          .filter((k) => !existing.has(k));

        if (freshKeys.length > 0) {
          setStarredRepoKeys((prev) => {
            const prevSet = new Set(prev);
            const uniqueFresh = freshKeys.filter((k) => !prevSet.has(k));
            return uniqueFresh.length > 0 ? [...uniqueFresh, ...prev] : prev;
          });
        }

        setRepoCache((prev) => {
          const next = { ...prev };
          latestPage.forEach((r) => {
            next[r.full_name.toLowerCase()] = r;
          });
          return next;
        });

        if (freshKeys.length > 0) {
          notify(`检测到 ${freshKeys.length} 个新 Star 仓库，已同步到收藏（可一键智能分类）`, 'success');
        }
      } catch {
        // Silent background check: ignore transient network errors
      } finally {
        silentSyncInFlightRef.current = false;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkLatestStars();
      }
    };

    window.addEventListener('focus', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [token, isLoadingData, starredRepoKeys, notify]);

  const hydratePayloadRepos = useCallback(
    async (targetPayload: GallerySyncPayload, activeToken?: string) => {
      const watchKeys = (targetPayload.watchRules ?? []).map((w) => w.repoFullName);
      const favKeys = targetPayload.favoriteRepos ?? [];
      const noteKeys = Object.keys(targetPayload.repoNotes ?? {});
      await hydrateMissingManualRepos(
        Array.from(
          new Set([...(targetPayload.manualRepos ?? []), ...watchKeys, ...favKeys, ...noteKeys])
        ),
        activeToken
      );
    },
    [hydrateMissingManualRepos]
  );

  const safePushPayloadToGist = useCallback(
    async (
      activeToken: string,
      localPayload: GallerySyncPayload,
      activeGistId: string | null,
      silent = false
    ): Promise<'pushed' | 'merged' | 'conflict'> => {
      if (activeGistId && lastRemoteUpdatedAtRef.current) {
        const check = await checkRemoteGistDiverged(
          activeToken,
          activeGistId,
          lastRemoteUpdatedAtRef.current,
          lastRemoteEtagRef.current
        );
        if (check.diverged) {
          const { merged, conflictSummary, hasSubstantiveConflicts } = mergeGalleryPayloads(
            localPayload,
            check.remote.payload
          );

          if (hasSubstantiveConflicts) {
            setSyncConflict({
              remoteGistId: check.remote.gistId,
              remoteUpdatedAt: check.remote.remoteUpdatedAt,
              remoteEtag: check.remote.etag,
              remotePayload: check.remote.payload,
              localPayload,
              mergedPayload: merged,
              conflictSummary,
            });
            setSyncStatus('idle');
            notify('检测到其他设备有新改动，请选择如何合并同步', 'info');
            return 'conflict';
          }

          // No substantive conflicts -> silently smart-merge and push
          const savedMerged = await pushGalleryToGist(activeToken, merged, check.remote.gistId);
          setGistId(savedMerged.gistId);
          localStorage.setItem(STORAGE_KEYS.gistId, savedMerged.gistId);
          lastRemoteUpdatedAtRef.current = savedMerged.updatedAt;
          lastRemoteEtagRef.current = savedMerged.etag;
          localStorage.setItem(STORAGE_KEYS.gistRemoteUpdatedAt, savedMerged.updatedAt);
          dirtyRef.current = false;
          setPayload(merged);
          const nowIso = new Date().toISOString();
          setLastSyncedAt(nowIso);
          localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
          setSyncStatus('synced');
          setSyncError(null);
          await hydratePayloadRepos(merged, activeToken);
          notify('检测到其他设备的同步变更，已自动智能合并并保存', 'success');
          return 'merged';
        }
      }

      const saved = await pushGalleryToGist(activeToken, localPayload, activeGistId);
      setGistId(saved.gistId);
      localStorage.setItem(STORAGE_KEYS.gistId, saved.gistId);
      lastRemoteUpdatedAtRef.current = saved.updatedAt;
      lastRemoteEtagRef.current = saved.etag;
      localStorage.setItem(STORAGE_KEYS.gistRemoteUpdatedAt, saved.updatedAt);
      dirtyRef.current = false;
      const nowIso = new Date().toISOString();
      setLastSyncedAt(nowIso);
      localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
      setSyncStatus('synced');
      setSyncError(null);
      if (!silent) {
        notify('分类与收藏已同步至你的私有 Gist', 'success');
      }
      return 'pushed';
    },
    [hydratePayloadRepos, notify]
  );

  const resolveSyncConflict = useCallback(
    async (strategy: 'merge' | 'local' | 'remote') => {
      if (!syncConflict || !token) return;
      const conflict = syncConflict;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        if (strategy === 'remote') {
          const normalized = normalizePayload(conflict.remotePayload);
          setGistId(conflict.remoteGistId);
          localStorage.setItem(STORAGE_KEYS.gistId, conflict.remoteGistId);
          lastRemoteUpdatedAtRef.current = conflict.remoteUpdatedAt;
          lastRemoteEtagRef.current = conflict.remoteEtag ?? null;
          localStorage.setItem(STORAGE_KEYS.gistRemoteUpdatedAt, conflict.remoteUpdatedAt);
          dirtyRef.current = false;
          setPayload(normalized);
          const nowIso = new Date().toISOString();
          setLastSyncedAt(nowIso);
          localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
          setSyncStatus('synced');
          setSyncConflict(null);
          await hydratePayloadRepos(normalized, token);
          notify('已采用云端私有 Gist 数据覆盖本机', 'success');
          return;
        }

        const nextToPush =
          strategy === 'merge'
            ? { ...conflict.mergedPayload, updatedAt: new Date().toISOString() }
            : { ...conflict.localPayload, updatedAt: new Date().toISOString() };

        const saved = await pushGalleryToGist(token, nextToPush, conflict.remoteGistId);
        setGistId(saved.gistId);
        localStorage.setItem(STORAGE_KEYS.gistId, saved.gistId);
        lastRemoteUpdatedAtRef.current = saved.updatedAt;
        lastRemoteEtagRef.current = saved.etag;
        localStorage.setItem(STORAGE_KEYS.gistRemoteUpdatedAt, saved.updatedAt);
        dirtyRef.current = false;
        setPayload(nextToPush);
        const nowIso = new Date().toISOString();
        setLastSyncedAt(nowIso);
        localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
        setSyncStatus('synced');
        setSyncConflict(null);
        await hydratePayloadRepos(nextToPush, token);
        notify(
          strategy === 'merge'
            ? '已智能合并双方改动并同步至私有 Gist'
            : '已使用本机数据覆盖云端私有 Gist',
          'success'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '解决同步冲突失败';
        setSyncStatus('error');
        setSyncError(msg);
        notify(msg, 'error');
      }
    },
    [syncConflict, token, hydratePayloadRepos, notify]
  );

  const dismissSyncConflict = useCallback(() => {
    setSyncConflict(null);
  }, []);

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
          const normalized = normalizePayload(remote.payload);
          setGistId(remote.gistId);
          localStorage.setItem(STORAGE_KEYS.gistId, remote.gistId);
          lastRemoteUpdatedAtRef.current = remote.remoteUpdatedAt;
          lastRemoteEtagRef.current = remote.etag;
          localStorage.setItem(STORAGE_KEYS.gistRemoteUpdatedAt, remote.remoteUpdatedAt);
          setPayload(normalized);
          if (remote.graph) {
            setAiGraph(remote.graph);
            void writeAiGraphToIdb(remote.graph);
          }
          dirtyRef.current = false;
          const nowIso = new Date().toISOString();
          setLastSyncedAt(nowIso);
          localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
          setSyncStatus('synced');
          await hydratePayloadRepos(normalized, token);
          notify(
            remote.graph
              ? '已从私有 Gist 拉取最新配置与 AI 知识图谱'
              : '已从私有 Gist 拉取最新配置',
            'success'
          );
          return;
        }

        if (mode === 'smart') {
          const remote = await pullGalleryFromGist(token, gistId);
          if (remote?.graph) {
            setAiGraph((prev) => {
              if (
                !prev ||
                Date.parse(remote.graph!.updatedAt || '0') > Date.parse(prev.updatedAt || '0')
              ) {
                void writeAiGraphToIdb(remote.graph!);
                return remote.graph!;
              }
              return prev;
            });
          }
          if (remote && !dirtyRef.current) {
            const remoteTime = Date.parse(remote.payload.updatedAt || '0');
            const localTime = Date.parse(payload.updatedAt || '0');
            if (remoteTime > localTime) {
              const normalized = normalizePayload(remote.payload);
              setGistId(remote.gistId);
              localStorage.setItem(STORAGE_KEYS.gistId, remote.gistId);
              lastRemoteUpdatedAtRef.current = remote.remoteUpdatedAt;
              lastRemoteEtagRef.current = remote.etag;
              localStorage.setItem(STORAGE_KEYS.gistRemoteUpdatedAt, remote.remoteUpdatedAt);
              setPayload(normalized);
              const nowIso = new Date().toISOString();
              setLastSyncedAt(nowIso);
              localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
              setSyncStatus('synced');
              await hydratePayloadRepos(normalized, token);
              notify('已从私有 Gist 同步最新数据', 'success');
              return;
            }
          }
        }

        await safePushPayloadToGist(token, payload, gistId, false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '同步私有 Gist 失败';
        setSyncStatus('error');
        setSyncError(msg);
        notify(msg, 'error');
      }
    },
    [token, gistId, payload, hydratePayloadRepos, safePushPayloadToGist, notify]
  );

  // Debounced auto-sync when payload changes locally (with remote divergence check)
  useEffect(() => {
    if (!token || !autoSync || !dirtyRef.current || syncConflict) return;
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      if (!dirtyRef.current) return;
      setSyncStatus('syncing');
      safePushPayloadToGist(token, payload, gistId, true).catch((err) => {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : '自动同步失败');
      });
    }, 1800);

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [payload, token, autoSync, gistId, syncConflict, safePushPayloadToGist]);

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
    localStorage.removeItem(STORAGE_KEYS.gistRemoteUpdatedAt);
    lastRemoteUpdatedAtRef.current = null;
    lastRemoteEtagRef.current = null;
    setToken('');
    setUser(null);
    setMyRepos([]);
    setStarredRepoKeys([]);
    setGistId(null);
    setSyncConflict(null);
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
    (name: string, color: CategoryColor, matchKeywords?: string[]): Category => {
      const cleanedKeywords = Array.from(
        new Set((matchKeywords ?? []).map((k) => k.trim().toLowerCase()).filter(Boolean))
      );
      const cat: Category = {
        id: `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        name: name.trim(),
        color,
        createdAt: new Date().toISOString(),
        matchKeywords: cleanedKeywords.length > 0 ? cleanedKeywords : undefined,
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
    (id: string, name: string, color: CategoryColor, matchKeywords?: string[]) => {
      const cleanedKeywords =
        matchKeywords !== undefined
          ? Array.from(new Set(matchKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean)))
          : undefined;
      mutatePayload((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === id
            ? {
                ...c,
                name: name.trim(),
                color,
                matchKeywords:
                  cleanedKeywords !== undefined
                    ? cleanedKeywords.length > 0
                      ? cleanedKeywords
                      : undefined
                    : c.matchKeywords,
              }
            : c
        ),
      }));
      notify('分类已更新', 'success');
    },
    [mutatePayload, notify]
  );

  const appendCategoryMatchKeywords = useCallback(
    (categoryId: string, keywords: string[]) => {
      const cleaned = Array.from(
        new Set(keywords.map((k) => k.trim().toLowerCase()).filter(Boolean))
      );
      if (cleaned.length === 0) return;

      const targetCat = payload.categories.find((c) => c.id === categoryId);
      if (!targetCat) return;

      const existingLower = new Set((targetCat.matchKeywords ?? []).map((k) => k.toLowerCase()));
      const additions = cleaned.filter((k) => !existingLower.has(k));
      if (additions.length === 0) {
        notify(`关键词「${cleaned.join(' / ')}」已在「${targetCat.name}」的匹配规则中`, 'info');
        return;
      }

      mutatePayload((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === categoryId
            ? { ...c, matchKeywords: [...(c.matchKeywords ?? []), ...additions] }
            : c
        ),
      }));
      notify(`已将「${additions.join('、')}」加入「${targetCat.name}」的自动分类规则`, 'success');
    },
    [payload.categories, mutatePayload, notify]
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

  const favoriteRepoKeys = useMemo(
    () => (Array.isArray(payload.favoriteRepos) ? payload.favoriteRepos : []),
    [payload.favoriteRepos]
  );

  const favoriteRepoSet = useMemo(() => new Set(favoriteRepoKeys), [favoriteRepoKeys]);

  const favoriteRepos = useMemo(() => {
    const myRepoMap = new Map<string, GitHubRepo>();
    myRepos.forEach((r) => myRepoMap.set(r.full_name.toLowerCase(), r));
    const list: GitHubRepo[] = [];
    const seen = new Set<string>();
    favoriteRepoKeys.forEach((k) => {
      if (seen.has(k)) return;
      const found = repoCache[k] ?? myRepoMap.get(k);
      if (found) {
        seen.add(k);
        list.push(found);
      }
    });
    return list;
  }, [favoriteRepoKeys, repoCache, myRepos]);

  const toggleFavoriteRepo = useCallback(
    (repo: GitHubRepo) => {
      const key = repo.full_name.toLowerCase();
      const wasFav = favoriteRepoSet.has(key);

      if (!wasFav) {
        setRepoCache((prev) => (prev[key] ? prev : { ...prev, [key]: repo }));
      }

      mutatePayload((prev) => {
        const current = Array.isArray(prev.favoriteRepos) ? prev.favoriteRepos : [];
        const exists = current.includes(key);
        return {
          ...prev,
          favoriteRepos: exists ? current.filter((k) => k !== key) : [key, ...current],
        };
      });

      notify(
        wasFav ? `已取消星标 ${repo.full_name}` : `已加入「我的星标」${repo.full_name}`,
        wasFav ? 'info' : 'success'
      );
    },
    [favoriteRepoSet, mutatePayload, notify]
  );

  const repoNotes = useMemo(() => payload.repoNotes ?? {}, [payload.repoNotes]);

  const saveRepoNote = useCallback(
    (fullName: string, content: string, repo?: GitHubRepo) => {
      const key = fullName.toLowerCase();
      const trimmed = content.trim();
      if (trimmed && repo) {
        setRepoCache((prev) => (prev[key] ? prev : { ...prev, [key]: repo }));
      }
      mutatePayload((prev) => {
        const nextNotes = { ...(prev.repoNotes ?? {}) };
        if (!trimmed) {
          delete nextNotes[key];
        } else {
          nextNotes[key] = {
            content,
            updatedAt: new Date().toISOString(),
          };
        }
        return { ...prev, repoNotes: nextNotes };
      });
      notify(trimmed ? `已保存 ${fullName} 的个人备注` : `已清空 ${fullName} 的备注`, 'success');
    },
    [mutatePayload, notify]
  );

  const getCachedRepo = useCallback(
    (fullName: string) => repoCache[fullName.toLowerCase()],
    [repoCache]
  );

  const watchRules = useMemo(() => payload.watchRules ?? [], [payload.watchRules]);

  const radarUnreadCount = useMemo(() => {
    let total = 0;
    for (const rule of watchRules) {
      const scan = radarResults[rule.repoFullName];
      if (!scan) continue;
      for (const hit of scan.hits) {
        if (rule.lastSeenAt) {
          const pubMs = Date.parse(hit.publishedAt);
          const seenMs = Date.parse(rule.lastSeenAt);
          if (!Number.isNaN(pubMs) && !Number.isNaN(seenMs)) {
            if (pubMs > seenMs) total += 1;
            continue;
          }
        }
        if (hit.isUnread) total += 1;
      }
    }
    return total;
  }, [watchRules, radarResults]);

  const scanRadar = useCallback(
    async (targetRepoFullName?: string) => {
      const manualOnlyCount = targetRepoFullName
        ? 0
        : watchRules.filter((r) => r.scanMode === 'manual').length;
      const targets = targetRepoFullName
        ? watchRules.filter((r) => r.repoFullName === targetRepoFullName.toLowerCase())
        : watchRules.filter((r) => r.scanMode !== 'manual');

      if (targets.length === 0) {
        if (!targetRepoFullName && manualOnlyCount > 0) {
          notify('所有追踪仓库均设为「仅手动扫描」，请点击对应卡片右上角的刷新按钮按需扫描', 'info');
        }
        return;
      }

      if (targetRepoFullName) {
        setScanningRepoKey(targetRepoFullName.toLowerCase());
      } else {
        setIsScanningRadar(true);
      }

      try {
        // Scan with bounded concurrency (2) to stay gentle on GitHub REST & Search API limits
        const concurrency = 2;
        let idx = 0;
        const updates: Record<string, WatchRepoScanResult> = {};

        const worker = async () => {
          while (idx < targets.length) {
            const current = targets[idx];
            idx += 1;
            const res = await scanWatchRule(
              current,
              token || undefined,
              radarResults[current.repoFullName]
            );
            updates[current.repoFullName] = res;
          }
        };

        await Promise.all(
          Array.from({ length: Math.min(concurrency, targets.length) }, () => worker())
        );

        setRadarResults((prev) => ({ ...prev, ...updates }));

        if (!targetRepoFullName) {
          const hitTotal = Object.values(updates).reduce((sum, r) => sum + r.hits.length, 0);
          const skipSuffix =
            manualOnlyCount > 0 ? `（已跳过 ${manualOnlyCount} 个仅手动扫描仓库）` : '';
          notify(
            `雷达扫描完成：已检查 ${targets.length} 个追踪仓库，发现 ${hitTotal} 条匹配动态${skipSuffix}`,
            'success'
          );
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : '雷达扫描失败', 'error');
      } finally {
        if (targetRepoFullName) {
          setScanningRepoKey(null);
        } else {
          setIsScanningRadar(false);
        }
      }
    },
    [watchRules, token, radarResults, notify]
  );

  const upsertWatchRule = useCallback(
    async (
      rawRepoInput: string,
      keywords: string[],
      sources: WatchSource[],
      options?: { filters?: WatchRuleFilters; scanMode?: WatchScanMode }
    ): Promise<WatchRule> => {
      const parsed = parseGitHubRepoInput(rawRepoInput);
      if (!parsed) {
        throw new Error('请输入有效的 GitHub 仓库地址或 owner/repo 格式');
      }
      const key = parsed.toLowerCase();

      // Ensure repo metadata is cached (supports watching repos even if not yet starred)
      if (!repoCache[key]) {
        try {
          const fresh = await fetchRepoByFullName(parsed, token || undefined);
          setRepoCache((prev) => ({ ...prev, [fresh.full_name.toLowerCase()]: fresh }));
        } catch (err) {
          throw new Error(
            err instanceof Error ? err.message : `未能找到仓库 ${parsed}，请检查拼写或权限`
          );
        }
      }

      const cleanedKeywords = Array.from(
        new Set(keywords.map((k) => k.trim()).filter(Boolean))
      );
      const cleanedSources: WatchSource[] =
        sources.length > 0 ? Array.from(new Set(sources)) : ['releases'];

      const normalizedFilters: WatchRuleFilters | undefined = options?.filters
        ? {
            mergedPrOnly: Boolean(options.filters.mergedPrOnly) || undefined,
            ignoreBots: Boolean(options.filters.ignoreBots) || undefined,
            ignoreDocsChore: Boolean(options.filters.ignoreDocsChore) || undefined,
          }
        : undefined;
      const hasAnyFilter = Boolean(
        normalizedFilters &&
          (normalizedFilters.mergedPrOnly ||
            normalizedFilters.ignoreBots ||
            normalizedFilters.ignoreDocsChore)
      );
      const nextScanMode: WatchScanMode = options?.scanMode === 'manual' ? 'manual' : 'auto';

      const existing = watchRules.find((r) => r.repoFullName === key);
      const nextRule: WatchRule = existing
        ? {
            ...existing,
            keywords: cleanedKeywords,
            sources: cleanedSources,
            filters: hasAnyFilter ? normalizedFilters : undefined,
            scanMode: nextScanMode,
          }
        : {
            id: `watch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
            repoFullName: key,
            keywords: cleanedKeywords,
            sources: cleanedSources,
            createdAt: new Date().toISOString(),
            filters: hasAnyFilter ? normalizedFilters : undefined,
            scanMode: nextScanMode,
          };

      mutatePayload((prev) => {
        const list = prev.watchRules ?? [];
        const exists = list.some((r) => r.repoFullName === key);
        return {
          ...prev,
          watchRules: exists
            ? list.map((r) => (r.repoFullName === key ? nextRule : r))
            : [nextRule, ...list],
        };
      });

      notify(
        existing ? `已更新 ${parsed} 的雷达追踪规则` : `已将 ${parsed} 加入更新雷达`,
        'success'
      );

      // Immediately run a scan for this watched repo so user sees results right away
      setScanningRepoKey(key);
      scanWatchRule(nextRule, token || undefined, radarResults[key])
        .then((res) => {
          setRadarResults((prev) => ({ ...prev, [key]: res }));
        })
        .catch(() => {
          // ignore background initial scan failure
        })
        .finally(() => {
          setScanningRepoKey((curr) => (curr === key ? null : curr));
        });

      return nextRule;
    },
    [repoCache, token, watchRules, radarResults, mutatePayload, notify]
  );

  const removeWatchRule = useCallback(
    (repoFullName: string) => {
      const key = repoFullName.toLowerCase();
      mutatePayload((prev) => ({
        ...prev,
        watchRules: (prev.watchRules ?? []).filter((r) => r.repoFullName !== key),
      }));
      setRadarResults((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      notify(`已取消追踪 ${repoFullName}`, 'info');
    },
    [mutatePayload, notify]
  );

  const markWatchRuleSeen = useCallback(
    (repoFullName?: string) => {
      const nowIso = new Date().toISOString();
      const targetKey = repoFullName?.toLowerCase();
      mutatePayload((prev) => ({
        ...prev,
        watchRules: (prev.watchRules ?? []).map((r) =>
          !targetKey || r.repoFullName === targetKey ? { ...r, lastSeenAt: nowIso } : r
        ),
      }));
      setRadarResults((prev) => {
        const next: Record<string, WatchRepoScanResult> = {};
        for (const [k, res] of Object.entries(prev)) {
          if (!targetKey || k === targetKey) {
            next[k] = {
              ...res,
              hits: res.hits.map((h) => ({ ...h, isUnread: false })),
            };
          } else {
            next[k] = res;
          }
        }
        return next;
      });
    },
    [mutatePayload]
  );

  const saveLlmConfig = useCallback(
    (next: LlmConfig) => {
      const cleaned: LlmConfig = {
        baseUrl: next.baseUrl.trim(),
        apiKey: next.apiKey.trim(),
        model: next.model.trim(),
        useServerProxy: Boolean(next.useServerProxy),
      };
      setLlmConfig(cleaned);
      try {
        localStorage.setItem(STORAGE_KEYS.llmConfig, JSON.stringify(cleaned));
      } catch {
        // ignore storage errors
      }
      notify('已保存大模型配置（仅存储在本机浏览器）', 'success');
    },
    [notify]
  );

  const pushGraphSnapshotToGist = useCallback(
    async (snapshot: AiGraphSnapshot, silent = false) => {
      if (!token) return;
      try {
        const saved = await pushGraphToGist(token, snapshot, gistId);
        setGistId(saved.gistId);
        localStorage.setItem(STORAGE_KEYS.gistId, saved.gistId);
        lastRemoteUpdatedAtRef.current = saved.updatedAt;
        lastRemoteEtagRef.current = saved.etag;
        localStorage.setItem(STORAGE_KEYS.gistRemoteUpdatedAt, saved.updatedAt);
        const nowIso = new Date().toISOString();
        setLastSyncedAt(nowIso);
        localStorage.setItem(STORAGE_KEYS.lastSyncedAt, nowIso);
        if (!silent) {
          notify('AI 知识图谱已同步至你的私有 Gist', 'success');
        }
      } catch (err) {
        if (!silent) {
          notify(err instanceof Error ? err.message : '同步知识图谱到 Gist 失败', 'error');
        }
      }
    },
    [token, gistId, notify]
  );

  const syncGraphToGist = useCallback(async () => {
    if (!token) {
      notify('请先连接 GitHub 账号后再同步图谱至私有 Gist', 'info');
      return;
    }
    if (!aiGraph) {
      notify('当前还没有 AI 知识图谱数据可同步', 'info');
      return;
    }
    await pushGraphSnapshotToGist(aiGraph, false);
  }, [token, aiGraph, pushGraphSnapshotToGist, notify]);

  const analyzeAiGraph = useCallback(
    async (mode: 'incremental' | 'full' = 'incremental') => {
      if (!llmConfig.baseUrl || !llmConfig.apiKey || !llmConfig.model) {
        notify('请先在设置中填写大模型的 Base URL、API Key 和 Model', 'info');
        return;
      }
      if (collectionRepos.length < 2) {
        notify('至少需要 2 个收藏仓库才能分析关系图谱', 'info');
        return;
      }

      graphAbortRef.current?.abort();
      const controller = new AbortController();
      graphAbortRef.current = controller;
      setIsAnalyzingGraph(true);
      setGraphError(null);
      setGraphProgress({
        phase: 'preparing',
        currentStep: 0,
        totalSteps: 1,
        discoveredEdges: aiGraph?.edges.length ?? 0,
        message: '正在准备仓库元数据...',
      });

      try {
        const snapshot = await analyzeRepoGraphWithLlm({
          config: llmConfig,
          repos: collectionRepos,
          categories: payload.categories,
          repoCategories: payload.repoCategories,
          repoNotes: payload.repoNotes ?? {},
          existingSnapshot: aiGraph,
          mode,
          onProgress: (p) => setGraphProgress(p),
          signal: controller.signal,
        });

        setAiGraph(snapshot);
        setGraphError(null);
        await writeAiGraphToIdb(snapshot);

        if (token && autoSync) {
          await pushGraphSnapshotToGist(snapshot, true);
          notify(
            `AI 图谱分析完成：发现 ${snapshot.edges.length} 条语义关系，已自动同步至私有 Gist`,
            'success'
          );
        } else {
          notify(`AI 图谱分析完成：共发现 ${snapshot.edges.length} 条语义关系`, 'success');
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          notify('已取消 AI 图谱分析', 'info');
        } else {
          const msg = err instanceof Error ? err.message : 'AI 图谱分析失败';
          setGraphError(msg);
          notify(msg, 'error');
        }
      } finally {
        if (graphAbortRef.current === controller) {
          graphAbortRef.current = null;
        }
        setIsAnalyzingGraph(false);
      }
    },
    [
      llmConfig,
      collectionRepos,
      payload.categories,
      payload.repoCategories,
      payload.repoNotes,
      aiGraph,
      token,
      autoSync,
      pushGraphSnapshotToGist,
      notify,
    ]
  );

  const cancelGraphAnalysis = useCallback(() => {
    graphAbortRef.current?.abort();
  }, []);

  const dismissGraphError = useCallback(() => {
    setGraphError(null);
  }, []);

  const clearAiGraph = useCallback(() => {
    setAiGraph(null);
    setGraphProgress(null);
    setGraphError(null);
    void writeAiGraphToIdb(null);
    notify('已清除本地 AI 关系图谱缓存', 'info');
  }, [notify]);

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(payload, null, 2);
  }, [payload]);

  const importBackupJson = useCallback(
    async (jsonText: string) => {
      const parsed = JSON.parse(jsonText) as GallerySyncPayload;
      if (!parsed || !Array.isArray(parsed.categories)) {
        throw new Error('备份文件格式不正确，缺少 categories 字段。');
      }
      const nextPayload = normalizePayload({
        ...parsed,
        updatedAt: new Date().toISOString(),
      });
      dirtyRef.current = true;
      setPayload(nextPayload);
      await hydratePayloadRepos(nextPayload, token || undefined);
      notify('已导入本地备份数据', 'success');
    },
    [hydratePayloadRepos, token, notify]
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
    favoriteRepos,
    favoriteRepoSet,
    toggleFavoriteRepo,
    repoNotes,
    saveRepoNote,
    myRepos,
    starredSet,
    isLoadingData,
    refreshGitHubData,
    addCategory,
    updateCategory,
    appendCategoryMatchKeywords,
    deleteCategory,
    setRepoCategories,
    toggleRepoCategory,
    applyBatchClassification,
    addRepoByInput,
    saveTrendingRepo,
    removeRepoFromGallery,
    refreshSingleRepo,
    isRepoInGallery,
    getCachedRepo,
    watchRules,
    radarResults,
    isScanningRadar,
    scanningRepoKey,
    radarUnreadCount,
    upsertWatchRule,
    removeWatchRule,
    markWatchRuleSeen,
    scanRadar,
    gistId,
    autoSync,
    setAutoSync,
    syncStatus,
    syncError,
    lastSyncedAt,
    syncConflict,
    resolveSyncConflict,
    dismissSyncConflict,
    syncWithGist,
    exportBackupJson,
    importBackupJson,
    llmConfig,
    saveLlmConfig,
    aiGraph,
    isAnalyzingGraph,
    graphProgress,
    graphError,
    dismissGraphError,
    analyzeAiGraph,
    cancelGraphAnalysis,
    clearAiGraph,
    syncGraphToGist,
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
