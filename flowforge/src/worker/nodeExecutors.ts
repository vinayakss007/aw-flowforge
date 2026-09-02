// src/worker/nodeExecutors.ts
import axios from 'axios';
import jsonata from 'jsonata';
import ivm from 'isolated-vm';
import type { WorkflowNode, NodeContext } from '../types/workflow';
import { executeConnector } from '../connectors/executor';
import { CONNECTOR_MAP } from '../connectors/registry';

export interface NodeResult {
  output: unknown;
  branchLabel?: string;
}

export async function safeEvaluate(expr: string, ctx: NodeContext): Promise<unknown> {
  let isolate: ivm.Isolate | undefined;
  try {
    isolate = new ivm.Isolate({ memoryLimit: 128 });
    const context = isolate.createContextSync();
    const global = context.global;

    global.setSync('$input', ctx.$input || null, { copy: true });
    global.setSync('$vars', ctx.$vars || {}, { copy: true });
    global.setSync('$env', ctx.$env || {}, { copy: true });
    global.setSync('$executionId', ctx.$executionId || '', { copy: true });

    const wrapped = `(async function() { return ${expr}; })()`;
    const script = isolate.compileScriptSync(wrapped);
    return await script.run(context, { timeout: 1000, promise: true, copy: true });
  } finally {
    if (isolate) isolate.dispose();
  }
}

export async function interpolate(value: unknown, ctx: NodeContext): Promise<unknown> {
  if (typeof value === 'string') {
    let resultStr = value;
    const matches = [...value.matchAll(/\{\{\s*(.+?)\s*\}\}/g)];
    for (const match of matches) {
      try {
        const r = await safeEvaluate(match[1], ctx);
        resultStr = resultStr.replace(match[0], r !== undefined ? String(r) : '');
      } catch {
        resultStr = resultStr.replace(match[0], '');
      }
    }
    return resultStr;
  }
  if (Array.isArray(value)) {
    const arr = [];
    for (const v of value) arr.push(await interpolate(v, ctx));
    return arr;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as any);
    const resolved = await Promise.all(
      entries.map(async ([k, v]) => [k, await interpolate(v, ctx)])
    );
    return Object.fromEntries(resolved);
  }
  return value;
}

// ─── CORE NODES ──────────────────────────────────────────────────────────────

async function executeTrigger(_node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  return { output: ctx.$input };
}

async function executeHttpRequest(node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  const cfg = node.config as any;
  const url = String(await interpolate(cfg.url, ctx));
  const headers = (await interpolate(cfg.headers || {}, ctx)) as Record<string,string>;
  const queryParams = cfg.queryParams ? await interpolate(cfg.queryParams, ctx) : undefined;
  const body = cfg.body ? await interpolate(cfg.body, ctx) : undefined;
  const timeout = cfg.timeout || 10000;

  const response = await axios({
    method: cfg.method || 'GET',
    url,
    headers,
    params: queryParams,
    data: body,
    timeout,
    validateStatus: () => true,
  });

  const output: any = { status: response.status, statusText: response.statusText, headers: response.headers, data: response.data };
  if (!cfg.returnFullResponse) return { output: response.data };
  return { output };
}

async function executeTransform(node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  const cfg = node.config as any;
  try {
    const expr = jsonata(cfg.expression);
    const output = await expr.evaluate(ctx.$input as object);
    return { output: output ?? null };
  } catch (err: any) {
    throw new Error(`Transform error: ${err.message}`);
  }
}

async function executeCondition(node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  const cfg = node.config as any;
  try {
    const result = Boolean(await safeEvaluate(cfg.expression, ctx));
    return { output: ctx.$input, branchLabel: result ? 'true' : 'false' };
  } catch (err: any) {
    throw new Error(`Condition error: ${err.message}`);
  }
}

