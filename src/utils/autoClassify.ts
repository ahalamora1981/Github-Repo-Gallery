import { DEFAULT_CATEGORIES } from '../data/starterRepos';
import type { Category, GitHubRepo } from '../types/github';

export interface ClassificationSuggestion {
  repo: GitHubRepo;
  categoryIds: string[];
  reason: string;
  confidence: 'high' | 'medium';
}

export interface AutoClassifyPlan {
  missingDefaultCategories: Category[];
  effectiveCategories: Category[];
  suggestions: ClassificationSuggestion[];
  unmatched: GitHubRepo[];
}

interface CategoryRule {
  categoryId: string;
  /** Keywords that match topics / name / description (case-insensitive) */
  strongTerms: string[];
  mediumTerms: string[];
  languages?: string[];
  /** Keywords to match user-created custom categories by name */
  nameAliases: string[];
}

/**
 * Curated high-precision classification map for well-known repositories
 * and repositories with sparse GitHub descriptions/topics.
 */
const CURATED_REPO_CATEGORIES: Record<string, { categories: string[]; reason: string }> = {
  'earendil-works/pi': { categories: ['cat-ai-agent'], reason: 'Coding Agent 工具套件' },
  'nvidia/auto-ontology': { categories: ['cat-rag-data'], reason: '语义本体与图谱推理框架' },
  'langbot-app/langbot': { categories: ['cat-ai-agent'], reason: '对话式 AI Agent 与机器人平台' },
  'infiniflow/ragflow': { categories: ['cat-rag-data', 'cat-ai-agent'], reason: 'Agent 原生 RAG 检索引擎' },
  'tencentcloudadp/youtu-graphrag': { categories: ['cat-rag-data'], reason: 'GraphRAG 图谱检索推理' },
  'android/skills': { categories: ['cat-ai-agent'], reason: 'Android 官方 AI Agent Skills' },
  'openai/math': { categories: ['cat-learning', 'cat-llm-infra'], reason: 'OpenAI 形式化数学推理仓库' },
  'anthropics/knowledge-work-plugins': { categories: ['cat-ai-agent'], reason: 'Claude Cowork 插件集' },
  'panniantong/agent-reach': { categories: ['cat-ai-agent', 'cat-tools'], reason: 'AI Agent 全网检索工具' },
  'stablyai/orca': { categories: ['cat-ai-agent'], reason: '多 Coding Agent 编排工具' },
  'bytebytegohq/system-design-101': { categories: ['cat-learning'], reason: '系统设计图解与面试指南' },
  'jayminwest/warren': { categories: ['cat-ai-agent'], reason: 'Coding Agent 编排与控制平面' },
  'deepseek-ai/deepseek-harness': { categories: ['cat-ai-agent'], reason: 'DeepSeek 插件化 Agent 框架' },
  'cathrynlavery/diagram-design': { categories: ['cat-ai-agent', 'cat-frontend'], reason: 'AI 绘图设计 Skill' },
  'agegr/pi-web': { categories: ['cat-ai-agent', 'cat-frontend'], reason: 'Pi Coding Agent Web 界面' },
  'zarazhangrui/frontend-slides': { categories: ['cat-ai-agent', 'cat-frontend'], reason: 'AI 前端幻灯片生成 Skill' },
  'kenn-io/agentsview': { categories: ['cat-ai-agent', 'cat-tools'], reason: 'Coding Agent 会话检索与分析' },
  'microsoft/cuawright': { categories: ['cat-ai-agent'], reason: '浏览器与桌面 CUA Agent 框架' },
  'simonlin1212/a-stock-data': { categories: ['cat-rag-data', 'cat-tools'], reason: 'A 股全栈数据工具包' },
  'docmd-io/docmd': { categories: ['cat-dev', 'cat-tools'], reason: '面向人类与 AI 的文档编译器' },
  'datawhalechina/hello-agents': { categories: ['cat-learning', 'cat-ai-agent'], reason: '从零构建智能体教程' },
  'voltagent/awesome-design-md': { categories: ['cat-frontend', 'cat-learning'], reason: '品牌设计系统 DESIGN.md 精选' },
  'ahalamora1981/douban-cli': { categories: ['cat-tools'], reason: '豆瓣命令行工具' },
  'jackwener/opencli': { categories: ['cat-ai-agent', 'cat-tools'], reason: '网页转 CLI 与 Agent 浏览器自动化' },
  'jackwener/bilibili-cli': { categories: ['cat-tools'], reason: 'B 站命令行工具' },
  'systran/faster-whisper': { categories: ['cat-multimodal'], reason: 'Whisper 高速语音转写' },
  'nextlevelbuilder/ui-ux-pro-max-skill': { categories: ['cat-ai-agent', 'cat-frontend'], reason: 'UI/UX 设计智能 Skill' },
  'jeffallan/claude-skills': { categories: ['cat-ai-agent'], reason: 'Claude Code 专业技能集' },
  'moonshotai/kimi-cli': { categories: ['cat-ai-agent'], reason: 'Kimi 命令行编码代理' },
  'openclaw/openclaw': { categories: ['cat-ai-agent'], reason: '跨平台个人 AI 助手' },
  'anomalyco/opencode': { categories: ['cat-ai-agent'], reason: '开源 Coding Agent' },
  'agno-agi/agno': { categories: ['cat-ai-agent'], reason: '主动式 AI Agent 平台' },
  'superdesigndev/superdesign': { categories: ['cat-ai-agent', 'cat-frontend'], reason: 'AI 产品设计 Agent' },
  'quentinfuxa/whisperlivekit': { categories: ['cat-multimodal'], reason: '本地实时流式语音识别' },
  'microsoft/poml': { categories: ['cat-ai-agent'], reason: 'Prompt 编排标记语言' },
  'microsoft/mcp-for-beginners': { categories: ['cat-learning', 'cat-ai-agent'], reason: 'MCP 官方入门课程' },
  'btjawa/bilitools': { categories: ['cat-tools'], reason: 'B 站实用工具箱' },
  'linshenkx/prompt-optimizer': { categories: ['cat-ai-agent', 'cat-tools'], reason: 'AI 提示词优化器' },
  'gofiber/fiber': { categories: ['cat-dev'], reason: 'Go 高性能 Web 框架' },
  'brandonstarxel/chunking_evaluation': { categories: ['cat-rag-data'], reason: 'RAG 文本分块评测工具' },
  'pyper-dev/pyper': { categories: ['cat-rag-data', 'cat-dev'], reason: 'Python 并发数据管道框架' },
  'anduin2017/howtocook': { categories: ['cat-learning'], reason: '程序员做饭指南' },
  'moonbitlang/moonbit-docs': { categories: ['cat-learning', 'cat-dev'], reason: 'MoonBit 编程语言文档' },
  'google/adk-python': { categories: ['cat-ai-agent'], reason: 'Google Agent 开发套件' },
  'kvcache-ai/ktransformers': { categories: ['cat-llm-infra'], reason: '异构大模型推理优化框架' },
  '521xueweihan/hellogithub': { categories: ['cat-learning'], reason: '精选开源项目月刊' },
  'xzs603/books': { categories: ['cat-learning'], reason: '技术电子书与学习资料' },
  'hkuds/lightrag': { categories: ['cat-rag-data'], reason: '轻量级图谱 RAG 框架' },
  'microsoft/tinytroupe': { categories: ['cat-ai-agent'], reason: '多智能体角色模拟框架' },
  'opendatalab/mineru': { categories: ['cat-rag-data', 'cat-multimodal'], reason: 'PDF/文档解析转 Markdown' },
  'pallets/flask': { categories: ['cat-dev'], reason: 'Python Web 微框架' },
  'pandas-dev/pandas': { categories: ['cat-rag-data'], reason: 'Python 核心数据分析库' },
  'ucas-haoranwei/got-ocr2.0': { categories: ['cat-multimodal'], reason: '端到端统一 OCR 模型' },
  'hiyouga/llamafactory': { categories: ['cat-llm-infra'], reason: '大模型统一高效微调框架' },
  'reflex-dev/reflex': { categories: ['cat-frontend', 'cat-dev'], reason: '纯 Python 全栈 Web 框架' },
  'microsoft/graphrag': { categories: ['cat-rag-data'], reason: '微软模块化 GraphRAG 系统' },
  'adithya-s-k/omniparse': { categories: ['cat-rag-data', 'cat-multimodal'], reason: '全格式文档与多媒体解析' },
  'mesop-dev/mesop': { categories: ['cat-frontend', 'cat-dev'], reason: 'Python 快速构建 AI Web UI' },
  'zai-org/glm-4': { categories: ['cat-llm-infra'], reason: 'GLM-4 开源大语言模型' },
  'jaidedai/easyocr': { categories: ['cat-multimodal'], reason: '多语言开箱即用 OCR' },
  '2noise/chattts': { categories: ['cat-multimodal'], reason: '对话场景生成式语音合成' },
  'flet-dev/flet': { categories: ['cat-frontend', 'cat-dev'], reason: 'Python 跨平台 Flutter UI 框架' },
  'openbmb/minicpm-o': { categories: ['cat-multimodal', 'cat-llm-infra'], reason: '端侧全模态大模型' },
  'firecrawl/firecrawl': { categories: ['cat-rag-data', 'cat-ai-agent'], reason: '面向 Agent 的网页抓取与知识设施' },
  'tyrrrz/youtubedownloader': { categories: ['cat-tools'], reason: 'YouTube 视频下载工具' },
  'gleam-lang/gleam': { categories: ['cat-dev'], reason: '类型安全的函数式编程语言' },
  'pdm-project/pdm': { categories: ['cat-tools', 'cat-dev'], reason: '现代 Python 包管理工具' },
  'astral-sh/rye': { categories: ['cat-tools', 'cat-dev'], reason: 'Python 工程与依赖管理工具' },
  'rust-unofficial/rust-practise-questions': { categories: ['cat-learning'], reason: 'Rust 练习题集' },
  'chatgptnextweb/nextchat': { categories: ['cat-ai-agent', 'cat-frontend'], reason: '跨平台 AI 对话客户端' },
  'pysimplegui/pysimplegui': { categories: ['cat-frontend'], reason: 'Python 桌面 GUI 框架' },
  'yangjianxin1/firefly': { categories: ['cat-llm-infra'], reason: '开源大模型微调训练框架' },
  'origin-brain/beat-ai': { categories: ['cat-learning'], reason: 'AI 与大模型原理入门教程' },
  'origin-brain/rust-by-practice': { categories: ['cat-learning'], reason: 'Rust 实战练习教程' },
  'sunface/rust-course': { categories: ['cat-learning'], reason: 'Rust 中文圣经教程' },
  'iam-veeramalla/azure-zero-to-hero': { categories: ['cat-learning'], reason: 'Azure 云计算零基础课程' },
  'ollama/ollama': { categories: ['cat-llm-infra'], reason: '本地大模型运行与管理引擎' },
  'netease-youdao/qanything': { categories: ['cat-rag-data'], reason: '本地知识库问答 RAG 系统' },
  'alibaba-nlp/seqgpt': { categories: ['cat-llm-infra'], reason: '开放域序列理解大模型' },
  'locustio/locust': { categories: ['cat-dev', 'cat-tools'], reason: 'Python 分布式压测工具' },
  'haujetzhao/chinese-itn': { categories: ['cat-multimodal'], reason: '中文语音逆文本正则化' },
  'stefanrmmr/streamlit-audio-recorder': { categories: ['cat-multimodal', 'cat-frontend'], reason: 'Streamlit 网页录音组件' },
  'kanaries/pygwalker': { categories: ['cat-rag-data'], reason: '交互式可视化数据分析工具' },
  'practical-tutorials/project-based-learning': { categories: ['cat-learning'], reason: '实战项目教程精选列表' },
  'hiroi-sora/umi-ocr': { categories: ['cat-multimodal', 'cat-tools'], reason: '离线桌面 OCR 识别工具' },
  'm-bain/whisperx': { categories: ['cat-multimodal'], reason: '词级时间戳与说话人分离 ASR' },
  'eip-work/kuboard-press': { categories: ['cat-dev', 'cat-learning'], reason: 'Kubernetes 管理界面文档站' },
  'coleifer/peewee': { categories: ['cat-dev'], reason: '轻量级 Python ORM 框架' },
  'zauberzeug/nicegui': { categories: ['cat-frontend'], reason: 'Python Web 界面框架' },
  'win12-online/win12': { categories: ['cat-frontend'], reason: '网页版 Win12 桌面界面' },
  'openinterpreter/openinterpreter': { categories: ['cat-ai-agent'], reason: '桌面与终端开源 AI Agent' },
  'imoneoi/openchat': { categories: ['cat-llm-infra'], reason: '开源大语言模型' },
  'profsynapse/professor-synapse': { categories: ['cat-ai-agent'], reason: 'AI 角色提示词与 Agent 框架' },
  'xorbitsai/inference': { categories: ['cat-llm-infra'], reason: 'Xinference 开源模型推理平台' },
  'li-plus/chatglm.cpp': { categories: ['cat-llm-infra'], reason: 'ChatGLM C++ 本地推理引擎' },
  'lonepatient/awesome-pretrained-chinese-nlp-models': { categories: ['cat-learning', 'cat-llm-infra'], reason: '中文预训练模型精选合集' },
  'bentoml/openllm': { categories: ['cat-llm-infra'], reason: '开源 LLM 服务化推理框架' },
  'llm-attacks/llm-attacks': { categories: ['cat-llm-infra'], reason: '大模型对齐安全对抗研究' },
  'ouwei2013/baichuan13b.cpp': { categories: ['cat-llm-infra'], reason: '百川 13B C/GGML 本地推理' },
  'abetlen/llama-cpp-python': { categories: ['cat-llm-infra'], reason: 'llama.cpp Python 绑定' },
  'ggml-org/llama.cpp': { categories: ['cat-llm-infra'], reason: 'C/C++ 本地大模型推理引擎' },
  'libretranslate/libretranslate': { categories: ['cat-multimodal', 'cat-tools'], reason: '自托管开源机器翻译 API' },
  'baichuan-inc/baichuan-13b': { categories: ['cat-llm-infra'], reason: '百川 13B 开源大模型' },
  'baichuan-inc/baichuan-7b': { categories: ['cat-llm-infra'], reason: '百川 7B 开源大模型' },
  'modelscope/modelscope': { categories: ['cat-llm-infra'], reason: '魔搭开源模型即服务平台' },
  'cormanz/smartgpt': { categories: ['cat-ai-agent'], reason: '插件化自主任务 LLM Agent' },
  'chroma-core/chroma': { categories: ['cat-rag-data'], reason: 'AI 开源向量检索数据库' },
  'thunlp/opendelta': { categories: ['cat-llm-infra'], reason: '大模型参数高效微调库' },
  'openbmb/cpm-live': { categories: ['cat-llm-infra'], reason: '开源大模型训练框架' },
  'eyurtsev/kor': { categories: ['cat-llm-infra', 'cat-rag-data'], reason: 'LLM 结构化信息抽取库' },
  'mattie/cataclysm': { categories: ['cat-ai-agent'], reason: 'AI 辅助代码生成工具库' },
  'public-apis/public-apis': { categories: ['cat-learning', 'cat-dev'], reason: '免费公开 API 精选列表' },
  'ultralytics/yolov5': { categories: ['cat-multimodal', 'cat-ml'], reason: 'YOLOv5 计算机视觉目标检测模型' },
  'dmlc/xgboost': { categories: ['cat-ml'], reason: '分布式梯度提升决策树（GBDT）经典机器学习库' },
  'microsoft/lightgbm': { categories: ['cat-ml'], reason: '微软高效梯度提升决策树框架' },
  'catboost/catboost': { categories: ['cat-ml'], reason: '支持类别特征的梯度提升决策树库' },
  'scikit-learn/scikit-learn': { categories: ['cat-ml'], reason: 'Python 经典机器学习核心算法库' },
  'pytorch/pytorch': { categories: ['cat-ml'], reason: '主流深度学习与神经网络框架' },
  'tensorflow/tensorflow': { categories: ['cat-ml'], reason: '端到端开源机器学习与深度学习平台' },
  'keras-team/keras': { categories: ['cat-ml'], reason: '多后端深度学习神经网络 API' },
  'jax-ml/jax': { categories: ['cat-ml'], reason: '可微分数值计算与机器学习框架' },
  'google/jax': { categories: ['cat-ml'], reason: '可微分数值计算与机器学习框架' },
  'optuna/optuna': { categories: ['cat-ml'], reason: '机器学习自动超参数优化框架' },
  'mlflow/mlflow': { categories: ['cat-ml'], reason: '机器学习实验追踪与生命周期管理平台' },
  'shap/shap': { categories: ['cat-ml'], reason: '机器学习模型可解释性分析库' },
  'microsoft/onnxruntime': { categories: ['cat-ml'], reason: '跨平台机器学习模型推理加速引擎' },
  'huggingface/pytorch-image-models': { categories: ['cat-ml', 'cat-multimodal'], reason: 'PyTorch 视觉神经网络模型库（timm）' },
  'facebook/prophet': { categories: ['cat-ml'], reason: '经典时间序列预测机器学习库' },
  'dlr-rm/stable-baselines3': { categories: ['cat-ml'], reason: 'PyTorch 强化学习算法库' },
  'joinquant/jqfactor_analyzer': { categories: ['cat-rag-data'], reason: '量化单因子数据分析工具' },
  'paddlepaddle/paddlespeech': { categories: ['cat-multimodal'], reason: '飞桨语音识别与合成工具包' },
  'graykode/nlp-tutorial': { categories: ['cat-learning', 'cat-ml'], reason: 'PyTorch NLP 深度学习教程' },
  'morizeyao/gpt2-chinese': { categories: ['cat-llm-infra'], reason: '中文 GPT-2 训练代码' },
  'cluic/wxauto': { categories: ['cat-tools'], reason: 'Windows 微信客户端自动化' },
  'pyscript/pyscript': { categories: ['cat-frontend', 'cat-dev'], reason: '浏览器端 Python 运行平台' },
  'hit-scir/ltp': { categories: ['cat-ml'], reason: '哈工大经典中文自然语言处理框架' },
};

