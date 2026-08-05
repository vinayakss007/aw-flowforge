// src/api/server.ts
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { db } from '../lib/db';
import { startCronScheduler } from '../worker/cronScheduler';

import workflowsRouter  from './routes/workflows';
import executionsRouter from './routes/executions';
import webhooksRouter   from './routes/webhooks';
import credentialsRouter from './routes/credentials';
import workspacesRouter  from './routes/workspaces';
import variablesRouter   from './routes/variables';
import versionsRouter    from './routes/versions';
import adminRouter       from './routes/admin';
import usersRouter       from './routes/users';
import rpcRouter         from './routes/rpc';
import aiRouter          from './routes/ai';

const app = express();
const PORT = parseInt(process.env.PORT || '3000');

// ── Middleware ──────────────────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: '*', methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'] }));
app.use(express.json({ limit: '10mb', verify: (req, _res, buf) => { (req as any).rawBody = buf; } }));
app.use(express.urlencoded({ extended: true, verify: (req, _res, buf) => { (req as any).rawBody = buf; } }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Global IP-level rate limit
app.use(rateLimit({
  windowMs: 60_000, max: 600,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many requests' },
}));

// ── Health (no auth) ────────────────────────────────────────────────────────
app.get('/health', async (_req, res) => {
  try {
    await db.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', version: '2.0.0', timestamp: new Date().toISOString() });
  } catch {
    res.status(500).json({ status: 'error', db: 'disconnected' });
  }
});

// ── Inbound webhooks (no auth — path IS the secret) ─────────────────────────
app.use('/webhook', webhooksRouter);

// ── API v1 ──────────────────────────────────────────────────────────────────
app.use('/api/v1/workflows',   workflowsRouter);
app.use('/api/v1/executions',  executionsRouter);
app.use('/api/v1/credentials', credentialsRouter);
app.use('/api/v1/workspaces',  workspacesRouter);
app.use('/api/v1/variables',   variablesRouter);
app.use('/api/v1/users',       usersRouter);
app.use('/api/v1/rpc',         rpcRouter);
app.use('/api/v1/ai',          aiRouter);

// Workflow version routes (nested under workflows)
app.use('/api/v1/workflows/:workflowId/versions', (req, _res, next) => {
  // mergeParams workaround for express router nesting
  (req as any).workflowId = req.params.workflowId;
  next();
}, versionsRouter);

// ── Admin ───────────────────────────────────────────────────────────────────
app.use('/admin', adminRouter);

// ── Global error handler ────────────────────────────────────────────────────
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const isProd = process.env.NODE_ENV === 'production';
  console.error('[API Error]', isProd ? err.message : err);

  if (err.code === 'P2002') return res.status(409).json({ error: 'Duplicate entry', field: err.meta?.target });
  if (err.code === 'P2025') return res.status(404).json({ error: 'Record not found' });
  if (err.name === 'ZodError') return res.status(400).json({ error: 'Validation failed', details: err.errors });

  const status = err.status || err.statusCode || 500;
  res.status(status).json({ error: isProd ? 'Internal server error' : err.message });
});

// ── Start ───────────────────────────────────────────────────────────────────
async function start() {
  try {
    await db.$connect();
    console.log('[DB] ✓ Connected to PostgreSQL');

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`
╔═══════════════════════════════════════╗
║  FlowForge API v2.0                   ║
║  http://localhost:${PORT}                  ║
║                                       ║
║  Health:   GET /health                ║
║  API:      /api/v1/*                  ║
║  Webhooks: POST /webhook/:t/:path     ║
║  Admin:    /admin/*                   ║
╚═══════════════════════════════════════╝`);
    });

    // Start cron scheduler
    await startCronScheduler();
    console.log('[Cron] ✓ Scheduler started');

  } catch (err) {
    console.error('[API] Failed to start:', err);
    process.exit(1);
  }
}

process.on('SIGTERM', async () => { await db.$disconnect(); process.exit(0); });
process.on('SIGINT',  async () => { await db.$disconnect(); process.exit(0); });

start();
