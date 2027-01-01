import type {
  AiGraphSnapshot,
  Category,
  GallerySyncPayload,
  GraphEdge,
  RepoNote,
  WatchRule,
} from '../types/github';

const API_BASE = 'https://api.github.com';
const GIST_FILENAME = 'github-repo-gallery-data.json';
const GIST_GRAPH_FILENAME = 'github-repo-gallery-graph.json';
const GIST_DESCRIPTION = 'GitHub Repo Gallery 个人分类与收藏同步数据';

interface GistFile {
  filename: string;
  content?: string;
  raw_url?: string;
  truncated?: boolean;
}

interface GistResponse {
  id: string;
  description: string | null;
  public: boolean;
  updated_at: string;
  files: Record<string, GistFile>;
}

export interface PulledGistResult {
  gistId: string;
  remoteUpdatedAt: string;
  etag: string | null;
  payload: GallerySyncPayload;
  graph?: AiGraphSnapshot | null;
}

export interface PushGistResult {
  gistId: string;
  updatedAt: string;
  etag: string | null;
}

function gistHeaders(token: string, extra?: Record<string, string>): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...extra,
  };
}

export function normalizePayload(raw: GallerySyncPayload): GallerySyncPayload {
  return {
    version: 1,
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    repoCategories: raw.repoCategories && typeof raw.repoCategories === 'object' ? raw.repoCategories : {},
    manualRepos: Array.isArray(raw.manualRepos) ? raw.manualRepos : [],
    hiddenRepos: Array.isArray(raw.hiddenRepos) ? raw.hiddenRepos : [],
    watchRules: Array.isArray(raw.watchRules) ? raw.watchRules : [],
    favoriteRepos: Array.isArray(raw.favoriteRepos) ? raw.favoriteRepos : [],
    repoNotes: raw.repoNotes && typeof raw.repoNotes === 'object' ? raw.repoNotes : {},
  };
}

export async function findGalleryGistId(token: string): Promise<string | null> {
  const res = await fetch(`${API_BASE}/gists?per_page=100`, {
    headers: gistHeaders(token),
  });
  if (!res.ok) {
    if (res.status === 403 || res.status === 401) {
      throw new Error('当前 Token 缺少 Gist 权限（请勾选 gist 权限后重试）。');
    }
    throw new Error(`查询 Gist 列表失败 (${res.status})`);
  }
  const list = (await res.json()) as GistResponse[];
  const found = list.find((g) => Boolean(g.files?.[GIST_FILENAME]));
  return found?.id ?? null;
}

async function parseGistPayload(gist: GistResponse): Promise<GallerySyncPayload | null> {
  const file = gist.files?.[GIST_FILENAME];
  if (!file) return null;

  let rawContent = file.content ?? '';
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url);
    rawContent = await rawRes.text();
  }

  const parsed = JSON.parse(rawContent) as GallerySyncPayload;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.categories)) {
    throw new Error('Gist 中的同步文件格式无效。');
  }
  return normalizePayload(parsed);
}

async function parseGistGraph(gist: GistResponse): Promise<AiGraphSnapshot | null> {
  const file = gist.files?.[GIST_GRAPH_FILENAME];
  if (!file) return null;

  try {
    let rawContent = file.content ?? '';
    if (file.truncated && file.raw_url) {
      const rawRes = await fetch(file.raw_url);
      rawContent = await rawRes.text();
    }
    if (!rawContent.trim()) return null;
    const parsed = JSON.parse(rawContent) as AiGraphSnapshot;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.edges)) {
      return null;
    }
    const validEdges: GraphEdge[] = parsed.edges
      .filter(
        (e): e is GraphEdge =>
          Boolean(e && typeof e.source === 'string' && typeof e.target === 'string' && e.source !== e.target)
      )
      .map((e) => ({
        ...e,
        source: e.source.toLowerCase(),
        target: e.target.toLowerCase(),
        strength: Math.max(1, Math.min(5, Number(e.strength) || 3)),
        origin: 'ai',
      }));
    return {
      version: 1,
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      model: typeof parsed.model === 'string' ? parsed.model : undefined,
      analyzedRepos: Array.isArray(parsed.analyzedRepos)
        ? Array.from(new Set(parsed.analyzedRepos.map((r) => String(r).toLowerCase())))
        : [],
      edges: validEdges,
    };
  } catch {
    return null;
  }
}

