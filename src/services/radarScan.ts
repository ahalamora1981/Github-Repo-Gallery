import type {
  GitHubCommit,
  GitHubPullRequest,
  GitHubRelease,
  WatchHit,
  WatchRepoScanResult,
  WatchRule,
} from '../types/github';
import {
  fetchRepoCommits,
  fetchRepoPullRequests,
  fetchRepoReleases,
  searchRepoPullRequests,
} from './githubApi';

function matchKeywords(text: string, keywords: string[]): string[] {
  if (!text || keywords.length === 0) return [];
  const lower = text.toLowerCase();
  const hits: string[] = [];
  for (const kw of keywords) {
    const trimmed = kw.trim();
    if (!trimmed) continue;
    if (lower.includes(trimmed.toLowerCase())) {
      hits.push(trimmed);
    }
  }
  return hits;
}

function cleanSnippetText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSnippet(raw: string | null | undefined, matchedKeywords: string[]): string | undefined {
  if (!raw) return undefined;
  const cleaned = cleanSnippetText(raw);
  if (!cleaned) return undefined;

  if (matchedKeywords.length === 0) {
    return cleaned.length > 140 ? `${cleaned.slice(0, 140)}…` : cleaned;
  }

  const lower = cleaned.toLowerCase();
  let bestIdx = -1;
  for (const kw of matchedKeywords) {
    const idx = lower.indexOf(kw.toLowerCase());
    if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx;
    }
  }

  if (bestIdx === -1) {
    return cleaned.length > 140 ? `${cleaned.slice(0, 140)}…` : cleaned;
  }

  const start = Math.max(0, bestIdx - 48);
  const end = Math.min(cleaned.length, bestIdx + 110);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < cleaned.length ? '…' : '';
  return `${prefix}${cleaned.slice(start, end).trim()}${suffix}`;
}

function isItemUnread(publishedAt: string, lastSeenAt: string | undefined, hasKeywords: boolean): boolean {
  const pubMs = Date.parse(publishedAt);
  if (Number.isNaN(pubMs)) return false;

  if (lastSeenAt) {
    const seenMs = Date.parse(lastSeenAt);
    if (!Number.isNaN(seenMs)) {
      return pubMs > seenMs;
    }
  }

  if (hasKeywords) {
    return true;
  }
  // For general release watches without lastSeenAt, highlight releases from the last 14 days
  return Date.now() - pubMs <= 14 * 24 * 60 * 60 * 1000;
}

const BOT_LOGIN_PATTERNS = [
  /\[bot\]$/i,
  /^dependabot/i,
  /^renovate/i,
  /^github-actions/i,
  /^codecov/i,
  /^pre-commit-ci/i,
  /^snyk-bot/i,
  /^mergify/i,
  /^allcontributors/i,
  /^release-please/i,
  /^greenkeeper/i,
  /^vercel/i,
  /^netlify/i,
  /^copilot/i,
];

function isBotAuthor(login?: string | null, name?: string | null): boolean {
  const candidates = [login?.trim() ?? '', name?.trim() ?? ''].filter(Boolean);
  return candidates.some((c) => BOT_LOGIN_PATTERNS.some((re) => re.test(c)));
}

const DOCS_CHORE_PREFIX_RE =
  /^(docs?|chore|ci|build|style|test|tests|typo|lint|format|fmt|bump|deps|refactor\(docs\))(\([^)]*\))?!?:\s/i;
const DOCS_CHORE_TAG_RE =
  /^\[(docs?|chore|ci|misc|typo|style|skip ci|ci skip|bot)\]/i;
const DOCS_CHORE_PHRASE_RE =
  /^(bump\s+\S+\s+from\s+|update\s+readme|fix\s+typo|update\s+changelog|auto[- ]?format)/i;

function isDocsOrChoreTitle(title: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return false;
  return (
    DOCS_CHORE_PREFIX_RE.test(trimmed) ||
    DOCS_CHORE_TAG_RE.test(trimmed) ||
    DOCS_CHORE_PHRASE_RE.test(trimmed)
  );
}

