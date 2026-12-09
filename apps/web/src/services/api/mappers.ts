import {
  RawMaterial,
  StockLedgerEntry,
  Grade,
  GradeRecipe,
  GradeRecipeItem,
  UnitOfMeasurement,
  RawMaterialCategory,
  GradeCategory,
  Supplier,
  Customer,
  Enquiry,
  EnquiryGradeItem,
  EnquiryStageHistoryItem,
  SalesOrder,
  SalesOrderGradeItem,
  SalesOrderHistoryItem,
  BatchWorkOrder,
  BatchRawMaterialItem,
  BatchMaterialIssueEntry,
  BatchProductionEntry,
  BatchHistoryEntry,
  GradeStockLedgerEntry,
  WasteRecord,
  WasteReasonMasterItem,
  DispatchRecord,
  DispatchGradeItem,
  AuditLog,
  User,
  RoleRecord,
  PermissionMatrix
} from '../../types';

// ==========================================
// UNITS OF MEASUREMENT
// ==========================================
export const mapUnitFromDb = (row: any): UnitOfMeasurement => ({
  id: row.id,
  name: row.name,
  shortCode: row.short_code,
  family: row.family,
  factorToBase: Number(row.factor_to_base || 1),
  status: row.status
});

export const mapUnitToDb = (u: Partial<UnitOfMeasurement>) => ({
  id: u.id,
  name: u.name,
  short_code: u.shortCode,
  family: u.family,
  factor_to_base: u.factorToBase,
  status: u.status
});

// ==========================================
// CATEGORIES
// ==========================================
export const mapRmCategoryFromDb = (row: any): RawMaterialCategory => ({
  id: row.id,
  name: row.name,
  description: row.description || undefined,
  status: row.status
});

export const mapRmCategoryToDb = (c: Partial<RawMaterialCategory>) => ({
  id: c.id,
  name: c.name,
  description: c.description,
  status: c.status
});

export const mapGradeCategoryFromDb = (row: any): GradeCategory => ({
  id: row.id,
  name: row.name,
  status: row.status
});

export const mapGradeCategoryToDb = (c: Partial<GradeCategory>) => ({
  id: c.id,
  name: c.name,
  status: c.status
});

// ==========================================
// RAW MATERIALS
// ==========================================
export const mapRawMaterialFromDb = (row: any): RawMaterial => ({
  id: row.id,
  code: row.code,
  name: row.name,
  categoryId: row.category_id,
  unitId: row.unit_id,
  reorderLevel: Number(row.reorder_level || 0),
  availableStock: Number(row.available_stock || 0),
  reservedQty: Number(row.reserved_qty || 0),
  description: row.description || undefined,
  defaultSupplier: row.default_supplier || undefined,
  storageLocation: row.storage_location || undefined,
  remarks: row.remarks || undefined,
  itemType: row.item_type || undefined,
  status: row.status,
  lastUpdated: row.last_updated,
  createdAt: row.created_at
});

export const mapRawMaterialToDb = (rm: Partial<RawMaterial>) => ({
  id: rm.id,
  code: rm.code,
  name: rm.name,
  category_id: rm.categoryId,
  unit_id: rm.unitId,
  reorder_level: rm.reorderLevel,
  available_stock: rm.availableStock,
  reserved_qty: rm.reservedQty,
  description: rm.description,
  default_supplier: rm.defaultSupplier,
  storage_location: rm.storageLocation,
  remarks: rm.remarks,
  // Change Request Nov 2026: only sent when set, so saves are unchanged for rows that never use them
  ...(rm.itemType !== undefined ? { item_type: rm.itemType } : {}),
  status: rm.status,
  last_updated: rm.lastUpdated || new Date().toISOString(),
  created_at: rm.createdAt
});

