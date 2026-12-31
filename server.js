import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 8080);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 64) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function getOAuthEnv() {
  return {
    clientId: (process.env.GITHUB_CLIENT_ID || process.env.VITE_GITHUB_CLIENT_ID || '').trim(),
    clientSecret: (process.env.GITHUB_CLIENT_SECRET || '').trim(),
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (pathname === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (pathname === '/api/auth-config' && req.method === 'GET') {
    const { clientId, clientSecret } = getOAuthEnv();
    sendJson(res, 200, {
      oauthEnabled: Boolean(clientId && clientSecret),
      deviceFlowEnabled: Boolean(clientId),
      clientId: clientId || '',
    });
    return;
  }

  if (pathname === '/api/github-device-code' && req.method === 'POST') {
    const { clientId } = getOAuthEnv();
    if (!clientId) {
      sendJson(res, 500, {
        error: '服务端尚未配置 GITHUB_CLIENT_ID 环境变量。',
      });
      return;
    }

    try {
      const deviceRes = await fetch('https://github.com/login/device/code', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_id: clientId,
          scope: 'repo gist read:user',
        }),
      });

      const data = await deviceRes.json();
      if (!deviceRes.ok || data.error || !data.device_code || !data.user_code) {
        const rawErr = data.error_description || data.error || '';
        const friendlyErr =
          data.error === 'unauthorized_client' || /device flow/i.test(rawErr)
            ? 'GitHub OAuth App 尚未开启 Device Flow：请前往 GitHub OAuth App 设置页勾选 "Enable Device Flow" 并保存后再试。'
            : rawErr || '获取 GitHub 设备授权码失败';
        sendJson(res, 400, { error: friendlyErr });
        return;
      }

      sendJson(res, 200, {
        device_code: data.device_code,
        user_code: data.user_code,
        verification_uri: data.verification_uri || 'https://github.com/login/device',
        expires_in: Number(data.expires_in) || 900,
        interval: Number(data.interval) || 5,
      });
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : '请求 GitHub 设备授权码异常',
      });
    }
    return;
  }

  if (pathname === '/api/github-device-poll' && req.method === 'POST') {
    const { clientId } = getOAuthEnv();
    if (!clientId) {
      sendJson(res, 500, {
        error: '服务端尚未配置 GITHUB_CLIENT_ID 环境变量。',
      });
      return;
    }

    try {
      const body = await readJsonBody(req);
      const deviceCode = typeof body.device_code === 'string' ? body.device_code.trim() : '';
      if (!deviceCode) {
        sendJson(res, 400, { status: 'error', error: '缺少 device_code 参数。' });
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
          device_code: deviceCode,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        }),
      });

      const data = await tokenRes.json();

      if (data.access_token) {
        sendJson(res, 200, {
          status: 'authorized',
          access_token: data.access_token,
          scope: data.scope,
          token_type: data.token_type,
        });
        return;
      }

      if (data.error === 'authorization_pending') {
        sendJson(res, 200, { status: 'pending' });
        return;
      }

      if (data.error === 'slow_down') {
        sendJson(res, 200, {
          status: 'slow_down',
          interval: Number(data.interval) || undefined,
        });
        return;
      }

      if (data.error === 'expired_token') {
        sendJson(res, 200, {
          status: 'expired',
          error: '授权码已过期，请重新获取。',
        });
        return;
      }

      if (data.error === 'access_denied') {
        sendJson(res, 200, {
          status: 'denied',
          error: '你取消了 GitHub 授权。',
        });
        return;
      }

      sendJson(res, 400, {
        status: 'error',
        error: data.error_description || data.error || '检查 GitHub 授权状态失败',
      });
    } catch (err) {
      sendJson(res, 500, {
        status: 'error',
        error: err instanceof Error ? err.message : '轮询 GitHub 授权状态异常',
      });
    }
    return;
  }

  if (pathname === '/api/github-oauth' && req.method === 'POST') {
    const { clientId, clientSecret } = getOAuthEnv();
    if (!clientId || !clientSecret) {
      sendJson(res, 500, {
        error: '服务端尚未配置 GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET 环境变量。',
      });
      return;
    }

    try {
      const body = await readJsonBody(req);
      const { code, redirect_uri } = body;
      if (!code) {
        sendJson(res, 400, { error: '缺少授权码 code。' });
        return;
      }

      const payload = {
        client_id: clientId,
        client_secret: clientSecret,
        code,
      };
      if (redirect_uri) {
        payload.redirect_uri = redirect_uri;
      }

      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await tokenRes.json();
      if (!tokenRes.ok || data.error || !data.access_token) {
        sendJson(res, 400, {
          error: data.error_description || data.error || 'GitHub 授权换取 Token 失败',
        });
        return;
      }

      sendJson(res, 200, {
        access_token: data.access_token,
        scope: data.scope,
        token_type: data.token_type,
      });
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'OAuth 回调处理异常',
      });
    }
    return;
  }

  // Static files from dist/
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found — please run npm run build first.');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl = ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`GitHub Repo Gallery server listening on http://0.0.0.0:${PORT}`);
});