export async function pullGalleryFromGist(
  token: string,
  knownGistId?: string | null
): Promise<PulledGistResult | null> {
  let gistId = knownGistId ?? null;
  if (!gistId) {
    gistId = await findGalleryGistId(token);
  }
  if (!gistId) return null;

  const res = await fetch(`${API_BASE}/gists/${gistId}`, {
    headers: gistHeaders(token),
  });
  if (res.status === 404) {
    const rediscovered = await findGalleryGistId(token);
    if (!rediscovered) return null;
    return pullGalleryFromGist(token, rediscovered);
  }
  if (!res.ok) {
    throw new Error(`读取私有 Gist 失败 (${res.status})`);
  }

  const gist = (await res.json()) as GistResponse;
  const payload = await parseGistPayload(gist);
  if (!payload) return null;
  const graph = await parseGistGraph(gist);

  return {
    gistId: gist.id,
    remoteUpdatedAt: gist.updated_at,
    etag: res.headers.get('ETag'),
    payload,
    graph,
  };
}

/**
 * Lightweight pre-push check using ETag (304 Not Modified consumes 0 REST quota).
 * Detects whether another device modified the remote Gist since our last sync.
 */
export async function checkRemoteGistDiverged(
  token: string,
  gistId: string,
  lastKnownRemoteUpdatedAt?: string | null,
  lastKnownEtag?: string | null
): Promise<{ diverged: false } | { diverged: true; remote: PulledGistResult }> {
  const extraHeaders: Record<string, string> = {};
  if (lastKnownEtag) {
    extraHeaders['If-None-Match'] = lastKnownEtag;
  }

  const res = await fetch(`${API_BASE}/gists/${gistId}`, {
    headers: gistHeaders(token, extraHeaders),
  });

  if (res.status === 304 || res.status === 404) {
    return { diverged: false };
  }
  if (!res.ok) {
    // Do not block push on transient pre-check issues; let push handle errors
    return { diverged: false };
  }

  const gist = (await res.json()) as GistResponse;
  if (lastKnownRemoteUpdatedAt && gist.updated_at === lastKnownRemoteUpdatedAt) {
    return { diverged: false };
  }

  const payload = await parseGistPayload(gist);
  if (!payload) {
    return { diverged: false };
  }
  const graph = await parseGistGraph(gist);

  return {
    diverged: true,
    remote: {
      gistId: gist.id,
      remoteUpdatedAt: gist.updated_at,
      etag: res.headers.get('ETag'),
      payload,
      graph,
    },
  };
}

/**
 * Writes ONLY the graph file inside the same private Gist so daily config sync stays fast and conflict-free.
 */
export async function pushGraphToGist(
  token: string,
  snapshot: AiGraphSnapshot,
  knownGistId?: string | null
): Promise<PushGistResult> {
  let gistId = knownGistId ?? null;
  if (!gistId) {
    gistId = await findGalleryGistId(token);
  }

  // Compact JSON keeps hundreds of repos well under 200KB (GitHub inline Gist limit is 1MB)
  const content = JSON.stringify(snapshot);
  const body = JSON.stringify({
    description: GIST_DESCRIPTION,
    public: false,
    files: {
      [GIST_GRAPH_FILENAME]: { content },
    },
  });

  const url = gistId ? `${API_BASE}/gists/${gistId}` : `${API_BASE}/gists`;
  const method = gistId ? 'PATCH' : 'POST';

  const res = await fetch(url, {
    method,
    headers: gistHeaders(token),
    body,
  });

  if (!res.ok) {
    if (res.status === 403 || res.status === 404) {
      throw new Error('写入知识图谱到私有 Gist 失败，请确认 GitHub Token 已开启 gist 写入权限。');
    }
    throw new Error(`同步知识图谱到私有 Gist 失败 (${res.status})`);
  }

  const saved = (await res.json()) as GistResponse;
  return {
    gistId: saved.id,
    updatedAt: saved.updated_at,
    etag: res.headers.get('ETag'),
  };
}

