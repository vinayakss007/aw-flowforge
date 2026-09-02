// src/worker/workflowExecutor.ts
import { db } from '../lib/db';
import { executeNode } from './nodeExecutors';
import { loadCredentialsForNode } from '../connectors/credentialVault';
import type { WorkflowDefinition, WorkflowNode, WorkflowEdge, NodeContext } from '../types/workflow';

interface ExecutorOptions {
  executionId: string; tenantId: string; workflowId: string;
  definition: WorkflowDefinition; inputData: Record<string, unknown>;
}

function buildAdjacency(edges: WorkflowEdge[]): Map<string, WorkflowEdge[]> {
  const adj = new Map<string, WorkflowEdge[]>();
  for (const edge of edges) {
    if (!adj.has(edge.source)) adj.set(edge.source, []);
    adj.get(edge.source)!.push(edge);
  }
  return adj;
}

function findTriggerNode(nodes: WorkflowNode[]): WorkflowNode {
  const t = nodes.find(n => n.type === 'trigger');
  if (!t) throw new Error('Workflow has no trigger node');
  return t;
}

export async function runWorkflow(opts: ExecutorOptions): Promise<unknown> {
  const { executionId, tenantId, workflowId, definition, inputData } = opts;
  const { nodes, edges } = definition;
  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  const adj = buildAdjacency(edges);
  const triggerNode = findTriggerNode(nodes);

  await db.execution.update({ where: { id: executionId }, data: { status: 'RUNNING', startedAt: new Date() } });

  // Load database variables securely
  const dbVars = await db.variable.findMany({
    where: {
      tenantId,
      OR: [{ scope: 'tenant' }, { scope: 'workflow', workflowId }]
    }
  });
  const envVars = dbVars.reduce((acc, v) => ({ ...acc, [v.key]: v.value }), {} as Record<string, string>);

  const startTime = Date.now();
  // Shared mutable vars across the execution
  const $vars: Record<string, unknown> = { ...(definition.variables || {}) };
  const queue: Array<{ nodeId: string; data: unknown }> = [{ nodeId: triggerNode.id, data: inputData }];
  let finalOutput: unknown = null;
  const visitedNodes = new Set<string>();
  const stepLogs: any[] = [];

  try {
    while (queue.length > 0) {
      const { nodeId, data } = queue.shift()!;
      if (visitedNodes.has(nodeId)) continue;
      visitedNodes.add(nodeId);

      const node = nodeMap.get(nodeId);
      if (!node) throw new Error(`Node not found: ${nodeId}`);

      // Skip note nodes
      if (node.type === 'note') {
        const outEdges = adj.get(nodeId) || [];
        for (const edge of outEdges) queue.push({ nodeId: edge.target, data });
        continue;
      }

      // Load credentials for this node
      const $credentials = await loadCredentialsForNode(node.credentialId, tenantId);

      const ctx: NodeContext = {
        $input: data,
        $env: envVars,
        $executionId: executionId,
        $tenantId: tenantId,
        $vars,
        $credentials,
      };

      const startedAt = new Date();
      const stepStart = Date.now();
      let stepOutput: unknown;
      let branchLabel: string | undefined;
      let retryCount = 0;
      const maxRetries = node.retryOnFail ? (node.maxRetries || 3) : 0;
      let stepStatus = 'RUNNING';
      let errorMsg: string | undefined;

      try {
        while (true) {
          try {
            const result = await executeNode(node, ctx);
            stepOutput = result.output;
            branchLabel = result.branchLabel;
            finalOutput = stepOutput;
            stepStatus = 'SUCCESS';
            break;
          } catch (err: any) {
            if (retryCount < maxRetries) {
              retryCount++;
              console.warn(`[Executor] Node ${node.id} retry ${retryCount}/${maxRetries}: ${err.message}`);
              await new Promise(r => setTimeout(r, 1000 * retryCount)); // backoff
              continue;
            }

            stepStatus = 'FAILED';
            errorMsg = err.message;

            if (node.continueOnFail) {
              stepOutput = { error: err.message, continueOnFail: true };
              branchLabel = 'error';
              break;
            }
            throw err;
          }
        }
      } finally {
        stepLogs.push({
          executionId, nodeId: node.id, nodeName: node.name, nodeType: node.type,
          status: stepStatus, inputData: data as any, outputData: stepOutput as any,
          errorMsg, startedAt, finishedAt: new Date(), durationMs: Date.now() - stepStart, retryCount
        });
      }

      // LOOP node: iterate items
      if (node.type === 'loop' && Array.isArray(stepOutput)) {
        const items = stepOutput as unknown[];
        const outEdges = adj.get(nodeId) || [];
        // For each item, enqueue each downstream node independently
        for (const item of items) {
          for (const edge of outEdges) {
            queue.push({ nodeId: edge.target, data: { item, index: items.indexOf(item), items } });
          }
        }
        continue;
      }

      const outEdges = adj.get(nodeId) || [];
      for (const edge of outEdges) {
        if (branchLabel !== undefined) {
          if (edge.label && edge.label !== branchLabel) continue;
        }
        queue.push({ nodeId: edge.target, data: stepOutput });
      }
    }

    const durationMs = Date.now() - startTime;
    await db.execution.update({ where: { id: executionId }, data: { status: 'SUCCESS', outputData: finalOutput as any, finishedAt: new Date(), durationMs } });
    console.log(`[Executor] ${executionId} SUCCESS in ${durationMs}ms`);
    return finalOutput;
  } catch (err: any) {
    const durationMs = Date.now() - startTime;
    await db.execution.update({ where: { id: executionId }, data: { status: 'FAILED', errorMsg: err.message, finishedAt: new Date(), durationMs } });
    console.error(`[Executor] ${executionId} FAILED: ${err.message}`);
    throw err;
  } finally {
    if (stepLogs.length > 0) {
      await db.stepLog.createMany({ data: stepLogs }).catch(err => {
        console.error(`[Executor] Failed to batch write step logs for ${executionId}:`, err.message);
      });
    }
  }
}
