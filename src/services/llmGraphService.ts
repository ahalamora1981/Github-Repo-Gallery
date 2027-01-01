import type {
  AiGraphSnapshot,
  Category,
  GitHubRepo,
  GraphEdge,
  GraphRelationType,
  LlmConfig,
  RepoNote,
} from '../types/github';
import { buildLocalGraphEdges } from './localGraphBuilder';

const AI_RELATION_TYPES: Set<GraphRelationType> = new Set([
  'alternative',
  'ecosystem',
  'complementary',
  'evolution',
  'learning',
]);

export interface LlmGraphProgress {
  phase: 'preparing' | 'batch' | 'gapfill' | 'finalizing';
  currentStep: number;
  totalSteps: number;
  discoveredEdges: number;
  message: string;
}

export function resolveChatCompletionsUrl(rawBaseUrl: string): string {
  const trimmed = rawBaseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('请先填写模型服务的 Base URL');
  }
  if (/\/chat\/completions$/i.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

interface ChatCompletionResult {
  content: string;
  finishReason?: string;
}

async function callChatCompletion(
  config: LlmConfig,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  options: {
    maxTokens?: number;
    temperature?: number;
    reasoningEffort?: 'low' | 'medium';
    signal?: AbortSignal;
  } = {}
): Promise<ChatCompletionResult> {
  const endpoint = resolveChatCompletionsUrl(config.baseUrl);
  const apiKey = config.apiKey.trim();
  const model = config.model.trim();

  if (!apiKey) throw new Error('请先填写 API Key');
  if (!model) throw new Error('请先填写 Model 名称');

  const sendOnce = async (extra: {
    maxTokens?: number;
    reasoningEffort?: 'low' | 'medium';
  }): Promise<{ ok: boolean; status: number; rawText: string; parsed: Record<string, unknown> | null }> => {
    const payload: Record<string, unknown> = {
      model,
      messages,
    };
    if (typeof extra.maxTokens === 'number') {
      payload.max_tokens = extra.maxTokens;
    }
    if (typeof options.temperature === 'number') {
      payload.temperature = options.temperature;
    }
    if (extra.reasoningEffort) {
      payload.reasoning_effort = extra.reasoningEffort;
    }

    let res: Response;
    try {
      if (config.useServerProxy) {
        res = await fetch('/api/llm-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint, apiKey, payload }),
          signal: options.signal,
        });
      } else {
        res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(payload),
          signal: options.signal,
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      const hint = config.useServerProxy
        ? '请检查服务端代理是否可用以及 Base URL 是否正确'
        : '可能是网络不可达或该服务未开启浏览器 CORS 跨域，可在设置中勾选「通过应用服务端中转请求」重试';
      throw new Error(`请求大模型接口失败：${err instanceof Error ? err.message : '网络错误'}（${hint}）`);
    }

    const rawText = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }
    return { ok: res.ok, status: res.status, rawText, parsed };
  };

  let attempt = await sendOnce({
    maxTokens: options.maxTokens,
    reasoningEffort: options.reasoningEffort,
  });

  // Auto-fallback: if a provider rejects reasoning_effort (HTTP 400), retry without it
  if (!attempt.ok && attempt.status === 400 && options.reasoningEffort) {
    attempt = await sendOnce({ maxTokens: options.maxTokens });
  }

  // Auto-fallback: if a provider requires explicit max_tokens (HTTP 400), retry with 16384 -> 8192
  if (
    !attempt.ok &&
    attempt.status === 400 &&
    typeof options.maxTokens !== 'number' &&
    /max_tokens/i.test(attempt.rawText)
  ) {
    attempt = await sendOnce({ maxTokens: 16384 });
    if (!attempt.ok && attempt.status === 400) {
      attempt = await sendOnce({ maxTokens: 8192 });
    }
  }

  if (!attempt.ok) {
    const { parsed, rawText, status } = attempt;
    const nestedErr =
      parsed && typeof parsed.error === 'object' && parsed.error !== null
        ? (parsed.error as Record<string, unknown>).message
        : parsed?.error;
    const msg =
      typeof nestedErr === 'string'
        ? nestedErr
        : typeof parsed?.message === 'string'
          ? parsed.message
          : rawText.slice(0, 220) || `HTTP ${status}`;
    throw new Error(`大模型接口返回错误 (${status})：${msg}`);
  }

  const choices = attempt.parsed?.choices as
    | Array<{
        finish_reason?: string;
        message?: { content?: string | Array<{ text?: string }> | null; reasoning_content?: string };
      }>
    | undefined;
  const firstChoice = choices?.[0];
  const content = firstChoice?.message?.content;
  const finishReason = firstChoice?.finish_reason;

  if (typeof content === 'string') {
    return { content, finishReason };
  }
  if (Array.isArray(content)) {
    return {
      content: content.map((part) => part.text ?? '').join(''),
      finishReason,
    };
  }
  if (content === null && firstChoice?.message?.reasoning_content) {
    return { content: '', finishReason: finishReason || 'length' };
  }
  throw new Error('大模型返回格式异常，未包含 choices[0].message.content');
}

