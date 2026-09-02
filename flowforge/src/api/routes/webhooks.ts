// src/api/routes/webhooks.ts
import { Router } from 'express';
import crypto from 'crypto';
import { db } from '../../lib/db';
import { enqueueExecution } from '../../queue/queueManager';
import type { WorkflowDefinition, ExecutionJobData } from '../../types/workflow';

const router = Router();

export function verifyHmacSignature(secret: string, body: Buffer | string, signature: string): boolean {
  try {
    const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch { return false; }
}

// POST /webhook/:tenantSlug/:path
router.post('/:tenantSlug/:path', async (req, res, next) => {
  try {
    const webhookPath = `${req.params.tenantSlug}/${req.params.path}`;
    const workflow = await db.workflow.findFirst({
      where: { webhookPath, isActive: true },
      include: { tenant: true },
    });

    if (!workflow || !workflow.tenant.isActive) {
      return res.status(404).json({ error: 'Webhook not found' });
    }

    // Optional HMAC verification (if webhookSecret configured in workflow config)
    const wfDef = workflow.definition as any;
    const webhookSecret = wfDef?.nodes?.find((n: any) => n.type === 'trigger')?.config?.webhookSecret;
    if (webhookSecret) {
      const sig = req.headers['x-hub-signature-256'] || req.headers['x-webhook-signature'] || '';
      const rawBody = (req as any).rawBody || "";
      if (!verifyHmacSignature(webhookSecret, rawBody, sig as string)) {
        return res.status(401).json({ error: 'Invalid webhook signature' });
      }
    }

    const inputData = {
      body: req.body,
      headers: Object.fromEntries(
        Object.entries(req.headers).filter(([k]) => !['authorization','cookie','x-api-key'].includes(k))
      ),
      query: req.query,
      method: req.method,
      path: req.path,
      receivedAt: new Date().toISOString(),
    };

    const execution = await db.execution.create({
      data: { tenantId: workflow.tenantId, workflowId: workflow.id, status: 'QUEUED', trigger: 'webhook', inputData },
    });

    const jobData: ExecutionJobData = {
      executionId: execution.id, tenantId: workflow.tenantId, workflowId: workflow.id,
      definition: workflow.definition as unknown as WorkflowDefinition,
      inputData, trigger: 'webhook',
    };

    const jobId = await enqueueExecution(workflow.tenantId, jobData);
    if (!jobId) return res.status(429).json({ error: 'Queue at capacity', retryAfter: 10 });

    // Respond immediately (async processing)
    res.status(202).json({ received: true, executionId: execution.id });
  } catch (err) { next(err); }
});

// GET webhook test (confirm it exists, no execution)
router.get('/:tenantSlug/:path', async (req, res) => {
  const webhookPath = `${req.params.tenantSlug}/${req.params.path}`;
  const workflow = await db.workflow.findFirst({ where: { webhookPath, isActive: true }, select: { id: true, name: true } });
  if (!workflow) return res.status(404).json({ error: 'Webhook not found' });
  res.json({ active: true, workflowId: workflow.id, workflowName: workflow.name, methods: ['POST'] });
});

export default router;
