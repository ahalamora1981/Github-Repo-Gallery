import type { GallerySyncPayload } from '../types/github';

const API_BASE = 'https://api.github.com';
const GIST_FILENAME = 'github-repo-gallery-data.json';
const GIST_DESCRIPTION = '栖木仓 (GitHub Repo Gallery) 个人分类与收藏同步数据';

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

function gistHeaders(token: string): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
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

export async function pullGalleryFromGist(
  token: string,
  knownGistId?: string | null
): Promise<{ gistId: string; payload: GallerySyncPayload } | null> {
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
  return { gistId: gist.id, payload: parsed };
}

export async function pushGalleryToGist(
  token: string,
  payload: GallerySyncPayload,
  knownGistId?: string | null
): Promise<{ gistId: string; updatedAt: string }> {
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
  return { gistId: saved.id, updatedAt: saved.updated_at };
}