export async function testLlmConnection(config: LlmConfig): Promise<string> {
  const { content } = await callChatCompletion(
    config,
    [
      { role: 'system', content: 'You are a concise connectivity probe.' },
      { role: 'user', content: 'Reply with OK only.' },
    ],
    { maxTokens: 128, temperature: 0, reasoningEffort: 'low' }
  );
  return content.trim() || 'OK';
}

function summarizeRepoCompact(
  repo: GitHubRepo,
  categoriesById: Map<string, string>,
  repoCategories: Record<string, string[]>,
  repoNotes: Record<string, RepoNote>,
  detailed: boolean
): string {
  const key = repo.full_name.toLowerCase();
  const catNames = (repoCategories[key] ?? [])
    .map((id) => categoriesById.get(id))
    .filter(Boolean)
    .join('/');
  const descLimit = detailed ? 140 : 78;
  const desc = (repo.description ?? '').replace(/\s+/g, ' ').trim().slice(0, descLimit);
  const topics = (repo.topics ?? []).slice(0, detailed ? 5 : 3).join(',');
  const note = detailed ? (repoNotes[key]?.content ?? '').replace(/\s+/g, ' ').trim().slice(0, 70) : '';

  const parts = [
    repo.full_name,
    repo.language ? `[${repo.language}]` : '',
    catNames ? `(${catNames})` : '',
    topics ? `#${topics}` : '',
    desc || '',
    note ? `备注:${note}` : '',
  ].filter(Boolean);

  return `- ${parts.join(' ')}`;
}

