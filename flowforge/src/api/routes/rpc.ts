// src/api/routes/rpc.ts
import { Router } from 'express';
import { db } from '../../lib/db';
import { tenantAuth } from '../middleware/auth';
import { decryptCredential } from '../../connectors/credentialVault';
import { executeConnector } from '../../connectors/executor';
import type { WorkflowNode, NodeContext } from '../../types/workflow';

const router = Router();

// POST /api/v1/rpc
router.post('/', tenantAuth, async (req, res, next) => {
  try {
    const { nodeType, action, credentialId, params } = req.body;

    if (!nodeType || !action) {
      return res.status(400).json({ error: 'Missing nodeType or action' });
    }

    let $credentials = {};
    if (credentialId) {
      const cred = await db.credential.findFirst({
        where: { id: credentialId, tenantId: req.tenant.id }
      });
      if (!cred) return res.status(404).json({ error: 'Credential not found' });
      $credentials = decryptCredential(cred.data);
    }

    const mockNode: WorkflowNode = {
      id: 'rpc-test',
      type: nodeType as any,
      name: 'RPC Test',
      position: { x: 0, y: 0 },
      config: { action, params },
    };

    const mockCtx: NodeContext = {
      $input: {},
      $env: {},
      $vars: {},
      $executionId: 'rpc-test',
      $tenantId: req.tenant.id,
      $credentials,
    };

    const result = await executeConnector(mockNode, mockCtx);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
