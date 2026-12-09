import { describe, it, expect, beforeEach } from 'vitest';
import { BuiltInPermissionRules, PermissionService, getBuiltInMatrix } from '../lib/permissions';
import { PermissionRegistry } from '../lib/permissionRegistry';
import { PERMISSION_MODULES, normalizeMatrix } from '../lib/permissionCatalog';
import type { RoleRecord } from '../types';

const BUILT_IN = ['Admin', 'Purchase / Store User', 'Production Manager', 'Sales User', 'Dispatch Team'] as const;
const TABS = [
  'dashboard', 'suppliers', 'customers', 'enquiries', 'sales-orders', 'batches', 'grade-stock', 'dispatches',
  'raw-materials', 'rm-receipts', 'grades', 'grade-recipes', 'recipe-calculator', 'units', 'rm-categories',
  'grade-categories', 'waste-reasons', 'audit-trail', 'users', 'master-data'
];

const GETTERS: Record<string, (role: string) => Record<string, any>> = {
  'raw-materials': (r) => PermissionService.getRawMaterialPermission(r),
  'rm-receipts': (r) => PermissionService.getRawMaterialReceiptPermission(r),
  suppliers: (r) => PermissionService.getSupplierPermission(r),
  grades: (r) => PermissionService.getGradePermission(r),
  recipes: (r) => PermissionService.getRecipePermission(r),
  customers: (r) => PermissionService.getCustomerPermission(r),
  enquiries: (r) => PermissionService.getEnquiryPermission(r),
  'sales-orders': (r) => PermissionService.getSalesOrderPermission(r),
  batches: (r) => PermissionService.getBatchPermission(r),
  'grade-stock': (r) => PermissionService.getStockPermission(r),
  dispatches: (r) => PermissionService.getDispatchPermission(r)
};
const LEGACY: Record<string, (role: string) => Record<string, any>> = {
  'raw-materials': (r) => BuiltInPermissionRules.getRawMaterialPermission(r),
  'rm-receipts': (r) => BuiltInPermissionRules.getRawMaterialReceiptPermission(r),
  suppliers: (r) => BuiltInPermissionRules.getSupplierPermission(r),
  grades: (r) => BuiltInPermissionRules.getGradePermission(r),
  recipes: (r) => BuiltInPermissionRules.getRecipePermission(r),
  customers: (r) => BuiltInPermissionRules.getCustomerPermission(r),
  enquiries: (r) => BuiltInPermissionRules.getEnquiryPermission(r),
  'sales-orders': (r) => BuiltInPermissionRules.getSalesOrderPermission(r),
  batches: (r) => BuiltInPermissionRules.getBatchPermission(r),
  'grade-stock': (r) => BuiltInPermissionRules.getStockPermission(r),
  dispatches: (r) => BuiltInPermissionRules.getDispatchPermission(r)
};

/** The screen-access rule exactly as it was before Role Master, rebuilt from the original rules. */
const legacyCanAccessTab = (r: string, tab: string): boolean => {
  const L = LEGACY;
  switch (tab) {
    case 'dashboard': return true;
    case 'suppliers': return L.suppliers(r).canView;
    case 'customers': return L.customers(r).canView;
    case 'enquiries': return L.enquiries(r).canView;
    case 'sales-orders': return L['sales-orders'](r).canView;
    case 'batches': return L.batches(r).canView;
    case 'grade-stock': return L['grade-stock'](r).canView;
    case 'dispatches': return L.dispatches(r).canView;
    case 'raw-materials': return L['raw-materials'](r).canView;
    case 'rm-receipts': return L['rm-receipts'](r).canView;
    case 'grades': return L.grades(r).canView;
    case 'grade-recipes':
    case 'recipe-calculator': return L.recipes(r).canView;
    case 'units': case 'rm-categories': case 'grade-categories': case 'waste-reasons': case 'audit-trail': case 'users':
      return r === 'Admin';
    case 'master-data': return L.grades(r).canView || L.recipes(r).canView || L.suppliers(r).canView || r === 'Admin';
    default: return false;
  }
};

