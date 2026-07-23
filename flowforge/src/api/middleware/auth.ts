// src/api/middleware/auth.ts
import { Request, Response, NextFunction } from 'express';
import { db } from '../../lib/db';
import { getRedisClient } from '../../lib/redis';
import jwt from 'jsonwebtoken';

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
  const apiKey = req.headers['x-api-key'] as string;
  const authHeader = req.headers['authorization'] as string;

  if (!apiKey && !authHeader) {
    return res.status(401).json({ error: 'Missing authentication. Pass X-Api-Key or Authorization header.' });
  }

  try {
    // 1. JWT User Auth
    if (authHeader) {
      const token = authHeader.replace(/^Bearer\s+/i, '');
      const tenantId = req.headers['x-tenant-id'] as string;

      if (!tenantId) return res.status(400).json({ error: 'Missing X-Tenant-Id header for user auth' });

      // Verify the JWT signature
      const decoded = jwt.verify(token, process.env.SUPABASE_JWT_SECRET || 'secret') as any;
      if (!decoded || !decoded.sub) return res.status(401).json({ error: 'Invalid token' });

      const userId = decoded.sub;

      // Redis cache check
      const cacheKey = `${userId}:${tenantId}`;
      const cached = await getCachedTenant(cacheKey);
      if (cached) {
        req.tenant = cached;
        return next();
      }

      // Check DB for membership
      const member = await db.tenantMember.findFirst({
        where: { userId, tenantId },
        include: { tenant: true }
      });

      if (!member) return res.status(403).json({ error: 'Not a member of this tenant' });
      if (!member.tenant.isActive) return res.status(401).json({ error: 'Tenant account is inactive' });

      const tenantData = {
        id: member.tenant.id, name: member.tenant.name, slug: member.tenant.slug,
        maxConcurrentExecutions: member.tenant.maxConcurrentExecutions,
        maxWorkflows: member.tenant.maxWorkflows,
        rateLimitPerMinute: member.tenant.rateLimitPerMinute,
        isActive: member.tenant.isActive, plan: member.tenant.plan,
      };

      await cacheTenant(cacheKey, tenantData);
      req.tenant = tenantData;
      return next();
    }

    // 2. Programmatic API Key Auth
    if (apiKey) {
      const cached = await getCachedTenant(apiKey);
      if (cached) {
        if (!cached.isActive) return res.status(401).json({ error: 'Tenant account is inactive' });
        req.tenant = cached;
        return next();
      }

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
      return next();
    }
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
