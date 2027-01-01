import type {
  GitHubCommit,
  GitHubPullRequest,
  GitHubRelease,
  GitHubRepo,
  GitHubUser,
  RateLimitInfo,
  TrendingPeriod,
} from '../types/github';

const API_BASE = 'https://api.github.com';

let latestRateLimit: RateLimitInfo | null = null;
const rateLimitListeners = new Set<(info: RateLimitInfo) => void>();

export function getLatestRateLimit(): RateLimitInfo | null {
  return latestRateLimit;
}

export function subscribeRateLimit(listener: (info: RateLimitInfo) => void): () => void {
  rateLimitListeners.add(listener);
  return () => {
    rateLimitListeners.delete(listener);
  };
}

export class GitHubApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
  }
}

function buildHeaders(token?: string, extra?: Record<string, string>): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...extra,
  };
  if (token?.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

async function requestJson<T>(
  path: string,
  token?: string,
  init?: RequestInit
): Promise<{ data: T; response: Response }> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...buildHeaders(token),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });

  const remaining = response.headers.get('X-RateLimit-Remaining');
  const limit = response.headers.get('X-RateLimit-Limit');
  const reset = response.headers.get('X-RateLimit-Reset');
  if (remaining !== null && limit !== null && reset !== null) {
    latestRateLimit = {
      remaining: Number(remaining),
      limit: Number(limit),
      resetAt: Number(reset) * 1000,
    };
    rateLimitListeners.forEach((fn) => fn(latestRateLimit!));
  }

  if (!response.ok) {
    let detail = '';
    try {
      const errJson = (await response.json()) as { message?: string };
      detail = errJson.message ?? '';
    } catch {
      // ignore non-json error bodies
    }

    if (response.status === 401) {
      throw new GitHubApiError('GitHub Token 无效或已过期，请在设置中重新配置。', 401);
    }
    if (response.status === 403 && remaining === '0') {
      throw new GitHubApiError(
        'GitHub API 请求次数已达上限。配置个人 Token 可将额度提升至 5,000 次/小时。',
        403
      );
    }
    if (response.status === 404) {
      throw new GitHubApiError('未找到该仓库或当前 Token 没有访问权限。', 404);
    }
    throw new GitHubApiError(detail || `GitHub 请求失败 (${response.status})`, response.status);
  }

  if (response.status === 204) {
    return { data: undefined as T, response };
  }

  const data = (await response.json()) as T;
  return { data, response };
}

interface EtagCacheEntry {
  etag: string;
  data: unknown;
}

const ETAG_CACHE_MAX = 300;
const etagCache = new Map<string, EtagCacheEntry>();

/**
 * Conditional GET using ETag / If-None-Match.
 * GitHub 304 Not Modified responses do NOT consume REST API rate limit quota.
 */
async function requestJsonCached<T>(
  path: string,
  token?: string
): Promise<{ data: T; response: Response; notModified: boolean }> {
  const cacheKey = `${token ? 'auth' : 'anon'}:${path}`;
  const cached = etagCache.get(cacheKey);
  const extraHeaders: Record<string, string> = {};
  if (cached?.etag) {
    extraHeaders['If-None-Match'] = cached.etag;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    headers: buildHeaders(token, extraHeaders),
  });

  const remaining = response.headers.get('X-RateLimit-Remaining');
  const limit = response.headers.get('X-RateLimit-Limit');
  const reset = response.headers.get('X-RateLimit-Reset');
  if (remaining !== null && limit !== null && reset !== null) {
    latestRateLimit = {
      remaining: Number(remaining),
      limit: Number(limit),
      resetAt: Number(reset) * 1000,
    };
    rateLimitListeners.forEach((fn) => fn(latestRateLimit!));
  }

  if (response.status === 304 && cached) {
    return { data: cached.data as T, response, notModified: true };
  }

  if (!response.ok) {
    let detail = '';
    try {
      const errJson = (await response.json()) as { message?: string };
      detail = errJson.message ?? '';
    } catch {
      // ignore non-json error bodies
    }

    if (response.status === 401) {
      throw new GitHubApiError('GitHub Token 无效或已过期，请在设置中重新配置。', 401);
    }
    if (response.status === 403 && remaining === '0') {
      throw new GitHubApiError(
        'GitHub API 请求次数已达上限。配置个人 Token 可将额度提升至 5,000 次/小时。',
        403
      );
    }
    if (response.status === 404) {
      throw new GitHubApiError('未找到该仓库或当前 Token 没有访问权限。', 404);
    }
    throw new GitHubApiError(detail || `GitHub 请求失败 (${response.status})`, response.status);
  }

  const data = (await response.json()) as T;
  const etag = response.headers.get('ETag');
  if (etag) {
    if (etagCache.size >= ETAG_CACHE_MAX) {
      const oldestKey = etagCache.keys().next().value;
      if (oldestKey) etagCache.delete(oldestKey);
    }
    etagCache.set(cacheKey, { etag, data });
  }
  return { data, response, notModified: false };
}