const role = (over: Partial<RoleRecord>): RoleRecord => ({
  id: 'r-1',
  name: 'Quality Inspector',
  isSystem: false,
  status: 'Active',
  permissions: {},
  ...over
});

beforeEach(() => PermissionRegistry.clear());

describe('Built-in roles are unchanged', () => {
  it('without any Role Master data every role gets exactly the original permissions', () => {
    for (const r of BUILT_IN) {
      for (const m of PERMISSION_MODULES) {
        expect(GETTERS[m.key](r), `${r} / ${m.key}`).toEqual(LEGACY[m.key](r));
      }
      for (const tab of TABS) {
        expect(PermissionService.canAccessTab(r, tab), r + ' -> ' + tab).toBe(legacyCanAccessTab(r, tab));
      }
    }
  });

  it('saving a built-in role with its default matrix changes nothing (catalog and rules agree)', () => {
    PermissionRegistry.setRoles(
      BUILT_IN.map((name, i) => role({ id: `s-${i}`, name, isSystem: true, permissions: getBuiltInMatrix(name) }))
    );
    for (const r of BUILT_IN) {
      for (const m of PERMISSION_MODULES) {
        const viaMatrix = GETTERS[m.key](r);
        const legacy = LEGACY[m.key](r);
        for (const a of m.actions) {
          expect(Boolean(viaMatrix[a.flag]), `${r} / ${m.key} / ${a.flag}`).toBe(Boolean(legacy[a.flag]));
        }
      }
    }
  });

  it('tab access is identical with an untouched matrix loaded', () => {
    const before = BUILT_IN.map((r) => TABS.map((t) => PermissionService.canAccessTab(r, t)));
    PermissionRegistry.setRoles(
      BUILT_IN.map((name, i) => role({ id: `s-${i}`, name, isSystem: true, permissions: getBuiltInMatrix(name) }))
    );
    const after = BUILT_IN.map((r) => TABS.map((t) => PermissionService.canAccessTab(r, t)));
    expect(after).toEqual(before);
  });

  it('Admin can never be changed, even if a matrix is stored for it', () => {
    PermissionRegistry.setRoles([role({ id: 'a', name: 'Admin', isSystem: true, permissions: { 'raw-materials': [] } })]);
    for (const m of PERMISSION_MODULES) expect(GETTERS[m.key]('Admin')).toEqual(LEGACY[m.key]('Admin'));
    expect(PermissionService.canAccessTab('Admin', 'users')).toBe(true);
  });
});

