import { execSync } from 'node:child_process';
import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function detectDevProxyUrl(): string | null {
  const envProxy = (
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy ||
    ''
  ).trim();
  if (envProxy) {
    return /^https?:\/\//i.test(envProxy) ? envProxy : `http://${envProxy}`;
  }
  if (process.platform === 'win32') {
    try {
      const out = execSync(
        'reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyEnable && reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyServer',
        { encoding: 'utf8', timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] }
      );
      const enabled = /ProxyEnable\s+REG_DWORD\s+0x1/i.test(out);
      const match = out.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i);
      if (enabled && match?.[1]) {
        const raw = match[1].trim();
        const httpsPart = raw.match(/https=([^;\s]+)/i)?.[1] ?? raw.split(';')[0];
        if (httpsPart) {
          return /^https?:\/\//i.test(httpsPart) ? httpsPart : `http://${httpsPart}`;
        }
      }
    } catch {
      // ignore registry read errors
    }
  }
  return null;
}

interface SimpleFetchResponse {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
  json: () => Promise<unknown>;
}

function requestViaHttpProxy(
  targetUrl: string,
  proxyUrl: string,
  init: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number }
): Promise<SimpleFetchResponse> {
  return new Promise((resolve, reject) => {
    const target = new URL(targetUrl);
    const proxy = new URL(proxyUrl);
    const targetPort = Number(target.port) || 443;
    const method = init.method || 'GET';
    const bodyBuf = init.body ? Buffer.from(init.body, 'utf8') : null;
    const timeoutMs = init.timeoutMs ?? 15000;

    const connectReq = http.request({
      host: proxy.hostname,
      port: Number(proxy.port) || 80,
      method: 'CONNECT',
      path: `${target.hostname}:${targetPort}`,
      headers: {
        Host: `${target.hostname}:${targetPort}`,
      },
      timeout: Math.min(timeoutMs, 20000),
    });

    connectReq.on('connect', (connectRes, socket) => {
      if (connectRes.statusCode !== 200) {
        socket.destroy();
        reject(new Error(`本地代理连接失败 (${connectRes.statusCode})`));
        return;
      }

      const tlsSocket = tls.connect({
        socket,
        servername: target.hostname,
      });

      const reqHeaders: Record<string, string> = {
        ...(init.headers ?? {}),
        Host: target.host,
        'Accept-Encoding': 'identity',
      };
      if (bodyBuf) {
        reqHeaders['Content-Length'] = String(bodyBuf.length);
      }

      const req = https.request(
        {
          hostname: target.hostname,
          port: targetPort,
          path: `${target.pathname}${target.search}`,
          method,
          headers: reqHeaders,
          createConnection: () => tlsSocket,
          timeout: timeoutMs,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => {
            const status = res.statusCode ?? 0;
            const rawText = Buffer.concat(chunks).toString('utf8');
            resolve({
              ok: status >= 200 && status < 300,
              status,
              text: async () => rawText,
              json: async () => JSON.parse(rawText),
            });
          });
          res.on('error', reject);
        }
      );

      req.on('timeout', () => {
        req.destroy(new Error(`通过代理请求上游超时（>${Math.round(timeoutMs / 1000)}s）`));
      });
      req.on('error', reject);
      if (bodyBuf) {
        req.write(bodyBuf);
      }
      req.end();
    });

    connectReq.on('timeout', () => {
      connectReq.destroy(new Error('连接本地代理超时'));
    });
    connectReq.on('error', reject);
    connectReq.end();
  });
}

async function devGithubFetch(
  targetUrl: string,
  init: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number } = {}
): Promise<SimpleFetchResponse> {
  const proxyUrl = detectDevProxyUrl();
  if (proxyUrl) {
    return requestViaHttpProxy(targetUrl, proxyUrl, init);
  }
  const res = await fetch(targetUrl, init);
  return {
    ok: res.ok,
    status: res.status,
    text: () => res.text(),
    json: () => res.json(),
  };
}

const TRENDING_CACHE_TTL_MS = 20 * 60 * 1000;
const TRENDING_FORCE_COOLDOWN_MS = 60 * 1000;

interface TrendingItem {
  id: number;
  full_name: string;
  name: string;
  owner: {
    login: string;
    avatar_url: string;
    html_url: string;
  };
  html_url: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  topics: string[];
  private: boolean;
  archived: boolean;
  fork: boolean;
  default_branch: string;
  homepage: string | null;
  pushed_at: string;
  updated_at: string;
  created_at: string;
  clone_url: string;
  license: null;
  trending_stars_delta: number;
  trending_period: string;
  trending_rank: number;
}

