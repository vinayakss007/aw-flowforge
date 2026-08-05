// src/worker/aiAgent.ts
// ══════════════════════════════════════════════════════════════════════════════
// Native AI Agent node — a provider-agnostic LLM with a real tool-calling loop.
//
// This is the capability that turns FlowForge from "a workflow tool with AI
// connectors" into an AI-native automation platform (n8n AI Agent / Zapier AI):
//
//   • Talks to OpenAI (chat completions) or Anthropic (messages) using a stored
//     credential's apiKey.
//   • Exposes TOOLS the model can call mid-reasoning:
//       – built-in safe tools: `calculator`, `current_time`
//       – user-defined HTTP tools (call any REST endpoint with model-chosen args)
//   • Runs an agent loop: call model → if it requests tools, execute them and
//     feed results back → repeat until the model answers or maxIterations is hit.
//   • Returns the final answer plus a full tool-call trace and token usage so the
//     run is fully auditable in the step log / RightPanel.
//
// The LLM HTTP calls and HTTP-tool calls both go through the shared axios import,
// which makes the whole loop unit-testable by mocking axios (see
// tests/unit/aiAgent.test.ts) — no network or API key required in CI.
// ══════════════════════════════════════════════════════════════════════════════

import axios from 'axios';
import type { WorkflowNode, NodeContext } from '../types/workflow';

// NodeResult is imported type-only to avoid a runtime circular import with
// nodeExecutors.ts (which imports this module's runAiAgent at runtime).
import type { NodeResult } from './nodeExecutors';

// ── Tunables ──────────────────────────────────────────────────────────────────
const DEFAULT_MAX_ITERATIONS = 6;
const HARD_MAX_ITERATIONS = 12;
const DEFAULT_MAX_TOKENS = 1024;
const TOOL_HTTP_TIMEOUT_MS = 15_000;
const LLM_HTTP_TIMEOUT_MS = 60_000;

const DEFAULT_MODELS: Record<AgentProvider, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-sonnet-4-5',
};

// ── Public types ────────────────────────────────────────────────────────────
export type AgentProvider = 'openai' | 'anthropic';

/** A tool the agent can call. Built-in tools omit `url`; HTTP tools require it. */
export interface AgentToolDef {
  name: string;
  description: string;
  /** JSON-Schema "properties" object describing the tool arguments. */
  parameters?: Record<string, unknown>;
  /** Names of required parameters. */
  required?: string[];
  // HTTP tool fields:
  url?: string;
  method?: string;
  headers?: Record<string, string>;
  /**
   * How model-chosen args are sent for HTTP tools:
   *   'query' (default for GET) → query string
   *   'body'  (default for non-GET) → JSON body
   */
  send?: 'query' | 'body';
}

export interface ToolCallTrace {
  iteration: number;
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
  ok: boolean;
  error?: string;
}

export interface AgentResult {
  output: string;
  /** Parsed JSON when responseFormat === 'json' and the answer is valid JSON. */
  json?: unknown;
  provider: AgentProvider;
  model: string;
  iterations: number;
  toolCalls: ToolCallTrace[];
  usage: { inputTokens: number; outputTokens: number };
  stopReason: 'answered' | 'max_iterations';
}

// ── Template interpolation ({{ $input.x }}) ───────────────────────────────────
function interpolate(value: string, ctx: NodeContext): string {
  return value.replace(/\{\{\s*(.+?)\s*\}\}/g, (_m, expr) => {
    try {
      const fn = new Function('$input', '$vars', '$env', '$executionId', `return ${expr}`);
      const r = fn(ctx.$input, ctx.$vars, ctx.$env, ctx.$executionId);
      if (r === undefined || r === null) return '';
      return typeof r === 'object' ? JSON.stringify(r) : String(r);
    } catch {
      return '';
    }
  });
}

// ── Tool assembly ─────────────────────────────────────────────────────────────
const BUILTIN_CALCULATOR: AgentToolDef = {
  name: 'calculator',
  description:
    'Evaluate a basic arithmetic expression. Supports + - * / % ** and parentheses. ' +
    'Use this for any math instead of computing it yourself.',
  parameters: {
    expression: { type: 'string', description: 'e.g. "(1234 * 9) / 3 + 17"' },
  },
  required: ['expression'],
};

