import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { timingSafeEqual } from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { db } from '../supabase.js';
import { requireAuth, signToken } from '../auth.js';
import type { UserRole } from '../permissions.js';

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many login attempts. Try again in a few minutes.' }
});

const safeEqual = (a: string, b: string): boolean => {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
};

const escapeLike = (v: string) => v.replace(/[\%_]/g, (c) => `\${c}`);

const publicUser = (row: any) => ({
  id: row.id as string,
  name: row.name as string,
  email: row.email as string,
  role: row.role as UserRole,
  avatar: (row.avatar as string) || undefined,
  status: (row.status as string) || 'Active'
});

authRouter.post('/login', loginLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) {
    res.status(400).json({ success: false, error: 'Email and password are required.' });
    return;
  }

  const { data: row, error } = await db
    .from('app_users')
    .select('*')
    .ilike('email', escapeLike(email))
    .maybeSingle();

  if (error) {
    console.error('Login lookup failed:', error.message);
    res.status(500).json({ success: false, error: 'Could not reach the database.' });
    return;
  }
  // Same message for unknown user and wrong password
  if (!row) {
    res.status(401).json({ success: false, error: 'Incorrect email or password.' });
    return;
  }
  if (row.status === 'Inactive') {
    res.status(403).json({ success: false, error: 'This user account is deactivated.' });
    return;
  }

  const stored: string = row.password_hash || row.password || '';
  const isHashed = stored.startsWith('$2');
  const ok = isHashed ? await bcrypt.compare(password, stored) : safeEqual(stored, password);
  if (!ok) {
    res.status(401).json({ success: false, error: 'Incorrect email or password.' });
    return;
  }

  // Upgrade legacy plain-text passwords to bcrypt on first successful login
  if (!isHashed) {
    const hash = await bcrypt.hash(password, 10);
    await db.from('app_users').update({ password_hash: hash }).eq('id', row.id);
  }

  const user = publicUser(row);
  res.json({ success: true, token: signToken(user), user });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const { data: row, error } = await db.from('app_users').select('*').eq('id', req.user!.id).maybeSingle();
  if (error || !row || row.status === 'Inactive') {
    res.status(401).json({ error: { message: 'Account not available', code: 'UNAUTHENTICATED' } });
    return;
  }
  res.json({ user: publicUser(row) });
});
