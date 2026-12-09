// Permission matrix rules for roles stored in the Role Master (app_roles).
//
// The browser's Permission Matrix is expressed as module -> permission flags (see apps/web/src/lib/permissionCatalog.ts).
// This file turns those flags into what the server enforces: which tables a role may change and which database
// functions it may call. It is a pure module (no I/O) so it can be tested.
//
// The mapping is built so that, for the five built-in roles, the rules derived from their default matrix are
// exactly the hard-coded lists in permissions.ts (tests prove it). Roles without a saved matrix keep using
// those hard-coded lists, so nothing changes until an Admin edits a role.

export type PermissionMatrix = Record<string, string[]>;
type Ref = readonly [module: string, flag: string];

/** Every module and flag the matrix may contain (kept in step with the web catalog; a test checks it). */
export const MODULE_FLAGS: Record<string, string[]> = {
  'raw-materials': ['canView', 'canCreate', 'canEdit', 'canDeactivate', 'canAdjustStock'],
  'rm-receipts': ['canView', 'canCreate', 'canEdit', 'canApprove', 'canCancel'],
  suppliers: ['canView', 'canCreate', 'canEdit', 'canDeactivate'],
  grades: ['canView', 'canCreate', 'canEdit', 'canDeactivate'],
  recipes: ['canView', 'canCreate', 'canEdit', 'canDeactivate', 'canActivateRecipe'],
  customers: ['canView', 'canCreate', 'canEdit', 'canDeactivate'],
  enquiries: ['canView', 'canCreate', 'canEdit'],
  'sales-orders': ['canView', 'canCreate', 'canEdit', 'canCancel', 'canClose', 'canCreateBatch', 'canCreateDispatch'],
  batches: ['canView', 'canCreate', 'canEdit', 'canIssueMaterial', 'canRecordProduction', 'canEnterTrialResult', 'canCancel'],
  'grade-stock': ['canView', 'canRecordWaste', 'canAdjustStock', 'canCancelWaste'],
  dispatches: ['canView', 'canCreate', 'canEdit', 'canDispatch', 'canCancel']
};

/** Drop unknown modules/flags and make View a prerequisite for everything else. */
export const normalizeMatrix = (input: unknown): PermissionMatrix => {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const out: PermissionMatrix = {};
  for (const [module, flags] of Object.entries(MODULE_FLAGS)) {
    const raw = Array.isArray(src[module]) ? (src[module] as unknown[]) : [];
    const wanted = new Set(raw.filter((f): f is string => typeof f === 'string'));
    // Catalog order, so what is saved never depends on the order things were ticked
    const granted = flags.filter((f) => wanted.has(f));
    out[module] = granted.includes('canView') ? granted : [];
  }
  return out;
};

const has = (m: PermissionMatrix, [module, flag]: Ref): boolean => {
  const granted = m[module] || [];
  return granted.includes('canView') && granted.includes(flag);
};
const any = (m: PermissionMatrix, refs: Ref[]) => refs.some((r) => has(m, r));

const RM_WRITE: Ref[] = [['raw-materials', 'canCreate'], ['raw-materials', 'canEdit'], ['raw-materials', 'canDeactivate']];
const STOCK_MOVE: Ref[] = [
  ['raw-materials', 'canCreate'],
  ['raw-materials', 'canEdit'],
  ['raw-materials', 'canAdjustStock'],
  ['rm-receipts', 'canApprove'],
  ['rm-receipts', 'canCancel']
];
const RECEIPT_WRITE: Ref[] = [
  ['rm-receipts', 'canCreate'],
  ['rm-receipts', 'canEdit'],
  ['rm-receipts', 'canApprove'],
  ['rm-receipts', 'canCancel']
];
const RECIPE_WRITE: Ref[] = [
  ['recipes', 'canCreate'],
  ['recipes', 'canEdit'],
  ['recipes', 'canDeactivate'],
  ['recipes', 'canActivateRecipe']
];
const GRADE_WRITE: Ref[] = [['grades', 'canCreate'], ['grades', 'canEdit'], ['grades', 'canDeactivate'], ...RECIPE_WRITE];
const BATCH_WRITE: Ref[] = [
  ['batches', 'canCreate'],
  ['batches', 'canEdit'],
  ['batches', 'canCancel'],
  ['batches', 'canRecordProduction'],
  ['batches', 'canEnterTrialResult'],
  ['sales-orders', 'canCreateBatch']
];
const SALES_ORDER_WRITE: Ref[] = [
  ['sales-orders', 'canCreate'],
  ['sales-orders', 'canEdit'],
  ['sales-orders', 'canCancel'],
  ['sales-orders', 'canClose'],
  ['sales-orders', 'canCreateBatch'],
  ['sales-orders', 'canCreateDispatch'],
  // batches and dispatches move the sales order's status / quantities
  ['batches', 'canCreate'],
  ['batches', 'canEdit'],
  ['batches', 'canCancel'],
  ['batches', 'canRecordProduction'],
  ['dispatches', 'canCreate'],
  ['dispatches', 'canEdit'],
  ['dispatches', 'canDispatch'],
  ['dispatches', 'canCancel']
];
const DISPATCH_WRITE: Ref[] = [
  ['dispatches', 'canCreate'],
  ['dispatches', 'canEdit'],
  ['dispatches', 'canDispatch'],
  ['dispatches', 'canCancel'],
  ['sales-orders', 'canCreateDispatch']
];
const CUSTOMER_WRITE: Ref[] = [['customers', 'canCreate'], ['customers', 'canEdit'], ['customers', 'canDeactivate']];
const ENQUIRY_WRITE: Ref[] = [['enquiries', 'canCreate'], ['enquiries', 'canEdit']];
const SUPPLIER_WRITE: Ref[] = [['suppliers', 'canCreate'], ['suppliers', 'canEdit'], ['suppliers', 'canDeactivate']];

