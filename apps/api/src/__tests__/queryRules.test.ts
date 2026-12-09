import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkQuery, checkRpc, TABLE_WIPE_SENTINEL } from '../queryRules.js';
import { TABLE_WRITE_ROLES, RPC_ROLES } from '../permissions.js';

const allowed = (v: { ok: boolean }) => v.ok === true;

describe('table access', () => {
  it('any signed-in role can read business tables', () => {
    for (const role of ['Admin', 'Purchase / Store User', 'Production Manager', 'Sales User', 'Dispatch Team'] as const) {
      assert.ok(allowed(checkQuery(role, { table: 'grades', op: 'select' })));
    }
  });

  it('the users table is never reachable through the gateway', () => {
    assert.equal(checkQuery('Admin', { table: 'app_users', op: 'select' }).ok, false);
    assert.equal(checkQuery('Admin', { table: 'app_users', op: 'insert', payload: {} }).ok, false);
  });

  it('unknown tables and injection-looking names are refused', () => {
    assert.equal(checkQuery('Admin', { table: 'pg_catalog.pg_user', op: 'select' }).ok, false);
    assert.equal(checkQuery('Admin', { table: 'grades; drop table grades', op: 'select' }).ok, false);
  });

  it('writes follow the BRD role tables', () => {
    const w = (role: any, table: string) => allowed(checkQuery(role, { table, op: 'insert', payload: {} }));
    assert.ok(w('Sales User', 'customers'));
    assert.ok(!w('Dispatch Team', 'customers'));
    assert.ok(!w('Purchase / Store User', 'customers'));
    assert.ok(w('Purchase / Store User', 'raw_material_receipts'));
    assert.ok(!w('Sales User', 'raw_material_receipts'));
    assert.ok(w('Purchase / Store User', 'suppliers'));
    assert.ok(!w('Sales User', 'suppliers'));
    assert.ok(!w('Dispatch Team', 'suppliers'));
    assert.ok(w('Production Manager', 'batches'));
    assert.ok(!w('Sales User', 'batches'));
    assert.ok(w('Dispatch Team', 'dispatches'));
    assert.ok(!w('Production Manager', 'dispatches'));
    assert.ok(w('Admin', 'units_of_measurement'));
    assert.ok(!w('Production Manager', 'units_of_measurement'));
  });

  it('every table has at least the Admin as a writer', () => {
    for (const [table, roles] of Object.entries(TABLE_WRITE_ROLES)) {
      assert.ok(roles.includes('Admin'), table);
    }
  });
});

describe('query shape rules', () => {
  it('update and delete need a filter', () => {
    assert.equal(checkQuery('Admin', { table: 'customers', op: 'update', payload: { a: 1 } }).ok, false);
    assert.equal(checkQuery('Admin', { table: 'customers', op: 'delete' }).ok, false);
  });

  it('writes need a payload', () => {
    assert.equal(checkQuery('Admin', { table: 'customers', op: 'insert' }).ok, false);
  });

  it('rejects bad filter columns, filter types and column lists', () => {
    assert.equal(checkQuery('Admin', { table: 'grades', op: 'select', filters: [{ type: 'eq', col: 'id;x', val: 1 }] }).ok, false);
    assert.equal(checkQuery('Admin', { table: 'grades', op: 'select', filters: [{ type: 'rpc', col: 'id', val: 1 }] }).ok, false);
    assert.equal(checkQuery('Admin', { table: 'grades', op: 'select', columns: '*; drop' }).ok, false);
    assert.ok(allowed(checkQuery('Admin', { table: 'grades', op: 'select', columns: '*, units(*)' })));
  });

  it('only an Admin can delete from main tables or clear a table', () => {
    const del = (role: any, table: string, filters: any[]) => allowed(checkQuery(role, { table, op: 'delete', filters }));
    assert.ok(!del('Sales User', 'customers', [{ type: 'eq', col: 'id', val: 'x' }]));
    assert.ok(del('Sales User', 'enquiry_grade_items', [{ type: 'eq', col: 'enquiry_id', val: 'x' }]));
    assert.ok(!del('Sales User', 'enquiry_grade_items', [{ type: 'neq', col: 'id', val: TABLE_WIPE_SENTINEL }]));
    assert.ok(del('Admin', 'customers', [{ type: 'neq', col: 'id', val: TABLE_WIPE_SENTINEL }]));
  });
});

describe('database functions', () => {
  it('unknown functions are refused', () => {
    assert.equal(checkRpc('Admin', 'drop_everything').ok, false);
  });

  it('flush is Admin only', () => {
    assert.ok(allowed(checkRpc('Admin', 'flush_all_database_data')));
    for (const role of ['Purchase / Store User', 'Production Manager', 'Sales User', 'Dispatch Team'] as const) {
      assert.equal(checkRpc(role, 'flush_all_database_data').ok, false);
    }
  });

  it('stock-affecting functions follow the BRD roles', () => {
    assert.ok(allowed(checkRpc('Dispatch Team', 'execute_dispatch')));
    assert.ok(!allowed(checkRpc('Purchase / Store User', 'execute_dispatch')));
    assert.ok(allowed(checkRpc('Purchase / Store User', 'issue_material_to_batch')));
    assert.ok(allowed(checkRpc('Production Manager', 'issue_material_to_batch')));
    assert.ok(!allowed(checkRpc('Sales User', 'issue_material_to_batch')));
    assert.ok(allowed(checkRpc('Production Manager', 'record_production_for_batch')));
    assert.ok(!allowed(checkRpc('Production Manager', 'record_grade_stock_adjustment')));
    assert.ok(allowed(checkRpc('Admin', 'record_grade_stock_adjustment')));
  });

  it('saving a new batch in one transaction is allowed to exactly the roles that may write batches', () => {
    for (const role of ['Admin', 'Production Manager', 'Sales User', 'Dispatch Team', 'Purchase / Store User'] as const) {
      const viaTable = allowed(checkQuery(role, { table: 'batches', op: 'insert', payload: {} }));
      assert.equal(allowed(checkRpc(role, 'create_batch_with_details')), viaTable, role);
    }
  });

  it('every listed function has at least the Admin', () => {
    for (const [fn, roles] of Object.entries(RPC_ROLES)) assert.ok(roles.includes('Admin'), fn);
  });
});