// ==========================================
// STOCK LEDGER
// ==========================================
export const mapStockLedgerFromDb = (row: any): StockLedgerEntry => ({
  id: row.id,
  rawMaterialId: row.raw_material_id,
  movementType: row.movement_type,
  quantityDelta: Number(row.quantity_delta || 0),
  balanceAfter: Number(row.balance_after || 0),
  unitId: row.unit_id,
  referenceType: row.reference_type || undefined,
  referenceId: row.reference_id || undefined,
  reason: row.reason || undefined,
  createdBy: row.created_by,
  createdAt: row.created_at
});

// ==========================================
// GRADES
// ==========================================
export const mapGradeFromDb = (row: any): Grade => ({
  id: row.id,
  code: row.code,
  name: row.name,
  categoryId: row.category_id,
  unitId: row.unit_id,
  specifications: row.specifications || undefined,
  description: row.description || undefined,
  imageUrl: row.image_url || undefined,
  reorderLevel: row.reorder_level !== null ? Number(row.reorder_level) : undefined,
  fillerPercent: row.filler_percent !== null && row.filler_percent !== undefined ? Number(row.filler_percent) : undefined,
  status: row.status,
  activeRecipeVersion: row.active_recipe_version || undefined,
  lastUpdated: row.last_updated,
  createdAt: row.created_at
});

export const mapGradeToDb = (g: Partial<Grade>) => ({
  id: g.id,
  code: g.code,
  name: g.name,
  category_id: g.categoryId,
  unit_id: g.unitId,
  specifications: g.specifications,
  description: g.description,
  image_url: g.imageUrl,
  reorder_level: g.reorderLevel,
  // Change Request Nov 2026: only sent when set (null clears it), so other grade saves are unchanged
  ...(g.fillerPercent !== undefined ? { filler_percent: g.fillerPercent } : {}),
  status: g.status,
  active_recipe_version: g.activeRecipeVersion,
  last_updated: g.lastUpdated || new Date().toISOString(),
  created_at: g.createdAt
});