const RELEASE_META_REUSE_MS = 6 * 60 * 60 * 1000;

export async function scanWatchRule(
  rule: WatchRule,
  token?: string,
  existingScan?: WatchRepoScanResult
): Promise<WatchRepoScanResult> {
  const checkedAt = new Date().toISOString();
  const [owner, repo] = rule.repoFullName.split('/');
  if (!owner || !repo) {
    return {
      repoFullName: rule.repoFullName,
      checkedAt,
      hits: [],
      error: '无效的仓库名称格式',
    };
  }

  const sources = rule.sources.length > 0 ? rule.sources : ['releases'];
  const keywords = rule.keywords.map((k) => k.trim()).filter(Boolean);
  const hasKeywords = keywords.length > 0;
  const filters = rule.filters ?? {};

  const watchReleases = sources.includes('releases');
  const existingCheckedMs = existingScan?.checkedAt ? Date.parse(existingScan.checkedAt) : 0;
  const canReuseReleaseMeta =
    !watchReleases &&
    Boolean(existingScan?.latestReleaseTag) &&
    !Number.isNaN(existingCheckedMs) &&
    Date.now() - existingCheckedMs < RELEASE_META_REUSE_MS;

  const needReleases = watchReleases || !canReuseReleaseMeta;
  const needPrs = sources.includes('prs');
  const needCommits = sources.includes('commits');

  const [relRes, prRes, commitRes] = await Promise.allSettled([
    needReleases
      ? fetchRepoReleases(owner, repo, token, hasKeywords ? 15 : 8)
      : Promise.resolve([] as GitHubRelease[]),
    needPrs
      ? hasKeywords
        ? searchRepoPullRequests(owner, repo, keywords, token, 15, Boolean(filters.mergedPrOnly))
        : fetchRepoPullRequests(owner, repo, token, 20)
      : Promise.resolve([] as GitHubPullRequest[]),
    needCommits
      ? fetchRepoCommits(owner, repo, token, hasKeywords ? 30 : 18)
      : Promise.resolve([] as GitHubCommit[]),
  ]);

  const errors: string[] = [];
  const releases = relRes.status === 'fulfilled' ? relRes.value : [];
  if (relRes.status === 'rejected' && watchReleases) {
    errors.push(relRes.reason instanceof Error ? relRes.reason.message : '读取 Releases 失败');
  }
  const prs = prRes.status === 'fulfilled' ? prRes.value : [];
  if (prRes.status === 'rejected') {
    errors.push(prRes.reason instanceof Error ? prRes.reason.message : '读取 PRs 失败');
  }
  const commits = commitRes.status === 'fulfilled' ? commitRes.value : [];
  if (commitRes.status === 'rejected') {
    errors.push(commitRes.reason instanceof Error ? commitRes.reason.message : '读取 Commits 失败');
  }

  const latestRelease = releases[0];
  const hits: WatchHit[] = [];

  // 1. Releases
  if (watchReleases) {
    const candidateReleases = hasKeywords ? releases : releases.slice(0, 5);
    for (const rel of candidateReleases) {
      const combined = `${rel.tag_name} ${rel.name ?? ''} ${rel.body ?? ''}`;
      const matched = hasKeywords ? matchKeywords(combined, keywords) : [];
      if (hasKeywords && matched.length === 0) continue;

      const publishedAt = rel.published_at || checkedAt;
      hits.push({
        id: `rel:${rule.repoFullName}:${rel.id}`,
        repoFullName: rule.repoFullName,
        source: 'releases',
        title: rel.name?.trim() || rel.tag_name,
        snippet: extractSnippet(rel.body, matched),
        url: rel.html_url,
        publishedAt,
        matchedKeywords: matched,
        badge: rel.prerelease ? `Pre-release ${rel.tag_name}` : `Release ${rel.tag_name}`,
        isUnread: isItemUnread(publishedAt, rule.lastSeenAt, hasKeywords),
      });
    }
  }

  // 2. Pull Requests (with optional noise filters)
  if (needPrs) {
    const filteredPrs = prs.filter((pr) => {
      const mergedAt = pr.merged_at ?? pr.pull_request?.merged_at;
      if (filters.mergedPrOnly && !mergedAt) return false;
      if (filters.ignoreBots && isBotAuthor(pr.user?.login)) return false;
      if (filters.ignoreDocsChore && isDocsOrChoreTitle(pr.title)) return false;
      return true;
    });

    const candidatePrs = hasKeywords ? filteredPrs : filteredPrs.slice(0, 6);
    for (const pr of candidatePrs) {
      const combined = `${pr.title} ${pr.body ?? ''}`;
      const matched = hasKeywords ? matchKeywords(combined, keywords) : [];
      if (hasKeywords && matched.length === 0) continue;

      const mergedAt = pr.merged_at ?? pr.pull_request?.merged_at;
      const statusLabel = mergedAt ? 'Merged' : pr.state === 'open' ? 'Open' : 'Closed';
      const publishedAt = mergedAt || pr.updated_at || pr.created_at;

      hits.push({
        id: `pr:${rule.repoFullName}:${pr.number}`,
        repoFullName: rule.repoFullName,
        source: 'prs',
        title: pr.title,
        snippet: extractSnippet(pr.body, matched),
        url: pr.html_url,
        publishedAt,
        matchedKeywords: matched,
        badge: `PR #${pr.number} · ${statusLabel}`,
        isUnread: isItemUnread(publishedAt, rule.lastSeenAt, hasKeywords),
      });
    }
  }

  // 3. Commits (with optional noise filters)
  if (needCommits) {
    const filteredCommits = commits.filter((c) => {
      const firstLine = (c.commit?.message ?? '').split('\n')[0]?.trim() ?? '';
      if (filters.ignoreBots && isBotAuthor(c.author?.login, c.commit?.author?.name)) return false;
      if (filters.ignoreDocsChore && isDocsOrChoreTitle(firstLine)) return false;
      return true;
    });

    const candidateCommits = hasKeywords ? filteredCommits : filteredCommits.slice(0, 6);
    for (const c of candidateCommits) {
      const msg = c.commit?.message ?? '';
      const matched = hasKeywords ? matchKeywords(msg, keywords) : [];
      if (hasKeywords && matched.length === 0) continue;

      const firstLine = msg.split('\n')[0]?.trim() || c.sha.slice(0, 7);
      const rest = msg.includes('\n') ? msg.slice(msg.indexOf('\n') + 1) : '';
      const publishedAt = c.commit?.author?.date || checkedAt;

      hits.push({
        id: `commit:${rule.repoFullName}:${c.sha.slice(0, 12)}`,
        repoFullName: rule.repoFullName,
        source: 'commits',
        title: firstLine,
        snippet: extractSnippet(rest, matched),
        url: c.html_url,
        publishedAt,
        matchedKeywords: matched,
        badge: `Commit ${c.sha.slice(0, 7)}`,
        isUnread: isItemUnread(publishedAt, rule.lastSeenAt, hasKeywords),
      });
    }
  }

  hits.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

  return {
    repoFullName: rule.repoFullName,
    checkedAt,
    latestReleaseTag: latestRelease?.tag_name ?? (canReuseReleaseMeta ? existingScan?.latestReleaseTag : undefined),
    latestReleaseUrl: latestRelease?.html_url ?? (canReuseReleaseMeta ? existingScan?.latestReleaseUrl : undefined),
    latestReleaseDate:
      latestRelease?.published_at ?? (canReuseReleaseMeta ? existingScan?.latestReleaseDate : undefined),
    hits: hits.slice(0, 20),
    error: hits.length === 0 && errors.length > 0 ? errors[0] : undefined,
  };
}
