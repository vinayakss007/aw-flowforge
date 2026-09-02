// src/worker/worker.ts
import 'dotenv/config';
import { Worker, Job } from 'bullmq';
import { db } from '../lib/db';
import { runWorkflow } from './workflowExecutor';
import type { ExecutionJobData } from '../types/workflow';

const CONCURRENCY = parseInt(process.env.QUEUE_DEFAULT_CONCURRENCY || '5');

// Track active workers per tenant
const workerRegistry = new Map<string, Worker<ExecutionJobData>>();

/**
 * Create a worker for a specific tenant queue.
 * In production you might use a single global worker with queue patterns,
 * or deploy tenant workers on-demand. Here we bootstrap per active tenant.
 */
function createWorkerForTenant(tenantId: string): Worker<ExecutionJobData> {
  const queueName = `flowforge:${tenantId}:executions`;

  const worker = new Worker<ExecutionJobData>(
    queueName,
    async (job: Job<ExecutionJobData>) => {
      const { executionId, workflowId, definition, inputData, trigger } = job.data;

      console.log(
        `[Worker:${tenantId}] Processing execution ${executionId} (job ${job.id})`
      );

      // Check execution still exists (might have been cancelled)
      const execution = await db.execution.findUnique({ where: { id: executionId } });
      if (!execution || execution.status === 'CANCELLED') {
        console.log(`[Worker:${tenantId}] Execution ${executionId} cancelled, skipping`);
        return;
      }

      await runWorkflow({
        executionId,
        tenantId,
        workflowId,
        definition,
        inputData,
      });
    },
    {
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD || undefined,
        maxRetriesPerRequest: null,
      },
      concurrency: CONCURRENCY,
      // Stalled job detection: if a job hasn't progressed in 30s, mark as stalled
      stalledInterval: 30000,
      maxStalledCount: 2,
    }
  );

  worker.on('completed', (job) => {
    console.log(`[Worker:${tenantId}] Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[Worker:${tenantId}] Job ${job?.id} failed:`, err.message);
  });

  worker.on('stalled', (jobId) => {
    console.warn(`[Worker:${tenantId}] Job ${jobId} stalled`);
  });

  worker.on('error', (err) => {
    console.error(`[Worker:${tenantId}] Worker error:`, err.message);
  });

  return worker;
}

/**
 * Bootstrap workers for all active tenants.
 * In production, this can also be triggered dynamically when a new tenant
 * is created (via Redis pub/sub or an admin API call).
 */
async function bootstrapWorkers() {
  console.log('[Worker] Bootstrapping workers for all active tenants...');

  const tenants = await db.tenant.findMany({ where: { isActive: true } });

  for (const tenant of tenants) {
    if (!workerRegistry.has(tenant.id)) {
      const worker = createWorkerForTenant(tenant.id);
      workerRegistry.set(tenant.id, worker);
      console.log(`[Worker] Started worker for tenant: ${tenant.slug} (${tenant.id})`);
    }
  }

  console.log(`[Worker] ${workerRegistry.size} workers running`);
}

/**
 * Start a worker for a newly created tenant dynamically.
 */
export function startWorkerForTenant(tenantId: string): void {
  if (!workerRegistry.has(tenantId)) {
    const worker = createWorkerForTenant(tenantId);
    workerRegistry.set(tenantId, worker);
    console.log(`[Worker] Dynamic worker started for tenant: ${tenantId}`);
  }
}

/**
 * Clear the worker registry for testing purposes.
 * DO NOT USE IN PRODUCTION.
 */
export function __clearWorkerRegistryForTest(): void {
  if (process.env.NODE_ENV === 'test') {
    workerRegistry.clear();
  }
}

/**
 * Graceful shutdown.
 */
async function shutdown() {
  console.log('[Worker] Shutting down workers...');
  const closings = [...workerRegistry.values()].map((w) => w.close());
  await Promise.all(closings);
  await db.$disconnect();
  console.log('[Worker] All workers shut down');
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start
if (process.env.NODE_ENV !== 'test') {
  bootstrapWorkers().catch((err) => {
    console.error('[Worker] Bootstrap failed:', err);
    process.exit(1);
  });
}
