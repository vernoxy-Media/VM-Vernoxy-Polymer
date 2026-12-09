// Role rules enforced on the server (mirrors the BRD role tables in VM-036 Doc 1 §1.4 and Doc 2 §1.5).

export type BuiltInRole =
  | 'Admin'
  | 'Purchase / Store User'
  | 'Production Manager'
  | 'Sales User'
  | 'Dispatch Team';

/** A built-in role, or the name of a custom role created in Role Master. */
export type UserRole = BuiltInRole | (string & {});

const ADMIN: UserRole = 'Admin';
const STORE: UserRole = 'Purchase / Store User';
const PROD: UserRole = 'Production Manager';
const SALES: UserRole = 'Sales User';
const DISPATCH: UserRole = 'Dispatch Team';

// Tables the gateway may touch. app_users is intentionally NOT here: users only go through /auth and /users.
// Reads: any signed-in user (the screens are hidden per role in the UI; data is still never public).
// Writes: only the roles listed.
export const TABLE_WRITE_ROLES: Record<string, UserRole[]> = {
  raw_materials: [ADMIN, STORE],
  stock_ledger: [ADMIN, STORE],
  raw_material_receipts: [ADMIN, STORE],
  raw_material_receipt_items: [ADMIN, STORE],

  raw_material_categories: [ADMIN],
  grade_categories: [ADMIN],
  units_of_measurement: [ADMIN],
  storage_locations: [ADMIN],
  waste_reasons: [ADMIN],

  grades: [ADMIN, PROD],
  grade_recipes: [ADMIN, PROD],
  grade_recipe_items: [ADMIN, PROD],

  suppliers: [ADMIN, STORE],

  customers: [ADMIN, SALES],
  enquiries: [ADMIN, SALES],
  enquiry_grade_items: [ADMIN, SALES],
  enquiry_stage_history: [ADMIN, SALES],

  sales_orders: [ADMIN, SALES, PROD, DISPATCH],
  sales_order_grade_items: [ADMIN, SALES, PROD, DISPATCH],
  sales_order_history: [ADMIN, SALES, PROD, DISPATCH],

  batches: [ADMIN, PROD],
  batch_raw_materials: [ADMIN, PROD],
  batch_history: [ADMIN, PROD, STORE],
  batch_material_issues: [ADMIN, PROD, STORE],
  batch_production_entries: [ADMIN, PROD],

  dispatches: [ADMIN, DISPATCH],
  dispatch_grade_items: [ADMIN, DISPATCH],

  // Grade stock and waste change through database functions only (atomic, validated)
  grade_stock_ledger: [ADMIN],
  waste_records: [ADMIN],

  audit_logs: [ADMIN, STORE, PROD, SALES, DISPATCH]
};

export const READABLE_TABLES = new Set(Object.keys(TABLE_WRITE_ROLES));

// Child / history tables whose rows are replaced on edit. Only these (and Admin) may delete rows.
export const NON_ADMIN_DELETABLE = new Set([
  'batch_raw_materials',
  'enquiry_grade_items',
  'sales_order_grade_items',
  'grade_recipe_items',
  'raw_material_receipt_items'
]);

// Database functions the gateway may call, and who may call them.
export const RPC_ROLES: Record<string, UserRole[]> = {
  record_stock_movement: [ADMIN, STORE],
  set_opening_stock: [ADMIN, STORE],
  record_stock_adjustment: [ADMIN, STORE],
  adjust_reserved_qty: [ADMIN, PROD],
  issue_material_to_batch: [ADMIN, STORE, PROD],
  // same roles that may write the batches table (it saves a new batch in one transaction)
  create_batch_with_details: [ADMIN, PROD],
  record_production_for_batch: [ADMIN, PROD],
  record_grade_waste: [ADMIN, PROD],
  cancel_grade_waste: [ADMIN],
  record_grade_stock_adjustment: [ADMIN],
  execute_dispatch: [ADMIN, DISPATCH],
  cancel_dispatch: [ADMIN, DISPATCH],
  cascade_customer_rename: [ADMIN, SALES],
  flush_all_database_data: [ADMIN]
};
