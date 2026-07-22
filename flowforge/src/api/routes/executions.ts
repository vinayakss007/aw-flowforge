// src/api/routes/executions.ts
import { Router } from 'express';
import { db } from '../../lib/db';
import { tenantAuth } from '../middleware/auth';
import { enqueueExecution, getQueueStats } from '../../queue/queueManager';
import type { WorkflowDefinition, ExecutionJobData } from '../../types/workflow';

const router = Router();

// ── QUEUE STATS — must be BEFORE /:id  ────────────────────────────────────────
router.get('/queue/stats', tenantAuth, async (req, res, next) => {
  try {
    const stats = await getQueueStats(req.tenant.id);
    res.json(stats);
  } catch (err) { next(err); }
});

// ── TRIGGER ────────────────────────────────────────────────────────────────────
router.post('/workflows/:workflowId/run', tenantAuth, async (req, res, next) => {
  try {
    const workflow = await db.workflow.findFirst({
      where: { id: req.params.workflowId, tenantId: req.tenant.id, isActive: true },
    });
    if (!workflow) return res.status(404).json({ error: 'Workflow not found or inactive' });

    const activeCount = await db.execution.count({
      where: { tenantId: req.tenant.id, status: { in: ['QUEUED','RUNNING'] } },
    });
    if (activeCount >= req.tenant.maxConcurrentExecutions) {
      return res.status(429).json({
        error: 'Concurrent execution limit reached',
        limit: req.tenant.maxConcurrentExecutions,
        active: activeCount,
        retryAfter: 5,
      });
    }

    const inputData = req.body.inputData || {};
    const execution = await db.execution.create({
      data: { tenantId: req.tenant.id, workflowId: workflow.id, status: 'QUEUED', trigger: req.body.trigger || 'manual', inputData },
    });

    const jobData: ExecutionJobData = {
      executionId: execution.id,
      tenantId: req.tenant.id,
      workflowId: workflow.id,
      definition: workflow.definition as unknown as WorkflowDefinition,
      inputData,
      trigger: req.body.trigger || 'manual',
    };

    const jobId = await enqueueExecution(req.tenant.id, jobData);
    if (!jobId) {
      await db.execution.update({ where: { id: execution.id }, data: { status: 'FAILED', errorMsg: 'Queue backpressure limit exceeded' } });
      return res.status(429).json({ error: 'Queue is at capacity. Retry in a few seconds.', retryAfter: 10 });
    }

    // Audit log
    await db.auditLog.create({ data: { tenantId: req.tenant.id, action: 'execution.started', entityType: 'Execution', entityId: execution.id, metadata: { workflowId: workflow.id, trigger: 'manual' } } }).catch(() => {});

    res.status(202).json({ executionId: execution.id, status: 'QUEUED', jobId });
  } catch (err) { next(err); }
});

// ── LIST ───────────────────────────────────────────────────────────────────────
router.get('/', tenantAuth, async (req, res, next) => {
  try {
    const { page = '1', limit = '20', status, workflowId, trigger } = req.query;
    const pageNum  = Math.max(1, parseInt(page as string));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string)));
    const skip = (pageNum - 1) * limitNum;

    const where: any = { tenantId: req.tenant.id };
    if (status)     where.status     = status;
    if (workflowId) where.workflowId = workflowId;
    if (trigger)    where.trigger    = trigger;

    const [executions, total] = await Promise.all([
      db.execution.findMany({ where, skip, take: limitNum, orderBy: { createdAt: 'desc' }, include: { workflow: { select: { name: true } } } }),
      db.execution.count({ where }),
    ]);
    res.json({ data: executions, total, page: pageNum, limit: limitNum, pages: Math.ceil(total / limitNum) });
  } catch (err) { next(err); }
});

// ── GET SINGLE (with step logs) ────────────────────────────────────────────────
router.get('/:id', tenantAuth, async (req, res, next) => {
  try {
    const execution = await db.execution.findFirst({
      where: { id: req.params.id, tenantId: req.tenant.id },
      include: { stepLogs: { orderBy: { createdAt: 'asc' } }, workflow: { select: { name: true } } },
    });
    if (!execution) return res.status(404).json({ error: 'Execution not found' });
    res.json(execution);
  } catch (err) { next(err); }
});

// ── CANCEL ─────────────────────────────────────────────────────────────────────
router.post('/:id/cancel', tenantAuth, async (req, res, next) => {
  try {
    const execution = await db.execution.findFirst({ where: { id: req.params.id, tenantId: req.tenant.id } });
    if (!execution) return res.status(404).json({ error: 'Execution not found' });
    if (!['QUEUED','RUNNING'].includes(execution.status)) {
      return res.status(400).json({ error: `Cannot cancel execution with status: ${execution.status}` });
    }
    await db.execution.update({ where: { id: execution.id }, data: { status: 'CANCELLED', finishedAt: new Date() } });
    res.json({ success: true });
  } catch (err) { next(err); }
});

// ── RETRY a failed execution ───────────────────────────────────────────────────
router.post('/:id/retry', tenantAuth, async (req, res, next) => {
  try {
    const original = await db.execution.findFirst({
      where: { id: req.params.id, tenantId: req.tenant.id },
      include: { workflow: true },
    });
    if (!original) return res.status(404).json({ error: 'Execution not found' });
    if (!['FAILED','TIMEOUT','CANCELLED'].includes(original.status)) {
      return res.status(400).json({ error: `Can only retry FAILED/TIMEOUT/CANCELLED executions` });
    }

    const retryExec = await db.execution.create({
      data: {
        tenantId: req.tenant.id,
        workflowId: original.workflowId,
        status: 'QUEUED',
        trigger: 'retry',
        inputData: original.inputData || {},
        retryCount: (original.retryCount || 0) + 1,
        parentId: original.id,
      },
    });

    const jobData: ExecutionJobData = {
      executionId: retryExec.id,
      tenantId: req.tenant.id,
      workflowId: original.workflowId,
      definition: original.workflow!.definition as unknown as WorkflowDefinition,
      inputData: original.inputData as Record<string, unknown> || {},
      trigger: 'retry',
    };

    const jobId = await enqueueExecution(req.tenant.id, jobData);
    if (!jobId) return res.status(429).json({ error: 'Queue at capacity' });
    res.status(202).json({ executionId: retryExec.id, status: 'QUEUED', jobId, retryOf: original.id });
  } catch (err) { next(err); }
});

// ── SSE STREAM ─────────────────────────────────────────────────────────────────
router.get('/:id/stream', tenantAuth, async (req, res, next) => {
  try {
    const execution = await db.execution.findFirst({ where: { id: req.params.id, tenantId: req.tenant.id } });
    if (!execution) return res.status(404).json({ error: 'Execution not found' });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const send = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`);
    send({ type: 'connected', executionId: req.params.id });

    const poll = setInterval(async () => {
      try {
        const updated = await db.execution.findUnique({
          where: { id: req.params.id },
          include: { stepLogs: { orderBy: { createdAt: 'asc' } } },
        });
        if (!updated) return;
        send({ type: 'update', execution: updated });
        if (['SUCCESS','FAILED','CANCELLED','TIMEOUT'].includes(updated.status)) {
          send({ type: 'done', status: updated.status });
          clearInterval(poll);
          res.end();
        }
      } catch { clearInterval(poll); res.end(); }
    }, 800);

    req.on('close', () => clearInterval(poll));
  } catch (err) { next(err); }
});

export default router;