const SYSTEM_PROMPT = `你是一位精通开源生态与软件工程架构的知识图谱分析专家。
你的任务是：**逐一审视【本轮重点仓库】中的每一个仓库**，在【全量仓库参考目录】中为它全面挖掘所有有意义的语义关系，并严格按 4 个强度等级打分（2/3/4/5），供用户后续在画布上实时按 1~4 档切换疏密程度。

关系类型（type 只能从以下 5 种枚举中选择）：
- "alternative"：同类竞品 / 平行替代方案（如不同 RAG 框架、不同推理引擎、不同 Coding Agent、不同 Python UI 框架）
- "ecosystem"：生态配套 / 插件 / UI / 技能包 / 扩展（如某项目的 Web UI、Agent 技能集、配套观测分析工具）
- "complementary"：上下游协同 / 组合搭配（如文档解析或网页抓取为 RAG/Agent 提供输入，或构建工具/CSS/图标库协同）
- "evolution"：技术演进 / 架构同源 / 启发关系（如新一代框架对经典框架的优化演进或同一语言生态演进）
- "learning"：教程文档 / 精选合集与具体实战仓库的对应关系

强度分级标准（strength 必须严格拉开 2~5 级梯度，不要全部打 4 或 5 分！）：
- 5（极严·核心骨架）：直接配套关系（如主体与它的 Web UI/插件）或最直接的一线核心竞品
- 4（较严·主干生态）：清晰上下游工作流（如 PDF/网页解析→RAG）、同细分赛道的明确同类方案
- 3（均衡·生态互联）：同生态工具链配合（如前端构建/样式/图标/Linter）、同域技能集/CLI 配套、学习资源与技术栈对应
- 2（宽松·全景发散）：跨领域潜在组合、架构理念相通、同语言工程互补等弱关联（适合激发灵感）

关键要求：
1. **全面扫描，拒绝遗漏**：请务必检查【本轮重点仓库】里的**每一个**仓库！只要它在【全量仓库参考目录】中有同类、配套、上下游或弱互补对象，就为它建立 1~4 条关系（不要只挑最热门的几个明星项目连线）。只有真正与技术生态完全无关的仓库（例如菜谱）才保持孤立。
2. **打破分类边界**：重点挖掘跨分类的真实联系（例如 AI Agent 与前端 Web UI、多模态 OCR/解析与 RAG、工具 CLI 与 Agent）。
3. **精确引用**：source 和 target 必须**精确等于**列表中的仓库 full_name，绝对不能编造不在列表里的仓库；每条边至少有一端属于【本轮重点仓库】，另一端可以是【全量仓库参考目录】中的任意仓库。
4. **简明中文表达**：label 为 2~6 字精炼中文标签（如「Web 配套」「一线竞品」「上游文档解析」「技能生态」「前端工具链」）；reason 为 12~30 字具体中文说明。
5. **高效直出**：请直接快速判断并输出最终 JSON，**切勿**在内部思考过程中逐对枚举或长篇反复推敲，以免耗尽输出长度。
6. 只输出纯 JSON 对象，不要输出任何额外说明文字：
{"edges":[{"source":"owner/a","target":"owner/b","type":"ecosystem","strength":5,"label":"Web 配套","reason":"pi-web 是专门为 pi coding agent 打造的 Web 交互界面"}]}`;

function normalizeRepoKeyCandidate(
  raw: string,
  validRepoKeys: Set<string>,
  uniqueShortNames: Map<string, string>
): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(?:www\.)?github\.com\//, '')
    .replace(/\.git$/, '')
    .replace(/^\/+|\/+$/g, '');
  if (!cleaned) return null;
  if (validRepoKeys.has(cleaned)) return cleaned;
  const short = cleaned.includes('/') ? cleaned.split('/').pop()! : cleaned;
  return uniqueShortNames.get(short) ?? null;
}

