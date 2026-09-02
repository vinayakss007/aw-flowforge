// src/api/routes/admin.ts
import { Router } from 'express';
import { z } from 'zod';
import * as crypto from 'crypto';
import { db } from '../../lib/db';
import { pauseTenantQueue, resumeTenantQueue, getQueueStats } from '../../queue/queueManager';
import { startWorkerForTenant } from '../../worker/worker';
import { getRedisClient } from '../../lib/redis';

const router = Router();

const adminAuth = (req: any, res: any, next: any) => {
  const providedKey = req.headers['x-admin-key'] || '';
  const expectedKey = process.env.API_SECRET || '';

  const providedHash = crypto.createHash('sha256').update(String(providedKey)).digest();
  const expectedHash = crypto.createHash('sha256').update(String(expectedKey)).digest();

  if (!crypto.timingSafeEqual(providedHash, expectedHash)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
};

const TenantSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1).regex(/^[a-z0-9-]+$/),
  maxConcurrentExecutions: z.number().int().min(1).max(500).default(10),
  maxWorkflows: z.number().int().min(1).max(5000).default(50),
  rateLimitPerMinute: z.number().int().min(1).max(10000).default(100),
  plan: z.enum(['free','pro','enterprise']).default('free'),
});

// ── System health ──────────────────────────────────────────────────────────────
router.get('/health', async (_req, res) => {
  try {
    await db.$queryRaw`SELECT 1`;
    const redis = getRedisClient();
    const redisPing = await redis.ping();
    res.json({
      status: 'ok', version: '2.0.0',
      db: 'connected', redis: redisPing === 'PONG' ? 'connected' : 'error',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// ── List all tenants ───────────────────────────────────────────────────────────
router.get('/tenants', adminAuth, async (_req, res, next) => {
  try {
    const tenants = await db.tenant.findMany({
      include: { _count: { select: { workflows: true, executions: true, credentials: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(tenants);
  } catch (err) { next(err); }
});

// ── Create tenant ──────────────────────────────────────────────────────────────
router.post('/tenants', adminAuth, async (req, res, next) => {
  try {
    const parsed = TenantSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const tenant = await db.tenant.create({ data: parsed.data });
    startWorkerForTenant(tenant.id);
    await db.auditLog.create({ data: { tenantId: tenant.id, action: 'tenant.created', entityType: 'Tenant', entityId: tenant.id, metadata: { slug: tenant.slug } } });
    res.status(201).json(tenant);
  } catch (err) { next(err); }
});

// ── Update tenant plan/limits ──────────────────────────────────────────────────
router.patch('/tenants/:id', adminAuth, async (req, res, next) => {
  try {
    const allowed = ['maxConcurrentExecutions','maxWorkflows','rateLimitPerMinute','plan','isActive'];
    const data: any = {};
    for (const key of allowed) { if (req.body[key] !== undefined) data[key] = req.body[key]; }
    const tenant = await db.tenant.update({ where: { id: req.params.id }, data });
    res.json(tenant);
  } catch (err) { next(err); }
});

// ── Pause / resume tenant ──────────────────────────────────────────────────────
router.post('/tenants/:id/pause',  adminAuth, async (req, res, next) => {
  try {
    await pauseTenantQueue(req.params.id);
    await db.tenant.update({ where: { id: req.params.id }, data: { isActive: false } });
    res.json({ success: true, status: 'paused' });
  } catch (err) { next(err); }
});

router.post('/tenants/:id/resume', adminAuth, async (req, res, next) => {
  try {
    await resumeTenantQueue(req.params.id);
    await db.tenant.update({ where: { id: req.params.id }, data: { isActive: true } });
    res.json({ success: true, status: 'active' });
  } catch (err) { next(err); }
});

// ── Queue stats for all tenants ────────────────────────────────────────────────
router.get('/queue-stats', adminAuth, async (_req, res, next) => {
  try {
    const tenants = await db.tenant.findMany({ where: { isActive: true }, select: { id: true, slug: true, name: true } });
    const stats = await Promise.all(tenants.map(async t => ({ ...await getQueueStats(t.id), slug: t.slug, name: t.name })));
    res.json(stats);
  } catch (err) { next(err); }
});

// ── Audit logs ─────────────────────────────────────────────────────────────────
router.get('/audit-logs', adminAuth, async (req, res, next) => {
  try {
    const { tenantId, action, limit = '50', page = '1' } = req.query;
    const where: any = {};
    if (tenantId) where.tenantId = tenantId;
    if (action)   where.action   = { contains: action as string };
    const [logs, total] = await Promise.all([
      db.auditLog.findMany({ where, take: parseInt(limit as string), skip: (parseInt(page as string) - 1) * parseInt(limit as string), orderBy: { createdAt: 'desc' } }),
      db.auditLog.count({ where }),
    ]);
    res.json({ data: logs, total });
  } catch (err) { next(err); }
});

// ── Execution stats (aggregate) ────────────────────────────────────────────────
router.get('/stats', adminAuth, async (_req, res, next) => {
  try {
    const [tenantCount, workflowCount, executionCount, execByStatus] = await Promise.all([
      db.tenant.count(),
      db.workflow.count(),
      db.execution.count(),
      db.execution.groupBy({ by: ['status'], _count: { status: true } }),
    ]);
    res.json({
      tenants: tenantCount, workflows: workflowCount, executions: executionCount,
      byStatus: Object.fromEntries(execByStatus.map(r => [r.status, r._count.status])),
    });
  } catch (err) { next(err); }
});

export default router;