const CATEGORY_RULES: CategoryRule[] = [
  {
    categoryId: 'cat-ai-agent',
    nameAliases: ['ai', 'agent', '智能体', '助手', 'skill'],
    strongTerms: [
      'ai-agent',
      'ai-agents',
      'agentic',
      'agentic-ai',
      'coding-agent',
      'claude-code',
      'claude-skills',
      'ai-skills',
      'agent-skills',
      'mcp',
      'mcp-server',
      'mcp-client',
      'langgraph',
      'autogen',
      'crewai',
      'dify',
      'coze',
      'openclaw',
      'opencode',
      'openinterpreter',
      'multiagent',
      'multi-agent',
      'agent-orchestration',
      'prompt-engineering',
      'prompt-optimization',
      'chatbot',
      '智能体',
    ],
    mediumTerms: [
      'agent',
      'agents',
      'claude',
      'codex',
      'cursor',
      'copilot',
      'prompt',
      'prompts',
      'assistant',
      'workflow',
      'bot',
      'plugins',
      'skill',
      'skills',
      'cowork',
    ],
  },
  {
    categoryId: 'cat-llm-infra',
    nameAliases: ['大模型', 'llm', '推理', 'nlp', '模型'],
    strongTerms: [
      'llm',
      'llms',
      'large-language-model',
      'large-language-models',
      'llama.cpp',
      'ggml',
      'gguf',
      'vllm',
      'ollama',
      'fine-tuning',
      'finetuning',
      'lora',
      'peft',
      'quantization',
      'inference',
      'transformers',
      'pretrained',
      'pretraining',
      'chatglm',
      'deepseek',
      'qwen',
      'baichuan',
      'gemma',
      'huggingface',
      'modelscope',
      '大模型',
      '自然语言处理',
    ],
    mediumTerms: [
      'nlp',
      'gpt',
      'gpt-4',
      'bert',
      'transformer',
      'openai',
      'token',
      'model',
    ],
  },
  {
    categoryId: 'cat-ml',
    nameAliases: ['机器学习', 'ml', '深度学习', '神经网络', '算法', 'ai框架', 'machine-learning', 'deep-learning'],
    strongTerms: [
      'xgboost',
      'lightgbm',
      'catboost',
      'gbdt',
      'gradient-boosting',
      'decision-trees',
      'random-forest',
      'scikit-learn',
      'sklearn',
      'tabular',
      'feature-engineering',
      'automl',
      'optuna',
      'hyperparameter-optimization',
      'shap',
      'explainable-ai',
      'xai',
      'bayesian',
      'clustering',
      'regression',
      'classification',
      'time-series',
      'forecasting',
      'anomaly-detection',
      'recommendation-system',
      'recsys',
      'pytorch',
      'tensorflow',
      'keras',
      'jax',
      'flax',
      'mxnet',
      'paddlepaddle',
      'mindspore',
      'tinygrad',
      'mlx',
      'neural-network',
      'neural-networks',
      'deep-learning',
      'machine-learning',
      'cnn',
      'rnn',
      'lstm',
      'gnn',
      'graph-neural-network',
      'reinforcement-learning',
      'gymnasium',
      'stable-baselines',
      'onnx',
      'onnxruntime',
      'tensorrt',
      'tvm',
      'timm',
      'mlops',
      'mlflow',
      'wandb',
      'dvc',
      'kubeflow',
      '机器学习',
      '深度学习',
      '神经网络',
      '强化学习',
      '梯度提升',
    ],
    mediumTerms: [
      'ml',
      'dl',
      'rl',
      'scipy',
      'numpy',
      'autograd',
      'backpropagation',
      'gradient',
      'boosting',
      'training',
      'classifier',
      'predictor',
      'estimator',
      'tensor',
      'tensors',
      'statistics',
      'statistical',
      'optimization',
      'evolutionary',
      'genetic-algorithm',
    ],
  },
  {
    categoryId: 'cat-multimodal',
    nameAliases: ['多模态', '语音', '视觉', 'ocr', '音频', '图像'],
    strongTerms: [
      'whisper',
      'asr',
      'tts',
      'speech-to-text',
      'text-to-speech',
      'speech-recognition',
      'automatic-speech-recognition',
      'speaker-diarization',
      'ocr',
      'paddleocr',
      'easyocr',
      'computer-vision',
      'object-detection',
      'yolo',
      'yolov5',
      'multimodal',
      'multi-modal',
      'vision-transformer',
      'diffusers',
      'stable-diffusion',
      'image-classification',
      'machine-translation',
      '语音',
      '识别',
    ],
    mediumTerms: [
      'speech',
      'audio',
      'voice',
      'vision',
      'video',
      'image-processing',
      'translation',
      'translator',
      'cv',
    ],
  },
  {
    categoryId: 'cat-rag-data',
    nameAliases: ['rag', '数据', '图谱', '检索', '向量', '知识库'],
    strongTerms: [
      'rag',
      'graphrag',
      'knowledge-graph',
      'ontology',
      'vector-database',
      'embedding',
      'embeddings',
      'reranking',
      'retrieval-augmented',
      'document-analysis',
      'layout-analysis',
      'data-analysis',
      'data-science',
      'data-engineering',
      'data-pipelines',
      'data-visualization',
      'dataframe',
      'pandas',
      'crawler',
      'scraping',
      'ai-scraping',
      'chunking',
      'quant',
      'financial-data',
      '知识库',
      '数据分析',
    ],
    mediumTerms: [
      'vector',
      'chroma',
      'milvus',
      'qdrant',
      'pdf',
      'markdown',
      'parser',
      'extract-data',
      'ingestion',
      'search',
      'database',
      'analytics',
      'stock',
    ],
  },
  {
    categoryId: 'cat-frontend',
    nameAliases: ['前端', '界面', 'ui', 'ux', '设计'],
    strongTerms: [
      'frontend',
      'react',
      'vue',
      'svelte',
      'nextjs',
      'tailwindcss',
      'css',
      'design-system',
      'design-tokens',
      'ui-ux',
      'generative-ui',
      'gui-framework',
      'web-ui',
      'shadcn',
      'figma',
      'icons',
      'svg',
      'diagrams',
      'slides',
      'dashboard',
      'flutter',
      'streamlit',
      'nicegui',
      '界面',
    ],
    mediumTerms: [
      'ui',
      'ux',
      'html',
      'gui',
      'component',
      'web',
      'vite',
      'canvas',
      'wasm',
      'browser',
      'cross-platform',
      'desktop',
    ],
    languages: ['CSS', 'HTML', 'Vue', 'Svelte'],
  },
  {
    categoryId: 'cat-dev',
    nameAliases: ['开发', '框架', '后端', '架构', '基础'],
    strongTerms: [
      'web-framework',
      'framework',
      'backend',
      'orm',
      'fastapi',
      'flask',
      'django',
      'expressjs',
      'graphql',
      'grpc',
      'kubernetes',
      'k8s',
      'docker',
      'devops',
      'terraform',
      'compiler',
      'programming-language',
      'load-testing',
      'benchmarking',
      'microservices',
      'sdk',
      'api',
      'server',
    ],
    mediumTerms: [
      'asyncio',
      'concurrency',
      'database',
      'postgresql',
      'sqlite',
      'mysql',
      'http',
      'cloud',
      'runtime',
      'library',
      'rust',
      'golang',
      'typescript',
    ],
    languages: ['Go', 'Rust', 'Java', 'C++', 'C#', 'Kotlin', 'Swift', 'Zig', 'MoonBit'],
  },
  {
    categoryId: 'cat-tools',
    nameAliases: ['工具', '效率', 'cli', '命令行', '自动化'],
    strongTerms: [
      'cli',
      'command-line',
      'terminal',
      'tui',
      'automation',
      'browser-automation',
      'rpa',
      'downloader',
      'package-manager',
      'packaging',
      'productivity',
      'developer-tools',
      'devtools',
      'linter',
      'formatter',
      'utility',
      'scraper',
      'bilibili',
      'youtube',
      'wechat',
      '自动化',
      '工具',
    ],
    mediumTerms: [
      'tool',
      'tools',
      'shell',
      'script',
      'plugin',
      'extension',
      'download',
      'sync',
      'backup',
      'proxy',
    ],
    languages: ['Shell'],
  },
  {
    categoryId: 'cat-learning',
    nameAliases: ['学习', '精选', '教程', '书', '资料', 'awesome'],
    strongTerms: [
      'awesome',
      'awesome-list',
      'tutorial',
      'tutorials',
      'course',
      'curriculum',
      'book',
      'books',
      'learning',
      'beginner-project',
      'beginners',
      'interview-questions',
      'coding-interviews',
      'system-design',
      'roadmap',
      'exercises',
      'practice',
      'cookbook',
      'zero-to-hero',
      'project-based-learning',
      'hellogithub',
      'public-apis',
      '教程',
      '入门',
      '指南',
      '合集',
    ],
    mediumTerms: [
      'learn',
      'guide',
      'docs',
      'documentation',
      'examples',
      'paper',
      'papers',
      'list',
      'collection',
      'study',
    ],
  },
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsTerm(text: string, term: string): boolean {
  if (!text) return false;
  // For CJK terms or terms containing punctuation, substring match is clean & accurate
  if (/[^\x00-\x7F]/.test(term) || /[-.]/.test(term)) {
    return text.includes(term);
  }
  // For short ASCII terms (e.g. "ai", "ui", "cv", "go", "cli"), require word boundaries
  if (term.length <= 4) {
    const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(term)}(?:$|[^a-z0-9])`, 'i');
    return re.test(text);
  }
  return text.includes(term);
}

function resolveCategoryIdMap(
  existingCategories: Category[],
  includeMissingDefaults: boolean
): {
  missingDefaultCategories: Category[];
  effectiveCategories: Category[];
  idLookup: Map<string, string>;
} {
  const existingById = new Map(existingCategories.map((c) => [c.id, c]));
  const missingDefaultCategories: Category[] = [];
  const idLookup = new Map<string, string>();

  // First map existing categories directly
  for (const cat of existingCategories) {
    idLookup.set(cat.id, cat.id);
  }

  // Match default categories against existing by ID or close name alias
  for (const defCat of DEFAULT_CATEGORIES) {
    if (existingById.has(defCat.id)) {
      idLookup.set(defCat.id, defCat.id);
      continue;
    }

    const rule = CATEGORY_RULES.find((r) => r.categoryId === defCat.id);
    const aliasMatch = existingCategories.find((existing) => {
      const lower = existing.name.toLowerCase();
      if (lower === defCat.name.toLowerCase()) return true;
      return rule?.nameAliases.some((alias) => lower.includes(alias)) ?? false;
    });

    if (aliasMatch) {
      idLookup.set(defCat.id, aliasMatch.id);
    } else {
      missingDefaultCategories.push(defCat);
      if (includeMissingDefaults) {
        idLookup.set(defCat.id, defCat.id);
      }
    }
  }

  const effectiveCategories = includeMissingDefaults
    ? [...existingCategories, ...missingDefaultCategories]
    : [...existingCategories];

  return { missingDefaultCategories, effectiveCategories, idLookup };
}

const GENERIC_FEEDBACK_TERMS = new Set([
  'github',
  'open-source',
  'opensource',
  'awesome',
  'awesome-list',
  'tool',
  'tools',
  'app',
  'application',
  'library',
  'framework',
  'project',
  'demo',
  'example',
  'examples',
  'template',
  'boilerplate',
  'starter',
  'cli',
  'api',
  'sdk',
  'web',
  'dev',
  'code',
  'software',
  'python',
  'javascript',
  'typescript',
  'golang',
  'go',
  'rust',
  'java',
  'cpp',
  'nodejs',
  'node',
]);

/**
 * Extract 1-3 distinctive candidate keywords from a repo for rule-feedback learning.
 */
export function extractFeedbackTerms(repo: GitHubRepo): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();

  const pushTerm = (raw: string) => {
    const cleaned = raw.trim().toLowerCase();
    if (cleaned.length < 2 || cleaned.length > 28) return;
    if (GENERIC_FEEDBACK_TERMS.has(cleaned)) return;
    if (/^\d+$/.test(cleaned)) return;
    if (seen.has(cleaned)) return;
    seen.add(cleaned);
    candidates.push(cleaned);
  };

  for (const topic of repo.topics ?? []) {
    pushTerm(topic);
    if (candidates.length >= 4) break;
  }

  if (candidates.length < 3) {
    const nameParts = repo.name
      .toLowerCase()
      .split(/[-_.\s]+/)
      .filter((p) => p.length >= 3);
    for (const part of nameParts) {
      pushTerm(part);
      if (candidates.length >= 4) break;
    }
  }

  return candidates.slice(0, 3);
}

function classifySingleRepo(
  repo: GitHubRepo,
  idLookup: Map<string, string>,
  effectiveCategories: Category[]
): ClassificationSuggestion | null {
  const validIds = new Set(effectiveCategories.map((c) => c.id));
  const mapIds = (ids: string[]) =>
    Array.from(
      new Set(
        ids
          .map((id) => idLookup.get(id) ?? id)
          .filter((id) => validIds.has(id))
      )
    );

  const topics = (repo.topics ?? []).map((t) => t.toLowerCase());
  const nameText = `${repo.owner?.login ?? ''} ${repo.name} ${repo.full_name}`.toLowerCase();
  const descText = (repo.description ?? '').toLowerCase();
  const lang = (repo.language ?? '').trim();

  // 0. User-defined custom category matchKeywords take highest precedence
  const userRuleHits: Array<{ id: string; score: number; matched: string[] }> = [];
  for (const cat of effectiveCategories) {
    const customTerms = (cat.matchKeywords ?? []).map((k) => k.trim().toLowerCase()).filter(Boolean);
    if (customTerms.length === 0) continue;
    let score = 0;
    const matched: string[] = [];
    for (const term of customTerms) {
      if (topics.some((t) => t === term || containsTerm(t, term))) {
        score += 5;
        if (matched.length < 3 && !matched.includes(term)) matched.push(term);
      } else if (containsTerm(nameText, term)) {
        score += 4.5;
        if (matched.length < 3 && !matched.includes(term)) matched.push(term);
      } else if (containsTerm(descText, term)) {
        score += 3.5;
        if (matched.length < 3 && !matched.includes(term)) matched.push(term);
      }
    }
    if (score >= 3.5) {
      userRuleHits.push({ id: cat.id, score, matched });
    }
  }
  if (userRuleHits.length > 0) {
    userRuleHits.sort((a, b) => b.score - a.score);
    const chosen = [userRuleHits[0].id];
    if (userRuleHits.length > 1 && userRuleHits[1].score >= userRuleHits[0].score * 0.7) {
      chosen.push(userRuleHits[1].id);
    }
    return {
      repo,
      categoryIds: chosen,
      reason: `自定义规则：${userRuleHits[0].matched.slice(0, 3).join(' / ')}`,
      confidence: 'high',
    };
  }

  // 1. Curated high-precision match
  const curated = CURATED_REPO_CATEGORIES[repo.full_name.toLowerCase()];
  if (curated) {
    const resolved = mapIds(curated.categories);
    if (resolved.length > 0) {
      return {
        repo,
        categoryIds: resolved,
        reason: curated.reason,
        confidence: 'high',
      };
    }
  }

  // 2. General rule-based multi-signal scoring
  const scores: Array<{ id: string; score: number; matched: string[] }> = [];

  for (const rule of CATEGORY_RULES) {
    const targetId = idLookup.get(rule.categoryId);
    if (!targetId || !validIds.has(targetId)) continue;

    let score = 0;
    const matched: string[] = [];

    for (const term of rule.strongTerms) {
      if (topics.some((t) => t === term || containsTerm(t, term))) {
        score += 3.5;
        if (matched.length < 3 && !matched.includes(term)) matched.push(term);
      } else if (containsTerm(nameText, term)) {
        score += 3;
        if (matched.length < 3 && !matched.includes(term)) matched.push(term);
      } else if (containsTerm(descText, term)) {
        score += 2.2;
        if (matched.length < 3 && !matched.includes(term)) matched.push(term);
      }
    }

    for (const term of rule.mediumTerms) {
      if (topics.some((t) => t === term)) {
        score += 2;
        if (matched.length < 3 && !matched.includes(term)) matched.push(term);
      } else if (containsTerm(nameText, term)) {
        score += 1.5;
        if (matched.length < 3 && !matched.includes(term)) matched.push(term);
      } else if (containsTerm(descText, term)) {
        score += 1;
        if (matched.length < 3 && !matched.includes(term)) matched.push(term);
      }
    }

    if (lang && rule.languages?.includes(lang)) {
      score += 1.1;
      if (matched.length < 3) matched.push(lang);
    }

    if (score >= 1.5) {
      scores.push({ id: targetId, score, matched });
    }
  }

  // Also check user-created custom categories not covered by default rules
  for (const cat of effectiveCategories) {
    if (scores.some((s) => s.id === cat.id)) continue;
    const tokens = cat.name
      .toLowerCase()
      .split(/[\s/&·,，、与和]+/)
      .filter((t) => t.length >= 2);
    let score = 0;
    const matched: string[] = [];
    for (const token of tokens) {
      if (topics.some((t) => containsTerm(t, token)) || containsTerm(nameText, token)) {
        score += 3;
        matched.push(token);
      } else if (containsTerm(descText, token)) {
        score += 2;
        matched.push(token);
      }
    }
    if (score >= 2) {
      scores.push({ id: cat.id, score, matched });
    }
  }

  if (scores.length === 0) {
    // Fallback by primary language when description/topics are absent
    if (lang) {
      const langFallback =
        ['TypeScript', 'JavaScript', 'CSS', 'HTML', 'Vue', 'Svelte'].includes(lang)
          ? 'cat-frontend'
          : ['Shell'].includes(lang)
          ? 'cat-tools'
          : ['Jupyter Notebook'].includes(lang)
          ? 'cat-rag-data'
          : 'cat-dev';
      const fallbackId = idLookup.get(langFallback);
      if (fallbackId && validIds.has(fallbackId)) {
        return {
          repo,
          categoryIds: [fallbackId],
          reason: `按主语言 ${lang} 归类`,
          confidence: 'medium',
        };
      }
    }
    return null;
  }

  scores.sort((a, b) => b.score - a.score);
  const top = scores[0];
  const chosen: string[] = [top.id];

  // Allow at most 2 categories if the second one is also a strong match
  if (scores.length > 1 && scores[1].score >= 3 && scores[1].score >= top.score * 0.55) {
    chosen.push(scores[1].id);
  }

  const matchedText = top.matched.slice(0, 3).join(' / ');
  return {
    repo,
    categoryIds: chosen,
    reason: matchedText ? `匹配关键词：${matchedText}` : '按仓库特征匹配',
    confidence: top.score >= 3 ? 'high' : 'medium',
  };
}

export function buildAutoClassifyPlan(
  uncategorizedRepos: GitHubRepo[],
  existingCategories: Category[],
  includeMissingDefaults: boolean
): AutoClassifyPlan {
  const { missingDefaultCategories, effectiveCategories, idLookup } = resolveCategoryIdMap(
    existingCategories,
    includeMissingDefaults
  );

  const suggestions: ClassificationSuggestion[] = [];
  const unmatched: GitHubRepo[] = [];

  for (const repo of uncategorizedRepos) {
    const suggestion = classifySingleRepo(repo, idLookup, effectiveCategories);
    if (suggestion && suggestion.categoryIds.length > 0) {
      suggestions.push(suggestion);
    } else {
      unmatched.push(repo);
    }
  }

  return {
    missingDefaultCategories,
    effectiveCategories,
    suggestions,
    unmatched,
  };
}