function extractEdgesFromLlmText(
  rawText: string,
  validRepoKeys: Set<string>
): GraphEdge[] {
  const shortCounts = new Map<string, number>();
  const shortToFull = new Map<string, string>();
  for (const full of validRepoKeys) {
    const short = full.includes('/') ? full.split('/').pop()! : full;
    shortCounts.set(short, (shortCounts.get(short) ?? 0) + 1);
    shortToFull.set(short, full);
  }
  const uniqueShortNames = new Map<string, string>();
  for (const [short, count] of shortCounts.entries()) {
    if (count === 1) {
      uniqueShortNames.set(short, shortToFull.get(short)!);
    }
  }

  const cleaned = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();

  let rawEdges: unknown[] = [];

  const tryParse = (text: string): boolean => {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown> | unknown[];
      if (Array.isArray(parsed)) {
        rawEdges = parsed;
        return true;
      }
      if (parsed && typeof parsed === 'object') {
        const list = parsed.edges ?? parsed.links ?? parsed.relations ?? parsed.relationships;
        if (Array.isArray(list)) {
          rawEdges = list;
          return true;
        }
      }
    } catch {
      // fallback below
    }
    return false;
  };

  if (!tryParse(cleaned)) {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      tryParse(cleaned.slice(firstBrace, lastBrace + 1));
    }
  }

  if (rawEdges.length === 0) {
    const firstBracket = cleaned.indexOf('[');
    const lastBracket = cleaned.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      tryParse(cleaned.slice(firstBracket, lastBracket + 1));
    }
  }

  if (rawEdges.length === 0) {
    const objMatches =
      cleaned.match(/\{[^{}]*"(?:source|from)"[^{}]*"(?:target|to)"[^{}]*\}/g) ?? [];
    for (const m of objMatches) {
      try {
        rawEdges.push(JSON.parse(m));
      } catch {
        // skip malformed fragment
      }
    }
  }

  const results: GraphEdge[] = [];
  for (const item of rawEdges) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawSourceStr =
      typeof rec.source === 'string'
        ? rec.source
        : typeof rec.from === 'string'
          ? rec.from
          : '';
    const rawTargetStr =
      typeof rec.target === 'string'
        ? rec.target
        : typeof rec.to === 'string'
          ? rec.to
          : '';
    const rawSource = normalizeRepoKeyCandidate(rawSourceStr, validRepoKeys, uniqueShortNames);
    const rawTarget = normalizeRepoKeyCandidate(rawTargetStr, validRepoKeys, uniqueShortNames);
    if (!rawSource || !rawTarget || rawSource === rawTarget) continue;

    const rawType = typeof rec.type === 'string' ? (rec.type.trim().toLowerCase() as GraphRelationType) : 'complementary';
    const type: GraphRelationType = AI_RELATION_TYPES.has(rawType) ? rawType : 'complementary';
    const strength = Math.max(2, Math.min(5, Math.round(Number(rec.strength) || 3)));
    const label =
      typeof rec.label === 'string' && rec.label.trim()
        ? rec.label.trim().slice(0, 16)
        : type === 'alternative'
          ? '同类方案'
          : type === 'ecosystem'
            ? '生态配套'
            : type === 'complementary'
              ? '上下游协同'
              : type === 'evolution'
                ? '技术演进'
                : '学习对应';
    const reason =
      typeof rec.reason === 'string' && rec.reason.trim()
        ? rec.reason.trim().slice(0, 120)
        : `${label}关联`;

    const pair = rawSource < rawTarget ? `${rawSource}__${rawTarget}` : `${rawTarget}__${rawSource}`;
    results.push({
      id: `ai:${type}:${pair}`,
      source: rawSource,
      target: rawTarget,
      type,
      strength,
      label,
      reason,
      origin: 'ai',
      directed: type === 'ecosystem' || type === 'complementary' || type === 'evolution' || type === 'learning',
    });
  }

  return results;
}

function mergeEdgeLists(base: GraphEdge[], incoming: GraphEdge[]): GraphEdge[] {
  const map = new Map<string, GraphEdge>();
  const add = (edge: GraphEdge) => {
    const pairKey =
      edge.source < edge.target ? `${edge.source}::${edge.target}` : `${edge.target}::${edge.source}`;
    const existing = map.get(pairKey);
    if (!existing || edge.strength > existing.strength) {
      map.set(pairKey, edge);
    }
  };
  base.forEach(add);
  incoming.forEach(add);
  return Array.from(map.values());
}

/**
 * Splits focus targets into balanced batches of ~28 repos.
 * Unlike isolated batching, every batch STILL sees the full global catalog (up to 280 repos)
 * so cross-category and cross-batch relations are never missed.
 */
function buildFocusBatches(
  targetRepos: GitHubRepo[],
  repoCategories: Record<string, string[]>,
  maxFocusBatchSize = 32
): GitHubRepo[][] {
  if (targetRepos.length <= maxFocusBatchSize) {
    return [targetRepos];
  }

  // Group by category for clean organization while the reference catalog stays global
  const groups = new Map<string, GitHubRepo[]>();
  for (const r of targetRepos) {
    const cat = repoCategories[r.full_name.toLowerCase()]?.[0] ?? '__other__';
    const arr = groups.get(cat) ?? [];
    arr.push(r);
    groups.set(cat, arr);
  }
  const ordered: GitHubRepo[] = [];
  for (const list of groups.values()) {
    list.sort((a, b) => b.stargazers_count - a.stargazers_count);
    ordered.push(...list);
  }

  // Split evenly so we never waste an extra LLM round-trip on a tiny tail batch (e.g. 60 -> 30 + 30)
  const batchCount = Math.ceil(ordered.length / maxFocusBatchSize);
  const evenSize = Math.ceil(ordered.length / batchCount);
  const batches: GitHubRepo[][] = [];
  for (let i = 0; i < ordered.length; i += evenSize) {
    batches.push(ordered.slice(i, i + evenSize));
  }
  return batches;
}

