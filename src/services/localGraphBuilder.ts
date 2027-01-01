import type { GitHubRepo, GraphEdge, GraphRelationType, RepoNote } from '../types/github';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'you', 'are', 'can', 'all', 'any',
  'more', 'into', 'over', 'than', 'out', 'not', 'but', 'our', 'has', 'have', 'was', 'were', 'will',
  'using', 'used', 'based', 'build', 'building', 'built', 'make', 'making', 'create', 'creating',
  'open', 'source', 'opensource', 'free', 'fast', 'simple', 'modern', 'powerful', 'flexible',
  'lightweight', 'easy', 'better', 'best', 'real', 'time', 'realtime', 'local', 'first', 'native',
  'tool', 'tools', 'toolkit', 'library', 'framework', 'platform', 'system', 'systems', 'project',
  'projects', 'app', 'apps', 'application', 'applications', 'code', 'web', 'data', 'model',
  'models', 'support', 'supporting', 'supports', 'providing', 'provides', 'enables', 'lets',
  'help', 'helps', 'work', 'works', 'working', 'run', 'running', 'runs', 'write', 'writing',
  'written', 'like', 'just', 'one', 'two', 'new', 'next', 'generation', 'high', 'full', 'multi',
  'cross', 'other', 'everything', 'anything', 'things', 'way', 'straight', 'github', 'repo',
  'repository', 'python', 'typescript', 'javascript', 'rust', 'golang', 'java', 'cpp', 'shell',
  'ai', 'llm', 'llms', 'cli', 'api', 'apis', 'ui', 'gui', 'dev', 'software', 'engine',
]);

const GENERIC_REPO_NAMES = new Set([
  'ai', 'app', 'cli', 'web', 'api', 'sdk', 'ui', 'go', 'js', 'ts', 'py', 'docs', 'math',
  'skills', 'inference', 'fiber', 'blood', 'core', 'utils', 'tools', 'server', 'client',
]);

const TERM_SYNONYMS: Record<string, string> = {
  'ai-agents': 'ai-agent',
  agents: 'ai-agent',
  agent: 'ai-agent',
  agentic: 'ai-agent',
  'coding-agents': 'coding-agent',
  'agent-ide': 'coding-agent',
  'agent-harness': 'coding-agent',
  'claude-code': 'claude-code',
  claude: 'claude-code',
  'ai-skills': 'agent-skills',
  skills: 'agent-skills',
  'llm-inference': 'llm-inference',
  'llm-serving': 'llm-inference',
  serving: 'llm-inference',
  inference: 'llm-inference',
  ggml: 'llm-inference',
  kvcache: 'llm-inference',
  'local-llm': 'llm-inference',
  'fine-tuning': 'fine-tuning',
  finetune: 'fine-tuning',
  lora: 'fine-tuning',
  graphrag: 'graphrag',
  'knowledge-graph': 'knowledge-graph',
  ontology: 'knowledge-graph',
  rag: 'rag',
  retrieval: 'rag',
  'knowledge-base': 'rag',
  'pdf-parser': 'document-parsing',
  'document-parsing': 'document-parsing',
  docling: 'document-parsing',
  ocr: 'document-parsing',
  'web-scraping': 'web-crawling',
  crawler: 'web-crawling',
  'web-search': 'web-crawling',
  'browser-automation': 'browser-automation',
  'automatic-speech-recognition': 'speech-asr',
  'streaming-asr': 'speech-asr',
  whisper: 'speech-asr',
  asr: 'speech-asr',
  speech: 'speech-asr',
  'computer-vision': 'computer-vision',
  'object-detection': 'computer-vision',
  yolo: 'computer-vision',
  multimodal: 'multimodal',
  vlm: 'multimodal',
  'omni-model': 'multimodal',
  'python-ui': 'python-ui',
  'web-ui': 'web-ui',
  'design-system': 'design-system',
  'ui-ux': 'design-system',
  tailwindcss: 'css-ui',
  css: 'css-ui',
  svg: 'diagram-visual',
  diagram: 'diagram-visual',
  whiteboard: 'diagram-visual',
  canvas: 'diagram-visual',
  icons: 'design-system',
  'build-tool': 'frontend-tooling',
  bundler: 'frontend-tooling',
  linter: 'frontend-tooling',
  formatter: 'frontend-tooling',
  toolchain: 'frontend-tooling',
  compiler: 'programming-language',
  'programming-language': 'programming-language',
  orm: 'database-orm',
  sqlite: 'database-orm',
  postgresql: 'database-orm',
  kubernetes: 'kubernetes',
  k8s: 'kubernetes',
  docker: 'kubernetes',
  'load-testing': 'testing-perf',
  benchmarking: 'testing-perf',
  'package-manager': 'python-tooling',
  documentation: 'documentation',
  markdown: 'markdown',
  tutorials: 'learning-awesome',
  'beginner-project': 'learning-awesome',
  learning: 'learning-awesome',
  awesome: 'learning-awesome',
  'prompt-engineering': 'prompt-engineering',
  'ai-prompts': 'prompt-engineering',
  prompts: 'prompt-engineering',
  chatbot: 'chat-bot',
  'ai-chat': 'chat-bot',
  assistant: 'ai-agent',
  desktop: 'cross-platform-app',
  'cross-platform': 'cross-platform-app',
  webview: 'cross-platform-app',
  flutter: 'cross-platform-app',
};