export async function pushGalleryToGist(
  token: string,
  payload: GallerySyncPayload,
  knownGistId?: string | null
): Promise<PushGistResult> {
  let gistId = knownGistId ?? null;
  if (!gistId) {
    gistId = await findGalleryGistId(token);
  }

  const content = JSON.stringify(payload, null, 2);
  const body = JSON.stringify({
    description: GIST_DESCRIPTION,
    public: false,
    files: {
      [GIST_FILENAME]: { content },
    },
  });

  const url = gistId ? `${API_BASE}/gists/${gistId}` : `${API_BASE}/gists`;
  const method = gistId ? 'PATCH' : 'POST';

  const res = await fetch(url, {
    method,
    headers: gistHeaders(token),
    body,
  });

  if (!res.ok) {
    if (res.status === 403 || res.status === 404) {
      throw new Error('写入私有 Gist 失败，请确认你的 GitHub Token 已开启 gist 写入权限。');
    }
    throw new Error(`同步到私有 Gist 失败 (${res.status})`);
  }

  const saved = (await res.json()) as GistResponse;
  return {
    gistId: saved.id,
    updatedAt: saved.updated_at,
    etag: res.headers.get('ETag'),
  };
}

function uniqueStrings(a: string[] = [], b: string[] = []): string[] {
  return Array.from(new Set([...a, ...b]));
}

function sameStringSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((x) => setB.has(x));
}

/**
 * Field-level smart merger for concurrent multi-device Gist edits.
 * Non-conflicting additions across devices merge cleanly without user interruption;
 * substantive same-item divergences are summarized so the user can choose how to resolve.
 */