describe('Custom roles follow their matrix', () => {
  it('a role with no matrix saved has no access at all', () => {
    for (const m of PERMISSION_MODULES) {
      const p = GETTERS[m.key]('Nobody');
      expect(p.canView).toBe(false);
    }
    expect(PermissionService.canAccessTab('Nobody', 'dashboard')).toBe(true);
    expect(PermissionService.canAccessTab('Nobody', 'customers')).toBe(false);
  });

  it('grants exactly the ticked permissions', () => {
    PermissionRegistry.setRoles([
      role({ permissions: { customers: ['canView', 'canCreate'], 'raw-materials': ['canView'] } })
    ]);
    const c = PermissionService.getCustomerPermission('Quality Inspector');
    expect(c.canView).toBe(true);
    expect(c.canCreate).toBe(true);
    expect(c.canEdit).toBe(false);
    expect(c.canDeactivate).toBe(false);
    expect(PermissionService.getRawMaterialPermission('Quality Inspector').canAdjustStock).toBe(false);
    expect(PermissionService.getBatchPermission('Quality Inspector').canView).toBe(false);
  });

  it('Dispatch Management has its own Edit: Create alone does not give Edit, Edit alone does not give Create', () => {
    PermissionRegistry.setRoles([role({ permissions: { dispatches: ['canView', 'canCreate'] } })]);
    let d = PermissionService.getDispatchPermission('Quality Inspector');
    expect(d.canCreate).toBe(true);
    expect(d.canEdit).toBe(false);

    PermissionRegistry.setRoles([role({ permissions: { dispatches: ['canView', 'canEdit'] } })]);
    d = PermissionService.getDispatchPermission('Quality Inspector');
    expect(d.canEdit).toBe(true);
    expect(d.canCreate).toBe(false);
    expect(d.canDispatch).toBe(false);
  });

  it('built-in Dispatch Team and Admin keep Edit; other built-in roles do not get it', () => {
    expect(PermissionService.getDispatchPermission('Dispatch Team').canEdit).toBe(true);
    expect(PermissionService.getDispatchPermission('Admin').canEdit).toBe(true);
    expect(PermissionService.getDispatchPermission('Sales User').canEdit).toBe(false);
    expect(PermissionService.getDispatchPermission('Production Manager').canEdit).toBe(false);
  });

  it('opens only the screens the role can view', () => {
    PermissionRegistry.setRoles([role({ permissions: { customers: ['canView'], recipes: ['canView'] } })]);
    const can = (t: string) => PermissionService.canAccessTab('Quality Inspector', t);
    expect(can('customers')).toBe(true);
    expect(can('grade-recipes')).toBe(true);
    expect(can('recipe-calculator')).toBe(true);
    expect(can('sales-orders')).toBe(false);
    expect(can('master-data')).toBe(true); // recipes are visible there
  });

  it('View is a prerequisite: other permissions are ignored without it', () => {
    PermissionRegistry.setRoles([role({ permissions: { customers: ['canCreate', 'canEdit'] } })]);
    const c = PermissionService.getCustomerPermission('Quality Inspector');
    expect(c.canView).toBe(false);
    expect(c.canCreate).toBe(false);
    expect(c.canEdit).toBe(false);
  });

  it('can never reach the Admin-only screens', () => {
    const everything = Object.fromEntries(PERMISSION_MODULES.map((m) => [m.key, m.actions.map((a) => a.flag)]));
    PermissionRegistry.setRoles([role({ permissions: everything })]);
    for (const tab of ['users', 'units', 'rm-categories', 'grade-categories', 'waste-reasons', 'audit-trail']) {
      expect(PermissionService.canAccessTab('Quality Inspector', tab), tab).toBe(false);
    }
    expect(PermissionService.canAccessMasters('Quality Inspector')).toBe(false);
  });

  it('an edited built-in role follows its new matrix, and Reset (null) returns to the built-in rules', () => {
    PermissionRegistry.setRoles([
      role({ id: 's', name: 'Sales User', isSystem: true, permissions: { customers: ['canView'] } })
    ]);
    expect(PermissionService.getCustomerPermission('Sales User').canCreate).toBe(false);
    expect(PermissionService.getEnquiryPermission('Sales User').canView).toBe(false);

    PermissionRegistry.setRoles([role({ id: 's', name: 'Sales User', isSystem: true, permissions: null })]);
    expect(PermissionService.getCustomerPermission('Sales User')).toEqual(BuiltInPermissionRules.getCustomerPermission('Sales User'));
  });
});

describe('Matrix helpers', () => {
  it('normalizeMatrix drops unknown modules/flags and enforces View', () => {
    const out = normalizeMatrix({
      customers: ['canView', 'canEdit', 'canFly'],
      ghosts: ['canView'],
      grades: ['canEdit']
    });
    expect(out.customers).toEqual(['canView', 'canEdit']);
    expect(out.grades).toEqual([]);
    expect(out.ghosts).toBeUndefined();
    expect(Object.keys(out).sort()).toEqual(PERMISSION_MODULES.map((m) => m.key).sort());
  });

  it('the catalog only uses flags the built-in rules actually return', () => {
    for (const m of PERMISSION_MODULES) {
      const sample = LEGACY[m.key]('Admin');
      for (const a of m.actions) expect(a.flag in sample, `${m.key}.${a.flag}`).toBe(true);
    }
  });
});
