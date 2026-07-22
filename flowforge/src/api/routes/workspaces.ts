// src/api/routes/workspaces.ts
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../lib/db';
import { tenantAuth } from '../middleware/auth';

const router = Router();

const WorkspaceSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  color: z.string().optional(),
  icon: z.string().optional(),
});

router.get('/', tenantAuth, async (req, res, next) => {
  try {
    const workspaces = await db.workspace.findMany({
      where: { tenantId: req.tenant.id },
      include: { _count: { select: { workflows: true } } },
      orderBy: { createdAt: 'asc' },
    });
    res.json(workspaces);
  } catch (err) { next(err); }
});

router.post('/', tenantAuth, async (req, res, next) => {
  try {
    const parsed = WorkspaceSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const ws = await db.workspace.create({ data: { tenantId: req.tenant.id, ...parsed.data } });
    res.status(201).json(ws);
  } catch (err) { next(err); }
});

router.put('/:id', tenantAuth, async (req, res, next) => {
  try {
    const existing = await db.workspace.findFirst({ where: { id: req.params.id, tenantId: req.tenant.id } });
    if (!existing) return res.status(404).json({ error: 'Workspace not found' });
    const parsed = WorkspaceSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const ws = await db.workspace.update({ where: { id: req.params.id }, data: parsed.data });
    res.json(ws);
  } catch (err) { next(err); }
});

router.delete('/:id', tenantAuth, async (req, res, next) => {
  try {
    const existing = await db.workspace.findFirst({ where: { id: req.params.id, tenantId: req.tenant.id } });
    if (!existing) return res.status(404).json({ error: 'Workspace not found' });
    await db.workspace.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) { next(err); }
});

// Get workflows in a workspace
router.get('/:id/workflows', tenantAuth, async (req, res, next) => {
  try {
    const ws = await db.workspace.findFirst({ where: { id: req.params.id, tenantId: req.tenant.id } });
    if (!ws) return res.status(404).json({ error: 'Workspace not found' });
    const workflows = await db.workflow.findMany({
      where: { tenantId: req.tenant.id, workspaces: { some: { workspaceId: req.params.id } } },
      orderBy: { updatedAt: 'desc' },
    });
    res.json(workflows);
  } catch (err) { next(err); }
});

// Add workflow to workspace
router.post('/:id/workflows/:workflowId', tenantAuth, async (req, res, next) => {
  try {
    await db.workflowWorkspace.upsert({
      where: { workflowId_workspaceId: { workflowId: req.params.workflowId, workspaceId: req.params.id } },
      update: {},
      create: { workflowId: req.params.workflowId, workspaceId: req.params.id },
    });
    res.status(201).json({ success: true });
  } catch (err) { next(err); }
});

// Remove workflow from workspace
router.delete('/:id/workflows/:workflowId', tenantAuth, async (req, res, next) => {
  try {
    await db.workflowWorkspace.delete({
      where: { workflowId_workspaceId: { workflowId: req.params.workflowId, workspaceId: req.params.id } },
    });
    res.status(204).send();
  } catch (err) { next(err); }
});

export default router;
