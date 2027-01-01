# GitHub Repo Gallery

> 一款「晨雾鼠尾草」极简美学风格的在线 GitHub 仓库画廊、Star 智能整理器、AI 仓库关系图谱与项目更新雷达。

[![Live Demo](https://img.shields.io/badge/Live%20Demo-github--repo--gallery.cloud.run-4A7C59?style=flat-square&logo=googlecloud&logoColor=white)](https://github-repo-gallery.cloud.run/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-22%20(Zero%20Server%20Deps)-339933?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-Apache%202.0-4A7C59?style=flat-square)](./LICENSE)

> [!TIP]
> ### 🚀 在线 Demo 体验：[https://github-repo-gallery.cloud.run/](https://github-repo-gallery.cloud.run/)
>
> **无需部署，打开即用**：
> - **直接预览**：内置 60 个精选开源仓库与交互式仓库关系图谱，访问即可直接体验。
> - **登录自己的 GitHub 账号**：支持直接在网页端登录你自己的 GitHub 账号，拉取并管理你的全部 Stars、分类、星标、更新雷达与 AI 关系图谱，数据自动同步到你自己的 GitHub 私有 Gist。
> - **隐私安全**：你的 GitHub Token 与自带大模型 API Key 仅保存在当前浏览器本地，服务端零存储。

---

## 为什么做这个项目？

GitHub Stars 本质上是开发者最宝贵的个人技术雷达与工具库，但在原生界面里，它几乎只是一张越滚越长、只进不出的「静态书签表」。围绕开源项目从**发现、整理、洞察到持续追踪**的完整生命周期，GitHub 原生体验与传统第三方工具存在几个明显断层：

#### 1. 发现与甄选：从碎片切屏到双榜沉浸发现
- **痛点**：官方 Trending 与新晋黑马分散在不同入口；看 README、搜全站、收藏归类需要反复切换标签页，打断浏览节奏。
- **解法**：官方趋势与新创热榜同屏浏览，支持就地阅读 README、一键收藏入库与归类。

#### 2. 整理与沉淀：从静态平铺到分层个人记忆
- **痛点**：几百上千个 Star 平铺堆叠；「顺手点赞」与「核心常用」混在一起，久而久之连当初为何收藏、项目是否停更都难以回溯。
- **解法**：提供可演化的智能分类规则、应用内「我的星标」二次精选、Markdown 个人备注与活跃度/归档状态体检。

#### 3. 关联与洞察：从一维列表到 AI 关系图谱
- **痛点**：列表与文件夹只是一维归档，看不清几十上百个 AI、框架与工具仓库之间谁是竞品、谁是生态配套、谁能上下游协同。
- **解法**：本地规则即时成图 + BYOK 大模型深度语义挖掘，在可拖拽力导向画布上直观透视整个技术生态脉络。

#### 4. 追踪与保鲜：从手动盯盘到防限流更新雷达
- **痛点**：像 `vllm-project/vllm` 这类高频活跃项目每天几十条 PR/Commit，想第一时间知道何时支持某个新特性或新模型，手动翻查极耗精力。
- **解法**：按 Release / Commit / 自定义关键词精准追踪，配合 ETag 条件缓存与降噪过滤，只看真正关心的进展。

#### 5. 隐私与掌控：从平台锁定到 Local-First 数据主权
- **痛点**：不少第三方 Star 管理工具需要付费订阅、托管个人数据或自建后端数据库，存在隐私顾虑与迁移成本。
- **解法**：采用 IndexedDB 本地高速缓存 + 个人 GitHub 私有 Gist 双文件同步，零自建库；GitHub Token 与大模型 API Key 始终留在本地浏览器。

### 核心设计原则

- **工作流闭环**：将「发现 → 阅读 → 归类 → 关联 → 追踪」整合在一个安静克制的工作台内，避免频繁跳转打断心流。
- **从列表到图谱**：不止帮你把仓库「存下来、找得到」，更帮你「看得懂整个技术栈之间的关系」。
- **数据主权归你**：零自建数据库、零数据追踪、BYOK（自带大模型 Key），所有配置随时可导出 JSON，或在自己的私有 Gist 中直接查看。

---

## 核心功能

### 1. 收藏画廊、我的星标与可演化智能分类（Collections, Favorites & Auto-Classify）
- **开箱即用与高性能承载**：预置 60 个精选开源仓库（含 8 枚星标示例）方便首次直接体验；登录后支持拉取最多 **2,000 个 GitHub Stars**，回到页面标签时静默增量同步新 Star；仓库元数据自动持久化到浏览器 **IndexedDB**，配合分批渐进渲染，千级仓库依然流畅无卡顿。
- **我的星标（应用内二次精选）**：独立于 GitHub 原生 Star 的应用内星标体系；可在任意卡片、列表项、流行榜及详情页右上角一键点亮金色星标，并在侧边栏「我的星标」专属入口集中查看重点项目。
- **自定义分类与规则演化**：内置 9 大默认分类（涵盖 AI Agent、大模型与推理、机器学习、多模态与语音视觉、RAG 与数据、界面与前端、开发框架与后端、效率与工具、学习与精选），支持 9 色莫兰迪色标与**自定义匹配关键词**；在一键智能分类弹窗中手动微调仓库分类时，支持一键将代表性关键词反哺至目标分类规则，越用越准。
- **多维组合筛选与双视图**：支持按编程语言、**活跃状态（近期活跃 90 天内 / 超过 1 年未更新 / 已归档 Archived / 有个人备注）**与排序自由组合筛选；支持**卡片**（顶部贴合圆角的莫兰迪分类弧形包边）与**列表分栏**（左侧同款弧形选中指示）双视图，以及浅色/深色主题切换。

### 2. 仓库关系图谱与 BYOK AI 语义挖掘（Knowledge Graph）
- **交互式力导向画布**：基于 `force-graph`（HTML5 Canvas 2D + `d3-force`）构建可自由拖拽、缩放与悬浮聚焦的动态知识图谱，配备**浅/深双主题画纸舞台与随缩放自适应的双级工程坐标网格**（主细线 + 十字准星 + 细分点阵）；节点半径按 GitHub Star 数采用**对数非线性映射**，清晰拉开梯队感同时避免超高星仓库占据整个画面；星标仓库自带金色光环，支持同分类柔和聚类与碰撞防重叠；连线关系标签默认轻透隐显不挡主体，鼠标悬停到具体连线时再清晰高亮浮出。
- **本地即时图谱 + BYOK 大模型深度挖掘**：打开即自动生成零成本本地图谱（笔记互链、同作者、生态配套识别、TF-IDF 主题相似度）；支持在「设置」中自行配置任意 **OpenAI Chat Completions 兼容接口**（`Base URL`、`API Key`、`Model`，仅存浏览器本地 `localStorage`，默认浏览器直连并可选走无状态服务端代理规避 CORS），一键挖掘**同类竞品、生态配套、上下游协同、技术演进、学习对应**等深层语义关系（支持实线/虚线与颜色编码、有向箭头及聚焦流光粒子）。
- **大集合无盲区与增量挖掘**：采用「全集参考目录 + 均衡聚焦分批 + 孤立点查漏补缺」多阶段挖掘策略，避免上百个仓库因分批丢失跨类关联；支持后续新增仓库**增量挖掘**，并针对深度思考模型做了防输出截断与自动拆批重试适配。
- **三档疏密实时切换与微岛操控**：一次 AI 挖掘输出多级强度，底部滑动 Dock 支持 **精简（强关联）/ 均衡（默认）/ 全景（含跨界潜在组合）** 零成本实时切换；左上角支持 **融合图谱 / AI / 本地** 滑动切换，右上角单行集成 **定位仓库 | 筛选 | AI 挖掘** 快捷操控与下拉菜单；点击任意节点可在右侧检查面板逐条查看关联原因并一键跳转至 README 详情。

### 3. 更新雷达：防限流与降噪（Update Radar）
- **精准追踪重点仓库**：为任意关注仓库配置追踪规则，监控 **新 Release**、**近期 Commits** 与 **自定义关键词**（如模型名、框架版本、功能代号），通过 GitHub Search API 精准检索匹配的 PR / Commit / Release。
- **防限流机制**：内置 HTTP `ETag / If-None-Match` 条件缓存（`304` 零额度消耗）、Search API 串行节流队列与限流自动回退，多仓库批量扫描同样稳定省额度。
- **降噪过滤与扫描策略**：支持按仓库开关「仅看已合并 PR」「忽略 Bot 自动提交」「忽略 docs/chore/ci 杂项」，并可区分「参与全量扫描」与「仅手动按需扫描」。

### 4. 发现流行：双榜单模式（Trending）
- **官方趋势（Official Trending）**：内置服务端解析 GitHub 官方 `github.com/trending` 榜单（含 20 分钟缓存），支持 **今日 / 本周 / 本月** 与编程语言筛选，并展示周期内新增 Star 数。
- **新创热榜（New Repos）**：基于 GitHub Search API 发掘近期新创建且高增速的潜力项目，提供 **近 3 天热飙 / 本周新星 / 本月流行** 三个时间维度。
- 任意榜单项目均可点击直接阅读 README、一键打星标、加入画廊并归类或开启雷达追踪。

### 5. 全局快捷搜索与全站检索（`Ctrl / Cmd + K`）
- **本地瞬时检索**：任意界面按下 `Ctrl/Cmd + K`，优先检索「我的星标」仓库，并同步匹配已收藏仓库、我的仓库、分类以及**个人备注正文**（高亮展示备注命中片段）。
- **GitHub 全站搜索**：在 `Ctrl/Cmd + K` 或「添加仓库」弹窗中均可直接按关键词检索全站 GitHub 仓库（同样支持粘贴仓库链接或 `owner/repo`），一键预览详情或收藏入库。

### 6. 应用内沉浸预览与个人备注（Repo Detail & Notes）
- **实时阅读 README / Releases / Commits**：内置 Markdown 与 GFM 渲染，自动修正相对路径图片与链接，未登录状态下自动回退至 `raw.githubusercontent.com` 节省 API 额度。
- **个人备注（纯 Markdown，无状态标签）**：详情页内置「个人备注」标签页，支持 Markdown 编辑与实时预览（`Ctrl/Cmd + Enter` 快捷保存），清空备注时提供二次确认弹窗防误删，用于记录收藏原因、踩坑记录或部署参数；有备注的仓库在卡片与列表展示克制标识并接入 `Ctrl/Cmd + K` 搜索。
- **高频快捷操作栏**：右上角支持一键**星标**与**刷新统计**；主操作栏支持**在 GitHub 打开**、**小窗打开**（右侧复用独立伴随小窗）、**复制链接**、一键**雷达追踪**与紧凑的**归类多选下拉菜单**。

### 7. 隐私优先与双文件私有 Gist 跨设备同步
- **零自建数据库**：不收集、不托管用户令牌、大模型 API Key 或仓库数据。GitHub Access Token 与 BYOK 大模型配置均仅存储于当前设备的浏览器 `localStorage`，**大模型 API Key 绝不上传至 Gist 或服务端**。
- **私有 Gist 双文件拆存与冲突保护**：你的分类体系、自定义匹配规则、我的星标、个人备注、手动收藏与雷达规则同步至私有 Gist 的 `github-repo-gallery-data.json`；AI 挖掘的关系图谱快照则独立存放于同一 Gist 的 `github-repo-gallery-graph.json`，避免日常高频配置同步被大体积图谱拖慢；推送前自动通过 ETag 检测其他设备改动，无实质冲突时自动字段级合并，存在同项冲突时弹出清晰选择框避免覆盖。
- **本地 JSON 备份**：随时导出/导入完整配置 JSON 文件。
- **双模式认证**：推荐免 `Client Secret` 的 **GitHub OAuth Device Flow** 一键登录，也支持直接填写 Personal Access Token（PAT）。

---

## 技术栈与架构

| 层级 | 选型与说明 |
| --- | --- |
| **前端框架** | React 19 + TypeScript 5.8 + Vite 6 |
| **样式与图标** | Tailwind CSS v4 + CSS 变量主题系统（浅色 / 深色）+ Lucide React |
| **关系图谱渲染** | `force-graph`（HTML5 Canvas 2D + `d3-force`）+ 本地规则引擎 + BYOK OpenAI 兼容 LLM 语义挖掘 |
| **文档渲染** | `react-markdown` + `remark-gfm` + `rehype-raw` + `rehype-sanitize` |
| **轻量服务端** | 零外部依赖的原生 Node.js 22 HTTP 服务（`server.js`），同时托管静态构建产物与轻量无状态代理接口 |
| **数据持久化** | 浏览器 `IndexedDB`（仓库元数据与 AI 图谱快照）+ `localStorage` + GitHub 私有 Gist 双文件智能同步 + JSON 导入导出 |

### 内置服务端接口（`server.js`）

| 路由 | 方法 | 用途 |
| --- | --- | --- |
| `/api/health` | `GET` | 服务健康检查 |
| `/api/trending` | `GET` | 解析 GitHub 官方 Trending 榜单（支持 `since=daily\|weekly\|monthly`、`language`，内置 20 分钟缓存） |
| `/api/llm-proxy` | `POST` | 可选的无状态大模型 CORS 转发代理（生产环境强制校验公网 HTTPS 与 `/chat/completions` 路径，绝不持久化 Key） |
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
├── server.js                      # 零依赖 Node.js 生产服务器（静态托管 + OAuth 代理 + 官方趋势缓存 + 可选 LLM 代理）
├── Dockerfile                     # 多阶段容器构建配置
├── .env.example                   # 环境变量配置示例
└── src/
    ├── App.tsx                    # 主布局、路由视图切换与快捷键绑定
    ├── components/
    │   ├── Sidebar.tsx            # 左侧导航、关系图谱入口、分类列表与更新雷达未读徽标
    │   ├── HeaderBar.tsx          # 视图切换、筛选排序、添加仓库与一键智能分类入口
    │   ├── GraphView.tsx          # 仓库关系图谱画布（force-graph 力导向、三档疏密滑块、微岛筛选与右侧关联面板）
    │   ├── FilterDropdown.tsx     # 通用定制下拉选择器（支持前置图标与分类/关系色点）
    │   ├── RepoCard.tsx           # 仓库卡片与列表项组件（含贴合圆角的分类弧形包边与选中态指示）
    │   ├── RepoDetailPanel.tsx    # 详情面板（README / Releases / Commits / 个人备注 / 归类下拉）
    │   ├── RepoDetailDrawer.tsx   # 居中详情阅读弹窗容器
    │   ├── ConfirmModal.tsx       # 统一二次确认弹窗（移出画廊、清空备注、删除分类等）
    │   ├── TrendingView.tsx       # 发现流行（官方趋势 + 新创热榜双模式）
    │   ├── RadarView.tsx          # 更新雷达动态中心
    │   ├── WatchRuleModal.tsx     # 雷达追踪规则、关键词、降噪过滤与扫描策略弹窗
    │   ├── AutoClassifyModal.tsx  # 一键智能分类预览、纠偏反哺与批量应用弹窗
    │   ├── CommandSearch.tsx      # Ctrl/Cmd + K 全局快捷搜索（含备注检索与 GitHub 全站搜索）
    │   ├── AddRepoModal.tsx       # 添加仓库弹窗（支持链接、owner/repo 与全站关键词搜索）
    │   ├── CategoryModal.tsx      # 分类管理与自定义匹配关键词弹窗
    │   ├── SyncConflictModal.tsx  # 私有 Gist 多设备同步冲突解决弹窗
    │   └── SettingsModal.tsx      # GitHub 登录、Gist 同步、本地备份与 BYOK 大模型配置（含连接测试）
    ├── services/
    │   ├── githubApi.ts           # GitHub REST / Search API 封装、ETag 缓存与节流队列
    │   ├── githubOAuth.ts         # GitHub OAuth Device Flow 与传统回调认证
    │   ├── gistSync.ts            # 私有 Gist 双文件同步（主配置 + 独立关系图谱）、变更检测与智能合并
    │   ├── localGraphBuilder.ts   # 本地零成本仓库关系推断引擎（笔记互链、同作者、生态识别、TF-IDF 相似度）
    │   ├── llmGraphService.ts     # BYOK 大模型关系挖掘服务（全局目录聚焦分批、孤立点补漏、思考模型适配与增量更新）
    │   └── radarScan.ts           # 更新雷达扫描引擎（Release / Commit / PR 检索与降噪过滤）
    ├── store/
    │   └── useGalleryStore.tsx    # 全局状态管理、AI 图谱生命周期与本地持久化
    ├── utils/
    │   ├── autoClassify.ts        # 多维度智能分类规则、自定义关键词与纠偏提取引擎
    │   ├── repoCacheDb.ts         # 零依赖 IndexedDB 异步存储（仓库元数据缓存 + AI 图谱快照）
    │   └── format.ts              # 格式化与伴随小窗工具函数
    ├── data/
    │   └── starterRepos.ts        # 默认分类与 60 个预置精选仓库（含 8 枚示例星标）
    └── types/
        └── github.ts              # TypeScript 类型定义
```

---

## 开源协议

本项目基于 [Apache License 2.0](./LICENSE) 协议开源。

---

## 说明与致谢

- 登录后使用你自己的 GitHub 账号凭据访问 GitHub REST API（每小时 5,000 次请求额度，Search API 每分钟 30 次额度），日常整理与雷达扫描完全充裕。
- 欢迎提出 Issue 或 PR 一起完善体验。
