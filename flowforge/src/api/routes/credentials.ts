// src/api/routes/credentials.ts
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../lib/db';
import { tenantAuth } from '../middleware/auth';
import { encryptCredential, decryptCredential } from '../../connectors/credentialVault';

const router = Router();

const CredentialSchema = z.object({
  name: z.string().min(1).max(100),
  type: z.string().min(1),
  data: z.record(z.unknown()),
  isShared: z.boolean().optional().default(false),
});

router.get('/', tenantAuth, async (req, res, next) => {
  try {
    const creds = await db.credential.findMany({
      where: { tenantId: req.tenant.id },
      select: { id: true, name: true, type: true, isShared: true, createdAt: true, updatedAt: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(creds);
  } catch (err) { next(err); }
});

router.post('/', tenantAuth, async (req, res, next) => {
  try {
    const parsed = CredentialSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const { name, type, data, isShared } = parsed.data;
    const encrypted = encryptCredential(data as Record<string, unknown>);
    const cred = await db.credential.create({
      data: { tenantId: req.tenant.id, name, type, data: encrypted, isShared },
      select: { id: true, name: true, type: true, isShared: true, createdAt: true },
    });
    res.status(201).json(cred);
  } catch (err) { next(err); }
});

router.put('/:id', tenantAuth, async (req, res, next) => {
  try {
    const existing = await db.credential.findFirst({ where: { id: req.params.id, tenantId: req.tenant.id } });
    if (!existing) return res.status(404).json({ error: 'Credential not found' });
    const parsed = CredentialSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const updateData: any = {};
    if (parsed.data.name) updateData.name = parsed.data.name;
    if (parsed.data.isShared !== undefined) updateData.isShared = parsed.data.isShared;
    if (parsed.data.data) updateData.data = encryptCredential(parsed.data.data as Record<string, unknown>);
    const cred = await db.credential.update({ where: { id: req.params.id }, data: updateData, select: { id: true, name: true, type: true, isShared: true, updatedAt: true } });
    res.json(cred);
  } catch (err) { next(err); }
});

router.delete('/:id', tenantAuth, async (req, res, next) => {
  try {
    const existing = await db.credential.findFirst({ where: { id: req.params.id, tenantId: req.tenant.id } });
    if (!existing) return res.status(404).json({ error: 'Credential not found' });
    await db.credential.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) { next(err); }
});

// Test a credential (dry-run connection check)
router.post('/:id/test', tenantAuth, async (req, res, next) => {
  try {
    const cred = await db.credential.findFirst({ where: { id: req.params.id, tenantId: req.tenant.id } });
    if (!cred) return res.status(404).json({ error: 'Credential not found' });
    // Just verify it decrypts successfully
    const data = decryptCredential(cred.data);
    const keys = Object.keys(data);
    res.json({ valid: true, fields: keys });
  } catch (err: any) {
    res.json({ valid: false, error: err.message });
  }
});

export default router;