export function mergeGalleryPayloads(
  localRaw: GallerySyncPayload,
  remoteRaw: GallerySyncPayload
): {
  merged: GallerySyncPayload;
  conflictSummary: string[];
  hasSubstantiveConflicts: boolean;
} {
  const local = normalizePayload(localRaw);
  const remote = normalizePayload(remoteRaw);
  const conflictSummary: string[] = [];

  // 1. Categories: merge by id; union matchKeywords; flag name conflict if same id renamed differently
  const catMap = new Map<string, Category>();
  for (const cat of remote.categories) {
    catMap.set(cat.id, cat);
  }
  const mergedCategories: Category[] = [];
  const seenCatIds = new Set<string>();
  for (const localCat of local.categories) {
    seenCatIds.add(localCat.id);
    const remoteCat = catMap.get(localCat.id);
    if (!remoteCat) {
      mergedCategories.push(localCat);
      continue;
    }
    const mergedKeywords = uniqueStrings(localCat.matchKeywords, remoteCat.matchKeywords);
    if (localCat.name !== remoteCat.name) {
      conflictSummary.push(`分类「${localCat.name}」与云端「${remoteCat.name}」名称不一致`);
    }
    mergedCategories.push({
      ...localCat,
      matchKeywords: mergedKeywords.length > 0 ? mergedKeywords : undefined,
    });
  }
  for (const remoteCat of remote.categories) {
    if (!seenCatIds.has(remoteCat.id)) {
      mergedCategories.push(remoteCat);
    }
  }

  // 2. Repo categories: union per repo, track differing assignments on same repo
  const mergedRepoCategories: Record<string, string[]> = {};
  const allRepoCatKeys = new Set([
    ...Object.keys(local.repoCategories),
    ...Object.keys(remote.repoCategories),
  ]);
  let repoCatDiffCount = 0;
  for (const key of allRepoCatKeys) {
    const lCats = local.repoCategories[key] ?? [];
    const rCats = remote.repoCategories[key] ?? [];
    if (lCats.length > 0 && rCats.length > 0 && !sameStringSet(lCats, rCats)) {
      repoCatDiffCount += 1;
    }
    const combined = uniqueStrings(lCats, rCats);
    if (combined.length > 0) {
      mergedRepoCategories[key] = combined;
    }
  }
  if (repoCatDiffCount > 0) {
    conflictSummary.push(`${repoCatDiffCount} 个仓库在两端分配了不同的分类标签（智能合并将保留双方标签）`);
  }

  // 3. Manual repos, hidden repos, favorites: safe union preserving local order
  const mergedManualRepos = uniqueStrings(local.manualRepos, remote.manualRepos);
  const mergedHiddenRepos = uniqueStrings(local.hiddenRepos, remote.hiddenRepos);
  const mergedFavoriteRepos = uniqueStrings(local.favoriteRepos, remote.favoriteRepos);

  // 4. Watch rules: merge by repoFullName
  const ruleMap = new Map<string, WatchRule>();
  for (const r of remote.watchRules ?? []) {
    ruleMap.set(r.repoFullName, r);
  }
  const mergedWatchRules: WatchRule[] = [];
  const seenRuleKeys = new Set<string>();
  for (const lr of local.watchRules ?? []) {
    seenRuleKeys.add(lr.repoFullName);
    const rr = ruleMap.get(lr.repoFullName);
    if (!rr) {
      mergedWatchRules.push(lr);
      continue;
    }
    const lSeen = Date.parse(lr.lastSeenAt || '0');
    const rSeen = Date.parse(rr.lastSeenAt || '0');
    mergedWatchRules.push({
      ...lr,
      keywords: uniqueStrings(lr.keywords, rr.keywords),
      sources: uniqueStrings(lr.sources, rr.sources) as WatchRule['sources'],
      lastSeenAt: rSeen > lSeen ? rr.lastSeenAt : lr.lastSeenAt,
    });
  }
  for (const rr of remote.watchRules ?? []) {
    if (!seenRuleKeys.has(rr.repoFullName)) {
      mergedWatchRules.push(rr);
    }
  }

  // 5. Private repo notes: merge by repo key; flag real text conflicts on same repo
  const localNotes = local.repoNotes ?? {};
  const remoteNotes = remote.repoNotes ?? {};
  const mergedNotes: Record<string, RepoNote> = {};
  const allNoteKeys = new Set([...Object.keys(localNotes), ...Object.keys(remoteNotes)]);
  const noteConflicts: string[] = [];

  for (const key of allNoteKeys) {
    const ln = localNotes[key];
    const rn = remoteNotes[key];
    if (ln && !rn) {
      if (ln.content.trim()) mergedNotes[key] = ln;
    } else if (!ln && rn) {
      if (rn.content.trim()) mergedNotes[key] = rn;
    } else if (ln && rn) {
      if (ln.content.trim() === rn.content.trim()) {
        mergedNotes[key] =
          Date.parse(ln.updatedAt) >= Date.parse(rn.updatedAt) ? ln : rn;
      } else {
        noteConflicts.push(key);
        mergedNotes[key] =
          Date.parse(ln.updatedAt) >= Date.parse(rn.updatedAt) ? ln : rn;
      }
    }
  }
  if (noteConflicts.length > 0) {
    const sample = noteConflicts.slice(0, 2).join('、');
    const extra = noteConflicts.length > 2 ? ` 等 ${noteConflicts.length} 个仓库` : '';
    conflictSummary.push(`个人备注冲突：${sample}${extra} 在两端均有不同修改（合并将保留较新版本）`);
  }

  const merged: GallerySyncPayload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    categories: mergedCategories,
    repoCategories: mergedRepoCategories,
    manualRepos: mergedManualRepos,
    hiddenRepos: mergedHiddenRepos,
    watchRules: mergedWatchRules,
    favoriteRepos: mergedFavoriteRepos,
    repoNotes: mergedNotes,
  };

  return {
    merged,
    conflictSummary,
    hasSubstantiveConflicts: conflictSummary.length > 0,
  };
}
