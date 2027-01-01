export interface GitHubOwner {
  login: string;
  avatar_url: string;
  html_url: string;
}

export interface GitHubRepo {
  id: number;
  full_name: string;
  name: string;
  owner: GitHubOwner;
  html_url: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  topics?: string[];
  private: boolean;
  archived: boolean;
  fork: boolean;
  default_branch: string;
  homepage: string | null;
  pushed_at: string;
  updated_at: string;
  created_at: string;
  clone_url: string;
  license?: {
    spdx_id: string;
    name: string;
  } | null;
  /** Populated only for official GitHub Trending items */
  trending_stars_delta?: number;
  trending_period?: TrendingPeriod;
  trending_rank?: number;
}

export interface GitHubUser {
  login: string;
  name: string | null;
  avatar_url: string;
  html_url: string;
  public_repos: number;
  total_private_repos?: number;
}

export interface GitHubRelease {
  id: number;
  tag_name: string;
  name: string | null;
  body: string | null;
  html_url: string;
  published_at: string;
  prerelease: boolean;
  draft: boolean;
}

export interface GitHubCommit {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author: {
      name: string;
      date: string;
    };
  };
  author?: {
    login: string;
    avatar_url: string;
  } | null;
}

export interface GitHubPullRequest {
  id: number;
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  state: 'open' | 'closed';
  merged_at?: string | null;
  pull_request?: {
    merged_at?: string | null;
  };
  created_at: string;
  updated_at: string;
  user?: {
    login: string;
    avatar_url: string;
  } | null;
}

export type WatchSource = 'releases' | 'prs' | 'commits';

export interface WatchRuleFilters {
  /** Only include merged PRs */
  mergedPrOnly?: boolean;
  /** Ignore common bot commits and PRs */
  ignoreBots?: boolean;
  /** Ignore docs/chore/ci/style housekeeping commits and PRs */
  ignoreDocsChore?: boolean;
}

export type WatchScanMode = 'auto' | 'manual';

export interface WatchRule {
  id: string;
  /** lowercase "owner/repo" */
  repoFullName: string;
  /** Optional keywords (case-insensitive). Empty = monitor all new releases */
  keywords: string[];
  sources: WatchSource[];
  createdAt: string;
  /** ISO timestamp of the latest item marked as read by the user */
  lastSeenAt?: string;
  /** Optional noise-reduction filters */
  filters?: WatchRuleFilters;
  /** 'auto' = included in Scan All (default); 'manual' = scan only when triggered individually */
  scanMode?: WatchScanMode;
}

export interface WatchHit {
  id: string;
  repoFullName: string;
  source: WatchSource;
  title: string;
  snippet?: string;
  url: string;
  publishedAt: string;
  matchedKeywords: string[];
  badge: string;
  isUnread: boolean;
}

export interface WatchRepoScanResult {
  repoFullName: string;
  checkedAt: string;
  latestReleaseTag?: string;
  latestReleaseUrl?: string;
  latestReleaseDate?: string;
  hits: WatchHit[];
  error?: string;
}

export type CategoryColor =
  | 'sage'
  | 'mist'
  | 'oat'
  | 'lavender'
  | 'rose'
  | 'moss'
  | 'sky'
  | 'amber'
  | 'coral';

export interface Category {
  id: string;
  name: string;
  color: CategoryColor;
  createdAt: string;
  /** Optional user-defined keywords/topics for smart auto-classification */
  matchKeywords?: string[];
}

export interface RepoNote {
  content: string;
  updatedAt: string;
}

export interface GallerySyncPayload {
  version: 1;
  updatedAt: string;
  categories: Category[];
  /** key: lowercase "owner/repo", value: list of category IDs */
  repoCategories: Record<string, string[]>;
  /** lowercase "owner/repo" explicitly saved in Gallery */
  manualRepos: string[];
  /** lowercase "owner/repo" hidden/removed from Starred view */
  hiddenRepos?: string[];
  /** Watched repositories for Release / PR / Commit keyword radar */
  watchRules?: WatchRule[];
  /** lowercase "owner/repo" starred/pinned inside the app */
  favoriteRepos?: string[];
  /** key: lowercase "owner/repo", value: private Markdown note */
  repoNotes?: Record<string, RepoNote>;
}

export interface SyncConflictState {
  remoteGistId: string;
  remoteUpdatedAt: string;
  remoteEtag?: string | null;
  remotePayload: GallerySyncPayload;
  localPayload: GallerySyncPayload;
  mergedPayload: GallerySyncPayload;
  conflictSummary: string[];
}

export interface RateLimitInfo {
  remaining: number;
  limit: number;
  resetAt: number;
}

export type TrendingPeriod = 'daily' | 'weekly' | 'monthly';
export type TrendingSource = 'official' | 'new-repos';
export type ActiveView = 'collections' | 'favorites' | 'my-repos' | 'trending' | 'radar' | 'graph';
export type SortOption = 'pushed' | 'stars' | 'name';
export type RepoStatusFilter = 'all' | 'active-90d' | 'stale-1y' | 'archived' | 'has-notes';
export type ViewMode = 'grid' | 'list';
export type ThemeMode = 'light' | 'dark';

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  useServerProxy?: boolean;
}

export type GraphRelationType =
  | 'alternative'
  | 'ecosystem'
  | 'complementary'
  | 'evolution'
  | 'learning'
  | 'similar_topic'
  | 'same_owner'
  | 'note_ref';

export interface GraphEdge {
  id: string;
  /** lowercase "owner/repo" */
  source: string;
  /** lowercase "owner/repo" */
  target: string;
  type: GraphRelationType;
  /** 1 (weak) to 5 (strong) */
  strength: number;
  /** Short label displayed on hover/focus */
  label: string;
  /** Concise explanation of the relation */
  reason: string;
  origin: 'ai' | 'local';
  directed?: boolean;
}

export interface AiGraphSnapshot {
  version: 1;
  updatedAt: string;
  model?: string;
  /** lowercase "owner/repo" already analyzed by LLM */
  analyzedRepos: string[];
  edges: GraphEdge[];
}

export type GraphMode = 'blended' | 'ai' | 'local';
