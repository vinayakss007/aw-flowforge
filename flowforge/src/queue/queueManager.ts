// src/queue/queueManager.ts
import { Queue, QueueEvents, Worker, ConnectionOptions } from 'bullmq';
import { createRedisConnection, getRedisClient } from '../lib/redis';
import type { ExecutionJobData } from '../types/workflow';

const DEFAULT_CONCURRENCY = parseInt(process.env.QUEUE_DEFAULT_CONCURRENCY || '5');
const MAX_BACKPRESSURE = parseInt(process.env.QUEUE_MAX_BACKPRESSURE || '1000');
const JOB_TIMEOUT_MS = parseInt(process.env.QUEUE_JOB_TIMEOUT_MS || '30000');
const RETRY_ATTEMPTS = parseInt(process.env.QUEUE_RETRY_ATTEMPTS || '3');
const RETRY_DELAY_MS = parseInt(process.env.QUEUE_RETRY_DELAY_MS || '5000');

// Queue name for a tenant
export function queueName(tenantId: string): string {
  return `flowforge:${tenantId}:executions`;
}

// Registry of active queues & events
const queueRegistry = new Map<string, Queue<ExecutionJobData, any, string>>();
const eventRegistry = new Map<string, QueueEvents>();

function getConnection(): ConnectionOptions {
  return {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
  };
}

/**
 * Get or create a BullMQ Queue for a tenant.
 * Queues are lazily created and cached.
 */
export function getQueue(tenantId: string): Queue<ExecutionJobData, any, string> {
  const name = queueName(tenantId);
  if (!queueRegistry.has(tenantId)) {
    const queue = new Queue<ExecutionJobData, any, string>(name, {
      connection: getConnection(),
      defaultJobOptions: {
        attempts: RETRY_ATTEMPTS,
        backoff: {
          type: 'exponential',
          delay: RETRY_DELAY_MS,
        },
        removeOnComplete: { count: 500 },  // Keep last 500 completed
        removeOnFail: { count: 200 },       // Keep last 200 failed
      },
    });

    queue.on('error', (err) => {
      console.error(`[Queue:${tenantId}] Error:`, err.message);
    });

    queueRegistry.set(tenantId, queue);
    console.log(`[Queue] Created queue for tenant: ${tenantId}`);
  }
  return queueRegistry.get(tenantId)!;
}

/**
 * Enqueue an execution job.
 * Returns null if backpressure limit exceeded (caller should 429).
 */
export async function enqueueExecution(
  tenantId: string,
  jobData: ExecutionJobData,
  priority?: number
): Promise<string | null> {
  const queue = getQueue(tenantId);

  // Backpressure check: count waiting + active jobs
  const counts = await queue.getJobCounts('waiting', 'active', 'delayed');
  const total = (counts.waiting || 0) + (counts.active || 0) + (counts.delayed || 0);

  if (total >= MAX_BACKPRESSURE) {
    console.warn(`[Queue:${tenantId}] Backpressure limit reached: ${total}/${MAX_BACKPRESSURE}`);
    return null;
  }

  const job = await queue.add('execute-workflow', jobData, {
    priority: priority ?? 0,
    jobId: jobData.executionId,
  });

  return job.id || null;
}

/**
 * Get queue depth info for a tenant (used by API health endpoint).
 */
export async function getQueueStats(tenantId: string) {
  const queue = getQueue(tenantId);
  const counts = await queue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed');
  return {
    tenantId,
    queueName: queueName(tenantId),
    waiting: counts.waiting || 0,
    active: counts.active || 0,
    delayed: counts.delayed || 0,
    failed: counts.failed || 0,
    completed: counts.completed || 0,
    backpressureLimit: MAX_BACKPRESSURE,
    backpressurePct: Math.round(
      (((counts.waiting || 0) + (counts.active || 0)) / MAX_BACKPRESSURE) * 100
    ),
  };
}

/**
 * Get queue events for a tenant (for SSE/WebSocket streaming).
 */
export function getQueueEvents(tenantId: string): QueueEvents {
  if (!eventRegistry.has(tenantId)) {
    const events = new QueueEvents(queueName(tenantId), {
      connection: getConnection(),
    });

    events.on('error', (err) => {
      console.error(`[QueueEvents:${tenantId}] Error:`, err.message);
    });

    eventRegistry.set(tenantId, events);
  }
  return eventRegistry.get(tenantId)!;
}

/**
 * Pause a tenant's queue (e.g. on abuse or billing suspension).
 */
export async function pauseTenantQueue(tenantId: string): Promise<void> {
  const queue = getQueue(tenantId);
  await queue.pause();
  console.log(`[Queue:${tenantId}] Paused`);
}

/**
 * Resume a paused tenant queue.
 */
export async function resumeTenantQueue(tenantId: string): Promise<void> {
  const queue = getQueue(tenantId);
  await queue.resume();
  console.log(`[Queue:${tenantId}] Resumed`);
}

/**
 * Drain + close all queues on shutdown.
 */
export async function closeAllQueues(): Promise<void> {
  const closings = [...queueRegistry.values()].map((q) => q.close());
  const evtClosings = [...eventRegistry.values()].map((e) => e.close());
  await Promise.all([...closings, ...evtClosings]);
  queueRegistry.clear();
  eventRegistry.clear();
  console.log('[Queue] All queues closed');
}
