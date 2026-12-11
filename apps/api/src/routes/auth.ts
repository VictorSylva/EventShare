import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { getDb } from '../db/database.js';
import { AUTH_COOKIE_NAME, requireAuth } from '../middleware/auth.js';
import { writeAuditLog } from '../services/audit.js';
import {
  hashPassword,
  newId,
  signAccessToken,
  verifyPassword,
} from '../services/security.js';
import {
  getActiveSubscriptionForCustomer,
  getStorageUsageForCustomer,
} from '../services/subscription.js';

export const authRouter = Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
  businessName: z.string().trim().max(140).optional(),
  phone: z.string().trim().max(40).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

function setSessionCookie(
  req: import('express').Request,
  res: import('express').Response,
  token: string,
): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure || config.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

authRouter.post('/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid registration details.',
    });
    return;
  }

  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  const existing = db
    .prepare(`SELECT id FROM users WHERE email = ?`)
    .get(email) as { id: string } | undefined;

  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const userId = newId();
  const customerId = newId();
  const passwordHash = hashPassword(parsed.data.password);

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO users (id, email, password_hash, full_name, role, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'customer', 'active', ?, ?)`,
    ).run(userId, email, passwordHash, parsed.data.fullName, now, now);

    db.prepare(
      `INSERT INTO customer_accounts (id, owner_user_id, business_name, phone, country, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'NG', ?, ?)`,
    ).run(
      customerId,
      userId,
      parsed.data.businessName || parsed.data.fullName,
      parsed.data.phone || null,
      now,
      now,
    );

    db.prepare(
      `INSERT INTO storage_usage (customer_id, used_bytes, photo_count, updated_at)
       VALUES (?, 0, 0, ?)`,
    ).run(customerId, now);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  writeAuditLog({
    actorUserId: userId,
    actorRole: 'customer',
    customerId,
    action: 'customer.registered',
    targetType: 'customer',
    targetId: customerId,
    ipAddress: req.ip,
  });

  const token = await signAccessToken({
    sub: userId,
    email,
    role: 'customer',
    customerId,
  });
  setSessionCookie(req, res, token);

  res.status(201).json({
    token,
    user: {
      id: userId,
      email,
      fullName: parsed.data.fullName,
      role: 'customer',
      status: 'active',
      customerId,
      businessName: parsed.data.businessName || parsed.data.fullName,
    },
  });
});

authRouter.post('/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const user = getDb()
    .prepare(
      `SELECT u.id, u.email, u.password_hash, u.full_name, u.role, u.status,
              c.id as customer_id, c.business_name
       FROM users u
       LEFT JOIN customer_accounts c ON c.owner_user_id = u.id
       WHERE u.email = ?`,
    )
    .get(email) as
    | {
        id: string;
        email: string;
        password_hash: string;
        full_name: string;
        role: 'customer' | 'super_admin';
        status: 'active' | 'suspended';
        customer_id: string | null;
        business_name: string | null;
      }
    | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (user.status !== 'active') {
    res.status(403).json({
      error: 'Your account is suspended. Contact support for assistance.',
    });
    return;
  }

  const token = await signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
    customerId: user.customer_id,
  });
  setSessionCookie(req, res, token);

  writeAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    customerId: user.customer_id,
    action: 'user.logged_in',
    targetType: 'user',
    targetId: user.id,
    ipAddress: req.ip,
  });

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      status: user.status,
      customerId: user.customer_id,
      businessName: user.business_name,
    },
  });
});

authRouter.post('/auth/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

authRouter.get('/auth/me', requireAuth, (req, res) => {
  const auth = req.auth!;
  const row = getDb()
    .prepare(
      `SELECT u.id, u.email, u.full_name, u.role, u.status,
              c.id as customer_id, c.business_name, c.phone
       FROM users u
       LEFT JOIN customer_accounts c ON c.owner_user_id = u.id
       WHERE u.id = ?`,
    )
    .get(auth.userId) as {
    id: string;
    email: string;
    full_name: string;
    role: 'customer' | 'super_admin';
    status: 'active' | 'suspended';
    customer_id: string | null;
    business_name: string | null;
    phone: string | null;
  };

  const subscription = auth.customerId
    ? getActiveSubscriptionForCustomer(auth.customerId)
    : null;
  const storage = auth.customerId
    ? getStorageUsageForCustomer(auth.customerId, subscription)
    : null;

  res.json({
    user: {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      status: row.status,
      customerId: row.customer_id,
      businessName: row.business_name,
      phone: row.phone,
    },
    subscription,
    storage,
  });
});
