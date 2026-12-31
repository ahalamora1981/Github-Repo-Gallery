import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  ExternalLink,
  Github,
  KeyRound,
  Loader2,
  LogOut,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  isGitHubOAuthEnabled,
  loadRuntimeOAuthConfig,
  startGitHubOAuthLogin,
} from '../services/githubOAuth';
import { useGallery } from '../store/useGalleryStore';
import { formatRelativeTime } from '../utils/format';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, onClose }) => {
  const {
    token,
    user,
    isConnecting,
    rateLimit,
    connectToken,
    disconnectToken,
    gistId,
    autoSync,
    setAutoSync,
    syncStatus,
    syncError,
    lastSyncedAt,
    syncWithGist,
    exportBackupJson,
    importBackupJson,
    notify,
  } = useGallery();

  const [oauthEnabled, setOauthEnabled] = useState<boolean>(() => isGitHubOAuthEnabled());
  const [authTab, setAuthTab] = useState<'sso' | 'token'>(() =>
    isGitHubOAuthEnabled() ? 'sso' : 'token'
  );
  const [tokenInput, setTokenInput] = useState('');
  const [connectError, setConnectError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || oauthEnabled) return;
    loadRuntimeOAuthConfig().then((clientId) => {
      if (clientId) {
        setOauthEnabled(true);
        setAuthTab('sso');
      }
    });
  }, [open, oauthEnabled]);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  if (!open) return null;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    setConnectError(null);
    try {
      await connectToken(tokenInput.trim());
      setTokenInput('');
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : '验证 Token 失败');
    }
  };

  const handleOAuthLogin = () => {
    setConnectError(null);
    try {
      startGitHubOAuthLogin();
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : '无法启动 GitHub SSO 登录');
    }
  };

  const handleExport = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `repo-gallery-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('已导出本地 JSON 备份文件', 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importBackupJson(text);
    } catch (err) {
      notify(err instanceof Error ? err.message : '导入备份失败', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-label="账号与同步设置"
        className="relative z-10 w-full max-w-[540px] max-h-[88vh] overflow-y-auto rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 space-y-6 animate-modal-in"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[17px] font-semibold text-[var(--ink-primary)]">账号与数据同步</h2>
            <p className="text-[12.5px] text-[var(--ink-muted)] mt-0.5">
              支持 GitHub SSO 一键登录与本地 Token 连接，凭证不进入源代码
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section 1: GitHub Connection */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--ink-primary)]">
              <Github className="w-4 h-4 text-[var(--accent)]" />
              <span>GitHub 账号连接</span>
            </div>

            {!user && (
              <div className="inline-flex items-center h-7 rounded-[8px] bg-[var(--bg-subtle)] p-0.5 border border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('sso');
                    setConnectError(null);
                  }}
                  className={`h-full inline-flex items-center px-2.5 rounded-[6px] text-[12px] leading-none font-medium transition-colors cursor-pointer ${
                    authTab === 'sso'
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  SSO 登录
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('token');
                    setConnectError(null);
                  }}
                  className={`h-full inline-flex items-center px-2.5 rounded-[6px] text-[12px] leading-none font-medium transition-colors cursor-pointer ${
                    authTab === 'token'
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-2xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  个人 Token
                </button>
              </div>
            )}
          </div>

          {token && user ? (
            <div className="p-4 rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={user.avatar_url}
                  alt={user.login}
                  className="w-10 h-10 rounded-full border border-[var(--border-hairline)] bg-[var(--accent-soft)]"
                />
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[var(--ink-primary)] truncate">
                    {user.name || user.login}
                  </div>
                  <div className="text-[12px] text-[var(--ink-muted)] font-mono-code">
                    @{user.login}
                    {rateLimit && ` · API 余量 ${rateLimit.remaining}/${rateLimit.limit}`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={disconnectToken}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[12.5px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] hover:border-transparent transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                退出登录
              </button>
            </div>
          ) : authTab === 'sso' ? (
            <div className="space-y-3">
              {oauthEnabled ? (
                <div className="p-4 rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-3">
                  <p className="text-[12.5px] text-[var(--ink-secondary)] leading-relaxed">
                    点击下方按钮将跳转至 GitHub 官方授权页，授权后自动返回并解锁私有仓库管理与私有 Gist 跨设备同步。
                  </p>
                  <button
                    type="button"
                    onClick={handleOAuthLogin}
                    disabled={isConnecting}
                    className="w-full h-10 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isConnecting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Github className="w-4 h-4" />
                    )}
                    <span>使用 GitHub 账号一键登录</span>
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[12.5px] text-[var(--ink-secondary)] space-y-2">
                  <div className="font-medium text-[var(--ink-primary)]">
                    如何开启 GitHub SSO（OAuth 一键登录）？
                  </div>
                  <p className="leading-relaxed">
                    应用已内置 OAuth 回调与 Vercel Serverless 中转接口（
                    <code className="font-mono-code px-1 py-0.5 rounded bg-[var(--bg-surface)]">
                      /api/github-oauth
                    </code>
                    ），仅需 2 分钟配置环境变量即可启用：
                  </p>
                  <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
                    <li>
                      在{' '}
                      <a
                        href="https://github.com/settings/developers"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--accent)] hover:underline inline-flex items-center gap-0.5"
                      >
                        GitHub OAuth Apps <ExternalLink className="w-3 h-3" />
                      </a>{' '}
                      新建应用，Callback URL 填当前访问地址。
                    </li>
                    <li>
                      在 Vercel 环境变量（或本地{' '}
                      <code className="font-mono-code px-1 rounded bg-[var(--bg-surface)]">
                        .env.local
                      </code>
                      ）填入{' '}
                      <code className="font-mono-code px-1 rounded bg-[var(--bg-surface)]">
                        VITE_GITHUB_CLIENT_ID
                      </code>{' '}
                      与{' '}
                      <code className="font-mono-code px-1 rounded bg-[var(--bg-surface)]">
                        GITHUB_CLIENT_SECRET
                      </code>
                      。
                    </li>
                  </ol>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setAuthTab('token')}
                      className="text-[var(--accent)] font-medium hover:underline cursor-pointer"
                    >
                      暂不配置，先使用个人 Token 快速连接 →
                    </button>
                  </div>
                </div>
              )}

              {connectError && (
                <div className="p-3 rounded-[10px] bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{connectError}</span>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleConnect} className="space-y-3">
              <div className="p-3.5 rounded-[12px] bg-[var(--accent-soft)]/60 border border-[var(--border-hairline)] text-[12.5px] text-[var(--ink-secondary)] space-y-1.5">
                <div className="flex items-center gap-1.5 font-medium text-[var(--ink-primary)]">
                  <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
                  <span>零配置直连（仅存本机浏览器，不进入代码库）</span>
                </div>
                <p className="leading-relaxed">
                  建议生成 Classic Token 并勾选{' '}
                  <code className="font-mono-code px-1 py-0.5 rounded bg-[var(--bg-surface)]">repo</code>、
                  <code className="font-mono-code px-1 py-0.5 rounded bg-[var(--bg-surface)]">gist</code>、
                  <code className="font-mono-code px-1 py-0.5 rounded bg-[var(--bg-surface)]">read:user</code>。
                </p>
                <a
                  href="https://github.com/settings/tokens/new?scopes=repo,gist,read:user&description=GitHub+Repo+Gallery"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--accent)] font-medium hover:underline pt-0.5"
                >
                  前往 GitHub 一键生成 Token <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="flex gap-2">
                <div className="flex-1 flex items-center gap-2 px-3 h-10 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus-within:border-[var(--accent)]">
                  <KeyRound className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="粘贴 ghp_... 或 github_pat_..."
                    className="no-focus-ring flex-1 bg-transparent text-[13.5px] font-mono-code text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isConnecting || !tokenInput.trim()}
                  className="h-10 px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isConnecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>连接</span>
                </button>
              </div>

              {connectError && (
                <div className="p-3 rounded-[10px] bg-[var(--danger-soft)] text-[var(--danger)] text-[12.5px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{connectError}</span>
                </div>
              )}
            </form>
          )}
        </section>

        <div className="border-t border-[var(--border-hairline)]" />

        {/* Section 2: Private Gist Cloud Sync */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--ink-primary)]">
              <Cloud className="w-4 h-4 text-[var(--accent)]" />
              <span>GitHub 私有 Gist 跨设备同步</span>
            </div>
            <label className="inline-flex items-center gap-2 text-[12.5px] text-[var(--ink-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => setAutoSync(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>修改后自动同步</span>
            </label>
          </div>

          <p className="text-[12.5px] text-[var(--ink-secondary)] leading-relaxed">
            你的自定义分类和手动收藏的仓库列表会以私有 Gist（仅你自己可见）形式保存，在另一台设备登录同一 GitHub 账号即可自动还原。
          </p>

          <div className="p-3.5 rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ink-muted)]">
              <span>
                上次同步：{lastSyncedAt ? formatRelativeTime(lastSyncedAt) : '尚未同步'}
              </span>
              {gistId && (
                <a
                  href={`https://gist.github.com/${gistId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--accent)] hover:underline inline-flex items-center gap-1 font-mono-code"
                >
                  查看私有 Gist <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {syncError && (
              <div className="text-[12px] text-[var(--danger)] flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{syncError}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-0.5">
              <button
                type="button"
                disabled={!token || syncStatus === 'syncing'}
                onClick={() => syncWithGist('push')}
                className="h-8 px-3 rounded-[9px] bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] text-[var(--accent)] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                推送到私有 Gist
              </button>
              <button
                type="button"
                disabled={!token || syncStatus === 'syncing'}
                onClick={() => syncWithGist('pull')}
                className="h-8 px-3 rounded-[9px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                从私有 Gist 拉取
              </button>
            </div>
          </div>
        </section>

        <div className="border-t border-[var(--border-hairline)]" />

        {/* Section 3: Local JSON Backup */}
        <section className="space-y-2.5">
          <div className="text-[13.5px] font-semibold text-[var(--ink-primary)]">本地备份</div>
          <p className="text-[12.5px] text-[var(--ink-secondary)]">
            随时将分类与收藏映射导出为 JSON 文件保存，或从历史备份恢复。
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleExport}
              className="h-8 px-3 rounded-[9px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-hairline)] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              导出 JSON 备份
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3 rounded-[9px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-hairline)] text-[12.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              导入 JSON 备份
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </section>
      </div>
    </div>
  );
};
