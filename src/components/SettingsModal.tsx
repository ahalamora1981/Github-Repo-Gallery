import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Github,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  type GitHubDeviceCodeResponse,
  isGitHubDeviceFlowEnabled,
  isGitHubOAuthEnabled,
  loadRuntimeOAuthConfig,
  pollGitHubDeviceToken,
  requestGitHubDeviceCode,
  startGitHubOAuthLogin,
} from '../services/githubOAuth';
import { testLlmConnection } from '../services/llmGraphService';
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
    llmConfig,
    saveLlmConfig,
    notify,
  } = useGallery();

  const [llmBaseUrl, setLlmBaseUrl] = useState(llmConfig.baseUrl);
  const [llmApiKey, setLlmApiKey] = useState(llmConfig.apiKey);
  const [llmModel, setLlmModel] = useState(llmConfig.model);
  const [llmUseProxy, setLlmUseProxy] = useState(Boolean(llmConfig.useServerProxy));
  const [showLlmKey, setShowLlmKey] = useState(false);
  const [isTestingLlm, setIsTestingLlm] = useState(false);
  const [justSavedLlm, setJustSavedLlm] = useState(false);
  const [llmTestResult, setLlmTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setLlmBaseUrl(llmConfig.baseUrl);
      setLlmApiKey(llmConfig.apiKey);
      setLlmModel(llmConfig.model);
      setLlmUseProxy(Boolean(llmConfig.useServerProxy));
      setLlmTestResult(null);
      setJustSavedLlm(false);
    }
    wasOpenRef.current = open;
  }, [open, llmConfig]);

  const hasSavedLlmConfig = Boolean(
    llmConfig.baseUrl.trim() && llmConfig.apiKey.trim() && llmConfig.model.trim()
  );
  const isLlmDirty =
    llmBaseUrl.trim() !== llmConfig.baseUrl.trim() ||
    llmApiKey.trim() !== llmConfig.apiKey.trim() ||
    llmModel.trim() !== llmConfig.model.trim() ||
    Boolean(llmUseProxy) !== Boolean(llmConfig.useServerProxy);

  const [oauthEnabled, setOauthEnabled] = useState<boolean>(() => isGitHubOAuthEnabled());
  const [deviceFlowEnabled, setDeviceFlowEnabled] = useState<boolean>(() =>
    isGitHubDeviceFlowEnabled()
  );
  const [authTab, setAuthTab] = useState<'sso' | 'token'>(() =>
    isGitHubOAuthEnabled() || isGitHubDeviceFlowEnabled() ? 'sso' : 'token'
  );
  const [tokenInput, setTokenInput] = useState('');
  const [connectError, setConnectError] = useState<string | null>(null);
  const [isRequestingDeviceCode, setIsRequestingDeviceCode] = useState(false);
  const [deviceFlow, setDeviceFlow] = useState<
    (GitHubDeviceCodeResponse & { expiresAt: number }) | null
  >(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [codeCopied, setCodeCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    loadRuntimeOAuthConfig().then((cfg) => {
      setOauthEnabled(cfg.oauthEnabled);
      setDeviceFlowEnabled(cfg.deviceFlowEnabled);
      if (cfg.oauthEnabled || cfg.deviceFlowEnabled) {
        setAuthTab('sso');
      }
    });
  }, [open]);

  // Clear active device flow when modal closes or user signs in
  useEffect(() => {
    if (!open || user) {
      setDeviceFlow(null);
      setCodeCopied(false);
    }
  }, [open, user]);

  // Countdown timer for active Device Flow code
  useEffect(() => {
    if (!deviceFlow) {
      setRemainingSeconds(0);
      return;
    }
    const updateRemaining = () => {
      const left = Math.max(0, Math.ceil((deviceFlow.expiresAt - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left <= 0) {
        setDeviceFlow(null);
        setConnectError('授权码已过期，请重新获取。');
      }
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [deviceFlow]);

  // Automatic polling for GitHub Device Flow authorization
  useEffect(() => {
    if (!open || !deviceFlow) return;

    let cancelled = false;
    let timerId: number | undefined;
    let currentIntervalSec = Math.max(5, deviceFlow.interval || 5);
    let consecutiveErrors = 0;

    const scheduleNext = (delaySec: number) => {
      if (cancelled) return;
      timerId = window.setTimeout(runPoll, delaySec * 1000);
    };

    const runPoll = async () => {
      if (cancelled) return;
      if (Date.now() >= deviceFlow.expiresAt) {
        setDeviceFlow(null);
        setConnectError('授权码已过期，请重新获取。');
        return;
      }

      try {
        const res = await pollGitHubDeviceToken(deviceFlow.device_code);
        if (cancelled) return;
        consecutiveErrors = 0;

        if (res.status === 'authorized' && res.access_token) {
          setDeviceFlow(null);
          try {
            await connectToken(res.access_token);
          } catch (err) {
            setConnectError(err instanceof Error ? err.message : 'GitHub 账号连接失败');
          }
          return;
        }

        if (res.status === 'pending') {
          scheduleNext(currentIntervalSec);
          return;
        }

        if (res.status === 'slow_down') {
          currentIntervalSec = res.interval ? Math.max(res.interval, currentIntervalSec + 5) : currentIntervalSec + 5;
          scheduleNext(currentIntervalSec);
          return;
        }

        // expired, denied, or error
        setDeviceFlow(null);
        setConnectError(res.error || 'GitHub 设备授权未完成，请重试。');
      } catch (err) {
        if (cancelled) return;
        consecutiveErrors += 1;
        if (consecutiveErrors >= 3) {
          setDeviceFlow(null);
          setConnectError(err instanceof Error ? err.message : '网络异常，轮询已中止，请重试。');
          return;
        }
        scheduleNext(currentIntervalSec);
      }
    };

    scheduleNext(currentIntervalSec);

    return () => {
      cancelled = true;
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, [open, deviceFlow, connectToken]);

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

  const handleStartDeviceFlow = async () => {
    setConnectError(null);
    setCodeCopied(false);
    setIsRequestingDeviceCode(true);
    try {
      const data = await requestGitHubDeviceCode();
      setDeviceFlow({
        ...data,
        expiresAt: Date.now() + data.expires_in * 1000,
      });
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : '获取 GitHub 设备授权码失败');
    } finally {
      setIsRequestingDeviceCode(false);
    }
  };

  const handleCopyUserCode = async () => {
    if (!deviceFlow?.user_code) return;
    try {
      await navigator.clipboard.writeText(deviceFlow.user_code);
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 2000);
    } catch {
      notify('无法自动复制，请手动选中复制授权码', 'info');
    }
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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

  const handleSaveLlm = (e: React.FormEvent) => {
    e.preventDefault();
    saveLlmConfig({
      baseUrl: llmBaseUrl,
      apiKey: llmApiKey,
      model: llmModel,
      useServerProxy: llmUseProxy,
    });
    setLlmTestResult(null);
    setJustSavedLlm(true);
    window.setTimeout(() => setJustSavedLlm(false), 2600);
  };

  const handleTestLlm = async () => {
    setIsTestingLlm(true);
    setLlmTestResult(null);
    const startedAt = performance.now();
    try {
      const reply = await testLlmConnection({
        baseUrl: llmBaseUrl,
        apiKey: llmApiKey,
        model: llmModel,
        useServerProxy: llmUseProxy,
      });
      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt));
      saveLlmConfig({
        baseUrl: llmBaseUrl,
        apiKey: llmApiKey,
        model: llmModel,
        useServerProxy: llmUseProxy,
      });
      setLlmTestResult({
        ok: true,
        text: `连接成功（${elapsedMs}ms · 模型回复：${reply.slice(0, 40)}），配置已自动保存`,
      });
    } catch (err) {
      setLlmTestResult({
        ok: false,
        text: err instanceof Error ? err.message : '模型连接测试失败',
      });
    } finally {
      setIsTestingLlm(false);
    }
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
              ) : deviceFlowEnabled ? (
                <div className="p-4 rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-3">
                  {!deviceFlow ? (
                    <>
                      <p className="text-[12.5px] text-[var(--ink-secondary)] leading-relaxed">
                        使用 GitHub 官方设备授权流（Device Flow）登录：无需服务端 Secret，获取 8 位授权码并在 GitHub 页面确认后，页面会自动完成连接并解锁私有仓库与私有 Gist 同步。
                      </p>
                      <button
                        type="button"
                        onClick={handleStartDeviceFlow}
                        disabled={isConnecting || isRequestingDeviceCode}
                        className="w-full h-10 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isConnecting || isRequestingDeviceCode ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Github className="w-4 h-4" />
                        )}
                        <span>
                          {isRequestingDeviceCode ? '正在获取授权码...' : '使用 GitHub 账号登录'}
                        </span>
                      </button>
                    </>
                  ) : (
                    <div className="space-y-3">
                      <div className="text-[12.5px] text-[var(--ink-secondary)] leading-relaxed">
                        请复制下方 8 位授权码，打开 GitHub 授权页面粘贴并确认，本页将自动检测并完成登录：
                      </div>

                      <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--border-strong)]">
                        <span className="text-[22px] font-bold font-mono-code tracking-[0.18em] text-[var(--ink-primary)] select-all">
                          {deviceFlow.user_code}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyUserCode}
                          className="h-8 px-3 rounded-[8px] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--ink-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                        >
                          {codeCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[var(--accent)]" />
                              <span>已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>复制授权码</span>
                            </>
                          )}
                        </button>
                      </div>

                      <a
                        href={deviceFlow.verification_uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          if (!codeCopied) {
                            void handleCopyUserCode();
                          }
                        }}
                        className="w-full h-10 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-[13.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <span>复制并前往 GitHub 完成授权</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[12px] text-[var(--ink-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                          <span>
                            等待确认授权中…（剩余 {formatCountdown(remainingSeconds)}）
                          </span>
                        </span>
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={handleStartDeviceFlow}
                            disabled={isRequestingDeviceCode}
                            className="inline-flex items-center gap-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>重新获取</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeviceFlow(null);
                              setConnectError(null);
                            }}
                            className="text-[var(--ink-secondary)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            取消
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[12.5px] text-[var(--ink-secondary)] space-y-2">
                  <div className="font-medium text-[var(--ink-primary)]">
                    如何开启 GitHub OAuth 登录？
                  </div>
                  <p className="leading-relaxed">
                    推荐使用免 Secret 的 <strong className="text-[var(--ink-primary)]">Device Flow</strong> 模式（仅需公开的{' '}
                    <code className="font-mono-code px-1 py-0.5 rounded bg-[var(--bg-surface)]">
                      GITHUB_CLIENT_ID
                    </code>
                    ）：
                  </p>
                  <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
                    <li>
                      前往{' '}
                      <a
                        href="https://github.com/settings/developers"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--accent)] hover:underline inline-flex items-center gap-0.5"
                      >
                        GitHub OAuth Apps <ExternalLink className="w-3 h-3" />
                      </a>{' '}
                      打开你的应用，勾选 <strong className="text-[var(--ink-primary)]">Enable Device Flow</strong> 并保存。
                    </li>
                    <li>
                      在服务端环境变量（如 Cloud Run 或本地{' '}
                      <code className="font-mono-code px-1 rounded bg-[var(--bg-surface)]">
                        .env.local
                      </code>
                      ）配置{' '}
                      <code className="font-mono-code px-1 rounded bg-[var(--bg-surface)]">
                        GITHUB_CLIENT_ID
                      </code>{' '}
                      即可（无需{' '}
                      <code className="font-mono-code px-1 rounded bg-[var(--bg-surface)]">
                        GITHUB_CLIENT_SECRET
                      </code>
                      ）。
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

        {/* Section 2: Private Gist Cloud Sync (Compact) */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--ink-primary)]">
              <Cloud className="w-4 h-4 text-[var(--accent)]" />
              <span>私有 Gist 同步</span>
              <span className="text-[11.5px] font-normal text-[var(--ink-muted)] hidden sm:inline">
                分类、收藏与图谱（不含 API Key）
              </span>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[12px] text-[var(--ink-secondary)] cursor-pointer select-none shrink-0">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => setAutoSync(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>自动同步</span>
            </label>
          </div>

          <div className="px-3 py-2 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-[12px] text-[var(--ink-muted)] min-w-0">
              <span className="truncate">
                {lastSyncedAt ? `上次同步：${formatRelativeTime(lastSyncedAt)}` : '尚未同步'}
              </span>
              {gistId && (
                <a
                  href={`https://gist.github.com/${gistId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 shrink-0"
                >
                  <span>查看</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!token || syncStatus === 'syncing'}
                onClick={() => syncWithGist('push')}
                className="h-7 px-2.5 rounded-[7px] bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] text-[var(--accent)] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span>推送</span>
              </button>
              <button
                type="button"
                disabled={!token || syncStatus === 'syncing'}
                onClick={() => syncWithGist('pull')}
                className="h-7 px-2.5 rounded-[7px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border border-[var(--border-hairline)] text-[12px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                <span>拉取</span>
              </button>
            </div>
          </div>

          {syncError && (
            <div className="text-[12px] text-[var(--danger)] flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{syncError}</span>
            </div>
          )}
        </section>

        <div className="border-t border-[var(--border-hairline)]" />

        {/* Section 3: AI Knowledge Graph LLM Config (BYOK) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--ink-primary)]">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              <span>AI 关系图谱模型配置（BYOK）</span>
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-medium">
              仅存本机浏览器
            </span>
          </div>

          {/* Quick presets (Base URL + example model only, never any key) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11.5px] text-[var(--ink-muted)] mr-0.5">快捷填充：</span>
            {[
              { label: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
              { label: 'DeepSeek', url: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
              {
                label: 'Gemini',
                url: 'https://generativelanguage.googleapis.com/v1beta/openai',
                model: 'gemini-2.5-flash',
              },
              { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash' },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setLlmBaseUrl(preset.url);
                  if (!llmModel.trim()) setLlmModel(preset.model);
                }}
                className="h-6 px-2 rounded-md text-[11.5px] bg-[var(--bg-canvas)] hover:bg-[var(--accent-soft)] text-[var(--ink-secondary)] hover:text-[var(--accent)] border border-[var(--border-hairline)] transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSaveLlm} className="space-y-2.5">
            <div>
              <label className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1">
                Base URL
              </label>
              <input
                type="url"
                value={llmBaseUrl}
                onChange={(e) => setLlmBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1"
                className="w-full h-9 px-3 rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] text-[13px] font-mono-code text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1">
                  API Key
                </label>
                <div className="flex items-center gap-1.5 h-9 px-2.5 rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus-within:border-[var(--accent)]">
                  <input
                    type={showLlmKey ? 'text' : 'password'}
                    value={llmApiKey}
                    onChange={(e) => setLlmApiKey(e.target.value)}
                    placeholder="sk-..."
                    className="no-focus-ring flex-1 min-w-0 bg-transparent text-[13px] font-mono-code text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLlmKey((v) => !v)}
                    className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                    aria-label={showLlmKey ? '隐藏 API Key' : '显示 API Key'}
                  >
                    {showLlmKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--ink-secondary)] mb-1">
                  Model
                </label>
                <input
                  type="text"
                  value={llmModel}
                  onChange={(e) => setLlmModel(e.target.value)}
                  placeholder="gpt-4o-mini / deepseek-chat"
                  className="w-full h-9 px-3 rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] text-[13px] font-mono-code text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-start gap-2 pt-0.5 text-[12px] text-[var(--ink-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={llmUseProxy}
                onChange={(e) => setLlmUseProxy(e.target.checked)}
                className="accent-[var(--accent)] mt-0.5"
              />
              <span>
                通过应用服务端中转请求（默认关闭，直接浏览器直连；仅当所选服务不支持浏览器 CORS 跨域时勾选）
              </span>
            </label>

            {llmTestResult && (
              <div
                className={`p-3 rounded-[10px] text-[12.5px] flex items-start gap-2 border ${
                  llmTestResult.ok
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)]/35 text-[var(--accent)] font-medium'
                    : 'bg-[var(--danger-soft)] border-[var(--danger)]/35 text-[var(--danger)]'
                }`}
              >
                {llmTestResult.ok ? (
                  <Check className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span className="leading-relaxed">{llmTestResult.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={!isLlmDirty && hasSavedLlmConfig}
                className={`h-8 px-3.5 rounded-[9px] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  !isLlmDirty && hasSavedLlmConfig
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30 cursor-default'
                    : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)]'
                }`}
              >
                {!isLlmDirty && hasSavedLlmConfig && <Check className="w-3.5 h-3.5" />}
                <span>
                  {justSavedLlm
                    ? '已保存'
                    : !isLlmDirty && hasSavedLlmConfig
                      ? '已保存配置'
                      : '保存模型配置'}
                </span>
              </button>
              <button
                type="button"
                disabled={isTestingLlm || !llmBaseUrl.trim() || !llmApiKey.trim() || !llmModel.trim()}
                onClick={handleTestLlm}
                className={`h-8 px-3 rounded-[9px] border text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                  llmTestResult?.ok
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
                    : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] border-[var(--border-hairline)]'
                }`}
              >
                {isTestingLlm ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : llmTestResult?.ok ? (
                  <Check className="w-3.5 h-3.5" />
                ) : null}
                <span>
                  {isTestingLlm ? '测试中...' : llmTestResult?.ok ? '连接正常 · 重新测试' : '测试连接'}
                </span>
              </button>

              {isLlmDirty ? (
                <span className="text-[11.5px] text-amber-600 dark:text-amber-400">
                  • 有未保存更改
                </span>
              ) : justSavedLlm ? (
                <span className="inline-flex items-center gap-1 text-[11.5px] text-[var(--accent)] font-medium">
                  <Check className="w-3 h-3" />
                  已保存至本机
                </span>
              ) : null}
            </div>
          </form>
        </section>

        <div className="border-t border-[var(--border-hairline)]" />

        {/* Section 4: Local JSON Backup (Compact) */}
        <section className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[13px] font-semibold text-[var(--ink-primary)]">本地 JSON 备份</div>
            <div className="text-[11.5px] text-[var(--ink-muted)]">导出或恢复分类与收藏配置</div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExport}
              className="h-7 px-2.5 rounded-[7px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-hairline)] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>导出</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-7 px-2.5 rounded-[7px] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] border border-[var(--border-hairline)] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>导入</span>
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