const BUILTIN_CURRENT_TIME: AgentToolDef = {
  name: 'current_time',
  description: 'Return the current date and time as an ISO-8601 UTC string.',
  parameters: {},
  required: [],
};

function parseToolList(raw: unknown): AgentToolDef[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      list = JSON.parse(trimmed);
    } catch {
      throw new Error('ai_agent: `tools` must be valid JSON (an array of tool definitions)');
    }
  }
  if (list == null) return [];
  if (!Array.isArray(list)) throw new Error('ai_agent: `tools` must be a JSON array');
  return list.map((t: any, i: number) => {
    if (!t || typeof t !== 'object') throw new Error(`ai_agent: tool #${i} is not an object`);
    if (!t.name || typeof t.name !== 'string') throw new Error(`ai_agent: tool #${i} is missing "name"`);
    if (!t.url || typeof t.url !== 'string') throw new Error(`ai_agent: HTTP tool "${t.name}" is missing "url"`);
    return {
      name: t.name,
      description: String(t.description || `Call the ${t.name} API`),
      parameters: t.parameters && typeof t.parameters === 'object' ? t.parameters : {},
      required: Array.isArray(t.required) ? t.required : [],
      url: t.url,
      method: (t.method || 'GET').toUpperCase(),
      headers: t.headers && typeof t.headers === 'object' ? t.headers : {},
      send: t.send === 'body' || t.send === 'query' ? t.send : undefined,
    } as AgentToolDef;
  });
}

function buildTools(cfg: any): AgentToolDef[] {
  const tools: AgentToolDef[] = [];
  // Built-in tools are on by default; opt out with enableBuiltinTools === false.
  if (cfg.enableBuiltinTools !== false) {
    tools.push(BUILTIN_CALCULATOR, BUILTIN_CURRENT_TIME);
  }
  tools.push(...parseToolList(cfg.tools));
  // De-dupe by name (later definitions win) and guard against empty names.
  const byName = new Map<string, AgentToolDef>();
  for (const t of tools) if (t.name) byName.set(t.name, t);
  return [...byName.values()];
}

// ── Tool execution ────────────────────────────────────────────────────────────
function safeCalculate(expression: string): number {
  const expr = String(expression || '');
  // Whitelist: digits, whitespace, decimal points, and the operators + - * / % ( )
  if (!/^[\d\s.+\-*/%()]+$/.test(expr)) {
    throw new Error(`calculator: expression contains unsupported characters`);
  }
  if (expr.length > 256) throw new Error('calculator: expression too long');
  // eslint-disable-next-line no-new-func
  const fn = new Function(`"use strict"; return (${expr});`);
  const result = fn();
  if (typeof result !== 'number' || !Number.isFinite(result)) {
    throw new Error('calculator: expression did not evaluate to a finite number');
  }
  return result;
}

async function executeTool(
  tool: AgentToolDef,
  args: Record<string, unknown>,
): Promise<unknown> {
  if (tool.name === 'calculator') {
    return { result: safeCalculate(String(args.expression ?? '')) };
  }
  if (tool.name === 'current_time') {
    return { now: new Date().toISOString() };
  }
  // HTTP tool
  if (!tool.url) throw new Error(`tool "${tool.name}" has no url`);
  const method = (tool.method || 'GET').toUpperCase();
  const send = tool.send || (method === 'GET' || method === 'HEAD' ? 'query' : 'body');
  const resp = await axios({
    method,
    url: tool.url,
    headers: tool.headers || {},
    params: send === 'query' ? args : undefined,
    data: send === 'body' ? args : undefined,
    timeout: TOOL_HTTP_TIMEOUT_MS,
    validateStatus: () => true,
  });
  return { status: resp.status, data: resp.data };
}

// ── Provider tool-spec formatting ─────────────────────────────────────────────
function openaiToolSpec(tools: AgentToolDef[]) {
  return tools.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: {
        type: 'object',
        properties: t.parameters || {},
        required: t.required || [],
      },
    },
  }));
}

function anthropicToolSpec(tools: AgentToolDef[]) {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: {
      type: 'object',
      properties: t.parameters || {},
      required: t.required || [],
    },
  }));
}

