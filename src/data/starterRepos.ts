import type { Category, GitHubRepo } from '../types/github';

export const STARTER_PACK_VERSION = 3;

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-ai-agent', name: 'AI 与 Agent', color: 'lavender', createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat-llm-infra', name: '大模型与推理', color: 'sky', createdAt: '2026-01-02T00:00:00.000Z' },
  { id: 'cat-ml', name: '机器学习', color: 'coral', createdAt: '2026-01-02T12:00:00.000Z' },
  { id: 'cat-multimodal', name: '多模态与语音视觉', color: 'rose', createdAt: '2026-01-03T00:00:00.000Z' },
  { id: 'cat-rag-data', name: 'RAG 与数据', color: 'moss', createdAt: '2026-01-04T00:00:00.000Z' },
  { id: 'cat-frontend', name: '界面与前端', color: 'sage', createdAt: '2026-01-05T00:00:00.000Z' },
  { id: 'cat-dev', name: '开发框架与后端', color: 'oat', createdAt: '2026-01-06T00:00:00.000Z' },
  { id: 'cat-tools', name: '效率与工具', color: 'mist', createdAt: '2026-01-07T00:00:00.000Z' },
  { id: 'cat-learning', name: '学习与精选', color: 'amber', createdAt: '2026-01-08T00:00:00.000Z' },
];

interface StarterRepoSeed {
  full_name: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks?: number;
  topics: string[];
  categories: string[];
  favorite?: boolean;
  pushedHoursAgo: number;
  avatarUrl?: string;
  homepage?: string | null;
  licenseSpdx?: string;
}

