# 栖木仓 · GitHub Repo Gallery

一款个人「晨雾鼠尾草」小清新风格的在线 GitHub 仓库画廊与管理工具。

## 核心功能

- **收藏画廊（Collections）**：支持自定义分类与莫兰迪色标、同步 GitHub Stars、手动粘贴链接收藏、卡片/列表视图与多维筛选排序。
- **我的仓库（My Repos）**：连接个人 Token 后统一管理自己的公开与私有仓库。
- **发现流行（Trending）**：按近 3 天 / 本周 / 本月与编程语言浏览近期高增速热门仓库，一键收进画廊并归类。
- **应用内沉浸预览**：右侧详情抽屉实时渲染 README（支持相对路径自动解析与 `raw.githubusercontent.com` 无额度回退）、Releases 更新日志与近期 Commits，并提供一键「伴随小窗」直达真实 GitHub 页面。
- **全局快捷搜索（`Ctrl/Cmd + K`）**：任意页面瞬时检索收藏仓库、我的仓库与分类。
- **本地存储 + 私有 Gist 跨设备同步**：零后端服务器，Token 仅保存于当前设备浏览器本地（不写入源代码），分类配置自动同步至你自己的 GitHub 私有 Gist，并支持 JSON 本地导入导出备份。

## 本地运行与部署

```bash
npm install
npm run dev
```

## 部署至 Antigravity Apps（Google Cloud Run）或 Vercel

本项目已内置多阶段 [Dockerfile](./Dockerfile) 与零依赖生产服务 [server.js](./server.js)（支持运行时注入环境变量，同时兼容 Vercel `/api/*`）：

### 方式 A：通过 Antigravity Apps（Remote Agents）一键部署
1. 将本项目推送到你的 GitHub 仓库（确认 `.env.local` 已被 `.gitignore` 忽略，不含任何密钥）。
2. 在 Antigravity App 中切换到 **Remote** 环境，打开该项目仓库并让 Remote Agent 部署到 **Google Cloud: Antigravity Apps**（自动生成 `https://*.cloud.run` 公网 HTTPS 地址）。
3. 将 `GITHUB_CLIENT_ID`（或 `VITE_GITHUB_CLIENT_ID`）与 `GITHUB_CLIENT_SECRET` 配置到云端环境变量中（支持运行时动态读取，无需重新构建镜像）。
4. 拿到公网地址后，前往 [GitHub OAuth Apps](https://github.com/settings/developers) 更新 **Homepage URL** 与 **Redirect URI** 为你的 `https://*.cloud.run/` 地址即可使用 GitHub SSO 一键登录。

### 方式 B：本地生产运行 / 容器构建

```bash
npm run build
npm start
```
