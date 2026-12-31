/**
 * Vercel Serverless Function: POST /api/github-oauth
 * Exchanges GitHub OAuth authorization code for an access token server-side
 * so GITHUB_CLIENT_SECRET never touches client code or Git repositories.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const clientId = process.env.GITHUB_CLIENT_ID || process.env.VITE_GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    res.status(500).json({
      error: '服务端尚未配置 GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET 环境变量。',
    });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { code, redirect_uri } = body;

    if (!code) {
      res.status(400).json({ error: '缺少授权码 code。' });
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
      res.status(400).json({
        error: data.error_description || data.error || 'GitHub 授权换取 Token 失败',
      });
      return;
    }

    res.status(200).json({
      access_token: data.access_token,
      scope: data.scope,
      token_type: data.token_type,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'OAuth 回调处理异常',
    });
  }
}
