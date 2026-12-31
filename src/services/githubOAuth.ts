const OAUTH_STATE_KEY = 'rg_github_oauth_state';
const OAUTH_SCOPES = 'repo gist read:user';

export interface RuntimeOAuthConfig {
  clientId: string;
  oauthEnabled: boolean;
  deviceFlowEnabled: boolean;
}

export interface GitHubDeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

export interface GitHubDevicePollResponse {
  status: 'authorized' | 'pending' | 'slow_down' | 'expired' | 'denied' | 'error';
  access_token?: string;
  scope?: string;
  token_type?: string;
  interval?: number;
  error?: string;
}

let runtimeConfig: RuntimeOAuthConfig | null = null;
let runtimeConfigPromise: Promise<RuntimeOAuthConfig> | null = null;

export function getGitHubClientId(): string {
  return (runtimeConfig?.clientId || import.meta.env.VITE_GITHUB_CLIENT_ID || '').trim();
}

export function isGitHubOAuthEnabled(): boolean {
  return Boolean(runtimeConfig?.oauthEnabled);
}

export function isGitHubDeviceFlowEnabled(): boolean {
  return Boolean(runtimeConfig?.deviceFlowEnabled || getGitHubClientId());
}

export async function loadRuntimeOAuthConfig(): Promise<RuntimeOAuthConfig> {
  if (runtimeConfig) return runtimeConfig;

  if (!runtimeConfigPromise) {
    runtimeConfigPromise = fetch('/api/auth-config')
      .then(async (res) => {
        if (!res.ok) {
          const fallbackId = (import.meta.env.VITE_GITHUB_CLIENT_ID || '').trim();
          return {
            clientId: fallbackId,
            oauthEnabled: false,
            deviceFlowEnabled: Boolean(fallbackId),
          };
        }
        const data = (await res.json()) as {
          clientId?: string;
          oauthEnabled?: boolean;
          deviceFlowEnabled?: boolean;
        };
        const id = (data.clientId ?? import.meta.env.VITE_GITHUB_CLIENT_ID ?? '').trim();
        const cfg: RuntimeOAuthConfig = {
          clientId: id,
          oauthEnabled: Boolean(data.oauthEnabled),
          deviceFlowEnabled: Boolean(data.deviceFlowEnabled ?? id),
        };
        runtimeConfig = cfg;
        return cfg;
      })
      .catch(() => {
        const fallbackId = (import.meta.env.VITE_GITHUB_CLIENT_ID || '').trim();
        return {
          clientId: fallbackId,
          oauthEnabled: false,
          deviceFlowEnabled: Boolean(fallbackId),
        };
      });
  }
  return runtimeConfigPromise;
}

export async function requestGitHubDeviceCode(): Promise<GitHubDeviceCodeResponse> {
  const res = await fetch('/api/github-device-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  const data = (await res.json().catch(() => ({}))) as Partial<GitHubDeviceCodeResponse> & {
    error?: string;
  };

  if (!res.ok || !data.device_code || !data.user_code) {
    throw new Error(data.error || '获取 GitHub 设备授权码失败，请检查服务端配置。');
  }

  return {
    device_code: data.device_code,
    user_code: data.user_code,
    verification_uri: data.verification_uri || 'https://github.com/login/device',
    expires_in: Number(data.expires_in) || 900,
    interval: Number(data.interval) || 5,
  };
}

export async function pollGitHubDeviceToken(deviceCode: string): Promise<GitHubDevicePollResponse> {
  const res = await fetch('/api/github-device-poll', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device_code: deviceCode }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<GitHubDevicePollResponse>;
  if (!res.ok && !data.status) {
    return {
      status: 'error',
      error: data.error || '轮询 GitHub 授权状态失败。',
    };
  }

  return {
    status: data.status || 'error',
    access_token: data.access_token,
    scope: data.scope,
    token_type: data.token_type,
    interval: data.interval,
    error: data.error,
  };
}

export function getGitHubRedirectUri(): string {
  return (import.meta.env.VITE_GITHUB_REDIRECT_URI ?? '').trim();
}

export function startGitHubOAuthLogin(): void {
  const clientId = getGitHubClientId();
  if (!clientId) {
    throw new Error('尚未配置 GITHUB_CLIENT_ID，请先配置服务端环境变量后再试。');
  }

  const stateBytes = new Uint8Array(16);
  crypto.getRandomValues(stateBytes);
  const state = Array.from(stateBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem(OAUTH_STATE_KEY, state);

  const params = new URLSearchParams({
    client_id: clientId,
    scope: OAUTH_SCOPES,
    state,
  });

  // Only pass redirect_uri when explicitly configured; otherwise GitHub uses
  // the OAuth App's configured Redirect URI automatically (avoiding trailing-slash mismatches).
  const configuredRedirect = getGitHubRedirectUri();
  if (configuredRedirect) {
    params.set('redirect_uri', configuredRedirect);
  }

  window.location.href = `https://github.com/login/oauth/authorize?${params.toString()}`;
}

export async function consumeGitHubOAuthCallback(): Promise<string | null> {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const oauthError = url.searchParams.get('error');

  if (!code && !oauthError) {
    return null;
  }

  // Clean query parameters from URL immediately
  url.searchParams.delete('code');
  url.searchParams.delete('state');
  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);

  if (oauthError) {
    throw new Error(`GitHub 授权已取消或失败：${oauthError}`);
  }

  const expectedState = sessionStorage.getItem(OAUTH_STATE_KEY);
  sessionStorage.removeItem(OAUTH_STATE_KEY);
  if (!expectedState || state !== expectedState) {
    throw new Error('GitHub 登录状态校验失败（state 不匹配），请重新发起登录。');
  }

  if (!code) {
    return null;
  }

  const configuredRedirect = getGitHubRedirectUri();
  const payload: Record<string, string> = { code };
  if (configuredRedirect) {
    payload.redirect_uri = configuredRedirect;
  }

  const res = await fetch('/api/github-oauth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(data.error || 'OAuth 换取登录凭证失败，请检查服务端环境变量配置。');
  }

  return data.access_token;
}