// ── OpenAI agent loop ─────────────────────────────────────────────────────────
async function runOpenAiAgent(opts: {
  apiKey: string;
  model: string;
  systemPrompt?: string;
  userMessage: string;
  temperature: number;
  maxTokens: number;
  tools: AgentToolDef[];
  toolMap: Map<string, AgentToolDef>;
  maxIterations: number;
  jsonMode: boolean;
}): Promise<AgentResult> {
  const headers = { Authorization: `Bearer ${opts.apiKey}`, 'Content-Type': 'application/json' };
  const messages: any[] = [];
  if (opts.systemPrompt) messages.push({ role: 'system', content: opts.systemPrompt });
  messages.push({ role: 'user', content: opts.userMessage });

  const toolSpec = opts.tools.length ? openaiToolSpec(opts.tools) : undefined;
  const toolCalls: ToolCallTrace[] = [];
  const usage = { inputTokens: 0, outputTokens: 0 };

  for (let iteration = 1; iteration <= opts.maxIterations; iteration++) {
    const body: any = {
      model: opts.model,
      messages,
      temperature: opts.temperature,
      max_tokens: opts.maxTokens,
    };
    if (toolSpec) {
      body.tools = toolSpec;
      body.tool_choice = 'auto';
    }
    if (opts.jsonMode && !toolSpec) body.response_format = { type: 'json_object' };

    const r = await axios.post('https://api.openai.com/v1/chat/completions', body, {
      headers,
      timeout: LLM_HTTP_TIMEOUT_MS,
    });
    usage.inputTokens += r.data?.usage?.prompt_tokens || 0;
    usage.outputTokens += r.data?.usage?.completion_tokens || 0;

    const msg = r.data?.choices?.[0]?.message;
    const requestedTools = msg?.tool_calls as any[] | undefined;

    if (requestedTools && requestedTools.length) {
      // Record the assistant's tool-request turn verbatim, then answer each call.
      messages.push(msg);
      for (const call of requestedTools) {
        const name = call.function?.name;
        let args: Record<string, unknown> = {};
        try {
          args = call.function?.arguments ? JSON.parse(call.function.arguments) : {};
        } catch {
          args = {};
        }
        const tool = opts.toolMap.get(name);
        let result: unknown;
        let ok = true;
        let error: string | undefined;
        try {
          if (!tool) throw new Error(`unknown tool "${name}"`);
          result = await executeTool(tool, args);
        } catch (err: any) {
          ok = false;
          error = err.message;
          result = { error: err.message };
        }
        toolCalls.push({ iteration, tool: name, args, result, ok, error });
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: typeof result === 'string' ? result : JSON.stringify(result),
        });
      }
      continue; // loop again so the model can use the tool results
    }

    // No tool calls → final answer.
    const content = typeof msg?.content === 'string' ? msg.content : '';
    return finalize(content, 'openai', opts.model, iteration, toolCalls, usage, 'answered', opts.jsonMode);
  }

  return finalize('', 'openai', opts.model, opts.maxIterations, toolCalls, usage, 'max_iterations', opts.jsonMode);
}

