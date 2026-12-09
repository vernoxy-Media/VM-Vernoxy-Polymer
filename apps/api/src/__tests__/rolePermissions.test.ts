import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  MODULE_FLAGS,
  TABLE_WRITE_FLAGS,
  RPC_FLAGS,
  canWriteTableWithMatrix,
  canCallRpcWithMatrix,
  normalizeMatrix,
  type PermissionMatrix
} from '../rolePermissions.js';
import { TABLE_WRITE_ROLES, RPC_ROLES, type UserRole } from '../permissions.js';
import { checkQuery, checkRpc } from '../queryRules.js';

// The default matrix of every built-in role, generated from the web app's real permission rules
const here = dirname(fileURLToPath(import.meta.url));
const BUILT_IN: Record<string, PermissionMatrix> = JSON.parse(readFileSync(join(here, 'builtInMatrices.fixture.json'), 'utf8'));
const ROLES = Object.keys(BUILT_IN) as UserRole[];

describe('built-in roles: the matrix mapping reproduces today\'s hard-coded server rules', () => {
  it('table writes are identical for every built-in role', () => {
    for (const role of ROLES) {
      if (role === 'Admin') continue; // Admin always uses the hard-coded rules
      for (const table of Object.keys(TABLE_WRITE_ROLES)) {
        const hardcoded = TABLE_WRITE_ROLES[table].includes(role);
        const derived = canWriteTableWithMatrix(BUILT_IN[role], table);
        assert.equal(derived, hardcoded, `${role} writing ${table}`);
      }
    }
  });

  it('database function access is identical for every built-in role', () => {
    for (const role of ROLES) {
      if (role === 'Admin') continue;
      for (const fn of Object.keys(RPC_ROLES)) {
        const hardcoded = RPC_ROLES[fn].includes(role);
        const derived = canCallRpcWithMatrix(BUILT_IN[role], fn);
        assert.equal(derived, hardcoded, `${role} calling ${fn}`);
      }
    }
  });

  it('checkQuery / checkRpc give the same verdict with or without the matrix', () => {
    const ops = ['insert', 'update', 'delete'] as const;
    for (const role of ROLES) {
      if (role === 'Admin') continue;
      for (const table of Object.keys(TABLE_WRITE_ROLES)) {
        for (const op of ops) {
          const req = { table, op, payload: {}, filters: [{ type: 'eq', col: 'id', val: '1' }] };
          assert.equal(
            checkQuery(role, req, BUILT_IN[role]).ok,
            checkQuery(role, req).ok,
            `${role} ${op} ${table}`
          );
        }
      }
      for (const fn of Object.keys(RPC_ROLES)) {
        assert.equal(checkRpc(role, fn, BUILT_IN[role]).ok, checkRpc(role, fn).ok, `${role} rpc ${fn}`);
      }
    }
  });
});