async function executeDelay(node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  const cfg = node.config as any;
  let ms = cfg.duration || 1000;
  if (cfg.unit === 's') ms *= 1000;
  if (cfg.unit === 'm') ms *= 60000;
  if (cfg.unit === 'h') ms *= 3600000;
  ms = Math.min(ms, 3600000); // cap 1h
  await new Promise(resolve => setTimeout(resolve, ms));
  return { output: ctx.$input };
}

async function executeCode(node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  const cfg = node.config as any;
  let isolate: ivm.Isolate | undefined;
  try {
    isolate = new ivm.Isolate({ memoryLimit: 128 });
    const context = isolate.createContextSync();
    const global = context.global;

    global.setSync('$input', ctx.$input || null, { copy: true });
    global.setSync('$vars', ctx.$vars || {}, { copy: true });
    global.setSync('$env', ctx.$env || {}, { copy: true });
    global.setSync('$executionId', ctx.$executionId || '', { copy: true });

    const wrapped = `(async function() {\n${cfg.code}\n})()`;
    const script = isolate.compileScriptSync(wrapped);
    const result = await script.run(context, { timeout: 5000, promise: true, copy: true });

    return { output: result };
  } catch (err: any) {
    throw new Error(`Code node error: ${err.message}`);
  } finally {
    if (isolate) {
      isolate.dispose();
    }
  }
}

async function executeOutput(_node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  return { output: ctx.$input };
}

async function executeLoop(node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  const cfg = node.config as any;
  try {
    const expr = jsonata(cfg.inputPath || '$');
    const arr = await expr.evaluate(ctx.$input as object);
    if (!Array.isArray(arr)) throw new Error(`Loop input must be an array, got ${typeof arr}`);
    const maxIter = Math.min(cfg.maxIterations || 1000, 1000);
    return { output: arr.slice(0, maxIter) }; // executor walks items in workflowExecutor
  } catch (err: any) {
    throw new Error(`Loop error: ${err.message}`);
  }
}

async function executeSetVariable(node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  const cfg = node.config as any;
  try {
    const val = await safeEvaluate(cfg.value, ctx);
    ctx.$vars[cfg.name] = val;
    return { output: { ...ctx.$input as any, __varSet: { [cfg.name]: val } } };
  } catch (err: any) {
    throw new Error(`SetVariable error: ${err.message}`);
  }
}

async function executeGetVariable(node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  const cfg = node.config as any;
  const val = ctx.$vars[cfg.name] ?? cfg.defaultValue ?? null;
  return { output: { ...ctx.$input as any, [cfg.name]: val } };
}

async function executeMerge(node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  return { output: ctx.$input };
}

async function executeErrorHandler(_node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  return { output: ctx.$input };
}

async function executeNote(_node: WorkflowNode, _ctx: NodeContext): Promise<NodeResult> {
  return { output: null };
}

// ─── DISPATCHER ──────────────────────────────────────────────────────────────

export async function executeNode(node: WorkflowNode, ctx: NodeContext): Promise<NodeResult> {
  // Check if it's a connector node
  if (CONNECTOR_MAP.has(node.type as import('../types/workflow').ConnectorNodeType)) {
    const result = await executeConnector(node, ctx);
    return result;
  }

  switch (node.type) {
    case 'trigger':       return executeTrigger(node, ctx);
    case 'http_request':  return executeHttpRequest(node, ctx);
    case 'transform':     return executeTransform(node, ctx);
    case 'condition':     return executeCondition(node, ctx);
    case 'delay':         return executeDelay(node, ctx);
    case 'code':          return executeCode(node, ctx);
    case 'output':        return executeOutput(node, ctx);
    case 'loop':          return executeLoop(node, ctx);
    case 'set_variable':  return executeSetVariable(node, ctx);
    case 'get_variable':  return executeGetVariable(node, ctx);
    case 'merge':         return executeMerge(node, ctx);
    case 'error_handler': return executeErrorHandler(node, ctx);
    case 'note':          return executeNote(node, ctx);
    default:
      throw new Error(`Unknown node type: ${(node as any).type}`);
  }
}