// ── Anthropic agent loop ──────────────────────────────────────────────────────
async function runAnthropicAgent(opts: {
  apiKey: string;
  model: string;
  systemPrompt?: string;
  userMessage: string;
  temperature: number;
  maxTokens: number;
  tools: AgentToolDef[];
  toolMap: Map<string, AgentToolDef>;
  maxIterations: number;
  jsonMode: boolean;
}): Promise<AgentResult> {
  const headers = {
    'x-api-key': opts.apiKey,
    'anthropic-version': '2023-06-01',
    'Content-Type': 'application/json',
  };
  const messages: any[] = [{ role: 'user', content: opts.userMessage }];
  const toolSpec = opts.tools.length ? anthropicToolSpec(opts.tools) : undefined;
  const toolCalls: ToolCallTrace[] = [];
  const usage = { inputTokens: 0, outputTokens: 0 };

  for (let iteration = 1; iteration <= opts.maxIterations; iteration++) {
    const body: any = {
      model: opts.model,
      max_tokens: opts.maxTokens,
      temperature: opts.temperature,
      messages,
    };
    if (opts.systemPrompt) body.system = opts.systemPrompt;
    if (toolSpec) body.tools = toolSpec;

    const r = await axios.post('https://api.anthropic.com/v1/messages', body, {
      headers,
      timeout: LLM_HTTP_TIMEOUT_MS,
    });
    usage.inputTokens += r.data?.usage?.input_tokens || 0;
    usage.outputTokens += r.data?.usage?.output_tokens || 0;

    const blocks: any[] = Array.isArray(r.data?.content) ? r.data.content : [];
    const toolUses = blocks.filter((b) => b.type === 'tool_use');

    if (toolUses.length) {
      // Echo the assistant's content (incl. tool_use blocks), then return tool_result blocks.
      messages.push({ role: 'assistant', content: blocks });
      const toolResults: any[] = [];
      for (const use of toolUses) {
        const name = use.name;
        const args = (use.input || {}) as Record<string, unknown>;
        const tool = opts.toolMap.get(name);
        let result: unknown;
        let ok = true;
        let error: string | undefined;
        try {
          if (!tool) throw new Error(`unknown tool "${name}"`);
          result = await executeTool(tool, args);
        } catch (err: any) {
          ok = false;
          error = err.message;
          result = { error: err.message };
        }
        toolCalls.push({ iteration, tool: name, args, result, ok, error });
        toolResults.push({
          type: 'tool_result',
          tool_use_id: use.id,
          content: typeof result === 'string' ? result : JSON.stringify(result),
          is_error: !ok,
        });
      }
      messages.push({ role: 'user', content: toolResults });
      continue;
    }

    // No tool use → final answer (concatenate text blocks).
    const content = blocks
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('');
    return finalize(content, 'anthropic', opts.model, iteration, toolCalls, usage, 'answered', opts.jsonMode);
  }

  return finalize('', 'anthropic', opts.model, opts.maxIterations, toolCalls, usage, 'max_iterations', opts.jsonMode);
}

// ── Result finalization ─────────────────────────────────────────────────────
function finalize(
  content: string,
  provider: AgentProvider,
  model: string,
  iterations: number,
  toolCalls: ToolCallTrace[],
  usage: { inputTokens: number; outputTokens: number },
  stopReason: 'answered' | 'max_iterations',
  jsonMode: boolean,
): AgentResult {
  const result: AgentResult = {
    output: content,
    provider,
    model,
    iterations,
    toolCalls,
    usage,
    stopReason,
  };
  if (jsonMode && content) {
    try {
      result.json = JSON.parse(content);
    } catch {
      /* leave json undefined if the model didn't return valid JSON */
    }
  }
  return result;
}

// ── Public entry point ────────────────────────────────────────────────────────
export async function runAiAgent(node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  const cfg = (node.config || {}) as any;

  const provider: AgentProvider = cfg.provider === 'anthropic' ? 'anthropic' : 'openai';
  const apiKey = String(ctx.$credentials?.apiKey || cfg.apiKey || '').trim();
  if (!apiKey) {
    throw new Error(
      'ai_agent: no API key. Attach an OpenAI/Anthropic credential (with an `apiKey` field) to this node.',
    );
  }

  const userMessageRaw = cfg.userMessage ?? cfg.prompt;
  if (!userMessageRaw || !String(userMessageRaw).trim()) {
    throw new Error('ai_agent: `userMessage` is required');
  }

  const model = String(cfg.model || DEFAULT_MODELS[provider]);
  const systemPrompt = cfg.systemPrompt ? interpolate(String(cfg.systemPrompt), ctx) : undefined;
  const userMessage = interpolate(String(userMessageRaw), ctx);
  const temperature = typeof cfg.temperature === 'number' ? cfg.temperature : 0.7;
  const maxTokens = Math.max(1, Math.min(Number(cfg.maxTokens) || DEFAULT_MAX_TOKENS, 8192));
  const maxIterations = Math.max(
    1,
    Math.min(Number(cfg.maxIterations) || DEFAULT_MAX_ITERATIONS, HARD_MAX_ITERATIONS),
  );
  const jsonMode = cfg.responseFormat === 'json';

  const tools = buildTools(cfg);
  const toolMap = new Map(tools.map((t) => [t.name, t]));

  const shared = {
    apiKey,
    model,
    systemPrompt,
    userMessage,
    temperature,
    maxTokens,
    tools,
    toolMap,
    maxIterations,
    jsonMode,
  };

  const result =
    provider === 'anthropic' ? await runAnthropicAgent(shared) : await runOpenAiAgent(shared);

  return { output: result };
}
