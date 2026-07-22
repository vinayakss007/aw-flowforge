// src/api/routes/variables.ts
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../lib/db';
import { tenantAuth } from '../middleware/auth';

const router = Router();

const VariableSchema = z.object({
  key: z.string().min(1).regex(/^[A-Z0-9_]+$/i),
  value: z.string(),
  isSecret: z.boolean().optional().default(false),
  scope: z.enum(['tenant', 'workflow']).default('tenant'),
  workflowId: z.string().optional(),
});

router.get('/', tenantAuth, async (req, res, next) => {
  try {
    const { scope, workflowId } = req.query;
    const where: any = { tenantId: req.tenant.id };
    if (scope) where.scope = scope;
    if (workflowId) where.workflowId = workflowId;
    const vars = await db.variable.findMany({ where, orderBy: { key: 'asc' } });
    // Mask secret values
    res.json(vars.map(v => ({ ...v, value: v.isSecret ? '••••••••' : v.value })));
  } catch (err) { next(err); }
});

router.post('/', tenantAuth, async (req, res, next) => {
  try {
    const parsed = VariableSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const v = await db.variable.create({ data: { tenantId: req.tenant.id, ...parsed.data } });
    res.status(201).json({ ...v, value: v.isSecret ? '••••••••' : v.value });
  } catch (err) { next(err); }
});

router.put('/:id', tenantAuth, async (req, res, next) => {
  try {
    const existing = await db.variable.findFirst({ where: { id: req.params.id, tenantId: req.tenant.id } });
    if (!existing) return res.status(404).json({ error: 'Variable not found' });
    const parsed = VariableSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const v = await db.variable.update({ where: { id: req.params.id }, data: parsed.data });
    res.json({ ...v, value: v.isSecret ? '••••••••' : v.value });
  } catch (err) { next(err); }
});

router.delete('/:id', tenantAuth, async (req, res, next) => {
  try {
    const existing = await db.variable.findFirst({ where: { id: req.params.id, tenantId: req.tenant.id } });
    if (!existing) return res.status(404).json({ error: 'Variable not found' });
    await db.variable.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) { next(err); }
});

export default router;
