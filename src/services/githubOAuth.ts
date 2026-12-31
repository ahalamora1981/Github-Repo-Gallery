const OAUTH_STATE_KEY = 'rg_github_oauth_state';
const OAUTH_SCOPES = 'repo gist read:user';

let runtimeClientId: string | null = null;
let runtimeConfigPromise: Promise<string> | null = null;

export function getGitHubClientId(): string {
  return (runtimeClientId || import.meta.env.VITE_GITHUB_CLIENT_ID || '').trim();
}

export function isGitHubOAuthEnabled(): boolean {
  return Boolean(getGitHubClientId());
}

export async function loadRuntimeOAuthConfig(): Promise<string> {
  const existing = getGitHubClientId();
  if (existing) return existing;

  if (!runtimeConfigPromise) {
    runtimeConfigPromise = fetch('/api/auth-config')
      .then(async (res) => {
        if (!res.ok) return '';
        const data = (await res.json()) as { clientId?: string; oauthEnabled?: boolean };
        const id = (data.clientId ?? '').trim();
        if (id) {
          runtimeClientId = id;
        }
        return id;
      })
      .catch(() => '');
  }
  return runtimeConfigPromise;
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