export async function fetchCurrentUser(token: string): Promise<GitHubUser> {
  const { data } = await requestJson<GitHubUser>('/user', token);
  return data;
}

export async function fetchMyRepos(token: string): Promise<GitHubRepo[]> {
  const results: GitHubRepo[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data } = await requestJson<GitHubRepo[]>(
      `/user/repos?affiliation=owner,collaborator&sort=pushed&direction=desc&per_page=100&page=${page}`,
      token
    );
    results.push(...data);
    if (data.length < 100) break;
  }
  return results;
}

export async function fetchStarredRepos(token: string, maxPages = 20): Promise<GitHubRepo[]> {
  const results: GitHubRepo[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const { data } = await requestJson<GitHubRepo[]>(
      `/user/starred?sort=created&direction=desc&per_page=100&page=${page}`,
      token
    );
    results.push(...data);
    if (data.length < 100) break;
  }
  return results;
}

export async function fetchLatestStarredPage(token: string): Promise<GitHubRepo[]> {
  const { data } = await requestJson<GitHubRepo[]>(
    '/user/starred?sort=created&direction=desc&per_page=100&page=1',
    token
  );
  return data;
}

export async function fetchRepoByFullName(fullName: string, token?: string): Promise<GitHubRepo> {
  const { data } = await requestJson<GitHubRepo>(`/repos/${fullName}`, token);
  return data;
}

export async function starRepo(fullName: string, token: string): Promise<void> {
  await requestJson<void>(`/user/starred/${fullName}`, token, { method: 'PUT' });
}

export async function unstarRepo(fullName: string, token: string): Promise<void> {
  await requestJson<void>(`/user/starred/${fullName}`, token, { method: 'DELETE' });
}

function getDateDaysAgo(baseTimeMs: number, days: number): string {
  const target = new Date(baseTimeMs - days * 24 * 60 * 60 * 1000);
  return target.toISOString().slice(0, 10);
}

interface SearchReposResponse {
  total_count: number;
  items: GitHubRepo[];
}

export async function fetchTrendingRepos(
  period: TrendingPeriod,
  language: string,
  token?: string
): Promise<{ items: GitHubRepo[]; fallbackUsed: boolean }> {
  const daysMap: Record<TrendingPeriod, number> = {
    daily: 3,
    weekly: 7,
    monthly: 30,
  };
  const langClause = language && language !== 'All' ? ` language:"${language}"` : '';
  const days = daysMap[period];

  const primaryDate = getDateDaysAgo(Date.now(), days);
  const primaryQuery = `created:>=${primaryDate}${langClause}`;
  const { data, response } = await requestJson<SearchReposResponse>(
    `/search/repositories?q=${encodeURIComponent(primaryQuery)}&sort=stars&order=desc&per_page=30`,
    token
  );

  if (data.items.length >= 6) {
    return { items: data.items, fallbackUsed: false };
  }

  // Fallback using GitHub server Date header (guards against local clock drift or niche languages)
  const serverDateHeader = response.headers.get('Date');
  const serverMs = serverDateHeader ? Date.parse(serverDateHeader) : Date.now();
  if (!Number.isNaN(serverMs)) {
    const serverCutoff = getDateDaysAgo(serverMs, days);
    if (serverCutoff !== primaryDate) {
      const serverQuery = `created:>=${serverCutoff}${langClause}`;
      const { data: serverData } = await requestJson<SearchReposResponse>(
        `/search/repositories?q=${encodeURIComponent(serverQuery)}&sort=stars&order=desc&per_page=30`,
        token
      );
      if (serverData.items.length >= 6) {
        return { items: serverData.items, fallbackUsed: false };
      }
    }
  }

  // Broad fallback: recently active popular repositories
  const broadQuery = `stars:>300${langClause}`;
  const { data: broadData } = await requestJson<SearchReposResponse>(
    `/search/repositories?q=${encodeURIComponent(broadQuery)}&sort=updated&order=desc&per_page=30`,
    token
  );
  return { items: broadData.items, fallbackUsed: true };
}