const TERM_LABELS: Record<string, string> = {
  'coding-agent': 'Coding Agent',
  'claude-code': 'Claude Code 生态',
  'agent-skills': 'Agent Skills',
  'ai-agent': 'AI Agent',
  'llm-inference': '大模型推理引擎',
  'fine-tuning': '模型微调',
  graphrag: 'GraphRAG',
  'knowledge-graph': '知识图谱',
  rag: 'RAG 检索增强',
  'document-parsing': '文档解析 / OCR',
  'web-crawling': 'Agent 网页抓取',
  'browser-automation': '浏览器自动化',
  'speech-asr': '语音识别 / ASR',
  'computer-vision': '计算机视觉',
  multimodal: '多模态模型',
  'python-ui': 'Python Web/UI 框架',
  'web-ui': 'Web 界面',
  'design-system': '设计系统与 UI',
  'diagram-visual': '图表与白板可视化',
  'frontend-tooling': '前端工程工具链',
  'programming-language': '编程语言与编译器',
  'database-orm': '数据库 / ORM',
  kubernetes: '云原生 / K8s',
  'testing-perf': '性能与压测',
  documentation: '文档编译',
  markdown: 'Markdown 工作流',
  'learning-awesome': '学习与精选资源',
  'prompt-engineering': '提示词工程',
  'chat-bot': '对话助手',
  'cross-platform-app': '跨平台桌面应用',
};