function deterministicId(fullName: string): number {
  let hash = 2166136261;
  for (let i = 0; i < fullName.length; i += 1) {
    hash ^= fullName.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 100001;
}

const BASE_TIMESTAMP_MS = Date.parse('2027-01-01T10:30:00Z');

function buildStarterRepo(seed: StarterRepoSeed): GitHubRepo {
  const [owner, name] = seed.full_name.split('/');
  const pushedIso = new Date(BASE_TIMESTAMP_MS - seed.pushedHoursAgo * 3600 * 1000).toISOString();
  const createdIso = '2023-06-15T08:00:00Z';

  return {
    id: deterministicId(seed.full_name.toLowerCase()),
    full_name: seed.full_name,
    name,
    owner: {
      login: owner,
      avatar_url: seed.avatarUrl || `https://github.com/${owner}.png?size=96`,
      html_url: `https://github.com/${owner}`,
    },
    html_url: `https://github.com/${seed.full_name}`,
    description: seed.description,
    language: seed.language,
    stargazers_count: seed.stars,
    forks_count: seed.forks ?? Math.max(40, Math.round(seed.stars * 0.085)),
    open_issues_count: Math.max(12, Math.round(seed.stars * 0.006)),
    topics: seed.topics,
    private: false,
    archived: false,
    fork: false,
    default_branch: 'main',
    homepage: seed.homepage ?? null,
    pushed_at: pushedIso,
    updated_at: pushedIso,
    created_at: createdIso,
    clone_url: `https://github.com/${seed.full_name}.git`,
    license: seed.licenseSpdx
      ? { spdx_id: seed.licenseSpdx, name: `${seed.licenseSpdx} License` }
      : { spdx_id: 'MIT', name: 'MIT License' },
  };
}

const STARTER_SEEDS: StarterRepoSeed[] = [
  // Batch 1 (20 repos)
  {
    full_name: 'stablyai/orca',
    description:
      'Orca lets you run a fleet of bots with your own subscription (e.g. Claude Code, Grok, Agy, Codex). Available on desktop, mobile and remote runtime.',
    language: 'TypeScript',
    stars: 228400,
    topics: ['ade', 'agent-ide', 'coding-agent', 'orchestration'],
    categories: ['cat-ai-agent'],
    favorite: true,
    pushedHoursAgo: 0.1,
  },
  {
    full_name: 'anomalyco/blood',
    description: 'A stupidly fast language for building anything.',
    language: 'C',
    stars: 32800,
    topics: ['blood', 'cli', 'programming-language', 'compiler'],
    categories: ['cat-dev'],
    pushedHoursAgo: 0.15,
  },
  {
    full_name: 'openclaw/openclaw',
    description: 'The AI that really does things. Any OS. Any Platform. The lobster way. 🦞',
    language: 'TypeScript',
    stars: 397200,
    topics: ['ai', 'assistant', 'agent', 'automation'],
    categories: ['cat-ai-agent'],
    pushedHoursAgo: 0.2,
  },
  {
    full_name: 'anomalyco/opencode',
    description: 'The open source coding agent.',
    language: 'Rust',
    stars: 238400,
    topics: ['coding-agent', 'ai-agent', 'cli', 'terminal'],
    categories: ['cat-ai-agent'],
    pushedHoursAgo: 0.25,
  },
  {
    full_name: 'ollama/ollama',
    description:
      'Get up and running with Inkling, Kimi, GLM, MiniMax, DeepSeek, gpt-oss, Qwen, Gemma and other models.',
    language: 'Go',
    stars: 192100,
    topics: ['deepseek', 'gemma', 'llm', 'local-llm', 'inference'],
    categories: ['cat-llm-infra'],
    pushedHoursAgo: 0.3,
  },
  {
    full_name: 'langbot-app/LangBot',
    description:
      'AI agents that work in your chats - 让 AI 在对话里干活 / Workflow、Agent、Knowledge、Plugins / Bots for Discord / Slack / LINE / Telegram / WeChat(企业微信, 企微智能机器人, 公众号) / 飞书 / 钉钉',
    language: 'Python',
    stars: 28300,
    topics: ['agent', 'coze', 'chatbot', 'workflow', 'plugins'],
    categories: ['cat-ai-agent'],
    pushedHoursAgo: 0.4,
  },
  {
    full_name: 'infiniflow/ragflow',
    description:
      'RAGFlow is an agent-native database: a Retrieval-Augmented Generation (RAG) engine that grew into context infrastructure.',
    language: 'Go',
    stars: 97500,
    topics: ['agent-harness', 'rag', 'knowledge-base', 'retrieval'],
    categories: ['cat-ai-agent', 'cat-rag-data'],
    pushedHoursAgo: 0.75,
  },
  {
    full_name: 'gofiber/fiber',
    description: '⚡️ Express inspired web framework written in Go',
    language: 'Go',
    stars: 41300,
    topics: ['express', 'expressjs', 'web-framework', 'go'],
    categories: ['cat-dev'],
    pushedHoursAgo: 0.85,
  },
  {
    full_name: 'ggml-org/llama.cpp',
    description: 'LLM inference in C/C++',
    language: 'C++',
    stars: 141500,
    topics: ['ggml', 'llm', 'inference', 'quantization'],
    categories: ['cat-llm-infra'],
    pushedHoursAgo: 0.9,
  },
  {
    full_name: 'pdm-project/pdm',
    description: 'A modern Python package and dependency manager supporting the latest PEP standards',
    language: 'Python',
    stars: 8700,
    topics: ['hacktoberfest', 'python', 'package-manager', 'pep'],
    categories: ['cat-tools', 'cat-dev'],
    pushedHoursAgo: 0.95,
  },
  {
    full_name: 'kenn-io/agentsview',
    description:
      'Local-first session search, analytics, insights, and token use statistics for coding agents, supporting Claude Code, Codex, and more than 50 other agents.',
    language: 'Go',
    stars: 6800,
    topics: ['coding-agent', 'claude-code', 'analytics', 'session-search'],
    categories: ['cat-tools', 'cat-ai-agent'],
    pushedHoursAgo: 1,
  },
  {
    full_name: 'opendatalab/MinerU',
    description:
      'Transforms complex documents like PDFs and Office docs into LLM-ready markdown/JSON for your Agentic workflows.',
    language: 'Python',
    stars: 90600,
    topics: ['ai4science', 'pdf-parser', 'ocr', 'markdown', 'document-parsing'],
    categories: ['cat-multimodal', 'cat-rag-data'],
    favorite: true,
    pushedHoursAgo: 2,
  },
  {
    full_name: 'agno-agi/agno',
    description: 'The proactive agent platform',
    language: 'Python',
    stars: 43700,
    topics: ['agents', 'ai', 'agent-framework', 'multi-agent'],
    categories: ['cat-ai-agent'],
    pushedHoursAgo: 3,
  },
  {
    full_name: 'openai/math',
    description: null,
    language: 'Lean',
    stars: 22500,
    topics: ['lean', 'formal-math', 'reasoning', 'theorem-proving'],
    categories: ['cat-llm-infra', 'cat-learning'],
    pushedHoursAgo: 4,
  },
  {
    full_name: 'simonlin1212/a-stock-data',
    description:
      'A股全栈数据工具包：行情K线(含北交所)·全市场快照·逐笔·研报·信号·资金面·新闻·财务·公告·打板·期权·舆情·宏观(CPI/GDP/M2)·期货大宗·事件驱动·可转债·公募基金 | 16层·106端点·37数据源·除iwencai外免Key',
    language: 'Python',
    stars: 12900,
    topics: ['a-share', 'stock-data', 'quant', 'finance'],
    categories: ['cat-tools', 'cat-rag-data'],
    pushedHoursAgo: 4.1,
  },
  {
    full_name: 'pandas-dev/pandas',
    description:
      'Flexible and powerful data analysis / manipulation library for Python, providing labeled data structures similar to R data.frame objects, statistical functions, and much more',
    language: 'Python',
    stars: 51100,
    topics: ['alignment', 'data-analysis', 'dataframe', 'python'],
    categories: ['cat-rag-data'],
    pushedHoursAgo: 4.2,
  },
  {
    full_name: 'earendil-works/pi',
    description: 'AI agent toolkit: unified LLM API, agent loop, TUI, coding agent CLI',
    language: 'TypeScript',
    stars: 38600,
    topics: ['coding-agent', 'ai-agent', 'tui', 'llm-api'],
    categories: ['cat-ai-agent'],
    favorite: true,
    pushedHoursAgo: 4.5,
  },
  {
    full_name: 'cathrynlavery/diagram-design',
    description:
      'Editorial diagram design for Claude Code, Codex, GitHub Copilot, Cursor, Factory Droid, Qoder, and Pi. 54 diagram types. Self-contained HTML + SVG. No shadows. No Mermaid slop.',
    language: 'TypeScript',
    stars: 14200,
    topics: ['diagram', 'svg', 'ai-skills', 'claude-code'],
    categories: ['cat-ai-agent', 'cat-frontend'],
    pushedHoursAgo: 4.8,
  },
  {
    full_name: 'firecrawl/firecrawl',
    description:
      'Firecrawl is the knowledge infrastructure to make your agents smarter. It connects your agents to the web, and to Alexandria, our library of everything else.',
    language: 'TypeScript',
    stars: 62400,
    topics: ['web-scraping', 'rag', 'ai-agent', 'crawler', 'markdown'],
    categories: ['cat-rag-data', 'cat-ai-agent'],
    pushedHoursAgo: 5,
  },
  {
    full_name: 'vllm-project/vllm',
    description: 'A high-throughput and memory-efficient inference and serving engine for LLMs',
    language: 'Python',
    stars: 71500,
    topics: ['llm', 'inference', 'serving', 'pytorch', 'paged-attention'],
    categories: ['cat-llm-infra'],
    favorite: true,
    pushedHoursAgo: 5.5,
    licenseSpdx: 'Apache-2.0',
  },

  // Batch 2 (20 repos)
  {
    full_name: 'QuentinFuxa/WhisperLiveKit',
    description:
      'Real-time, local speech-to-text with streaming ASR, speaker diarization, translation, and OpenAI/Deepgram-compatible APIs.',
    language: 'Python',
    stars: 11500,
    topics: ['automatic-speech-recognition', 'fastapi', 'whisper', 'streaming-asr'],
    categories: ['cat-multimodal'],
    pushedHoursAgo: 6,
  },
  {
    full_name: 'NVIDIA/auto-ontology',
    description:
      'Auto Ontology is a Python framework for building semantic, graph-based reasoning layers over data. It enables deterministic query generation, better context retrieval, and more explainable AI for agentic systems.',
    language: 'Python',
    stars: 21200,
    topics: ['ontology', 'knowledge-graph', 'graphrag', 'semantic-reasoning'],
    categories: ['cat-rag-data'],
    favorite: true,
    pushedHoursAgo: 7,
    licenseSpdx: 'Apache-2.0',
  },
  {
    full_name: 'HKUDS/LightRAG',
    description: '[EMNLP2025] LightRAG: Simple and Fast Retrieval-Augmented Generation',
    language: 'Python',
    stars: 41400,
    topics: ['docling', 'genai', 'rag', 'graphrag', 'knowledge-graph'],
    categories: ['cat-rag-data'],
    favorite: true,
    pushedHoursAgo: 8,
  },
  {
    full_name: 'zauberzeug/nicegui',
    description: 'Create web-based user interfaces with Python. The nice way.',
    language: 'Python',
    stars: 16400,
    topics: ['frontend', 'gui', 'python-ui', 'web-ui'],
    categories: ['cat-frontend'],
    pushedHoursAgo: 9,
  },
  {
    full_name: 'agegr/pi-web',
    description: 'Web UI for the pi coding agent',
    language: 'TypeScript',
    stars: 9900,
    topics: ['pi', 'coding-agent', 'web-ui', 'ai-agent'],
    categories: ['cat-frontend', 'cat-ai-agent'],
    pushedHoursAgo: 11,
  },
  {
    full_name: 'xorbitsai/inference',
    description:
      'Open-source inference platform for language, vision, embedding, reranking, image, audio, video, decision, and 3D models. Deploy with multiple engines across heterogeneous hardware, from a single laptop to distributed clusters.',
    language: 'Python',
    stars: 9800,
    topics: ['artificial-intelligence', 'diffusers', 'inference', 'llm-serving'],
    categories: ['cat-llm-infra'],
    pushedHoursAgo: 11.2,
    licenseSpdx: 'Apache-2.0',
  },
  {
    full_name: 'hiyouga/LlamaFactory',
    description: 'Unified Efficient Fine-Tuning of 100+ LLMs & VLMs (ACL 2024)',
    language: 'Python',
    stars: 76800,
    topics: ['agent', 'ai', 'fine-tuning', 'lora', 'llm'],
    categories: ['cat-llm-infra'],
    pushedHoursAgo: 11.5,
    licenseSpdx: 'Apache-2.0',
  },
  {
    full_name: 'google/adk-python',
    description:
      'An open-source, code-first Python toolkit for building, evaluating, and deploying sophisticated AI agents with flexibility and control.',
    language: 'Python',
    stars: 22900,
    topics: ['agent', 'agentic', 'ai-agent', 'evaluation'],
    categories: ['cat-ai-agent'],
    pushedHoursAgo: 12,
    licenseSpdx: 'Apache-2.0',
  },
  {
    full_name: 'ultralytics/yolov5',
    description:
      'Ultralytics YOLOv5 in PyTorch for object detection, instance segmentation, classification, training, and export.',
    language: 'Python',
    stars: 58400,
    topics: ['computer-vision', 'coreml', 'object-detection', 'pytorch'],
    categories: ['cat-multimodal', 'cat-ml'],
    pushedHoursAgo: 13,
  },
  {
    full_name: 'kvcache-ai/ktransformers',
    description:
      'A Flexible Framework for Experiencing Heterogeneous LLM Inference/Fine-tune Optimizations',
    language: 'Python',
    stars: 19800,
    topics: ['llm', 'inference', 'heterogeneous', 'deepseek', 'kvcache'],
    categories: ['cat-llm-infra'],
    pushedHoursAgo: 18,
    licenseSpdx: 'Apache-2.0',
  },
  {
    full_name: 'linshenkx/prompt-optimizer',
    description: 'An AI prompt optimizer for writing better prompts and getting better AI results.',
    language: 'TypeScript',
    stars: 44300,
    topics: ['ai-prompts', 'prompt-engineering', 'llm-tools'],
    categories: ['cat-tools', 'cat-ai-agent'],
    pushedHoursAgo: 18.2,
  },
  {
    full_name: 'lucide-icons/lucide',
    description: 'Beautiful & consistent icon toolkit made by the community.',
    language: 'TypeScript',
    stars: 16200,
    forks: 720,
    topics: ['icons', 'svg', 'ui', 'design-system'],
    categories: ['cat-frontend'],
    pushedHoursAgo: 18.5,
    avatarUrl: 'https://avatars.githubusercontent.com/u/66879934?v=4',
    homepage: 'https://lucide.dev',
    licenseSpdx: 'ISC',
  },
  {
    full_name: 'reflex-dev/reflex',
    description: '🕸️ Web apps in pure Python 🐍',
    language: 'Python',
    stars: 29100,
    topics: ['dashboard', 'python-ui', 'web-framework', 'frontend'],
    categories: ['cat-frontend', 'cat-dev'],
    pushedHoursAgo: 21,
    licenseSpdx: 'Apache-2.0',
  },
  {
    full_name: 'biomejs/biome',
    description: 'A toolchain for web projects, aimed to provide functionalities to maintain them.',
    language: 'Rust',
    stars: 18400,
    forks: 610,
    topics: ['formatter', 'linter', 'rust', 'toolchain', 'frontend'],
    categories: ['cat-tools', 'cat-dev'],
    pushedHoursAgo: 22,
    avatarUrl: 'https://avatars.githubusercontent.com/u/142899036?v=4',
    homepage: 'https://biomejs.dev',
  },
  {
    full_name: 'OpenBMB/MiniCPM-o',
    description: 'See, listen, and speak while thinking and acting.',
    language: 'Python',
    stars: 28100,
    topics: ['minicpm', 'multimodal', 'vlm', 'speech', 'omni-model'],
    categories: ['cat-llm-infra', 'cat-multimodal'],
    pushedHoursAgo: 24,
    licenseSpdx: 'Apache-2.0',
  },
  {
    full_name: 'gleam-lang/gleam',
    description: '⭐️ A friendly language for building type-safe, scalable systems!',
    language: 'Rust',
    stars: 22200,
    topics: ['compiler', 'erlang', 'programming-language', 'type-safe'],
    categories: ['cat-dev'],
    pushedHoursAgo: 25,
    licenseSpdx: 'Apache-2.0',
  },
  {
    full_name: 'jackwener/OpenCLI',
    description: 'Make Any Website your CLI & automate your logged-in Chrome for AI agents.',
    language: 'TypeScript',
    stars: 15600,
    topics: ['cli', 'browser-automation', 'ai-agent', 'chrome'],
    categories: ['cat-ai-agent', 'cat-tools'],
    pushedHoursAgo: 26,
  },
  {
    full_name: 'jackwener/bilibili-cli',
    description: 'A CLI for Bilibili — browse videos, users, search, and feeds from the terminal.',
    language: 'Python',
    stars: 6400,
    topics: ['cli', 'bilibili', 'terminal'],
    categories: ['cat-tools'],
    pushedHoursAgo: 27,
  },
  {
    full_name: 'tauri-apps/tauri',
    description:
      'Build smaller, faster, and more secure desktop and mobile applications with a web frontend.',
    language: 'Rust',
    stars: 91200,
    forks: 2800,
    topics: ['rust', 'desktop', 'webview', 'cross-platform'],
    categories: ['cat-dev'],
    pushedHoursAgo: 28,
    avatarUrl: 'https://avatars.githubusercontent.com/u/54536011?v=4',
    homepage: 'https://v2.tauri.app',
    licenseSpdx: 'Apache-2.0',
  },
  {
    full_name: 'flet-dev/flet',
    description:
      'Build realtime web, mobile and desktop apps in Python only. No frontend experience required.',
    language: 'Python',
    stars: 15800,
    topics: ['flutter', 'python-ui', 'gui', 'cross-platform'],
    categories: ['cat-frontend', 'cat-dev'],
    pushedHoursAgo: 29,
    licenseSpdx: 'Apache-2.0',
  },

  // Batch 3 (20 repos)
  {
    full_name: 'locustio/locust',
    description: 'Write scalable load tests in plain Python 🚗💨',
    language: 'Python',
    stars: 28400,
    topics: ['benchmarking', 'load-testing', 'python', 'performance'],
    categories: ['cat-tools', 'cat-dev'],
    pushedHoursAgo: 30,
  },
  {
    full_name: 'vitejs/vite',
    description: 'Next generation frontend tooling. It is fast!',
    language: 'TypeScript',
    stars: 72400,
    forks: 6600,
    topics: ['frontend', 'build-tool', 'hmr', 'vite'],
    categories: ['cat-frontend', 'cat-dev'],
    pushedHoursAgo: 31,
    avatarUrl: 'https://avatars.githubusercontent.com/u/65625612?v=4',
    homepage: 'https://vite.dev',
  },
  {
    full_name: 'Jeffallan/claude-skills',
    description:
      '71 Specialized Skills for Full-Stack Developers. Transform Claude Code into your expert pair programmer.',
    language: 'Python',
    stars: 12900,
    topics: ['ai-agents', 'claude', 'claude-code', 'ai-skills'],
    categories: ['cat-ai-agent'],
    pushedHoursAgo: 32,
  },
  {
    full_name: 'ChatGPTNextWeb/NextChat',
    description:
      '✨ Zero-config AI chat assistant. No API key needed — sign up and instantly chat with GPT-5, Claude 4, Gemini 2.5, DeepSeek & 100+ top models.',
    language: 'TypeScript',
    stars: 89000,
    topics: ['calclaude', 'ai-chat', 'nextjs', 'web-ui'],
    categories: ['cat-frontend', 'cat-ai-agent'],
    pushedHoursAgo: 34,
  },
  {
    full_name: 'tailwindlabs/tailwindcss',
    description: 'A utility-first CSS framework for rapid UI development.',
    language: 'TypeScript',
    stars: 87300,
    forks: 4480,
    topics: ['css', 'design-system', 'tailwindcss', 'frontend'],
    categories: ['cat-frontend'],
    pushedHoursAgo: 48,
    avatarUrl: 'https://avatars.githubusercontent.com/u/67109815?v=4',
    homepage: 'https://tailwindcss.com',
  },
  {
    full_name: 'modelscope/modelscope',
    description: 'ModelScope: bring the notion of Model-as-a-Service to life.',
    language: 'Python',
    stars: 9300,
    topics: ['cv', 'deep-learning', 'model-hub', 'llm'],
    categories: ['cat-llm-infra'],
    pushedHoursAgo: 49,
    licenseSpdx: 'Apache-2.0',
  },
  {
    full_name: 'deepseek-ai/deepseek-harness',
    description: 'DeepSeek Harness: Everything is a Plugin.',
    language: 'TypeScript',
    stars: 303400,
    topics: ['ai-agents', 'cordis', 'plugin', 'agent-harness'],
    categories: ['cat-ai-agent'],
    pushedHoursAgo: 50,
  },
  {
    full_name: 'nextlevelbuilder/ui-ux-pro-max-skill',
    description:
      'An AI skill that provides design intelligence for building professional UI/UX across multiple platforms.',
    language: 'Python',
    stars: 177400,
    topics: ['ai-skills', 'ui-ux', 'design-system', 'frontend'],
    categories: ['cat-frontend', 'cat-ai-agent'],
    pushedHoursAgo: 51,
  },
  {
    full_name: 'coleifer/peewee',
    description: 'a small, expressive orm -- supports postgresql, mysql, sqlite, now with asyncio',
    language: 'Python',
    stars: 12000,
    topics: ['dank', 'orm', 'sqlite', 'postgresql'],
    categories: ['cat-dev'],
    pushedHoursAgo: 72,
  },
  {
    full_name: 'mattpocock/skills',
    description: 'Skills for Real Engineers. Straight from my .agents directory.',
    language: 'Shell',
    stars: 363700,
    topics: ['ai-skills', 'claude-code', 'coding-agent', 'engineering'],
    categories: ['cat-ai-agent'],
    favorite: true,
    pushedHoursAgo: 73,
  },
  {
    full_name: 'excalidraw/excalidraw',
    description: 'Virtual whiteboard for sketching hand-drawn like diagrams.',
    language: 'TypeScript',
    stars: 97500,
    forks: 9600,
    topics: ['whiteboard', 'diagram', 'canvas', 'collaboration'],
    categories: ['cat-tools'],
    pushedHoursAgo: 74,
    avatarUrl: 'https://avatars.githubusercontent.com/u/59452120?v=4',
    homepage: 'https://excalidraw.com',
  },
  {
    full_name: 'Panniantong/Agent-Reach',
    description:
      'Give your AI agent eyes to see the entire internet. Read & search Twitter, Reddit, YouTube, GitHub, Bilibili, XiaoHongShu — one CLI, zero API fees.',
    language: 'Python',
    stars: 131800,
    topics: ['agent-infrastructure', 'web-search', 'cli', 'ai-agent'],
    categories: ['cat-tools', 'cat-ai-agent'],
    pushedHoursAgo: 75,
  },
  {
    full_name: 'openinterpreter/openinterpreter',
    description:
      'Free, open-source AI agent for your desktop and terminal. An alternative to Claude Cowork and ChatGPT Work that runs open models through OpenRouter, local models, or your own provider.',
    language: 'Rust',
    stars: 69200,
    topics: ['acp', 'coding-agent', 'ai-agent', 'terminal'],
    categories: ['cat-ai-agent'],
    pushedHoursAgo: 76,
  },
  {
    full_name: 'practical-tutorials/project-based-learning',
    description: 'Curated list of project-based tutorials',
    language: 'Python',
    stars: 292800,
    topics: ['beginner-project', 'cpp', 'tutorials', 'learning'],
    categories: ['cat-learning'],
    pushedHoursAgo: 77,
  },
  {
    full_name: 'Anduin2017/HowToCook',
    description: "Programmer's guide about how to cook at home.",
    language: null,
    stars: 105200,
    topics: ['chinese', 'cookbook', 'cooking'],
    categories: ['cat-learning'],
    pushedHoursAgo: 78,
  },
  {
    full_name: 'eip-work/kuboard-press',
    description:
      'Kuboard v4 官方文档（zh/en 双语）：Kuboard 是基于 Kubernetes 的微服务管理界面。本仓库为 v4 版本文档站源码，包含安装升级、集群管理、工作负载、网络、存储、Kuboard MCP 等。',
    language: 'JavaScript',
    stars: 25300,
    topics: ['docker', 'kubernetes', 'documentation', 'mcp'],
    categories: ['cat-dev', 'cat-learning'],
    pushedHoursAgo: 96,
  },
  {
    full_name: 'microsoft/graphrag',
    description: 'A modular graph-based Retrieval-Augmented Generation (RAG) system',
    language: 'Python',
    stars: 31500,
    topics: ['graphrag', 'rag', 'knowledge-graph', 'llm'],
    categories: ['cat-rag-data'],
    favorite: true,
    pushedHoursAgo: 98,
  },
  {
    full_name: '521xueweihan/HelloGitHub',
    description:
      ':octocat: 分享 GitHub 上有趣、入门级的开源项目。Share interesting, entry-level open source projects on GitHub.',
    language: 'Python',
    stars: 118400,
    topics: ['awesome', 'open-source', 'learning', 'monthly'],
    categories: ['cat-learning'],
    pushedHoursAgo: 100,
  },
  {
    full_name: 'docmd-io/docmd',
    description:
      'Documentation compiler for humans and AI agents. One Markdown source to website, search, AI context, and knowledge formats together.',
    language: 'JavaScript',
    stars: 8400,
    topics: ['documentation', 'markdown', 'ai-context', 'compiler'],
    categories: ['cat-dev', 'cat-tools'],
    pushedHoursAgo: 102,
  },
  {
    full_name: 'public-apis/public-apis',
    description: 'A collective list of free APIs',
    language: 'Python',
    stars: 342000,
    topics: ['api', 'awesome', 'free-apis', 'learning'],
    categories: ['cat-learning', 'cat-dev'],
    pushedHoursAgo: 104,
  },
];

export const STARTER_MANUAL_REPOS: string[] = STARTER_SEEDS.map((s) => s.full_name.toLowerCase());

export const STARTER_FAVORITE_REPOS: string[] = STARTER_SEEDS.filter((s) => s.favorite).map((s) =>
  s.full_name.toLowerCase()
);

export const STARTER_REPO_CATEGORIES: Record<string, string[]> = Object.fromEntries(
  STARTER_SEEDS.map((s) => [s.full_name.toLowerCase(), s.categories])
);

export const STARTER_REPO_CACHE: Record<string, GitHubRepo> = Object.fromEntries(
  STARTER_SEEDS.map((s) => [s.full_name.toLowerCase(), buildStarterRepo(s)])
);