export async function fetchOfficialTrendingRepos(
  period: TrendingPeriod,
  language: string,
  forceRefresh = false
): Promise<{ items: GitHubRepo[]; updatedAt?: string; cached?: boolean }> {
  const params = new URLSearchParams({
    since: period,
    language: language || 'All',
  });
  if (forceRefresh) {
    params.set('refresh', '1');
  }

  const res = await fetch(`/api/trending?${params.toString()}`);
  const data = (await res.json().catch(() => ({}))) as {
    items?: GitHubRepo[];
    error?: string;
    updatedAt?: string;
    cached?: boolean;
  };

  if (!res.ok || !Array.isArray(data.items)) {
    throw new Error(data.error || `拉取 GitHub 官方趋势失败 (${res.status})`);
  }

  return {
    items: data.items,
    updatedAt: data.updatedAt,
    cached: data.cached,
  };
}

export interface SearchGitHubReposOptions {
  query: string;
  language?: string;
  sort?: 'best-match' | 'stars' | 'updated';
  perPage?: number;
  page?: number;
}

const SEARCH_CACHE_TTL_MS = 2 * 60 * 1000;
const SEARCH_CACHE_MAX = 40;
const searchReposCache = new Map<
  string,
  { expiresAt: number; data: { items: GitHubRepo[]; totalCount: number } }
>();

export async function searchGitHubRepos(
  options: SearchGitHubReposOptions,
  token?: string
): Promise<{ items: GitHubRepo[]; totalCount: number }> {
  const rawQuery = options.query.trim();
  if (!rawQuery) {
    return { items: [], totalCount: 0 };
  }

  const language = options.language && options.language !== 'All' ? options.language.trim() : '';
  const sort = options.sort ?? 'stars';
  const perPage = Math.min(30, Math.max(1, options.perPage ?? 10));
  const page = Math.max(1, options.page ?? 1);

  const cacheKey = `${rawQuery.toLowerCase()}|${language.toLowerCase()}|${sort}|${perPage}|${page}|${token ? 'auth' : 'anon'}`;
  const cached = searchReposCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const q = language ? `${rawQuery} language:"${language}"` : rawQuery;
  const params = new URLSearchParams({
    q,
    per_page: String(perPage),
    page: String(page),
  });
  if (sort !== 'best-match') {
    params.set('sort', sort);
    params.set('order', 'desc');
  }

  try {
    const { data } = await requestJson<SearchReposResponse>(
      `/search/repositories?${params.toString()}`,
      token
    );
    const result = {
      items: data.items ?? [],
      totalCount: Number(data.total_count ?? data.items?.length ?? 0),
    };
    if (searchReposCache.size >= SEARCH_CACHE_MAX) {
      const oldestKey = searchReposCache.keys().next().value;
      if (oldestKey) searchReposCache.delete(oldestKey);
    }
    searchReposCache.set(cacheKey, {
      expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
      data: result,
    });
    return result;
  } catch (err) {
    if (err instanceof GitHubApiError && (err.status === 403 || err.status === 429)) {
      throw new GitHubApiError(
        'GitHub 搜索请求过于频繁（配额为已登录 30 次/分钟），请稍候几十秒再试。',
        err.status
      );
    }
    throw err;
  }
}

function decodeBase64Utf8(base64: string): string {
  const cleaned = base64.replace(/\s/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export interface ReadmeResult {
  markdown: string;
  path: string;
  rawDirUrl: string;
  blobDirUrl: string;
}

async function fetchRawReadmeFallback(
  owner: string,
  repo: string,
  defaultBranch: string
): Promise<ReadmeResult | null> {
  const branches = Array.from(new Set([defaultBranch || 'main', 'main', 'master']));
  const filenames = ['README.md', 'readme.md', 'README.MD'];

  for (const branch of branches) {
    for (const filename of filenames) {
      const rawDirUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/`;
      try {
        const res = await fetch(`${rawDirUrl}${filename}`);
        if (res.ok) {
          const markdown = await res.text();
          return {
            markdown,
            path: filename,
            rawDirUrl,
            blobDirUrl: `https://github.com/${owner}/${repo}/blob/${branch}/`,
          };
        }
      } catch {
        // continue trying next candidate
      }
    }
  }
  return null;
}