/**
 * For collections <= 280 repos, returns the ENTIRE collection as the reference catalog (zero blind spots!).
 * For very large collections (> 280 repos), builds a smart 260-repo global context containing:
 * focus repos + local-similarity neighbors + same-category peers + cross-category star hubs.
 */
function selectReferenceCatalog(
  focusBatch: GitHubRepo[],
  allRepos: GitHubRepo[],
  repoCategories: Record<string, string[]>,
  localNeighborMap: Map<string, Set<string>>,
  maxCatalogSize = 280
): GitHubRepo[] {
  if (allRepos.length <= maxCatalogSize) {
    return allRepos;
  }

  const byKey = new Map(allRepos.map((r) => [r.full_name.toLowerCase(), r]));
  const selected = new Map<string, GitHubRepo>();
  const add = (r?: GitHubRepo) => {
    if (!r) return;
    const k = r.full_name.toLowerCase();
    if (!selected.has(k)) selected.set(k, r);
  };

  // 1. All focus repos
  focusBatch.forEach(add);

  // 2. All local TF-IDF / ecosystem / owner / note neighbors of focus repos (cross-category bridges!)
  for (const r of focusBatch) {
    const neighbors = localNeighborMap.get(r.full_name.toLowerCase());
    if (neighbors) {
      neighbors.forEach((nk) => add(byKey.get(nk)));
    }
  }

  // 3. Same-category peers sorted by stars
  const focusCats = new Set<string>();
  focusBatch.forEach((r) => {
    (repoCategories[r.full_name.toLowerCase()] ?? []).forEach((c) => focusCats.add(c));
  });
  const sameCatPeers = allRepos
    .filter((r) => (repoCategories[r.full_name.toLowerCase()] ?? []).some((c) => focusCats.has(c)))
    .sort((a, b) => b.stargazers_count - a.stargazers_count);
  for (const peer of sameCatPeers) {
    if (selected.size >= Math.floor(maxCatalogSize * 0.72)) break;
    add(peer);
  }

  // 4. Fill remaining slots with highest-star global hubs across all categories
  const globalHubs = [...allRepos].sort((a, b) => b.stargazers_count - a.stargazers_count);
  for (const hub of globalHubs) {
    if (selected.size >= maxCatalogSize) break;
    add(hub);
  }

  return Array.from(selected.values());
}

