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
            clientId,
          })
        );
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