export async function fetchRepoReadme(
  owner: string,
  repo: string,
  defaultBranch: string,
  token?: string
): Promise<ReadmeResult | null> {
  try {
    const { data } = await requestJson<{ content: string; path: string; encoding: string }>(
      `/repos/${owner}/${repo}/readme`,
      token
    );
    const markdown = data.encoding === 'base64' ? decodeBase64Utf8(data.content) : data.content;
    const dir = data.path.includes('/') ? data.path.slice(0, data.path.lastIndexOf('/') + 1) : '';
    return {
      markdown,
      path: data.path,
      rawDirUrl: `https://raw.githubusercontent.com/${owner}/${repo}/${defaultBranch}/${dir}`,
      blobDirUrl: `https://github.com/${owner}/${repo}/blob/${defaultBranch}/${dir}`,
    };
  } catch (error) {
    if (error instanceof GitHubApiError && error.status === 404) {
      return null;
    }
    // Fallback to raw.githubusercontent.com for public repos when API rate limit is hit
    const rawFallback = await fetchRawReadmeFallback(owner, repo, defaultBranch);
    if (rawFallback) {
      return rawFallback;
    }
    throw error;
  }
}

export async function fetchRepoReleases(
  owner: string,
  repo: string,
  token?: string,
  perPage = 8
): Promise<GitHubRelease[]> {
  const { data } = await requestJsonCached<GitHubRelease[]>(
    `/repos/${owner}/${repo}/releases?per_page=${perPage}`,
    token
  );
  return data.filter((r) => !r.draft);
}

export async function fetchRepoCommits(
  owner: string,
  repo: string,
  token?: string,
  perPage = 15
): Promise<GitHubCommit[]> {
  const { data } = await requestJsonCached<GitHubCommit[]>(
    `/repos/${owner}/${repo}/commits?per_page=${perPage}`,
    token
  );
  return data;
}

export async function fetchRepoPullRequests(
  owner: string,
  repo: string,
  token?: string,
  perPage = 30
): Promise<GitHubPullRequest[]> {
  const { data } = await requestJsonCached<GitHubPullRequest[]>(
    `/repos/${owner}/${repo}/pulls?state=all&sort=updated&direction=desc&per_page=${perPage}`,
    token
  );
  return data;
}

interface SearchIssuesResponse {
  total_count: number;
  items: GitHubPullRequest[];
}

const PR_SEARCH_CACHE_TTL_MS = 2 * 60 * 1000;
const prSearchCache = new Map<string, { expiresAt: number; items: GitHubPullRequest[] }>();

// Serialized throttle queue for GitHub Search API (30 req/min authenticated, 10 req/min anonymous)
let searchQueueTail: Promise<void> = Promise.resolve();
let lastSearchRequestAt = 0;

async function runThrottledSearch<T>(fn: () => Promise<T>, hasToken: boolean): Promise<T> {
  const minSpacingMs = hasToken ? 1100 : 2500;
  const slot = searchQueueTail.then(async () => {
    const elapsed = Date.now() - lastSearchRequestAt;
    if (elapsed < minSpacingMs) {
      await new Promise((resolve) => window.setTimeout(resolve, minSpacingMs - elapsed));
    }
    lastSearchRequestAt = Date.now();
  });
  searchQueueTail = slot.catch(() => undefined);
  await slot;
  return fn();
}

export async function searchRepoPullRequests(
  owner: string,
  repo: string,
  keywords: string[],
  token?: string,
  perPage = 12,
  mergedOnly = false
): Promise<GitHubPullRequest[]> {
  const cleaned = keywords.map((k) => k.trim()).filter(Boolean).slice(0, 6);
  if (cleaned.length === 0) {
    return fetchRepoPullRequests(owner, repo, token, perPage);
  }

  const cacheKey = `${owner.toLowerCase()}/${repo.toLowerCase()}|${cleaned.map((k) => k.toLowerCase()).sort().join(',')}|${mergedOnly ? 'm' : 'a'}|${perPage}|${token ? 'auth' : 'anon'}`;
  const cached = prSearchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  const termExpr =
    cleaned.length === 1
      ? `"${cleaned[0].replace(/"/g, '')}"`
      : `(${cleaned.map((k) => `"${k.replace(/"/g, '')}"`).join(' OR ')})`;
  const mergedClause = mergedOnly ? ' is:merged' : '';
  const query = `repo:${owner}/${repo} is:pr${mergedClause} ${termExpr}`;

  try {
    const { data } = await runThrottledSearch(
      () =>
        requestJson<SearchIssuesResponse>(
          `/search/issues?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=${perPage}`,
          token
        ),
      Boolean(token?.trim())
    );
    prSearchCache.set(cacheKey, {
      expiresAt: Date.now() + PR_SEARCH_CACHE_TTL_MS,
      items: data.items,
    });
    return data.items;
  } catch {
    // Fallback to ETag-cached recent PR list if Search API rate limit (30/min) is temporarily hit
    return fetchRepoPullRequests(owner, repo, token, 30);
  }
}
