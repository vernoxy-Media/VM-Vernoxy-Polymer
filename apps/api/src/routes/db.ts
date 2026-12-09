import { Router, type Request, type Response } from 'express';
import { db } from '../supabase.js';
import { requireAuth } from '../auth.js';
import { checkQuery, checkRpc, type FilterType, type QueryOp } from '../queryRules.js';
import { getRoleMatrix } from '../roleStore.js';

/**
 * Generic, role-checked gateway between the browser and the database.
 * The browser sends a description of the query ({ table, op, filters, ... }); the server checks the
 * signed-in user's role, then runs it with the secret database key.
 */
export const dbRouter = Router();
dbRouter.use(requireAuth);

const fail = (res: Response, status: number, message: string, code = 'BAD_REQUEST') =>
  res.status(status).json({ data: null, error: { message, code } });

dbRouter.post('/query', async (req: Request, res: Response) => {
  const user = req.user!;
  const b = req.body || {};
  let matrix;
  try {
    matrix = await getRoleMatrix(user.role);
  } catch (e: any) {
    return fail(res, 503, 'Could not verify role permissions. Try again.', 'UNAVAILABLE');
  }
  const verdict = checkQuery(user.role, b, matrix);
  if (!verdict.ok) return fail(res, verdict.status, verdict.message, verdict.code);

  const table = String(b.table);
  const op = String(b.op) as QueryOp;
  const filters: { type: FilterType; col: string; val: unknown }[] = Array.isArray(b.filters) ? b.filters : [];
  const order: { col: string; ascending?: boolean }[] = Array.isArray(b.order) ? b.order : [];
  const columns = typeof b.columns === 'string' && b.columns.trim() ? b.columns : '*';
  const returning = typeof b.returning === 'string' ? b.returning : null;

  let q: any = db.from(table);
  switch (op) {
    case 'select':
      q = q.select(columns, b.selectOpts && typeof b.selectOpts === 'object' ? b.selectOpts : undefined);
      break;
    case 'insert':
      q = q.insert(b.payload);
      break;
    case 'update':
      q = q.update(b.payload);
      break;
    case 'upsert':
      q = q.upsert(b.payload, b.upsertOpts && typeof b.upsertOpts === 'object' ? b.upsertOpts : undefined);
      break;
    case 'delete':
      q = q.delete();
      break;
  }

  for (const f of filters) q = q[f.type](f.col, f.val);
  if (op !== 'select' && returning !== null) q = q.select(returning || '*');
  for (const o of order) q = q.order(o.col, { ascending: o.ascending !== false });
  if (Number.isInteger(b.limit)) q = q.limit(b.limit);
  if (b.single === 'single') q = q.single();
  else if (b.single === 'maybeSingle') q = q.maybeSingle();

  const { data, error, count } = await q;
  if (error) {
    res.json({ data: null, count: null, error: { message: error.message, code: error.code, details: error.details, hint: error.hint } });
    return;
  }
  res.json({ data, count: count ?? null, error: null });
});

dbRouter.post('/rpc', async (req: Request, res: Response) => {
  const user = req.user!;
  const fn = String(req.body?.fn || '');
  const args: Record<string, unknown> = { ...(req.body?.args || {}) };

  let matrix;
  try {
    matrix = await getRoleMatrix(user.role);
  } catch (e: any) {
    return fail(res, 503, 'Could not verify role permissions. Try again.', 'UNAVAILABLE');
  }
  const verdict = checkRpc(user.role, fn, matrix);
  if (!verdict.ok) return fail(res, verdict.status, verdict.message, verdict.code);

  // Who did it always comes from the signed-in token, never from the browser
  if ('p_user_name' in args) args.p_user_name = user.name;
  if ('p_user_role' in args) args.p_user_role = user.role;

  const { data, error } = await db.rpc(fn, args);
  if (error) {
    res.json({ data: null, error: { message: error.message, code: error.code, details: error.details, hint: error.hint } });
    return;
  }

  // A flush also removes every user except the primary admin. Done here (not only in SQL) so it works
  // even when the database function is an older version that leaves app_users alone.
  if (fn === 'flush_all_database_data' && (data as any)?.success) {
    const { error: userError } = await db.from('app_users').delete().neq('email', FLUSH_KEEP_USER_EMAIL);
    if (userError) {
      res.json({ data: { success: false, error: `Could not clear users: ${userError.message}` }, error: null });
      return;
    }
  }
  res.json({ data, error: null });
});

/** The one user account a database flush never deletes. */
const FLUSH_KEEP_USER_EMAIL = 'admin@jaypolymers.com';