describe('custom roles', () => {
  const matrix = (m: PermissionMatrix) => normalizeMatrix(m);

  it('a role with no permissions can only read', () => {
    const none = matrix({});
    assert.equal(checkQuery('Inspector', { table: 'grades', op: 'select' }, none).ok, true);
    assert.equal(checkQuery('Inspector', { table: 'customers', op: 'insert', payload: {} }, none).ok, false);
    assert.equal(checkRpc('Inspector', 'execute_dispatch', none).ok, false);
  });

  it('an unknown role without a matrix is refused everything it could write', () => {
    assert.equal(checkQuery('Inspector', { table: 'customers', op: 'insert', payload: {} }).ok, false);
    assert.equal(checkRpc('Inspector', 'execute_dispatch').ok, false);
  });

  it('unlocks exactly what the matrix grants', () => {
    const m = matrix({ customers: ['canView', 'canEdit'], dispatches: ['canView', 'canDispatch'] });
    assert.equal(checkQuery('Inspector', { table: 'customers', op: 'update', payload: {}, filters: [{ type: 'eq', col: 'id', val: '1' }] }, m).ok, true);
    assert.equal(checkRpc('Inspector', 'cascade_customer_rename', m).ok, true);
    assert.equal(checkRpc('Inspector', 'execute_dispatch', m).ok, true);
    assert.equal(checkRpc('Inspector', 'cancel_dispatch', m).ok, false);
    assert.equal(checkQuery('Inspector', { table: 'batches', op: 'insert', payload: {} }, m).ok, false);
    assert.equal(checkQuery('Inspector', { table: 'enquiries', op: 'insert', payload: {} }, m).ok, false);
  });

  it('Dispatch Edit lets a role change a Draft dispatch, but not dispatch or cancel it', () => {
    const m = matrix({ dispatches: ['canView', 'canEdit'] });
    const upd = { table: 'dispatches', op: 'update', payload: {}, filters: [{ type: 'eq', col: 'id', val: '1' }] };
    assert.equal(checkQuery('Inspector', upd, m).ok, true);
    assert.equal(checkRpc('Inspector', 'execute_dispatch', m).ok, false);
    assert.equal(checkRpc('Inspector', 'cancel_dispatch', m).ok, false);
    // without Edit (and no other dispatch permission) the same update is refused
    assert.equal(checkQuery('Inspector', upd, matrix({ dispatches: ['canView'] })).ok, false);
  });

  it('View is a prerequisite', () => {
    const m = matrix({ customers: ['canEdit', 'canCreate'] });
    assert.equal(checkQuery('Inspector', { table: 'customers', op: 'insert', payload: {} }, m).ok, false);
  });

  it('may add audit entries like every other role', () => {
    assert.equal(checkQuery('Inspector', { table: 'audit_logs', op: 'insert', payload: {} }, matrix({})).ok, true);
  });

  it('can never touch Admin-only tables or functions, whatever is granted', () => {
    const everything = Object.fromEntries(Object.entries(MODULE_FLAGS).map(([k, v]) => [k, v]));
    const m = matrix(everything);
    for (const table of ['units_of_measurement', 'raw_material_categories', 'grade_categories', 'storage_locations', 'waste_reasons', 'grade_stock_ledger', 'waste_records']) {
      assert.equal(checkQuery('Inspector', { table, op: 'insert', payload: {} }, m).ok, false, table);
    }
    for (const fn of ['flush_all_database_data']) assert.equal(checkRpc('Inspector', fn, m).ok, false, fn);
    assert.equal(checkQuery('Inspector', { table: 'app_users', op: 'select' }, m).ok, false);
    assert.equal(checkQuery('Inspector', { table: 'app_roles', op: 'select' }, m).ok, false);
  });

  it('non-Admin roles still cannot delete from main tables or wipe a table', () => {
    const m = matrix({ customers: ['canView', 'canCreate', 'canEdit', 'canDeactivate'] });
    assert.equal(checkQuery('Inspector', { table: 'customers', op: 'delete', filters: [{ type: 'eq', col: 'id', val: '1' }] }, m).ok, false);
  });
});

describe('matrix catalog', () => {
  it('normalizeMatrix drops unknown modules and flags and enforces View', () => {
    const out = normalizeMatrix({ customers: ['canView', 'canEdit', 'canFly'], ghosts: ['canView'], grades: ['canEdit'] });
    assert.deepEqual(out.customers, ['canView', 'canEdit']);
    assert.deepEqual(out.grades, []);
    assert.equal('ghosts' in out, false);
    assert.deepEqual(Object.keys(out).sort(), Object.keys(MODULE_FLAGS).sort());
  });

  it('every flag referenced by the table/function rules exists in the catalog', () => {
    const refs = [...Object.values(TABLE_WRITE_FLAGS), ...Object.values(RPC_FLAGS)].flat();
    for (const [module, flag] of refs) {
      assert.ok(MODULE_FLAGS[module], `unknown module ${module}`);
      assert.ok(MODULE_FLAGS[module].includes(flag), `unknown flag ${module}.${flag}`);
    }
  });

  it('every built-in matrix only uses catalog modules and flags', () => {
    for (const m of Object.values(BUILT_IN)) {
      for (const [module, flags] of Object.entries(m)) {
        assert.ok(MODULE_FLAGS[module], module);
        for (const f of flags) assert.ok(MODULE_FLAGS[module].includes(f), `${module}.${f}`);
      }
    }
  });
});
