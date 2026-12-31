import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function githubOAuthDevPlugin(mode: string): Plugin {
  return {
    name: 'github-oauth-dev-middleware',
    configureServer(server) {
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
        fetch('https://github.com/login/device/code', {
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
            const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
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

            const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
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
