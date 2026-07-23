// src/api/routes/users.ts
import { Router } from 'express';
import { db } from '../../lib/db';
import jwt from 'jsonwebtoken';

const router = Router();

// GET /api/v1/users/profile
router.get('/profile', async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'] || '';
    const token = authHeader.replace(/^Bearer\s+/i, '');

    if (!token) return res.status(401).json({ error: 'Missing auth token' });

    // Verify the JWT signature against Supabase JWT secret.
    const decoded = jwt.verify(token, process.env.SUPABASE_JWT_SECRET || 'secret') as any;
    if (!decoded || !decoded.sub) return res.status(401).json({ error: 'Invalid token' });

    const userId = decoded.sub;

    let user = await db.user.findUnique({
      where: { id: userId },
      include: {
        tenantMembers: {
          include: {
            tenant: {
              select: { id: true, name: true, slug: true, plan: true, isActive: true }
            }
          }
        }
      }
    });

    // Auto-provision new users that authenticated via Supabase but don't exist in our DB yet
    if (!user) {
      const email = decoded.email || `${userId}@placeholder.com`;
      await db.$transaction(async (tx) => {
        const newUser = await tx.user.create({ data: { id: userId, email } });
        const tenant = await tx.tenant.create({
          data: {
            name: "My Workspace",
            slug: `workspace-${userId.slice(0,8)}`,
          }
        });
        await tx.tenantMember.create({
          data: {
            userId: newUser.id,
            tenantId: tenant.id,
            role: "OWNER"
          }
        });
      });

      // Re-fetch the newly provisioned user with relations
      user = await db.user.findUnique({
        where: { id: userId },
        include: {
          tenantMembers: {
            include: {
              tenant: {
                select: { id: true, name: true, slug: true, plan: true, isActive: true }
              }
            }
          }
        }
      });
    }

    if (!user) return res.status(404).json({ error: 'User provisioning failed' });

    // Format tenants for frontend
    const tenants = user.tenantMembers
      .filter(m => m.tenant.isActive)
      .map(m => ({
        ...m.tenant,
        role: m.role
      }));

    res.json({ id: user.id, email: user.email, tenants });
  } catch (err) { next(err); }
});

export default router;
