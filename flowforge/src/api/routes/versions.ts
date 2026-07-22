// src/api/routes/versions.ts
import { Router } from 'express';
import { db } from '../../lib/db';
import { tenantAuth } from '../middleware/auth';

const router = Router({ mergeParams: true });

// List versions of a workflow
router.get('/', tenantAuth, async (req, res, next) => {
  try {
    const wf = await db.workflow.findFirst({ where: { id: req.params.workflowId, tenantId: req.tenant.id } });
    if (!wf) return res.status(404).json({ error: 'Workflow not found' });
    const versions = await db.workflowVersion.findMany({
      where: { workflowId: wf.id }, orderBy: { version: 'desc' },
      select: { id: true, version: true, notes: true, createdAt: true },
    });
    res.json(versions);
  } catch (err) { next(err); }
});

// Save current workflow as a named version
router.post('/', tenantAuth, async (req, res, next) => {
  try {
    const wf = await db.workflow.findFirst({ where: { id: req.params.workflowId, tenantId: req.tenant.id } });
    if (!wf) return res.status(404).json({ error: 'Workflow not found' });
    const latest = await db.workflowVersion.findFirst({ where: { workflowId: wf.id }, orderBy: { version: 'desc' } });
    const nextVersion = (latest?.version || 0) + 1;
    const version = await db.workflowVersion.create({
      data: { workflowId: wf.id, version: nextVersion, definition: wf.definition as any, notes: req.body.notes },
    });
    await db.workflow.update({ where: { id: wf.id }, data: { version: nextVersion } });
    res.status(201).json(version);
  } catch (err) { next(err); }
});

// Restore a specific version
router.post('/:versionId/restore', tenantAuth, async (req, res, next) => {
  try {
    const wf = await db.workflow.findFirst({ where: { id: req.params.workflowId, tenantId: req.tenant.id } });
    if (!wf) return res.status(404).json({ error: 'Workflow not found' });
    const version = await db.workflowVersion.findFirst({ where: { id: req.params.versionId, workflowId: wf.id } });
    if (!version) return res.status(404).json({ error: 'Version not found' });
    await db.workflow.update({ where: { id: wf.id }, data: { definition: version.definition as any, version: version.version } });
    res.json({ success: true, version: version.version });
  } catch (err) { next(err); }
});

export default router;