// ==========================================
// RECIPES & ITEMS
// ==========================================
export const mapRecipeFromDb = (row: any, items: GradeRecipeItem[] = []): GradeRecipe => ({
  id: row.id,
  gradeId: row.grade_id,
  version: row.version,
  baseBatchQuantity: Number(row.base_batch_quantity || 100),
  baseBatchUnitId: row.base_batch_unit_id,
  wastagePercent: Number(row.wastage_percent || 0),
  status: row.status,
  remarks: row.remarks || undefined,
  varianceReason: row.variance_reason || undefined,
  // Formulation (BOM) F1/F2 fields; a classic quantity recipe has formula_type 'QUANTITY' and none of the rest
  formulaType: row.formula_type === 'F1F2' ? 'F1F2' : 'QUANTITY',
  formulaNo: row.formula_no || undefined,
  formulaStatus: row.formula_status || undefined,
  f1Pct: row.f1_pct !== null && row.f1_pct !== undefined ? Number(row.f1_pct) : undefined,
  f2Pct: row.f2_pct !== null && row.f2_pct !== undefined ? Number(row.f2_pct) : undefined,
  glassItemId: row.glass_item_id || undefined,
  stdBatchKg: row.std_batch_kg !== null && row.std_batch_kg !== undefined ? Number(row.std_batch_kg) : undefined,
  stdOutputKgHr: row.std_output_kg_hr !== null && row.std_output_kg_hr !== undefined ? Number(row.std_output_kg_hr) : undefined,
  expectedYieldPct: row.expected_yield_pct !== null && row.expected_yield_pct !== undefined ? Number(row.expected_yield_pct) : undefined,
  reasonForChange: row.reason_for_change || undefined,
  preparedBy: row.prepared_by || undefined,
  approvedBy: row.approved_by || undefined,
  approvedAt: row.approved_at || undefined,
  items,
  createdBy: row.created_by,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

export const mapRecipeItemFromDb = (row: any): GradeRecipeItem => ({
  id: row.id,
  recipeId: row.recipe_id,
  rawMaterialId: row.raw_material_id,
  quantity: Number(row.quantity || 0),
  unitId: row.unit_id,
  percentageOfBatch: Number(row.percentage_of_batch || 0),
  remarks: row.remarks || undefined,
  feeder: row.feeder || undefined,
  pctOfF1: row.pct_of_f1 !== null && row.pct_of_f1 !== undefined ? Number(row.pct_of_f1) : undefined,
  pctOfTotal: row.pct_of_total !== null && row.pct_of_total !== undefined ? Number(row.pct_of_total) : undefined,
  qtyPerKg: row.qty_per_kg !== null && row.qty_per_kg !== undefined ? Number(row.qty_per_kg) : undefined,
  isSystemLine: row.is_system_line ? true : undefined,
  seq: row.seq !== null && row.seq !== undefined ? Number(row.seq) : undefined
});

// Extra columns written only for a Formulation (BOM) F1/F2 recipe, so every classic recipe save stays byte-identical.
export const recipeBomFieldsToDb = (r: Partial<GradeRecipe>): Record<string, unknown> =>
  r.formulaType === 'F1F2'
    ? {
        formula_type: 'F1F2',
        formula_no: r.formulaNo,
        formula_status: r.formulaStatus,
        f1_pct: r.f1Pct,
        f2_pct: r.f2Pct,
        glass_item_id: r.glassItemId || null,
        std_batch_kg: r.stdBatchKg,
        std_output_kg_hr: r.stdOutputKgHr,
        expected_yield_pct: r.expectedYieldPct,
        reason_for_change: r.reasonForChange,
        prepared_by: r.preparedBy,
        approved_by: r.approvedBy,
        approved_at: r.approvedAt
      }
    : {};

export const recipeItemBomFieldsToDb = (
  item: Partial<GradeRecipeItem>,
  formulaType?: 'QUANTITY' | 'F1F2'
): Record<string, unknown> =>
  formulaType === 'F1F2'
    ? {
        feeder: item.feeder,
        pct_of_f1: item.pctOfF1 ?? null,
        pct_of_total: item.pctOfTotal,
        qty_per_kg: item.qtyPerKg,
        is_system_line: !!item.isSystemLine,
        seq: item.seq
      }
    : {};

// ==========================================
// SUPPLIERS (VM-036 Doc 2, Section 2)
// ==========================================
export const mapSupplierFromDb = (row: any): Supplier => ({
  id: row.id,
  code: row.code,
  name: row.name,
  contactPerson: row.contact_person,
  mobile: row.mobile,
  email: row.email || undefined,
  address: row.address || undefined,
  city: row.city || undefined,
  state: row.state || undefined,
  pincode: row.pincode || undefined,
  gstNumber: row.gst_number || undefined,
  paymentTerms: row.payment_terms || undefined,
  remarks: row.remarks || undefined,
  // undefined (not []) while the column does not exist yet, so nothing new is ever written before migration 13 runs
  materialCategoryIds: Array.isArray(row.material_category_ids) ? row.material_category_ids : undefined,
  // undefined while the column does not exist yet (before migration 19)
  materialIds: Array.isArray(row.material_ids) ? row.material_ids : undefined,
  // left out when empty (and before migration 25), so a supplier without extras is saved as before
  ...(Array.isArray(row.additional_contacts) && row.additional_contacts.length ? { additionalContacts: row.additional_contacts } : {}),
  ...(Array.isArray(row.additional_locations) && row.additional_locations.length ? { additionalLocations: row.additional_locations } : {}),
  status: row.status,
  createdAt: row.created_at,
  lastUpdated: row.last_updated
});

export const mapSupplierToDb = (s: Partial<Supplier>) => ({
  id: s.id,
  code: s.code,
  name: s.name,
  contact_person: s.contactPerson,
  mobile: s.mobile,
  email: s.email,
  address: s.address,
  city: s.city,
  state: s.state,
  pincode: s.pincode,
  gst_number: s.gstNumber,
  payment_terms: s.paymentTerms,
  remarks: s.remarks,
  ...(s.materialCategoryIds !== undefined ? { material_category_ids: s.materialCategoryIds } : {}),
  ...(s.materialIds !== undefined ? { material_ids: s.materialIds } : {}),
  ...(s.additionalContacts !== undefined ? { additional_contacts: s.additionalContacts } : {}),
  ...(s.additionalLocations !== undefined ? { additional_locations: s.additionalLocations } : {}),
  status: s.status,
  created_at: s.createdAt,
  last_updated: s.lastUpdated
});

// ==========================================
// CUSTOMERS
// ==========================================
export const mapCustomerFromDb = (row: any): Customer => ({
  id: row.id,
  code: row.code,
  name: row.name,
  contactPerson: row.contact_person,
  mobile: row.mobile,
  email: row.email || undefined,
  billingAddress: row.billing_address,
  deliveryAddress: row.delivery_address || undefined,
  city: row.city || undefined,
  state: row.state || undefined,
  pincode: row.pincode || undefined,
  gstNumber: row.gst_number || undefined,
  remarks: row.remarks || undefined,
  additionalContacts: Array.isArray(row.additional_contacts) ? row.additional_contacts : undefined,
  additionalLocations: Array.isArray(row.additional_locations) ? row.additional_locations : undefined,
  status: row.status,
  createdAt: row.created_at,
  lastUpdated: row.last_updated
});

export const mapCustomerToDb = (c: Partial<Customer>) => ({
  id: c.id,
  code: c.code,
  name: c.name,
  contact_person: c.contactPerson,
  mobile: c.mobile,
  email: c.email,
  billing_address: c.billingAddress,
  delivery_address: c.deliveryAddress,
  city: c.city,
  state: c.state,
  pincode: c.pincode,
  gst_number: c.gstNumber,
  remarks: c.remarks,
  ...(c.additionalContacts !== undefined ? { additional_contacts: c.additionalContacts } : {}),
  ...(c.additionalLocations !== undefined ? { additional_locations: c.additionalLocations } : {}),
  status: c.status,
  created_at: c.createdAt,
  last_updated: c.lastUpdated || new Date().toISOString()
});

// ==========================================
// ENQUIRIES
// ==========================================
export const mapEnquiryFromDb = (
  row: any,
  items: EnquiryGradeItem[] = [],
  stageHistory: EnquiryStageHistoryItem[] = []
): Enquiry => ({
  id: row.id,
  enquiryNo: row.enquiry_no,
  enquiryDate: row.enquiry_date,
  customerId: row.customer_id,
  customerName: row.customer_name,
  contactPerson: row.contact_person || undefined,
  enquirySource: row.enquiry_source || undefined,
  expectedDeliveryDate: row.expected_delivery_date || undefined,
  stage: row.stage,
  followUpDate: row.follow_up_date || undefined,
  lostReason: row.lost_reason || undefined,
  remarks: row.remarks || undefined,
  items,
  stageHistory,
  linkedSalesOrderNo: row.linked_sales_order_no || undefined,
  createdBy: row.created_by,
  createdAt: row.created_at,
  lastUpdated: row.last_updated
});

export const mapEnquiryItemFromDb = (row: any): EnquiryGradeItem => ({
  id: row.id,
  gradeId: row.grade_id,
  gradeCode: row.grade_code,
  gradeName: row.grade_name,
  requiredQuantity: Number(row.required_quantity || 0),
  unit: row.unit,
  activeRecipeVersion: row.active_recipe_version || 'Not Available',
  specialRequirement: row.special_requirement || undefined
});

export const mapEnquiryStageHistoryFromDb = (row: any): EnquiryStageHistoryItem => ({
  id: row.id,
  stage: row.stage,
  changedBy: row.changed_by,
  changedByRole: row.changed_by_role,
  timestamp: row.timestamp,
  remark: row.remark || undefined,
  lostReason: row.lost_reason || undefined
});

// ==========================================
// SALES ORDERS
// ==========================================
export const mapSalesOrderFromDb = (
  row: any,
  items: SalesOrderGradeItem[] = [],
  history: SalesOrderHistoryItem[] = [],
  linkedBatches: any[] = [],
  linkedDispatches: any[] = []
): SalesOrder => ({
  id: row.id,
  salesOrderNo: row.sales_order_no,
  salesOrderDate: row.sales_order_date,
  customerId: row.customer_id,
  customerName: row.customer_name,
  enquiryId: row.enquiry_id || undefined,
  enquiryNo: row.enquiry_no || undefined,
  customerPoNo: row.customer_po_no || undefined,
  customerPoDate: row.customer_po_date || undefined,
  customerPoCopy: row.customer_po_copy || undefined,
  deliveryDate: row.delivery_date,
  deliveryAddress: row.delivery_address || undefined,
  remarks: row.remarks || undefined,
  status: row.status,
  cancellationReason: row.cancellation_reason || undefined,
  closeRemark: row.close_remark || undefined,
  items,
  linkedBatches,
  linkedDispatches,
  history,
  createdBy: row.created_by,
  createdAt: row.created_at,
  lastUpdated: row.last_updated
});

export const mapSalesOrderItemFromDb = (row: any): SalesOrderGradeItem => ({
  id: row.id,
  gradeId: row.grade_id,
  gradeCode: row.grade_code,
  gradeName: row.grade_name,
  unit: row.unit,
  activeRecipeVersion: row.active_recipe_version || 'Not Available',
  orderedQty: Number(row.ordered_qty || 0),
  batchQty: Number(row.batch_qty || 0),
  dispatchedQty: Number(row.dispatched_qty || 0),
  pendingQty: Number(row.pending_qty || 0),
  lineDeliveryDate: row.line_delivery_date || undefined,
  remarks: row.remarks || undefined
});

export const mapSalesOrderHistoryFromDb = (row: any): SalesOrderHistoryItem => ({
  id: row.id,
  action: row.action,
  changedBy: row.changed_by,
  changedByRole: row.changed_by_role,
  timestamp: row.timestamp,
  details: row.details
});

// ==========================================
// BATCHES
// ==========================================
export const mapBatchFromDb = (
  row: any,
  rawMaterials: BatchRawMaterialItem[] = [],
  materialIssues: BatchMaterialIssueEntry[] = [],
  productionEntries: BatchProductionEntry[] = [],
  history: BatchHistoryEntry[] = []
): BatchWorkOrder => ({
  id: row.id,
  batchNo: row.batch_no,
  batchDate: row.batch_date,
  batchType: row.batch_type,
  trialVersion: row.trial_version || undefined,
  gradeId: row.grade_id,
  gradeCode: row.grade_code,
  gradeName: row.grade_name,
  customerId: row.customer_id || undefined,
  customerName: row.customer_name || 'General Stock',
  salesOrderId: row.sales_order_id || undefined,
  salesOrderNo: row.sales_order_no || undefined,
  requiredQuantity: Number(row.required_quantity || 0),
  unit: row.unit,
  recipeId: row.recipe_id || undefined,
  recipeVersion: row.recipe_version || undefined,
  ...(row.f1_pct != null ? { f1Pct: Number(row.f1_pct) } : {}),
  ...(row.std_output_kg_hr != null ? { stdOutputKgHr: Number(row.std_output_kg_hr) } : {}),
  ...(row.batch_size != null ? { batchSize: Number(row.batch_size) } : {}),
  ...(row.expected_yield_pct != null ? { expectedYieldPct: Number(row.expected_yield_pct) } : {}),
  plannedStartDate: row.planned_start_date || undefined,
  expectedCompletionDate: row.expected_completion_date || undefined,
  remarks: row.remarks || undefined,
  status: row.status,
  producedQty: Number(row.produced_qty || 0),
  totalWasteQty: Number(row.total_waste_qty || 0),
  actualWastePercent: row.actual_waste_percent !== null ? Number(row.actual_waste_percent) : undefined,
  trialResult: row.trial_result || undefined,
  testRemarks: row.test_remarks || undefined,
  testedBy: row.tested_by || undefined,
  resultDate: row.result_date || undefined,
  createdRecipeId: row.created_recipe_id || undefined,
  rawMaterials,
  materialIssues,
  productionEntries,
  history,
  createdBy: row.created_by,
  createdAt: row.created_at,
  lastUpdated: row.last_updated
});

export const mapBatchRawMaterialFromDb = (row: any): BatchRawMaterialItem => ({
  id: row.id,
  rawMaterialId: row.raw_material_id,
  rawMaterialCode: row.raw_material_code,
  rawMaterialName: row.raw_material_name,
  recipeQty: Number(row.recipe_qty || 0),
  requiredQty: Number(row.required_qty || 0),
  finalRequiredQty: Number(row.final_required_qty || 0),
  percentageOfBatch: Number(row.percentage_of_batch || 0),
  availableStock: Number(row.available_stock || 0),
  result: row.result || 'Sufficient',
  issuedQty: Number(row.issued_qty || 0),
  balanceToIssue: Number(row.balance_to_issue || 0),
  unit: row.unit,
  changeRemark: row.change_remark || undefined
});

export const mapBatchMaterialIssueFromDb = (row: any): BatchMaterialIssueEntry => ({
  id: row.id,
  issueDate: row.issue_date,
  rawMaterialId: row.raw_material_id,
  rawMaterialName: row.raw_material_name,
  rawMaterialCode: row.raw_material_code,
  issueQty: Number(row.issue_qty || 0),
  ...(row.lot_no ? { lotNo: row.lot_no } : {}),
  ...(row.batch_run_no != null ? { batchRunNo: Number(row.batch_run_no) } : {}),
  unit: row.unit,
  remarks: row.remarks || undefined,
  issuedBy: row.issued_by,
  issuedAt: row.issued_at
});

export const mapBatchProductionEntryFromDb = (row: any): BatchProductionEntry => ({
  id: row.id,
  productionDate: row.production_date,
  producedQty: Number(row.produced_qty || 0),
  wasteQty: Number(row.waste_qty || 0),
  wasteReason: row.waste_reason || undefined,
  remarks: row.remarks || undefined,
  recordedBy: row.recorded_by,
  recordedAt: row.recorded_at
});

export const mapBatchHistoryFromDb = (row: any): BatchHistoryEntry => ({
  id: row.id,
  timestamp: row.timestamp,
  action: row.action,
  user: row.user_name,
  details: row.details,
  formulaSnapshot: row.formula_snapshot || undefined
});

// ==========================================
// GRADE STOCK & WASTE
// ==========================================
export const mapGradeStockLedgerFromDb = (row: any): GradeStockLedgerEntry => ({
  id: row.id,
  date: row.date,
  gradeId: row.grade_id,
  gradeCode: row.grade_code,
  gradeName: row.grade_name,
  customerName: row.customer_name || 'General Stock',
  type: row.type,
  referenceNo: row.reference_no,
  qtyIn: Number(row.qty_in || 0),
  qtyOut: Number(row.qty_out || 0),
  balanceAfter: Number(row.balance_after || 0),
  unit: row.unit,
  user: row.user_name,
  timestamp: row.timestamp
});

export const mapWasteReasonFromDb = (row: any): WasteReasonMasterItem => ({
  id: row.id,
  reasonName: row.reason_name,
  description: row.description || undefined,
  status: row.status
});

export const mapWasteRecordFromDb = (row: any): WasteRecord => ({
  id: row.id,
  wasteNo: row.waste_no,
  wasteDate: row.waste_date,
  wasteType: row.waste_type,
  gradeId: row.grade_id,
  gradeCode: row.grade_code,
  gradeName: row.grade_name,
  customerName: row.customer_name || 'General Stock',
  batchNo: row.batch_no || undefined,
  wasteQuantity: Number(row.waste_quantity || 0),
  unit: row.unit,
  wasteReason: row.waste_reason,
  ...(Array.isArray(row.lot_details) && row.lot_details.length ? { lotDetails: row.lot_details } : {}),
  remarks: row.remarks || undefined,
  createdBy: row.created_by,
  createdAt: row.created_at,
  isCancelled: Boolean(row.is_cancelled),
  cancelledBy: row.cancelled_by || undefined,
  cancelledReason: row.cancelled_reason || undefined,
  cancelledAt: row.cancelled_at || undefined
});

// ==========================================
// DISPATCHES
// ==========================================
export const mapDispatchFromDb = (row: any, items: DispatchGradeItem[] = []): DispatchRecord => ({
  id: row.id,
  dispatchNo: row.dispatch_no,
  dispatchDate: row.dispatch_date,
  customerId: row.customer_id,
  customerName: row.customer_name,
  salesOrderId: row.sales_order_id,
  salesOrderNo: row.sales_order_no,
  dispatchType: row.dispatch_type,
  deliveryAddress: row.delivery_address || undefined,
  vehicleNo: row.vehicle_no || undefined,
  driverName: row.driver_name || undefined,
  driverMobile: row.driver_mobile || undefined,
  lrChallanNo: row.lr_challan_no || undefined,
  remarks: row.remarks || undefined,
  status: row.status,
  items,
  cancelledReason: row.cancelled_reason || undefined,
  cancelledBy: row.cancelled_by || undefined,
  cancelledAt: row.cancelled_at || undefined,
  createdBy: row.created_by,
  createdAt: row.created_at,
  lastUpdated: row.last_updated
});

export const mapDispatchItemFromDb = (row: any): DispatchGradeItem => ({
  id: row.id,
  gradeId: row.grade_id,
  gradeCode: row.grade_code,
  gradeName: row.grade_name,
  unit: row.unit,
  orderedQty: Number(row.ordered_qty || 0),
  alreadyDispatchedQty: Number(row.already_dispatched_qty || 0),
  pendingQty: Number(row.pending_qty || 0),
  customerStockAvailable: Number(row.customer_stock_available || 0),
  generalStockAvailable: Number(row.general_stock_available || 0),
  dispatchQty: Number(row.dispatch_qty || 0),
  takenFromCustomerStock: Number(row.taken_from_customer_stock || 0),
  takenFromGeneralStock: Number(row.taken_from_general_stock || 0)
});

// ==========================================
// AUDIT LOGS
// ==========================================
export const mapAuditLogFromDb = (row: any): AuditLog => ({
  id: row.id,
  entityType: row.entity_type,
  entityId: row.entity_id,
  entityName: row.entity_name,
  action: row.action,
  details: row.details,
  actor: row.actor,
  actorRole: row.actor_role,
  createdAt: row.created_at
});

// ==========================================
// USERS & AUTH
// ==========================================
export const mapUserFromDb = (row: any): User => ({
  id: row.id,
  name: row.name,
  email: row.email,
  role: row.role,
  avatar: row.avatar || undefined,
  password: row.password_hash || row.password || undefined,
  status: row.status || 'Active'
});

export const mapUserToDb = (u: Partial<User>) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  password_hash: u.password,
  role: u.role,
  avatar: u.avatar,
  status: u.status || 'Active'
});

// ---------------------------------------------------------------------------
// Role Master
// ---------------------------------------------------------------------------
export const mapRoleFromDb = (row: any): RoleRecord => ({
  id: row.id,
  name: row.name,
  description: row.description || undefined,
  isSystem: Boolean(row.is_system ?? row.isSystem),
  status: row.status || 'Active',
  permissions: row.permissions && typeof row.permissions === 'object' ? (row.permissions as PermissionMatrix) : null
});

export const mapRoleToDb = (r: Partial<RoleRecord>) => ({
  id: r.id,
  name: r.name,
  description: r.description ?? null,
  is_system: r.isSystem,
  status: r.status || 'Active',
  permissions: r.permissions ?? null
});
