// src/api/middleware/auth.ts
import { Request, Response, NextFunction } from 'express';
import { db } from '../../lib/db';
import { getRedisClient } from '../../lib/redis';

const CACHE_TTL = 60; // seconds
const CACHE_PREFIX = 'ff:auth:';

async function getCachedTenant(apiKey: string) {
  try {
    const redis = getRedisClient();
    const cached = await redis.get(CACHE_PREFIX + apiKey);
    if (cached) return JSON.parse(cached);
  } catch {} // redis failure falls through to DB
  return null;
}

async function cacheTenant(apiKey: string, tenant: any) {
  try {
    const redis = getRedisClient();
    await redis.setex(CACHE_PREFIX + apiKey, CACHE_TTL, JSON.stringify(tenant));
  } catch {}
}

export async function tenantAuth(req: Request, res: Response, next: NextFunction) {
  const apiKey =
    (req.headers['x-api-key'] as string) ||
    req.headers['authorization']?.replace(/^Bearer\s+/i, '');

  if (!apiKey) {
    return res.status(401).json({ error: 'Missing API key. Pass X-Api-Key header.' });
  }

  // Redis cache hit
  const cached = await getCachedTenant(apiKey);
  if (cached) {
    if (!cached.isActive) return res.status(401).json({ error: 'Tenant account is inactive' });
    req.tenant = cached;
    return next();
  }

  // DB lookup
  try {
    const tenant = await db.tenant.findUnique({ where: { apiKey } });
    if (!tenant) return res.status(401).json({ error: 'Invalid API key' });
    if (!tenant.isActive) return res.status(401).json({ error: 'Tenant account is inactive' });

    const tenantData = {
      id: tenant.id, name: tenant.name, slug: tenant.slug,
      maxConcurrentExecutions: tenant.maxConcurrentExecutions,
      maxWorkflows: tenant.maxWorkflows,
      rateLimitPerMinute: tenant.rateLimitPerMinute,
      isActive: tenant.isActive, plan: tenant.plan,
    };

    await cacheTenant(apiKey, tenantData);
    req.tenant = tenantData;
    next();
  } catch (err) { next(err); }
}

// Augment Express Request
declare global {
  namespace Express {
    interface Request {
      tenant: {
        id: string; name: string; slug: string;
        maxConcurrentExecutions: number; maxWorkflows: number;
        rateLimitPerMinute: number; isActive: boolean; plan: string;
      };
    }
  }
}
