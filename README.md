# GitHub Repo Gallery

> 一款「晨雾鼠尾草」极简美学风格的在线 GitHub 仓库画廊、Star 智能整理器与项目更新雷达。

[![Live Demo](https://img.shields.io/badge/Live%20Demo-github--repo--gallery.cloud.run-4A7C59?style=flat-square&logo=googlecloud&logoColor=white)](https://github-repo-gallery.cloud.run)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-22%20(Zero%20Server%20Deps)-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)

**在线体验**：[https://github-repo-gallery.cloud.run](https://github-repo-gallery.cloud.run)（开箱即用，支持直接登录你自己的 GitHub 账号；所有令牌仅保存在你本地浏览器，分类与雷达规则自动同步到你的 GitHub 私有 Gist。）

---

## 为什么做这个项目？

GitHub 原生页面在日常高频使用中往往有几个痛点：

- **Star 越多越难找**：收藏了几百甚至上千个仓库后，很难按主题归档与快速回溯。
- **高频项目更新看不过来**：像 `vllm-project/vllm` 这类每天几十个提交/PR 的活跃仓库，想第一时间知道何时支持某个新特性或新模型（例如 `Qwen3.6`），手动翻 Release 和 PR 非常耗时。
- **逛趋势与查仓库割裂**：既想看 GitHub 官方的每日/每周/每月 Trending，又想挖掘近期新冒头的黑马仓库，还希望不用频繁切标签页就能直接读 README、一键收藏归类。

**GitHub Repo Gallery** 将「收藏整理、趋势发现、更新监控、全站搜索、沉浸阅读」整合在一个清爽安静的工作台里。

---

## 核心功能

### 1. 收藏画廊、我的星标与一键智能分类（Collections, Favorites & Auto-Classify）
- **完整 Star 同步**：支持拉取最多 **2,000 个 GitHub Stars**，回到页面标签时自动静默增量同步你在 GitHub 上新点的 Star。
- **我的星标（应用内二次精选）**：在全部收藏之上提供独立于 GitHub 原生 Star 的应用内星标体系；可在任意卡片、列表项、流行榜及详情页右上角一键点亮金色星标，并在侧边栏「我的星标」专属入口集中查看重点项目。
- **自定义分类与色标**：内置 8 大默认分类（`AI 与 Agent`、`大模型与推理`、`多模态与语音视觉`、`RAG 与数据`、`界面与前端`、`开发框架与后端`、`效率与工具`、`学习与精选`），支持自由增删改与莫兰迪色标定制。
- **一键智能分类**：内置基于仓库名、简介、Topics 与编程语言的多维度加权分类引擎，一键为未分类 Star 生成推荐标签，支持在弹窗中逐条微调后批量应用。
- **双视图与双主题**：支持**卡片网格视图**（自适应最多 4 列居中排布）与**列表分栏视图**（左侧列表 + 右侧实时详情），支持按星标/更新/名称排序、语言筛选及浅色/深色主题切换。

### 2. 更新雷达（Update Radar）
- **精准追踪重点仓库**：为任意关注仓库配置追踪规则，支持监控 **新 Release**、**近期 Commits** 与 **自定义关键词**（如模型名、框架版本、功能代号）。
- **关键词全量检索**：配置关键词后，自动调用 GitHub Search API 检索匹配的 PR、Commit 与 Release，即便面对高频迭代的大型仓库也能精准捕获关键更新。
- **未读提醒与管理**：侧边栏实时展示未读动态数量，支持单条标记已读、一键全部已读与随时重新扫描。

### 3. 发现流行：双榜单模式（Trending）
- **官方趋势（Official Trending）**：内置服务端解析 GitHub 官方 `github.com/trending` 榜单（含 20 分钟缓存），支持 **今日 / 本周 / 本月** 与编程语言筛选，并展示周期内新增 Star 数。
- **新创热榜（New Repos）**：基于 GitHub Search API 发掘近期新创建且高增速的潜力项目，提供 **近 3 天热飙 / 本周新星 / 本月流行** 三个时间维度。
- 任意榜单项目均可点击直接阅读 README、一键打星标、加入画廊并归类或开启雷达追踪。

### 4. 全局快捷搜索与全站检索（`Ctrl / Cmd + K`）
- **本地瞬时检索**：任意界面按下 `Ctrl/Cmd + K`，优先检索「我的星标」仓库，并同步匹配已收藏仓库、我的仓库与分类。
- **GitHub 全站搜索**：在 `Ctrl/Cmd + K` 或「添加仓库」弹窗中均可直接按关键词检索全站 GitHub 仓库（同样支持粘贴仓库链接或 `owner/repo`），一键预览详情或收藏入库。

### 5. 应用内沉浸预览（Repo Detail Panel）
- **实时阅读 README / Releases / Commits**：内置 Markdown 与 GFM 渲染，自动修正相对路径图片与链接，未登录状态下自动回退至 `raw.githubusercontent.com` 节省 API 额度。
- **高频快捷操作栏**：右上角支持一键**星标**与**刷新统计**；主操作栏支持**在 GitHub 打开**、**小窗打开**（在屏幕右侧弹出可复用的独立伴随窗口）、**复制链接**（纯仓库 HTTPS 链接）、一键**雷达追踪**与紧凑的**归类多选下拉菜单**。

### 6. 隐私优先与私有 Gist 跨设备同步
- **零自建数据库**：不收集、不托管用户令牌或仓库数据。GitHub Access Token 仅存储于当前设备的浏览器 `localStorage`。
- **私有 Gist 自动同步**：你的分类体系、我的星标、手动收藏仓库与雷达追踪规则会自动同步到你自己账号下的私有 GitHub Gist，换设备登录后即刻恢复。
- **本地 JSON 备份**：随时导出/导入完整配置 JSON 文件。
- **双模式认证**：推荐免 `Client Secret` 的 **GitHub OAuth Device Flow** 一键登录，也支持直接填写 Personal Access Token（PAT）。

---

## 技术栈与架构

| 层级 | 选型与说明 |
| --- | --- |
| **前端框架** | React 19 + TypeScript 5.8 + Vite 6 |
| **样式与图标** | Tailwind CSS v4 + CSS 变量主题系统（浅色 / 深色）+ Lucide React |
| **文档渲染** | `react-markdown` + `remark-gfm` + `rehype-raw` + `rehype-sanitize` |
| **轻量服务端** | 零外部依赖的原生 Node.js 22 HTTP 服务（`server.js`），同时托管静态构建产物与轻量代理接口 |
| **数据持久化** | 浏览器 `localStorage` + GitHub 私有 Gist 跨设备同步 + JSON 导入导出 |

### 内置服务端接口（`server.js`）

| 路由 | 方法 | 用途 |
| --- | --- | --- |
| `/api/health` | `GET` | 服务健康检查 |
| `/api/trending` | `GET` | 解析 GitHub 官方 Trending 榜单（支持 `since=daily\|weekly\|monthly`、`language`，内置 20 分钟缓存） |
| `/api/auth-config` | `GET` | 返回当前服务端启用的登录模式（`device` / `redirect` / `none`） |
| `/api/github-device-code` | `POST` | 代理申请 GitHub OAuth Device Flow 设备授权码 |
| `/api/github-device-poll` | `POST` | 轮询 Device Flow 授权状态并换取 Access Token |
| `/api/github-oauth` | `POST` | 兼容传统 OAuth Authorization Code 回调换取 Token（需配置 `GITHUB_CLIENT_SECRET`） |

---

## 快速开始

### 环境要求
- **Node.js 20+**（推荐 Node.js 22）

### 1. 克隆并安装依赖

```bash
git clone https://github.com/ahalamora1981/Github-Repo-Gallery.git
cd Github-Repo-Gallery
npm install
```

### 2. 配置环境变量（可选）

不配置任何环境变量也可以直接运行——你可以在应用内的「设置」中填入 GitHub Personal Access Token（勾选 `repo`、`gist`、`read:user` 权限）使用全部功能。

如需启用 **GitHub OAuth 一键登录**（推荐免 Secret 的 **Device Flow**）：

1. 前往 [GitHub Developer Settings → OAuth Apps](https://github.com/settings/developers) 新建或打开一个 OAuth App。
2. 勾选 **`Enable Device Flow`** 并保存（无需使用 Client Secret）。
3. 复制 `.env.example` 为 `.env.local` 并填入公开的 `GITHUB_CLIENT_ID`：

```bash
cp .env.example .env.local
```

```env
GITHUB_CLIENT_ID=你的_GitHub_OAuth_App_Client_ID
```

### 3. 运行应用

- **开发模式**（热更新，支持 OAuth 本地代理中间件）：
  ```bash
  npm run dev
  ```
- **完整生产模式**（包含 `/api/trending` 官方趋势接口与完整静态服务，默认监听 `http://localhost:8080`）：
  ```bash
  npm run build
  npm start
  ```

---

## 部署指南

### 方式 A：Google Cloud Run / Antigravity Apps（推荐，支持免费 Starter Tier）

得益于免 `Client Secret` 的 **GitHub OAuth Device Flow**，部署到 Cloud Run 免费层时无需配置 Secret Manager，只需注入公开的 `GITHUB_CLIENT_ID` 环境变量即可安全运行：

1. 将本项目 Fork 或推送到你的 GitHub 仓库（确保 `.env.local` 未提交）。
2. 通过 `gcloud run deploy` 或 Antigravity Apps 直接部署（内置 [server.js](./server.js) 与 [Dockerfile](./Dockerfile)）。
3. 在 Cloud Run 服务环境变量中配置：
   - `GITHUB_CLIENT_ID=<你的公开 Client ID>`
4. 访问生成的 `https://*.run.app` 或自定义 `https://*.cloud.run` 域名即可使用。

### 方式 B：Docker 自托管

```bash
docker build -t github-repo-gallery .
docker run -d -p 8080:8080 -e GITHUB_CLIENT_ID=你的_Client_ID github-repo-gallery
```

---

## 项目结构

```text
.
├── server.js                      # 零依赖 Node.js 生产服务器（静态托管 + OAuth 代理 + 官方趋势抓取缓存）
├── Dockerfile                     # 多阶段容器构建配置
├── .env.example                   # 环境变量配置示例
└── src/
    ├── App.tsx                    # 主布局、路由视图切换与快捷键绑定
    ├── components/
    │   ├── Sidebar.tsx            # 左侧导航、分类列表与更新雷达未读徽标
    │   ├── HeaderBar.tsx          # 视图切换、筛选排序、添加仓库与一键智能分类入口
    │   ├── RepoCard.tsx           # 仓库卡片组件
    │   ├── RepoDetailPanel.tsx    # 详情面板（README / Releases / Commits / 归类下拉 / 快捷操作）
    │   ├── RepoDetailDrawer.tsx   # 右侧抽屉容器
    │   ├── TrendingView.tsx       # 发现流行（官方趋势 + 新创热榜双模式）
    │   ├── RadarView.tsx          # 更新雷达动态中心
    │   ├── WatchRuleModal.tsx     # 雷达追踪规则与关键词配置弹窗
    │   ├── AutoClassifyModal.tsx  # 一键智能分类预览与批量应用弹窗
    │   ├── CommandSearch.tsx      # Ctrl/Cmd + K 全局快捷搜索（含 GitHub 全站检索）
    │   ├── AddRepoModal.tsx       # 添加仓库弹窗（支持链接、owner/repo 与全站关键词搜索）
    │   ├── CategoryModal.tsx      # 分类管理弹窗
    │   └── SettingsModal.tsx      # GitHub 登录（Device Flow / PAT）、Gist 同步与备份设置
    ├── services/
    │   ├── githubApi.ts           # GitHub REST / Search API 封装与缓存
    │   ├── githubOAuth.ts         # GitHub OAuth Device Flow 与传统回调认证
    │   ├── gistSync.ts            # 私有 Gist 跨设备同步
    │   └── radarScan.ts           # 更新雷达扫描引擎（Release / Commit / 关键词 PR 检索）
    ├── store/
    │   └── useGalleryStore.tsx    # 全局状态管理与本地持久化
    ├── utils/
    │   ├── autoClassify.ts        # 多维度智能分类规则与加权评分引擎
    │   └── format.ts              # 格式化与伴随小窗工具函数
    ├── data/
    │   └── starterRepos.ts        # 默认分类与初始示例仓库
    └── types/
        └── github.ts              # TypeScript 类型定义
```

---

## 说明与致谢

- 登录后使用你自己的 GitHub 账号凭据访问 GitHub REST API（每小时 5,000 次请求额度，Search API 每分钟 30 次额度），日常整理与雷达扫描完全充裕。
- 欢迎提出 Issue 或 PR 一起完善体验。