function canonicalTerm(raw: string): string | null {
  const cleaned = raw.toLowerCase().trim().replace(/^#+/, '').replace(/[^a-z0-9\u4e00-\u9fa5+-]/g, '');
  if (!cleaned || cleaned.length < 2) return null;
  if (TERM_SYNONYMS[cleaned]) return TERM_SYNONYMS[cleaned];
  if (STOP_WORDS.has(cleaned)) return null;
  return cleaned;
}

function extractWeightedTerms(repo: GitHubRepo, noteText?: string): Map<string, number> {
  const weights = new Map<string, number>();

  const add = (term: string, weight: number) => {
    const canon = canonicalTerm(term);
    if (!canon) return;
    weights.set(canon, Math.max(weights.get(canon) ?? 0, weight));
  };

  // Topics carry highest precision
  for (const topic of repo.topics ?? []) {
    add(topic, 2.8);
    if (topic.includes('-')) {
      for (const part of topic.split('-')) {
        if (part.length >= 3) add(part, 1.1);
      }
    }
  }

  // Repo name tokens
  for (const part of repo.name.split(/[-_.\s]+/)) {
    if (part.length >= 3) add(part, 1.8);
  }

  // Description + note phrases & keywords
  const text = `${repo.description ?? ''} ${noteText ?? ''}`.toLowerCase();

  // Multi-word domain phrase detection
  const phraseRules: Array<[RegExp, string, number]> = [
    [/coding\s+agent/i, 'coding-agent', 2.6],
    [/claude\s+code/i, 'claude-code', 2.4],
    [/knowledge\s+graph|graph[- ]based/i, 'knowledge-graph', 2.6],
    [/retrieval[- ]augmented|\brag\b/i, 'rag', 2.4],
    [/speech[- ]to[- ]text|\basr\b|whisper/i, 'speech-asr', 2.6],
    [/object\s+detection|computer\s+vision/i, 'computer-vision', 2.4],
    [/fine[- ]?tun/i, 'fine-tuning', 2.4],
    [/inference|serving\s+engine/i, 'llm-inference', 2.2],
    [/pure\s+python|in\s+python\s+only|with\s+python.*interface/i, 'python-ui', 2.6],
    [/prompt\s+optim|prompt\s+engineer/i, 'prompt-engineering', 2.4],
    [/diagram|whiteboard|svg/i, 'diagram-visual', 2.0],
    [/pdf|office\s+docs|\bocr\b/i, 'document-parsing', 2.3],
    [/web\s+framework|express\s+inspired/i, 'web-framework', 2.0],
    [/package\s+.*manager|dependency\s+manager/i, 'python-tooling', 2.2],
    [/load\s+test|benchmark/i, 'testing-perf', 2.2],
    [/documentation\s+compiler|官方文档/i, 'documentation', 2.2],
    [/kubernetes|\bk8s\b/i, 'kubernetes', 2.4],
    [/a股|行情|量化|stock/i, 'quant-finance', 2.6],
    [/\bmcp\b/i, 'mcp', 2.2],
  ];

  for (const [re, canon, w] of phraseRules) {
    if (re.test(text)) {
      weights.set(canon, Math.max(weights.get(canon) ?? 0, w));
    }
  }

  const tokens = text.split(/[^a-z0-9\u4e00-\u9fa5+-]+/);
  for (const tok of tokens) {
    if (tok.length >= 3) add(tok, 1.0);
  }

  return weights;
}

function makeEdgeId(source: string, target: string, type: GraphRelationType, origin: 'ai' | 'local'): string {
  const pair = source < target ? `${source}__${target}` : `${target}__${source}`;
  return `${origin}:${type}:${pair}`;
}

export function buildLocalGraphEdges(
  repos: GitHubRepo[],
  repoCategories: Record<string, string[]>,
  repoNotes: Record<string, RepoNote>
): GraphEdge[] {
  if (repos.length < 2) return [];

  const repoByKey = new Map<string, GitHubRepo>();
  for (const r of repos) {
    repoByKey.set(r.full_name.toLowerCase(), r);
  }
  const keys = Array.from(repoByKey.keys());
  const edgeMap = new Map<string, GraphEdge>();

  const upsertEdge = (edge: GraphEdge) => {
    const pairKey =
      edge.source < edge.target ? `${edge.source}::${edge.target}` : `${edge.target}::${edge.source}`;
    const existing = edgeMap.get(pairKey);
    if (!existing || edge.strength > existing.strength) {
      edgeMap.set(pairKey, edge);
    }
  };

  // 1. Personal note cross-references (highest confidence local signal)
  for (const key of keys) {
    const note = repoNotes[key]?.content;
    if (!note) continue;
    const noteLower = note.toLowerCase();
    for (const targetKey of keys) {
      if (targetKey === key) continue;
      if (noteLower.includes(targetKey)) {
        upsertEdge({
          id: makeEdgeId(key, targetKey, 'note_ref', 'local'),
          source: key,
          target: targetKey,
          type: 'note_ref',
          strength: 5,
          label: '笔记关联',
          reason: `你在 ${repoByKey.get(key)?.name} 的个人备注中提及了 ${repoByKey.get(targetKey)?.full_name}`,
          origin: 'local',
          directed: true,
        });
      }
    }
  }

  // 2. Same owner / organization (capped to chain of top repos to prevent cliques)
  const byOwner = new Map<string, GitHubRepo[]>();
  for (const r of repos) {
    const owner = r.owner.login.toLowerCase();
    const list = byOwner.get(owner) ?? [];
    list.push(r);
    byOwner.set(owner, list);
  }
  for (const [owner, list] of byOwner.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => b.stargazers_count - a.stargazers_count);
    for (let i = 0; i < sorted.length - 1; i += 1) {
      const a = sorted[i];
      const b = sorted[i + 1];
      upsertEdge({
        id: makeEdgeId(a.full_name.toLowerCase(), b.full_name.toLowerCase(), 'same_owner', 'local'),
        source: a.full_name.toLowerCase(),
        target: b.full_name.toLowerCase(),
        type: 'same_owner',
        strength: 3,
        label: '同作者项目',
        reason: `同属于 @${owner} 维护的开源仓库`,
        origin: 'local',
      });
    }
  }

  // 3. Explicit companion/ecosystem name references (e.g. pi-web -> "Web UI for the pi coding agent")
  for (const repo of repos) {
    const key = repo.full_name.toLowerCase();
    const desc = (repo.description ?? '').toLowerCase();
    const nameLower = repo.name.toLowerCase();
    for (const candidate of repos) {
      const candKey = candidate.full_name.toLowerCase();
      if (candKey === key) continue;
      const candName = candidate.name.toLowerCase();
      if (GENERIC_REPO_NAMES.has(candName)) continue;

      const explicitDescMatch =
        desc.includes(candKey) ||
        (candName.length >= 2 &&
          new RegExp(`\\bfor\\s+(?:the\\s+)?${candName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(desc));
      const companionNameMatch =
        candName.length >= 2 &&
        (nameLower === `${candName}-web` ||
          nameLower === `${candName}-ui` ||
          nameLower === `${candName}-cli` ||
          nameLower === `${candName}-python` ||
          nameLower === `${candName}-js`);

      if (explicitDescMatch || companionNameMatch) {
        upsertEdge({
          id: makeEdgeId(key, candKey, 'ecosystem', 'local'),
          source: key,
          target: candKey,
          type: 'ecosystem',
          strength: 5,
          label: '生态配套',
          reason: `${repo.name} 是围绕 ${candidate.name} 构建的配套项目或扩展界面`,
          origin: 'local',
          directed: true,
        });
      }
    }
  }

  // 4. TF-IDF weighted domain similarity with Top-K pruning per node
  const termVectors = new Map<string, Map<string, number>>();
  const docFreq = new Map<string, number>();

  for (const key of keys) {
    const repo = repoByKey.get(key)!;
    const vec = extractWeightedTerms(repo, repoNotes[key]?.content);
    termVectors.set(key, vec);
    for (const term of vec.keys()) {
      docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
    }
  }

  const N = keys.length;
  const tfidfVecs = new Map<string, Map<string, number>>();
  const norms = new Map<string, number>();

  for (const key of keys) {
    const raw = termVectors.get(key)!;
    const weighted = new Map<string, number>();
    let sqSum = 0;
    for (const [term, tf] of raw.entries()) {
      const df = docFreq.get(term) ?? 1;
      // Ignore terms appearing in >45% of repos as too broad
      if (df / N > 0.45 && df > 4) continue;
      const idf = Math.log((N + 1) / (df + 1)) + 0.35;
      const val = tf * idf;
      weighted.set(term, val);
      sqSum += val * val;
    }
    tfidfVecs.set(key, weighted);
    norms.set(key, Math.sqrt(sqSum) || 1);
  }

  interface CandidatePair {
    source: string;
    target: string;
    score: number;
    sharedTerms: string[];
  }

  const perNodeCandidates = new Map<string, CandidatePair[]>();
  const MIN_SIM = 0.2;

  for (let i = 0; i < keys.length; i += 1) {
    const kA = keys[i];
    const vA = tfidfVecs.get(kA)!;
    const nA = norms.get(kA)!;
    const catsA = new Set(repoCategories[kA] ?? []);

    for (let j = i + 1; j < keys.length; j += 1) {
      const kB = keys[j];
      const vB = tfidfVecs.get(kB)!;
      const nB = norms.get(kB)!;

      let dot = 0;
      const contributions: Array<[string, number]> = [];
      for (const [term, valA] of vA.entries()) {
        const valB = vB.get(term);
        if (valB) {
          const prod = valA * valB;
          dot += prod;
          contributions.push([term, prod]);
        }
      }
      if (dot <= 0) continue;

      let sim = dot / (nA * nB);
      const catsB = repoCategories[kB] ?? [];
      const shareCat = catsB.some((c) => catsA.has(c));
      if (shareCat && sim >= 0.14) {
        sim += 0.05;
      }

      if (sim < MIN_SIM) continue;

      contributions.sort((a, b) => b[1] - a[1]);
      const sharedTerms = contributions.slice(0, 3).map(([t]) => TERM_LABELS[t] ?? t);

      const cand: CandidatePair = { source: kA, target: kB, score: sim, sharedTerms };
      const listA = perNodeCandidates.get(kA) ?? [];
      listA.push(cand);
      perNodeCandidates.set(kA, listA);

      const listB = perNodeCandidates.get(kB) ?? [];
      listB.push(cand);
      perNodeCandidates.set(kB, listB);
    }
  }

  // Keep only top-K strongest topic edges per node so the graph stays crisp and readable
  const MAX_TOPIC_NEIGHBORS = repos.length > 150 ? 2 : 3;
  const degreeCount = new Map<string, number>();
  const allCandidates: CandidatePair[] = [];
  const seenPairs = new Set<string>();

  for (const [, list] of perNodeCandidates.entries()) {
    list.sort((a, b) => b.score - a.score);
    for (const c of list.slice(0, MAX_TOPIC_NEIGHBORS + 1)) {
      const pairKey = `${c.source}::${c.target}`;
      if (!seenPairs.has(pairKey)) {
        seenPairs.add(pairKey);
        allCandidates.push(c);
      }
    }
  }

  allCandidates.sort((a, b) => b.score - a.score);

  for (const cand of allCandidates) {
    const degA = degreeCount.get(cand.source) ?? 0;
    const degB = degreeCount.get(cand.target) ?? 0;
    if (degA >= MAX_TOPIC_NEIGHBORS && degB >= MAX_TOPIC_NEIGHBORS) continue;
    if (degA >= MAX_TOPIC_NEIGHBORS + 2 || degB >= MAX_TOPIC_NEIGHBORS + 2) continue;

    const strength = cand.score >= 0.58 ? 4 : cand.score >= 0.36 ? 3 : 2;
    const primaryLabel = cand.sharedTerms[0] ?? '相关主题';
    const labelText = primaryLabel.length > 16 ? primaryLabel.slice(0, 16) : primaryLabel;

    upsertEdge({
      id: makeEdgeId(cand.source, cand.target, 'similar_topic', 'local'),
      source: cand.source,
      target: cand.target,
      type: 'similar_topic',
      strength,
      label: labelText,
      reason: `共同聚焦于 ${cand.sharedTerms.join('、')}`,
      origin: 'local',
    });

    degreeCount.set(cand.source, degA + 1);
    degreeCount.set(cand.target, degB + 1);
  }

  return Array.from(edgeMap.values());
}
