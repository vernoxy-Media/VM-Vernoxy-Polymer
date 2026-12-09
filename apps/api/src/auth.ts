import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import type { UserRole } from './permissions.js';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

export const signToken = (user: AuthUser): string =>
  jwt.sign({ name: user.name, email: user.email, role: user.role }, config.jwtSecret, {
    subject: user.id,
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn']
  });

/** The account as the database has it now; null = the account no longer exists. */
export type AccountState = { role: UserRole; status: string } | null;
export type AccountLookup = (userId: string) => Promise<AccountState>;

const lookupInDatabase: AccountLookup = async (userId) => {
  const { db } = await import('./supabase.js');
  const { data, error } = await db.from('app_users').select('role, status').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data ? { role: data.role as UserRole, status: String(data.status || 'Active') } : null;
};

/** How long a looked-up account is trusted before it is read again */
export const ACCOUNT_CACHE_MS = 30_000;
const accountCache = new Map<string, { at: number; account: AccountState }>();
/** Call after changing a user, so the change counts on that user's next request. */
export const forgetAccount = (userId: string) => accountCache.delete(userId);

/**
 * A signed token proves who the user is, but their role or status may have changed since they signed in.
 * So the role and status come from the database (re-read at most every 30 seconds per user):
 * a deactivated or deleted user is signed out, and a changed role applies at once.
 */
export const createRequireAuth =
  (lookup: AccountLookup) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) {
      res.status(401).json({ error: { message: 'Not signed in', code: 'UNAUTHENTICATED' } });
      return;
    }
    let payload: jwt.JwtPayload;
    try {
      payload = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
    } catch {
      res.status(401).json({ error: { message: 'Session expired. Please sign in again.', code: 'UNAUTHENTICATED' } });
      return;
    }
    const user: AuthUser = {
      id: String(payload.sub),
      name: String(payload.name),
      email: String(payload.email),
      role: payload.role as UserRole
    };

    let cached = accountCache.get(user.id);
    if (!cached || Date.now() - cached.at > ACCOUNT_CACHE_MS) {
      try {
        cached = { at: Date.now(), account: await lookup(user.id) };
        accountCache.set(user.id, cached);
      } catch (err) {
        // database unreachable: keep working with the token rather than locking everybody out
        console.error('Account check failed, using the token as it is:', err);
        cached = undefined;
      }
    }
    if (cached) {
      if (!cached.account || cached.account.status === 'Inactive') {
        res.status(401).json({ error: { message: 'Account not available. Please sign in again.', code: 'UNAUTHENTICATED' } });
        return;
      }
      user.role = cached.account.role;
    }

    req.user = user;
    next();
  };

export const requireAuth = createRequireAuth(lookupInDatabase);

export const requireRole =
  (...roles: UserRole[]) =>
  (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: { message: 'Your role is not allowed to do this', code: 'FORBIDDEN' } });
      return;
    }
    next();
  };
