import {
  NON_ADMIN_DELETABLE,
  READABLE_TABLES,
  RPC_ROLES,
  TABLE_WRITE_ROLES,
  type UserRole
} from './permissions.js';
import { canCallRpcWithMatrix, canWriteTableWithMatrix, type PermissionMatrix } from './rolePermissions.js';

export const FILTER_TYPES = ['eq', 'neq', 'in', 'ilike', 'like', 'gt', 'gte', 'lt', 'lte', 'is', 'contains'] as const;
export type FilterType = (typeof FILTER_TYPES)[number];
export type QueryOp = 'select' | 'insert' | 'update' | 'upsert' | 'delete';
const OPS: QueryOp[] = ['select', 'insert', 'update', 'upsert', 'delete'];

const COLUMN = /^[A-Za-z0-9_.]+$/;
const SELECT_LIST = /^[A-Za-z0-9_*,().:!\s]+$/;
export const TABLE_WIPE_SENTINEL = '___non_existent___';

export interface QueryRequest {
  table?: unknown;
  op?: unknown;
  columns?: unknown;
  returning?: unknown;
  payload?: unknown;
  filters?: { type: string; col: string; val: unknown }[];
  order?: { col: string }[];
}

export type Verdict = { ok: true } | { ok: false; status: number; message: string; code: string };

const deny = (status: number, message: string, code = 'BAD_REQUEST'): Verdict => ({ ok: false, status, message, code });

/**
 * Decides whether a signed-in user may run a described database query. Pure function, no I/O.
 * `matrix` is the saved Role Master matrix of the role, when it has one; otherwise the built-in role lists apply.
 */
export const checkQuery = (role: UserRole, b: QueryRequest, matrix?: PermissionMatrix | null): Verdict => {
  const table = String(b.table || '');
  const op = String(b.op || '') as QueryOp;
  const filters = Array.isArray(b.filters) ? b.filters : [];
  const order = Array.isArray(b.order) ? b.order : [];

  if (!READABLE_TABLES.has(table)) return deny(403, `Table "${table}" is not available`, 'FORBIDDEN');
  if (!OPS.includes(op)) return deny(400, 'Unsupported operation');

  for (const f of filters) {
    if (!FILTER_TYPES.includes(f.type as FilterType) || !COLUMN.test(String(f.col))) return deny(400, 'Invalid filter');
  }
  for (const o of order) {
    if (!COLUMN.test(String(o.col))) return deny(400, 'Invalid order column');
  }

  const columns = typeof b.columns === 'string' && b.columns.trim() ? b.columns : '*';
  const returning = typeof b.returning === 'string' ? b.returning : null;
  if (!SELECT_LIST.test(columns) || (returning !== null && returning !== '' && !SELECT_LIST.test(returning))) {
    return deny(400, 'Invalid column list');
  }

  if (op === 'select') return { ok: true };

  const mayWrite = matrix && role !== 'Admin' ? canWriteTableWithMatrix(matrix, table) : TABLE_WRITE_ROLES[table].includes(role);
  if (!mayWrite) return deny(403, `${role} cannot change ${table}`, 'FORBIDDEN');
  if ((op === 'update' || op === 'delete') && filters.length === 0) return deny(400, 'Update/delete needs a filter');
  if (op === 'delete' && role !== 'Admin') {
    if (!NON_ADMIN_DELETABLE.has(table)) return deny(403, 'Only an Admin can delete from this table', 'FORBIDDEN');
    if (filters.every((f) => f.type === 'neq' && f.val === TABLE_WIPE_SENTINEL)) {
      return deny(403, 'Only an Admin can clear a table', 'FORBIDDEN');
    }
  }
  if ((op === 'insert' || op === 'upsert' || op === 'update') && (b.payload === undefined || b.payload === null)) {
    return deny(400, 'Missing payload');
  }
  return { ok: true };
};

/** Decides whether a signed-in user may call a database function. */
export const checkRpc = (role: UserRole, fn: string, matrix?: PermissionMatrix | null): Verdict => {
  const allowed = RPC_ROLES[fn];
  if (!allowed) return deny(403, `Function "${fn}" is not available`, 'FORBIDDEN');
  const mayCall = matrix && role !== 'Admin' ? canCallRpcWithMatrix(matrix, fn) : allowed.includes(role);
  if (!mayCall) return deny(403, `${role} cannot run ${fn}`, 'FORBIDDEN');
  return { ok: true };
};
