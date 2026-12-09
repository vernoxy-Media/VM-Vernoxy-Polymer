// ---------------------------------------------------------------------------
// Permission catalog: every module and action that can appear in the Permission Matrix.
//
// The flag names are exactly the ones the existing PermissionService already returns
// (canView, canCreate, ...), so the matrix plugs into the current screens without changing them.
// The server keeps a matching copy in apps/api/src/rolePermissions.ts (the two are checked by tests).
//
// Not in the matrix on purpose (always Admin-only, as before): User Management, Role Master,
// Master Data (units, categories, waste reasons, storage locations), Audit Trail and Flush Test Data.
// ---------------------------------------------------------------------------

export interface PermissionAction {
  flag: string;
  label: string;
  hint?: string;
}

export interface PermissionModule {
  key: string;
  label: string;
  group: string;
  actions: PermissionAction[];
  /** What the "Edit" level grants. Default: View + Create + Edit (the ones the module has). */
  editFlags?: string[];
}

const VIEW: PermissionAction = { flag: 'canView', label: 'View', hint: 'Open the screen and see records' };
const CREATE: PermissionAction = { flag: 'canCreate', label: 'Create' };
const EDIT: PermissionAction = { flag: 'canEdit', label: 'Edit' };
const DEACTIVATE: PermissionAction = { flag: 'canDeactivate', label: 'Deactivate' };

export const PERMISSION_MODULES: PermissionModule[] = [
  {
    key: 'raw-materials',
    label: 'Raw Materials',
    group: 'Materials & Recipes',
    actions: [VIEW, CREATE, EDIT, DEACTIVATE, { flag: 'canAdjustStock', label: 'Adjust Stock' }]
  },
  {
    key: 'rm-receipts',
    label: 'Material Receipts',
    group: 'Materials & Recipes',
    actions: [VIEW, CREATE, EDIT, { flag: 'canApprove', label: 'Approve' }, { flag: 'canCancel', label: 'Cancel' }]
  },
  { key: 'suppliers', label: 'Suppliers', group: 'Materials & Recipes', actions: [VIEW, CREATE, EDIT, DEACTIVATE] },
  { key: 'grades', label: 'Grades Catalog', group: 'Materials & Recipes', actions: [VIEW, CREATE, EDIT, DEACTIVATE] },
  {
    key: 'recipes',
    label: 'Grade Recipes & Calculator',
    group: 'Materials & Recipes',
    actions: [VIEW, CREATE, EDIT, DEACTIVATE, { flag: 'canActivateRecipe', label: 'Activate' }]
  },
  { key: 'customers', label: 'Customers', group: 'Customer & Sales', actions: [VIEW, CREATE, EDIT, DEACTIVATE] },
  { key: 'enquiries', label: 'Enquiries', group: 'Customer & Sales', actions: [VIEW, CREATE, EDIT] },
  {
    key: 'sales-orders',
    label: 'Sales Orders',
    group: 'Customer & Sales',
    actions: [
      VIEW,
      CREATE,
      EDIT,
      { flag: 'canCancel', label: 'Cancel' },
      { flag: 'canClose', label: 'Close' },
      { flag: 'canCreateBatch', label: 'Create Batch' },
      { flag: 'canCreateDispatch', label: 'Create Dispatch' }
    ]
  },
  {
    key: 'batches',
    label: 'Production (Batches)',
    group: 'Production & Logistics',
    actions: [
      VIEW,
      CREATE,
      EDIT,
      { flag: 'canIssueMaterial', label: 'Issue Material' },
      { flag: 'canRecordProduction', label: 'Record Production' },
      { flag: 'canEnterTrialResult', label: 'Trial Result' },
      { flag: 'canCancel', label: 'Cancel' }
    ]
  },
  {
    key: 'grade-stock',
    label: 'FG Stock & Waste',
    group: 'Production & Logistics',
    editFlags: ['canView', 'canRecordWaste'],
    actions: [
      VIEW,
      { flag: 'canRecordWaste', label: 'Record Waste' },
      { flag: 'canAdjustStock', label: 'Adjust Stock' },
      { flag: 'canCancelWaste', label: 'Cancel Waste' }
    ]
  },
  {
    key: 'dispatches',
    label: 'Dispatch Management',
    group: 'Production & Logistics',
    actions: [VIEW, CREATE, EDIT, { flag: 'canDispatch', label: 'Dispatch' }, { flag: 'canCancel', label: 'Cancel' }]
  }
];

export const PERMISSION_MODULE_KEYS = PERMISSION_MODULES.map((m) => m.key);

export const getPermissionModule = (key: string): PermissionModule | undefined =>
  PERMISSION_MODULES.find((m) => m.key === key);

/** The column headers of the matrix: every distinct action label, in a stable order. */
export const MATRIX_ACTION_COLUMNS: { label: string }[] = (() => {
  const seen: string[] = [];
  PERMISSION_MODULES.forEach((m) => m.actions.forEach((a) => !seen.includes(a.label) && seen.push(a.label)));
  return seen.map((label) => ({ label }));
})();

/** Remove unknown modules/flags and make "View" a prerequisite for everything else. */
export const normalizeMatrix = (input: Record<string, string[]> | null | undefined): Record<string, string[]> => {
  const out: Record<string, string[]> = {};
  PERMISSION_MODULES.forEach((m) => {
    const granted = new Set(input?.[m.key] || []);
    // Catalog order, so what is saved never depends on the order things were ticked
    const ordered = m.actions.map((a) => a.flag).filter((f) => granted.has(f));
    out[m.key] = ordered.includes('canView') ? ordered : [];
  });
  return out;
};
