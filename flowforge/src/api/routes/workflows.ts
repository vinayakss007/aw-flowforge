// src/api/routes/workflows.ts
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../lib/db';
import { tenantAuth } from '../middleware/auth';
import * as crypto from 'crypto';

const router = Router();

// ─── Validation Schemas ────────────────────────────────────────────────────

const WorkflowSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  isActive: z.boolean().optional().default(true),
  triggerType: z.enum(['manual', 'webhook', 'cron']).default('manual'),
  cronExpr: z.string().optional(),
  definition: z.object({
    nodes: z.array(z.any()),
    edges: z.array(z.any()),
  }),
});

// ─── LIST workflows ────────────────────────────────────────────────────────
router.get('/', tenantAuth, async (req, res, next) => {
  try {
    const { page = '1', limit = '20', active } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const where: any = { tenantId: req.tenant.id };
    if (active !== undefined) where.isActive = active === 'true';

    const [workflows, total] = await Promise.all([
      db.workflow.findMany({
        where,
        skip,
        take: parseInt(limit as string),
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true, name: true, description: true,
          isActive: true, triggerType: true, cronExpr: true,
          webhookPath: true, createdAt: true, updatedAt: true,
          _count: { select: { executions: true } },
        },
      }),
      db.workflow.count({ where }),
    ]);

    res.json({ data: workflows, total, page: parseInt(page as string), limit: parseInt(limit as string) });
  } catch (err) { next(err); }
});

// ─── GET single workflow ───────────────────────────────────────────────────
router.get('/:id', tenantAuth, async (req, res, next) => {
  try {
    const workflow = await db.workflow.findFirst({
      where: { id: req.params.id, tenantId: req.tenant.id },
    });
    if (!workflow) return res.status(404).json({ error: 'Workflow not found' });
    res.json(workflow);
  } catch (err) { next(err); }
});

// ─── CREATE workflow ───────────────────────────────────────────────────────
router.post('/', tenantAuth, async (req, res, next) => {
  try {
    // Check workflow limit
    const count = await db.workflow.count({ where: { tenantId: req.tenant.id } });
    if (count >= req.tenant.maxWorkflows) {
      return res.status(403).json({
        error: `Workflow limit reached (${req.tenant.maxWorkflows}). Upgrade your plan.`,
      });
    }

    const parsed = WorkflowSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const data = parsed.data;

    // Generate webhook path if webhook trigger
    const webhookPath =
      data.triggerType === 'webhook'
        ? `${req.tenant.slug}/${crypto.randomBytes(8).toString('hex')}`
        : undefined;

    const workflow = await db.workflow.create({
      data: {
        tenantId: req.tenant.id,
        name: data.name,
        description: data.description,
        isActive: data.isActive,
        triggerType: data.triggerType,
        cronExpr: data.cronExpr,
        webhookPath,
        definition: data.definition as any,
      },
    });

    res.status(201).json(workflow);
  } catch (err) { next(err); }
});

// ─── UPDATE workflow ───────────────────────────────────────────────────────
router.put('/:id', tenantAuth, async (req, res, next) => {
  try {
    const existing = await db.workflow.findFirst({
      where: { id: req.params.id, tenantId: req.tenant.id },
    });
    if (!existing) return res.status(404).json({ error: 'Workflow not found' });

    const parsed = WorkflowSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const workflow = await db.workflow.update({
      where: { id: req.params.id },
      data: {
        ...parsed.data,
        definition: parsed.data.definition as any,
      },
    });

    res.json(workflow);
  } catch (err) { next(err); }
});

// ─── DELETE workflow ───────────────────────────────────────────────────────
router.delete('/:id', tenantAuth, async (req, res, next) => {
  try {
    const existing = await db.workflow.findFirst({
      where: { id: req.params.id, tenantId: req.tenant.id },
    });
    if (!existing) return res.status(404).json({ error: 'Workflow not found' });

    await db.workflow.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) { next(err); }
});

export default router;
