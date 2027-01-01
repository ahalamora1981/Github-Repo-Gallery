import type { CategoryColor } from '../types/github';

export function formatRelativeTime(isoDate?: string | null): string {
  if (!isoDate) return '未知时间';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '未知时间';

  const now = Date.now();
  const diffSec = Math.floor((now - date.getTime()) / 1000);

  if (diffSec < 0) {
    return date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
  }
  if (diffSec < 60) return '刚刚';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} 小时前`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 14) return `${diffDay} 天前`;
  const diffWeek = Math.floor(diffDay / 7);
  if (diffDay < 60) return `${diffWeek} 周前`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffDay < 365) return `${diffMonth} 个月前`;
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export function formatCompactNumber(num: number): string {
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}m`;
  }
  if (num >= 1_000) {
    return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(num);
}

export function parseGitHubRepoInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Handle git@github.com:owner/repo.git
  const sshMatch = trimmed.match(/^git@github\.com:([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?$/i);
  if (sshMatch) {
    return `${sshMatch[1]}/${sshMatch[2]}`;
  }

  // Handle full URL or github.com/owner/repo/...
  const urlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\/.*)?$/i
  );
  if (urlMatch) {
    const repo = urlMatch[2].replace(/\.git$/i, '');
    return `${urlMatch[1]}/${repo}`;
  }

  // Handle owner/repo directly
  const shortMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?$/);
  if (shortMatch) {
    return `${shortMatch[1]}/${shortMatch[2]}`;
  }

  return null;
}

export function openCompanionWindow(url: string): void {
  const width = Math.min(1080, Math.floor(window.screen.availWidth * 0.56));
  const height = Math.min(860, Math.floor(window.screen.availHeight * 0.88));
  const left = Math.max(20, window.screen.availWidth - width - 24);
  const top = Math.max(20, Math.floor((window.screen.availHeight - height) / 2));

  const features = `popup=yes,width=${width},height=${height},left=${left},top=${top},noopener=no,noreferrer=no`;
  const win = window.open(url, 'github-repo-gallery-companion', features);
  if (win) {
    win.focus();
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#e6c64d',
  Python: '#3d79a8',
  Rust: '#c77a52',
  Go: '#00a3c4',
  Vue: '#41b883',
  Svelte: '#e35b36',
  Java: '#b07219',
  'C++': '#d9577d',
  C: '#6c7a89',
  'C#': '#3a8c3a',
  Swift: '#e86842',
  Kotlin: '#8c6df0',
  Dart: '#00a8b5',
  Ruby: '#b53838',
  PHP: '#6371a8',
  HTML: '#d95c38',
  CSS: '#6a569e',
  Shell: '#6ea854',
  Jupyter: '#d97732',
  Zig: '#d89b3c',
  Lua: '#3a4ba0',
};

export function getLanguageColor(language?: string | null): string {
  if (!language) return '#8fa397';
  return LANGUAGE_COLORS[language] ?? '#7c9487';
}

export interface CategoryColorToken {
  label: string;
  dot: string;
  softBg: string;
  softText: string;
  softBorder: string;
}

export const CATEGORY_PALETTE: Record<CategoryColor, CategoryColorToken> = {
  sage: {
    label: '鼠尾草',
    dot: '#4F7A65',
    softBg: 'var(--cat-sage-bg)',
    softText: 'var(--cat-sage-text)',
    softBorder: 'var(--cat-sage-border)',
  },
  mist: {
    label: '雾岚青',
    dot: '#4F808C',
    softBg: 'var(--cat-mist-bg)',
    softText: 'var(--cat-mist-text)',
    softBorder: 'var(--cat-mist-border)',
  },
  oat: {
    label: '燕麦杏',
    dot: '#A67C52',
    softBg: 'var(--cat-oat-bg)',
    softText: 'var(--cat-oat-text)',
    softBorder: 'var(--cat-oat-border)',
  },
  lavender: {
    label: '浅薰衣草',
    dot: '#7A6CA6',
    softBg: 'var(--cat-lavender-bg)',
    softText: 'var(--cat-lavender-text)',
    softBorder: 'var(--cat-lavender-border)',
  },
  rose: {
    label: '干枯玫瑰',
    dot: '#B06A78',
    softBg: 'var(--cat-rose-bg)',
    softText: 'var(--cat-rose-text)',
    softBorder: 'var(--cat-rose-border)',
  },
  moss: {
    label: '青苔绿',
    dot: '#6E8A4F',
    softBg: 'var(--cat-moss-bg)',
    softText: 'var(--cat-moss-text)',
    softBorder: 'var(--cat-moss-border)',
  },
  sky: {
    label: '晴空蓝',
    dot: '#517CA6',
    softBg: 'var(--cat-sky-bg)',
    softText: 'var(--cat-sky-text)',
    softBorder: 'var(--cat-sky-border)',
  },
  amber: {
    label: '暖姜黄',
    dot: '#B3883E',
    softBg: 'var(--cat-amber-bg)',
    softText: 'var(--cat-amber-text)',
    softBorder: 'var(--cat-amber-border)',
  },
  coral: {
    label: '陶土橘',
    dot: '#B86F52',
    softBg: 'var(--cat-coral-bg)',
    softText: 'var(--cat-coral-text)',
    softBorder: 'var(--cat-coral-border)',
  },
};

export const CATEGORY_COLOR_KEYS: CategoryColor[] = [
  'sage',
  'mist',
  'oat',
  'lavender',
  'rose',
  'moss',
  'sky',
  'amber',
  'coral',
];