const trendingCache = new Map<
  string,
  { items: TrendingItem[]; fetchedAt: number; expiresAt: number }
>();

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, num: string) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function parseTrendingNumber(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/,/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function parseGitHubTrendingHtml(html: string, since: string): TrendingItem[] {
  const articles = html.split(/<article\s+class="Box-row">/).slice(1);
  const items: TrendingItem[] = [];

  for (let i = 0; i < articles.length; i += 1) {
    const block = articles[i];
    const repoMatch = block.match(/<h2[^>]*>[\s\S]*?href="\/([^"/\s]+\/[^"/\s]+)"/);
    if (!repoMatch) continue;

    const fullName = repoMatch[1].trim();
    const [owner, name] = fullName.split('/');
    if (!owner || !name) continue;

    const descMatch = block.match(/<p[^>]*class="col-9[^"]*"[^>]*>([\s\S]*?)<\/p>/);
    const description = descMatch
      ? decodeHtmlEntities(descMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())
      : null;

    const langMatch = block.match(/itemprop="programmingLanguage"[^>]*>([^<]+)<\/span>/);
    const language = langMatch ? decodeHtmlEntities(langMatch[1].trim()) : null;

    const starsMatch = block.match(
      /href="\/[^"/\s]+\/[^"/\s]+\/stargazers"[^>]*>[\s\S]*?<\/svg>([\s\S]*?)<\/a>/
    );
    const forksMatch = block.match(
      /href="\/[^"/\s]+\/[^"/\s]+\/forks"[^>]*>[\s\S]*?<\/svg>([\s\S]*?)<\/a>/
    );
    const deltaMatch = block.match(/([\d,]+)\s+stars\s+(today|this week|this month)/i);

    const stars = parseTrendingNumber(starsMatch?.[1]);
    const forks = parseTrendingNumber(forksMatch?.[1]);
    const starsDelta = parseTrendingNumber(deltaMatch?.[1]);

    let hash = 0;
    for (let c = 0; c < fullName.length; c += 1) {
      hash = (hash * 31 + fullName.charCodeAt(c)) >>> 0;
    }

    items.push({
      id: hash || i + 1,
      full_name: fullName,
      name,
      owner: {
        login: owner,
        avatar_url: `https://github.com/${owner}.png?size=64`,
        html_url: `https://github.com/${owner}`,
      },
      html_url: `https://github.com/${fullName}`,
      description,
      language,
      stargazers_count: stars,
      forks_count: forks,
      open_issues_count: 0,
      topics: [],
      private: false,
      archived: false,
      fork: false,
      default_branch: 'main',
      homepage: null,
      pushed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      created_at: '',
      clone_url: `https://github.com/${fullName}.git`,
      license: null,
      trending_stars_delta: starsDelta,
      trending_period: since,
      trending_rank: i + 1,
    });
  }

  return items;
}

function githubOAuthDevPlugin(mode: string): Plugin {
  return {
    name: 'github-oauth-dev-middleware',
    configureServer(server) {
      server.middlewares.use('/api/trending', (req, res, next) => {
        if (req.method !== 'GET') {
          next();
          return;
        }
        const url = new URL(req.url || '/', 'http://localhost');
        const rawSince = (url.searchParams.get('since') || 'weekly').toLowerCase();
        const since = ['daily', 'weekly', 'monthly'].includes(rawSince) ? rawSince : 'weekly';
        const rawLang = (url.searchParams.get('language') || '').trim();
        const langSlug =
          rawLang && rawLang.toLowerCase() !== 'all'
            ? encodeURIComponent(rawLang.toLowerCase().replace(/\s+/g, '-'))
            : '';
        const forceRefresh = url.searchParams.get('refresh') === '1';

        const cacheKey = `${langSlug || 'all'}|${since}`;
        const cached = trendingCache.get(cacheKey);
        const now = Date.now();

        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (
          cached &&
          ((!forceRefresh && cached.expiresAt > now) ||
            (forceRefresh && now - cached.fetchedAt < TRENDING_FORCE_COOLDOWN_MS))
        ) {
          res.statusCode = 200;
          res.end(
            JSON.stringify({
              items: cached.items,
              since,
              language: rawLang || 'All',
              cached: true,
              updatedAt: new Date(cached.fetchedAt).toISOString(),
            })
          );
          return;
        }

        const targetUrl = langSlug
          ? `https://github.com/trending/${langSlug}?since=${since}`
          : `https://github.com/trending?since=${since}`;

        devGithubFetch(targetUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; GitHubRepoGallery/1.0)',
            Accept: 'text/html,application/xhtml+xml',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        })
          .then(async (ghRes) => {
            if (!ghRes.ok) {
              res.statusCode = 502;
              res.end(
                JSON.stringify({
                  error: `拉取 GitHub 官方趋势页失败 (${ghRes.status})`,
                })
              );
              return;
            }
            const html = await ghRes.text();
            const items = parseGitHubTrendingHtml(html, since);

            if (trendingCache.size >= 40) {
              const oldestKey = trendingCache.keys().next().value;
              if (oldestKey) trendingCache.delete(oldestKey);
            }
            trendingCache.set(cacheKey, {
              items,
              fetchedAt: now,
              expiresAt: now + TRENDING_CACHE_TTL_MS,
            });

            res.statusCode = 200;
            res.end(
              JSON.stringify({
                items,
                since,
                language: rawLang || 'All',
                cached: false,
                updatedAt: new Date(now).toISOString(),
              })
            );
          })
          .catch((err) => {
            res.statusCode = 502;
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : '拉取 GitHub 官方趋势异常',
              })
            );
          });
      });

      server.middlewares.use('/api/auth-config', (req, res, next) => {
        if (req.method !== 'GET') {
          next();
          return;
        }
        const env = loadEnv(mode, process.cwd(), '');
        const clientId = (env.GITHUB_CLIENT_ID || env.VITE_GITHUB_CLIENT_ID || '').trim();
        const clientSecret = (env.GITHUB_CLIENT_SECRET || '').trim();
        res.setHeader('Content-Type', 'application/json');
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            oauthEnabled: Boolean(clientId && clientSecret),
            deviceFlowEnabled: Boolean(clientId),
            clientId,
          })
        );
      });

      server.middlewares.use('/api/github-device-code', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        const env = loadEnv(mode, process.cwd(), '');
        const clientId = (env.GITHUB_CLIENT_ID || env.VITE_GITHUB_CLIENT_ID || '').trim();
        res.setHeader('Content-Type', 'application/json');
        if (!clientId) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: '本地 .env.local 尚未配置 GITHUB_CLIENT_ID。' }));
          return;
        }
        devGithubFetch('https://github.com/login/device/code', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            client_id: clientId,
            scope: 'repo gist read:user',
          }),
        })
          .then(async (deviceRes) => {
            const data = (await deviceRes.json()) as {
              device_code?: string;
              user_code?: string;
              verification_uri?: string;
              expires_in?: number;
              interval?: number;
              error?: string;
              error_description?: string;
            };
            if (!deviceRes.ok || data.error || !data.device_code || !data.user_code) {
              const rawErr = data.error_description || data.error || '';
              const friendlyErr =
                data.error === 'unauthorized_client' || /device flow/i.test(rawErr)
                  ? 'GitHub OAuth App 尚未开启 Device Flow：请前往 GitHub OAuth App 设置页勾选 "Enable Device Flow" 并保存后再试。'
                  : rawErr || '获取 GitHub 设备授权码失败';
              res.statusCode = 400;
              res.end(JSON.stringify({ error: friendlyErr }));
              return;
            }
            res.statusCode = 200;
            res.end(
              JSON.stringify({
                device_code: data.device_code,
                user_code: data.user_code,
                verification_uri: data.verification_uri || 'https://github.com/login/device',
                expires_in: Number(data.expires_in) || 900,
                interval: Number(data.interval) || 5,
              })
            );
          })
          .catch((err) => {
            res.statusCode = 500;
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : '请求 GitHub 设备授权码异常',
              })
            );
          });
      });

      server.middlewares.use('/api/github-device-poll', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        let raw = '';
        req.on('data', (chunk) => {
          raw += chunk;
        });
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          const env = loadEnv(mode, process.cwd(), '');
          const clientId = (env.GITHUB_CLIENT_ID || env.VITE_GITHUB_CLIENT_ID || '').trim();
          if (!clientId) {
            res.statusCode = 500;
            res.end(JSON.stringify({ status: 'error', error: '本地 .env.local 尚未配置 GITHUB_CLIENT_ID。' }));
            return;
          }
          try {
            const { device_code } = JSON.parse(raw || '{}') as { device_code?: string };
            if (!device_code) {
              res.statusCode = 400;
              res.end(JSON.stringify({ status: 'error', error: '缺少 device_code 参数。' }));
              return;
            }
            const tokenRes = await devGithubFetch('https://github.com/login/oauth/access_token', {
              method: 'POST',
              headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                client_id: clientId,
                device_code,
                grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
              }),
            });
            const data = (await tokenRes.json()) as {
              access_token?: string;
              scope?: string;
              token_type?: string;
              interval?: number;
              error?: string;
              error_description?: string;
            };
            if (data.access_token) {
              res.statusCode = 200;
              res.end(
                JSON.stringify({
                  status: 'authorized',
                  access_token: data.access_token,
                  scope: data.scope,
                  token_type: data.token_type,
                })
              );
              return;
            }
            if (data.error === 'authorization_pending') {
              res.statusCode = 200;
              res.end(JSON.stringify({ status: 'pending' }));
              return;
            }
            if (data.error === 'slow_down') {
              res.statusCode = 200;
              res.end(JSON.stringify({ status: 'slow_down', interval: Number(data.interval) || undefined }));
              return;
            }
            if (data.error === 'expired_token') {
              res.statusCode = 200;
              res.end(JSON.stringify({ status: 'expired', error: '授权码已过期，请重新获取。' }));
              return;
            }
            if (data.error === 'access_denied') {
              res.statusCode = 200;
              res.end(JSON.stringify({ status: 'denied', error: '你取消了 GitHub 授权。' }));
              return;
            }
            res.statusCode = 400;
            res.end(
              JSON.stringify({
                status: 'error',
                error: data.error_description || data.error || '检查 GitHub 授权状态失败',
              })
            );
          } catch (err) {
            res.statusCode = 500;
            res.end(
              JSON.stringify({
                status: 'error',
                error: err instanceof Error ? err.message : '轮询 GitHub 授权状态异常',
              })
            );
          }
        });
      });

      server.middlewares.use('/api/llm-proxy', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        let raw = '';
        req.on('data', (chunk) => {
          raw += chunk;
          if (raw.length > 1024 * 512) {
            req.destroy();
          }
        });
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          try {
            const { endpoint, apiKey, payload } = JSON.parse(raw || '{}') as {
              endpoint?: string;
              apiKey?: string;
              payload?: Record<string, unknown>;
            };
            const target = typeof endpoint === 'string' ? endpoint.trim() : '';
            let parsedUrl: URL | null = null;
            try {
              parsedUrl = new URL(target);
            } catch {
              parsedUrl = null;
            }
            if (
              !parsedUrl ||
              !['https:', 'http:'].includes(parsedUrl.protocol) ||
              !/\/chat\/completions$/i.test(parsedUrl.pathname)
            ) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: '无效的模型接口地址（须以 /chat/completions 结尾）。' }));
              return;
            }
            if (!apiKey || !payload) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: '缺少必要参数（apiKey / payload）。' }));
              return;
            }

            const upstreamRes = await devGithubFetch(target, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey.trim()}`,
              },
              body: JSON.stringify(payload),
              timeoutMs: 180000,
            });
            const text = await upstreamRes.text();
            res.statusCode = upstreamRes.status;
            res.end(text);
          } catch (err) {
            res.statusCode = 502;
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : '大模型请求转发失败',
              })
            );
          }
        });
      });

      server.middlewares.use('/api/github-oauth', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        let raw = '';
        req.on('data', (chunk) => {
          raw += chunk;
        });
        req.on('end', async () => {
          res.setHeader('Content-Type', 'application/json');
          // Reload env on every request so editing .env.local works without restarting Vite
          const env = loadEnv(mode, process.cwd(), '');
          const clientId = (env.GITHUB_CLIENT_ID || env.VITE_GITHUB_CLIENT_ID || '').trim();
          const clientSecret = (env.GITHUB_CLIENT_SECRET || '').trim();

          if (!clientId || !clientSecret) {
            res.statusCode = 500;
            res.end(
              JSON.stringify({
                error: '本地 .env.local 尚未配置 VITE_GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET。',
              })
            );
            return;
          }

          try {
            const { code, redirect_uri } = JSON.parse(raw || '{}') as {
              code?: string;
              redirect_uri?: string;
            };
            const bodyPayload: Record<string, string | undefined> = {
              client_id: clientId,
              client_secret: clientSecret,
              code,
            };
            if (redirect_uri) {
              bodyPayload.redirect_uri = redirect_uri;
            }

            const tokenRes = await devGithubFetch('https://github.com/login/oauth/access_token', {
              method: 'POST',
              headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(bodyPayload),
            });
            const data = (await tokenRes.json()) as {
              access_token?: string;
              error?: string;
              error_description?: string;
            };
            if (!tokenRes.ok || data.error || !data.access_token) {
              res.statusCode = 400;
              res.end(
                JSON.stringify({
                  error: data.error_description || data.error || 'GitHub OAuth 授权失败',
                })
              );
              return;
            }
            res.statusCode = 200;
            res.end(JSON.stringify(data));
          } catch (err) {
            res.statusCode = 500;
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : 'OAuth 回调处理失败',
              })
            );
          }
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  return {
    plugins: [react(), tailwindcss(), githubOAuthDevPlugin(mode)],
  };
});