export async function analyzeRepoGraphWithLlm(params: {
  config: LlmConfig;
  repos: GitHubRepo[];
  categories: Category[];
  repoCategories: Record<string, string[]>;
  repoNotes: Record<string, RepoNote>;
  existingSnapshot?: AiGraphSnapshot | null;
  mode: 'full' | 'incremental';
  onProgress?: (progress: LlmGraphProgress) => void;
  signal?: AbortSignal;
}): Promise<AiGraphSnapshot> {
  const {
    config,
    repos,
    categories,
    repoCategories,
    repoNotes,
    existingSnapshot,
    mode,
    onProgress,
    signal,
  } = params;

  if (repos.length < 2) {
    throw new Error('至少需要 2 个收藏仓库才能生成关系图谱。');
  }

  const categoriesById = new Map(categories.map((c) => [c.id, c.name]));
  const allRepoKeys = new Set(repos.map((r) => r.full_name.toLowerCase()));

  // Precompute local neighbor hints (only used to prioritize candidates when repo count > 280)
  const localNeighborMap = new Map<string, Set<string>>();
  if (repos.length > 280) {
    const localEdges = buildLocalGraphEdges(repos, repoCategories, repoNotes);
    for (const e of localEdges) {
      if (!localNeighborMap.has(e.source)) localNeighborMap.set(e.source, new Set());
      if (!localNeighborMap.has(e.target)) localNeighborMap.set(e.target, new Set());
      localNeighborMap.get(e.source)!.add(e.target);
      localNeighborMap.get(e.target)!.add(e.source);
    }
  }

  let baseEdges: GraphEdge[] = [];
  let focusTargets: GitHubRepo[] = repos;

  if (mode === 'incremental' && existingSnapshot && existingSnapshot.analyzedRepos.length > 0) {
    const analyzedSet = new Set(existingSnapshot.analyzedRepos.map((k) => k.toLowerCase()));
    const newRepos = repos.filter((r) => !analyzedSet.has(r.full_name.toLowerCase()));
    if (newRepos.length === 0) {
      return existingSnapshot;
    }
    baseEdges = existingSnapshot.edges.filter(
      (e) => allRepoKeys.has(e.source) && allRepoKeys.has(e.target)
    );
    focusTargets = newRepos;
  }

  const focusBatches = buildFocusBatches(focusTargets, repoCategories, 22);
  const allowGapFill = mode === 'full';
  const plannedSteps = focusBatches.length + (allowGapFill ? 1 : 0);

  let collectedEdges = [...baseEdges];
  let lastRawSample = '';
  let lastFinishReason = '';

  const runFocusBatch = async (
    batchRepos: GitHubRepo[],
    catalogRepos: GitHubRepo[],
    catalogKeys: Set<string>,
    isGapFill: boolean,
    canSplit = true
  ): Promise<GraphEdge[]> => {
    const batchKeySet = new Set(batchRepos.map((r) => r.full_name.toLowerCase()));
    const focusLines = batchRepos
      .map((r) => summarizeRepoCompact(r, categoriesById, repoCategories, repoNotes, true))
      .join('\n');
    const referenceOnly = catalogRepos.filter((r) => !batchKeySet.has(r.full_name.toLowerCase()));
    const referenceLines = referenceOnly
      .map((r) => summarizeRepoCompact(r, categoriesById, repoCategories, repoNotes, false))
      .join('\n');

    const targetEdgeMin = Math.max(12, Math.round(batchRepos.length * 1.1));
    const targetEdgeMax = Math.max(24, Math.round(batchRepos.length * 2.2));

    const userPrompt = isGapFill
      ? `以下 ${batchRepos.length} 个仓库在上一轮尚未建立关联，请逐一审视并从它们彼此间及下方【其余仓库参考目录】中挖掘被遗漏的关联（强度 2~5 级）；只有完全与软件技术无关的项目才保持孤立：\n\n【待补漏孤立仓库（${batchRepos.length} 个）】\n${focusLines}\n\n【其余仓库参考目录（${referenceOnly.length} 个）】\n${referenceLines}\n\n请直接输出纯 JSON 关系列表：`
      : referenceOnly.length > 0
        ? `【本轮重点仓库（共 ${batchRepos.length} 个，请逐一为每个仓库挖掘关系）】\n${focusLines}\n\n【全量仓库参考目录中的其余仓库（共 ${referenceOnly.length} 个，可与重点仓库跨分类连边）】\n${referenceLines}\n\n请覆盖【本轮重点仓库】中的每个项目，直接输出约 ${targetEdgeMin}~${targetEdgeMax} 条覆盖强度 2~5 级的关系 JSON：`
        : `【全部仓库（共 ${batchRepos.length} 个，请逐一为每个仓库挖掘关系）】\n${focusLines}\n\n请全面覆盖列表中每个仓库，直接输出约 ${targetEdgeMin}~${targetEdgeMax} 条覆盖强度 2~5 级的关系 JSON：`;

    // Use reasoningEffort: 'low' and omit artificial max_tokens cap so thinking models don't starve final JSON
    const { content, finishReason } = await callChatCompletion(
      config,
      [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.25, reasoningEffort: 'low', signal }
    );

    lastRawSample = content.trim().slice(0, 140) || lastRawSample;
    lastFinishReason = finishReason || lastFinishReason;

    const parsed = extractEdgesFromLlmText(content, catalogKeys);

    // If a thinking model still exhausted tokens on this batch, automatically bisect and retry cleanly
    if (parsed.length === 0 && finishReason === 'length' && canSplit && batchRepos.length >= 8) {
      const mid = Math.ceil(batchRepos.length / 2);
      const firstHalf = await runFocusBatch(
        batchRepos.slice(0, mid),
        catalogRepos,
        catalogKeys,
        isGapFill,
        false
      );
      const secondHalf = await runFocusBatch(
        batchRepos.slice(mid),
        catalogRepos,
        catalogKeys,
        isGapFill,
        false
      );
      return mergeEdgeLists(firstHalf, secondHalf);
    }

    return parsed;
  };

  for (let idx = 0; idx < focusBatches.length; idx += 1) {
    if (signal?.aborted) {
      throw new DOMException('已取消分析', 'AbortError');
    }

    const focusBatch = focusBatches[idx];
    const catalogRepos = selectReferenceCatalog(
      focusBatch,
      repos,
      repoCategories,
      localNeighborMap,
      280
    );
    const catalogKeys = new Set(catalogRepos.map((r) => r.full_name.toLowerCase()));

    onProgress?.({
      phase: 'batch',
      currentStep: idx + 1,
      totalSteps: plannedSteps,
      discoveredEdges: collectedEdges.length,
      message: `正在全局扫描第 ${idx + 1}/${focusBatches.length} 批（${focusBatch.length} 个重点 · 参考全集 ${catalogRepos.length} 个 · 已发现 ${collectedEdges.length} 条）...`,
    });

    const parsedEdges = await runFocusBatch(focusBatch, catalogRepos, catalogKeys, false, true);
    collectedEdges = mergeEdgeLists(collectedEdges, parsedEdges);
  }

  // Gap-fill pass: catch any repos left isolated (degree === 0) after main focus passes
  if (allowGapFill && !signal?.aborted) {
    const degreeMap = new Map<string, number>();
    for (const e of collectedEdges) {
      degreeMap.set(e.source, (degreeMap.get(e.source) ?? 0) + 1);
      degreeMap.set(e.target, (degreeMap.get(e.target) ?? 0) + 1);
    }

    const isolatedRepos = repos.filter((r) => (degreeMap.get(r.full_name.toLowerCase()) ?? 0) === 0);

    if (isolatedRepos.length >= 2) {
      const gapTargets = isolatedRepos.slice(0, 24);
      const catalogRepos = selectReferenceCatalog(
        gapTargets,
        repos,
        repoCategories,
        localNeighborMap,
        280
      );
      const catalogKeys = new Set(catalogRepos.map((r) => r.full_name.toLowerCase()));

      onProgress?.({
        phase: 'gapfill',
        currentStep: plannedSteps,
        totalSteps: plannedSteps,
        discoveredEdges: collectedEdges.length,
        message: `正在为 ${gapTargets.length} 个孤立仓库做查漏补缺（已发现 ${collectedEdges.length} 条关系）...`,
      });

      const gapEdges = await runFocusBatch(gapTargets, catalogRepos, catalogKeys, true, true);
      collectedEdges = mergeEdgeLists(collectedEdges, gapEdges);
    }
  }

  if (collectedEdges.length === 0) {
    const detail = !lastRawSample
      ? `模型返回了空正文${lastFinishReason ? `（finish_reason: ${lastFinishReason}）` : ''}，可能是深度思考模型在思考阶段耗尽了输出长度`
      : `未能从模型输出中解析出有效 JSON 关系（返回片段：「${lastRawSample}…」）`;
    throw new Error(`AI 挖掘未生成任何有效关系：${detail}`);
  }

  onProgress?.({
    phase: 'finalizing',
    currentStep: plannedSteps,
    totalSteps: plannedSteps,
    discoveredEdges: collectedEdges.length,
    message: `分析完成，共生成 ${collectedEdges.length} 条分层语义关系`,
  });

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    model: config.model.trim(),
    analyzedRepos: Array.from(allRepoKeys),
    edges: collectedEdges,
  };
}