/** Tables a role may change, by the permissions that unlock them. Tables not listed here are Admin-only. */
export const TABLE_WRITE_FLAGS: Record<string, Ref[]> = {
  raw_materials: RM_WRITE,
  stock_ledger: STOCK_MOVE,
  raw_material_receipts: RECEIPT_WRITE,
  raw_material_receipt_items: RECEIPT_WRITE,

  grades: GRADE_WRITE,
  grade_recipes: RECIPE_WRITE,
  grade_recipe_items: RECIPE_WRITE,

  suppliers: SUPPLIER_WRITE,

  customers: CUSTOMER_WRITE,
  enquiries: ENQUIRY_WRITE,
  enquiry_grade_items: ENQUIRY_WRITE,
  enquiry_stage_history: ENQUIRY_WRITE,

  sales_orders: SALES_ORDER_WRITE,
  sales_order_grade_items: SALES_ORDER_WRITE,
  sales_order_history: SALES_ORDER_WRITE,

  batches: BATCH_WRITE,
  batch_raw_materials: BATCH_WRITE,
  batch_production_entries: BATCH_WRITE,
  batch_history: [...BATCH_WRITE, ['batches', 'canIssueMaterial']],
  batch_material_issues: [...BATCH_WRITE, ['batches', 'canIssueMaterial']],

  dispatches: DISPATCH_WRITE,
  dispatch_grade_items: DISPATCH_WRITE
};

/** Every signed-in role with a matrix may add audit entries (same as the built-in roles). */
export const ANY_ROLE_TABLES = new Set(['audit_logs']);

/** Database functions a role may call, by the permissions that unlock them. Functions not listed are Admin-only. */
export const RPC_FLAGS: Record<string, Ref[]> = {
  record_stock_movement: STOCK_MOVE,
  set_opening_stock: RM_WRITE,
  record_stock_adjustment: [['raw-materials', 'canAdjustStock']],
  adjust_reserved_qty: [['batches', 'canCreate'], ['batches', 'canEdit'], ['batches', 'canCancel'], ['sales-orders', 'canCreateBatch']],
  issue_material_to_batch: [['batches', 'canIssueMaterial']],
  // same permissions that unlock writing the batches table
  create_batch_with_details: BATCH_WRITE,
  record_production_for_batch: [['batches', 'canRecordProduction']],
  record_grade_waste: [['grade-stock', 'canRecordWaste']],
  cancel_grade_waste: [['grade-stock', 'canCancelWaste']],
  record_grade_stock_adjustment: [['grade-stock', 'canAdjustStock']],
  execute_dispatch: [['dispatches', 'canDispatch']],
  cancel_dispatch: [['dispatches', 'canCancel']],
  cascade_customer_rename: [['customers', 'canEdit']]
};

export const canWriteTableWithMatrix = (matrix: PermissionMatrix, table: string): boolean => {
  if (ANY_ROLE_TABLES.has(table)) return true;
  const refs = TABLE_WRITE_FLAGS[table];
  return refs ? any(matrix, refs) : false;
};

export const canCallRpcWithMatrix = (matrix: PermissionMatrix, fn: string): boolean => {
  const refs = RPC_FLAGS[fn];
  return refs ? any(matrix, refs) : false;
};
