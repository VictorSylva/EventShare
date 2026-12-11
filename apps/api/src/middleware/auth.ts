import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '@eventshare/shared';
import { getDb } from '../db/database.js';
import { verifyAccessToken } from '../services/security.js';

export const AUTH_COOKIE_NAME = 'eventshare_session';

export interface AuthContext {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  customerId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const claims = await verifyAccessToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }

  const user = getDb()
    .prepare(
      `SELECT u.id, u.email, u.full_name, u.role, u.status, c.id as customer_id
       FROM users u
       LEFT JOIN customer_accounts c ON c.owner_user_id = u.id
       WHERE u.id = ?`,
    )
    .get(claims.sub) as
    | {
        id: string;
        email: string;
        full_name: string;
        role: UserRole;
        status: string;
        customer_id: string | null;
      }
    | undefined;

  if (!user) {
    res.status(401).json({ error: 'Account no longer exists.' });
    return;
  }

  if (user.status !== 'active') {
    res.status(403).json({
      error: 'Your account has been suspended. Please contact platform support.',
    });
    return;
  }

  req.auth = {
    userId: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    customerId: user.customer_id,
  };
  next();
}

export function requireCustomer(req: Request, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.auth.role !== 'customer' || !req.auth.customerId) {
    res.status(403).json({ error: 'Customer organiser account required.' });
    return;
  }
  next();
}

export function requireSuperAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.auth.role !== 'super_admin') {
    res.status(403).json({ error: 'Platform administrator privileges required.' });
    return;
  }
  next();
}
