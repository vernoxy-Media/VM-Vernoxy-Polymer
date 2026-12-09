// ==========================================
// JAY POLYMERS ERP - CORE DOMAIN TYPES (VM-036 & VM-036-TECH)
// ==========================================

/** The five roles that ship with the system (their rules are built in; Admin is always full access). */
export type BuiltInRole =
  | 'Admin'
  | 'Purchase / Store User'
  | 'Production Manager'
  | 'Sales User'
  | 'Dispatch Team';

/** A role name. Built-in roles plus any custom role created in Role Master. */
export type UserRole = BuiltInRole | (string & {});

/** Permission matrix: module key -> list of granted permission flags (e.g. 'canView'). */
export type PermissionMatrix = Record<string, string[]>;

export interface RoleRecord {
  id: string;
  name: string;
  description?: string;
  /** Built-in roles cannot be deleted or renamed. */
  isSystem: boolean;
  status: 'Active' | 'Inactive';
  /** null = use the built-in rules (only built-in roles can be null). */
  permissions: PermissionMatrix | null;
  userCount?: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  password?: string;
  status?: 'Active' | 'Inactive';
}

// Unit of Measurement
export type UnitFamily = 'Weight' | 'Volume' | 'Count';

export interface UnitOfMeasurement {
  id: string;
  name: string;        // e.g. "Kilogram", "Metric Tonne", "Gram"
  shortCode: string;   // e.g. "KG", "MT", "g"
  family: UnitFamily;
  factorToBase: number;// e.g. base = KG (factor: 1), MT = 1000, g = 0.001
  status: 'Active' | 'Inactive';
}

// Master Categories
export interface RawMaterialCategory {
  id: string;
  name: string;        // "Polymer", "Additive", "Filler", etc.
  description?: string;
  status: 'Active' | 'Inactive';
}

export interface GradeCategory {
  id: string;
  name: string;        // "Polymer", "Additive", "Filler", etc.
  status: 'Active' | 'Inactive';
}

export interface StorageLocation {
  id: string;
  name: string;
  description?: string;
  status: 'Active' | 'Inactive';
}

// Stock Status
export type StockStatus = 'In Stock' | 'Low Stock' | 'Out of Stock';

// ==========================================
// SUPPLIER MANAGEMENT (VM-036 Doc 2, Section 2)
// ==========================================
export interface Supplier {
  id: string;
  code: string;               // e.g. "SUP-001" (mandatory, unique, immutable after saving)
  name: string;               // e.g. "Reliance Industries Ltd" (mandatory, unique)
  contactPerson: string;      // mandatory
  mobile: string;             // mandatory, 10 digits
  email?: string;             // optional, valid email
  address?: string;           // optional, full address
  city?: string;              // optional
  state?: string;             // optional
  pincode?: string;           // optional, 6 digits
  gstNumber?: string;         // optional, 15 characters
  paymentTerms?: string;      // optional, e.g. "30 days"
  remarks?: string;           // optional
  materialCategoryIds?: string[]; // raw material categories this supplier supplies (empty = not restricted)
  materialIds?: string[];         // raw materials this supplier supplies, within those categories
  additionalContacts?: CustomerContact[];   // optional extra contacts (same shape as a customer's)
  additionalLocations?: CustomerLocation[]; // optional extra locations
  status: 'Active' | 'Inactive'; // Active by default
  createdAt: string;
  lastUpdated: string;
}

export interface SupplierMaterialSupplied {
  id: string;
  code: string;
  name: string;
  availableStock: number;
  unit: string;
  stockStatus: StockStatus;
}

export interface SupplierReceiptHistoryItem {
  id: string;
  receiptNo: string;
  receiptDate: string;
  rawMaterialName: string;
  approvedQty: number;
  unit: string;
  status: ReceiptStatus;
}

// Raw Material Entity
export interface RawMaterial {
  id: string;
  code: string;               // e.g. "RM-001" (unique, immutable)
  name: string;               // e.g. "LLDPE Granules" (unique)
  categoryId: string;         // FK -> RawMaterialCategory
  unitId: string;             // FK -> UnitOfMeasurement (immutable once stock/recipe exists)
  reorderLevel: number;       // >= 0
  availableStock: number;     // calculated from ledger, cannot be < 0
  reservedQty: number;        // reserved for upcoming batches
  description?: string;       // optional short description or technical note
  defaultSupplier?: string;   // optional supplier name/id
  storageLocation?: string;   // optional storage bay/location
  remarks?: string;           // optional internal remarks
  itemType?: 'GLASS_FIBRE';   // marks the glass fibre item used on feeder F2 of a formulation
  status: 'Active' | 'Inactive';
  lastUpdated: string;        // ISO timestamp
  createdAt: string;
}

// Stock Movement Types
export type StockMovementType = 
  | 'Opening Stock'
  | 'Material Receipt'
  | 'Issue to Batch'
  | 'Stock Adjustment';

export interface StockLedgerEntry {
  id: string;
  rawMaterialId: string;
  movementType: StockMovementType;
  quantityDelta: number;      // positive for incoming, negative for outgoing
  balanceAfter: number;       // resulting available stock
  unitId: string;
  referenceType?: string;     // e.g. "Initial Setup", "PO-104", "BATCH-88", "Physical Count"
  referenceId?: string;
  reason?: string;            // mandatory for adjustments
  createdBy: string;          // user name
  createdAt: string;          // ISO timestamp
}

// ==========================================
// Raw Material Receipt Types
// ==========================================
export type ReceiptStatus = 'Draft' | 'Approved' | 'Cancelled';

export interface RawMaterialReceiptItem {
  id: string;
  rawMaterialId: string;
  rawMaterialCode: string;
  rawMaterialName: string;
  unitId: string;
  unit: string;
  receivedQty: number;        // Numeric > 0
  rejectedQty: number;        // Numeric >= 0, <= receivedQty
  approvedQty: number;        // Auto-calculated read-only = receivedQty - rejectedQty (Formula 7)
  lotNo?: string;             // System generated, unique (older receipts have none)
  supplierLotNo?: string;     // Optional
  remarks?: string;
}

export interface RawMaterialReceipt {
  id: string;
  receiptNo: string;          // Auto-generated unique Example: MR-001
  receiptDate: string;        // Defaults to today YYYY-MM-DD. Future dates not allowed
  supplierName: string;       // Mandatory Active Supplier name
  supplierInvoiceNo: string;  // Mandatory. Number on supplier's invoice or challan
  vehicleNo?: string;         // Optional
  storageLocation?: string;   // Optional
  materialCategoryId?: string; // Optional. Filled from the Supplier Master category
  remarks?: string;           // Optional
  status: ReceiptStatus;      // Draft, Approved, Cancelled
  items: RawMaterialReceiptItem[];
  approvedBy?: string;
  approvedAt?: string;
  cancelledReason?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  createdBy: string;
  createdAt: string;
  lastUpdated: string;
}

// Grade Entity
export interface Grade {
  id: string;
  code: string;               // e.g. "GR-001" (unique, immutable)
  name: string;               // e.g. "Film Grade – White" (unique)
  categoryId: string;         // FK -> GradeCategory
  unitId: string;             // FK -> UnitOfMeasurement (immutable once in recipe/batch)
  specifications?: string;    // e.g. "Melt Index: 2.0, Density: 0.92, Colour: White"
  description?: string;
  imageUrl?: string;
  reorderLevel?: number;      // optional minimum finished stock
  fillerPercent?: number;     // optional glass (filler) %, 0-100. Default formulation F1 % = 100 - fillerPercent
  status: 'Active' | 'Inactive';
  activeRecipeVersion?: string; // e.g. "V1", "V2" or undefined if "Not Available"
  lastUpdated: string;
  createdAt: string;
}

// Grade Recipe Item (Child of Recipe)
export interface GradeRecipeItem {
  id: string;
  recipeId: string;
  rawMaterialId: string;      // FK -> RawMaterial (unique per recipe)
  quantity: number;           // > 0
  unitId: string;             // must match rawMaterial's unit family
  percentageOfBatch: number;  // auto-calculated read-only = (qty / baseBatchQty) * 100
  remarks?: string;
  // ---- Formulation (BOM) F1/F2 fields. Absent on a classic quantity recipe. ----
  feeder?: 'F1' | 'F2';       // F1 = raw material, F2 = glass fibre
  pctOfF1?: number;           // share inside the F1 premix (none on the glass line)
  pctOfTotal?: number;        // calculated and stored
  qtyPerKg?: number;          // calculated and stored (6 decimals)
  isSystemLine?: boolean;     // true for the locked glass fibre line
  seq?: number;
}

// Grade Recipe Status
export type RecipeStatus = 'Draft' | 'Active' | 'Inactive';

// Formulation (BOM) lifecycle, kept in step with RecipeStatus:
// DRAFT / TRIAL -> Draft, APPROVED -> Active, OBSOLETE -> Inactive
export type FormulaStatus = 'DRAFT' | 'TRIAL' | 'APPROVED' | 'OBSOLETE';

// Grade Recipe Entity
export interface GradeRecipe {
  id: string;                 // e.g. "REC-001"
  gradeId: string;            // FK -> Grade
  version: string;            // "V1", "V2", "V3"...
  baseBatchQuantity: number;  // > 0, e.g. 100
  baseBatchUnitId: string;    // FK -> UnitOfMeasurement (e.g. KG)
  wastagePercent: number;     // process loss % (default 0)
  status: RecipeStatus;       // Draft, Active, Inactive
  remarks?: string;
  varianceReason?: string;    // reason if total material qty differs from base batch qty
  // ---- Formulation (BOM) F1/F2 fields. formulaType 'QUANTITY' (or absent) = the classic kg recipe. ----
  formulaType?: 'QUANTITY' | 'F1F2';
  formulaNo?: string;         // e.g. FRM-GR-001-V02
  formulaStatus?: FormulaStatus;
  f1Pct?: number;             // the only recipe input (0-100, 3 decimals)
  f2Pct?: number;             // read-only = 100 - f1Pct
  glassItemId?: string;       // raw material marked as Glass Fibre
  stdBatchKg?: number;
  stdOutputKgHr?: number;
  expectedYieldPct?: number;
  reasonForChange?: string;
  preparedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  items: GradeRecipeItem[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// Recipe Calculation Row Result
export interface RecipeCalculationRow {
  rawMaterialId: string;
  rawMaterialCode: string;
  rawMaterialName: string;
  recipeQty: number;          // quantity per base batch
  recipeUnit: string;         // unit of the recipe row, e.g. KG
  materialUnit: string;       // stock unit of the raw material (required / stock figures use this unit)
  requiredQty: number;        // scaled required quantity, in the material unit
  wastageAdjustedQty: number; // required with wastage applied, in the material unit
  availableStock: number;     // current available stock
  reservedQty: number;        // reserved qty
  usableStock: number;        // available - reserved
  shortage: number;           // max(0, required - usable)
  remainingBalance: number;   // max(0, usable - required)
  isSufficient: boolean;      // true if usableStock >= required
}

// Recipe Calculation Overall Result
export interface RecipeCalculationResult {
  gradeId: string;
  gradeCode: string;
  gradeName: string;
  recipeId: string;
  recipeVersion: string;
  baseBatchQty: number;
  baseBatchUnit: string;
  requiredGradeQty: number;
  requiredGradeUnit: string;
  scalingFactor: number;
  wastagePercent: number;
  considerReservedStock: boolean;
  isOverallSufficient: boolean;
  totalShortageWeight: number;
  rows: RecipeCalculationRow[];
}

// Extra contact of a customer. The Customer's own contactPerson/mobile/email is the Primary Contact.
export interface CustomerContact {
  id: string;
  name: string;
  mobile: string;             // 10 digits
  email?: string;
  designation?: string;
}

// Extra location of a customer. The Customer's own billing/delivery address is the Primary Address & Location.
export interface CustomerLocation {
  id: string;
  name: string;               // e.g. "Surat Factory"
  address: string;
  city?: string;
  state?: string;
  pincode?: string;
  gstNumber?: string;
}

// Customer Entity
export interface Customer {
  id: string;
  code: string;               // e.g. "CUS-001" (mandatory, unique, immutable after saving)
  name: string;               // e.g. "Polypack Industries Ltd." (mandatory, unique)
  contactPerson: string;      // mandatory
  mobile: string;             // mandatory, 10 digits
  email?: string;             // optional, valid email
  billingAddress: string;     // mandatory
  deliveryAddress?: string;   // optional ("Same as Billing Address" can be ticked)
  city?: string;              // optional
  state?: string;             // optional
  pincode?: string;           // optional, 6 digits
  gstNumber?: string;         // optional, 15 characters
  remarks?: string;           // optional
  additionalContacts?: CustomerContact[];   // optional extra contacts
  additionalLocations?: CustomerLocation[]; // optional extra locations
  status: 'Active' | 'Inactive'; // Active by default
  openEnquiriesCount?: number;   // auto-calculated / mock
  openSalesOrdersCount?: number; // auto-calculated / mock
  gradeStockCount?: number;      // auto-calculated / mock
  createdAt: string;
  lastUpdated: string;
}

// Customer Enquiry Summary (for Customer Detail Tab 2)
export interface CustomerEnquiry {
  id: string;
  enquiryNo: string;
  date: string;
  gradeCode: string;
  gradeName: string;
  quantity: number;
  unit: string;
  stage: 'New' | 'In Progress' | 'Quoted' | 'Won' | 'Lost';
}

// Customer Sales Order Summary (for Customer Detail Tab 3)
export interface CustomerSalesOrder {
  id: string;
  orderNo: string;
  orderDate: string;
  deliveryDate: string;
  gradeCode: string;
  gradeName: string;
  quantity: number;
  unit: string;
  status: 'Draft' | 'Confirmed' | 'In Production' | 'Ready for Dispatch' | 'Completed' | 'Cancelled';
}

// Customer Grade Stock Summary (for Customer Detail Tab 4)
export interface CustomerGradeStock {
  id: string;
  gradeCode: string;
  gradeName: string;
  allocatedStock: number;
  unit: string;
  warehouseLocation: string;
  lastUpdated: string;
}

// Customer Dispatch Summary (for Customer Detail Tab 5)
export interface CustomerDispatch {
  id: string;
  dispatchNo: string;
  dispatchDate: string;
  gradeName: string;
  dispatchedQuantity: number;
  unit: string;
  transporterName: string;
  vehicleNo: string;
  status: 'Dispatched' | 'Delivered';
}

// ==========================================
// Enquiry Management Types
// ==========================================
export type EnquiryStage = 'New' | 'In Discussion' | 'Quotation Sent' | 'On Hold' | 'Won' | 'Lost';
export type EnquirySource = 'Phone' | 'Email' | 'Visit' | 'Reference' | 'Other';

export interface EnquiryGradeItem {
  id: string;
  gradeId: string;
  gradeCode: string;
  gradeName: string;
  requiredQuantity: number;
  unit: string;             // Read-only from Grade
  activeRecipeVersion: string; // Read-only from Grade Recipe e.g. "V2" or "Not Available"
  specialRequirement?: string; // Optional: colour, melt index, packing, etc.
}

export interface EnquiryStageHistoryItem {
  id: string;
  stage: EnquiryStage;
  changedBy: string;        // User name
  changedByRole: UserRole;
  timestamp: string;
  remark?: string;
  lostReason?: string;
}

export interface Enquiry {
  id: string;
  enquiryNo: string;        // System-generated e.g. "ENQ-001"
  enquiryDate: string;      // Defaults to today YYYY-MM-DD
  customerId: string;       // Active customer ID
  customerName: string;
  contactPerson?: string;   // Prefilled from Customer, editable
  enquirySource?: EnquirySource;
  expectedDeliveryDate?: string; // Optional YYYY-MM-DD
  stage: EnquiryStage;      // Dropdown. 'New' by default
  followUpDate?: string;    // Optional YYYY-MM-DD
  lostReason?: string;      // Mandatory if Stage = 'Lost'
  remarks?: string;         // Optional
  items: EnquiryGradeItem[];// At least 1 item mandatory
  stageHistory: EnquiryStageHistoryItem[];
  linkedSalesOrderNo?: string; // Filled when converted to Sales Order
  createdBy: string;
  createdAt: string;
  lastUpdated: string;
}

// ==========================================
// Sales Order Management Types
// ==========================================
export type SalesOrderStatus = 
  | 'Open' 
  | 'In Production' 
  | 'Partially Dispatched' 
  | 'Completed' 
  | 'Cancelled';

export interface SalesOrderGradeItem {
  id: string;
  gradeId: string;
  gradeCode: string;
  gradeName: string;
  unit: string;                     // Read-only from Grade
  activeRecipeVersion: string;      // Read-only from Grade Recipe ("V1", "V2" or "Not Available")
  orderedQty: number;               // Numeric > 0, up to 3 decimal places
  batchQty: number;                 // Total required qty of main batches linked to this SO
  dispatchedQty: number;            // Qty already sent to customer. Filled by Dispatch module
  pendingQty: number;               // orderedQty - dispatchedQty
  lineDeliveryDate?: string;        // Optional. Default is header delivery date
  remarks?: string;                 // Optional
}

export interface LinkedBatchItem {
  id: string;
  batchNo: string;
  gradeCode: string;
  gradeName: string;
  type: string;                     // e.g. "Main Batch", "Trial Batch"
  status: 'Draft' | 'Planned' | 'In Progress' | 'Completed' | 'Cancelled';
  producedQty: number;
  unit: string;
}

export interface LinkedDispatchItem {
  id: string;
  dispatchNo: string;
  gradeName: string;
  type: string;                     // e.g. "Standard Dispatch", "Partial"
  quantity: number;
  unit: string;
  dispatchDate: string;
}

export interface SalesOrderHistoryItem {
  id: string;
  action: 'Created' | 'Edited' | 'Status Changed' | 'Batch Linked' | 'Dispatch Recorded' | 'Closed' | 'Cancelled';
  changedBy: string;
  changedByRole: UserRole;
  timestamp: string;
  details: string;
}

export interface SalesOrder {
  id: string;
  salesOrderNo: string;             // Auto-generated, unique. Example: SO-001
  salesOrderDate: string;           // Defaults to today YYYY-MM-DD
  customerId: string;               // Active Customer ID
  customerName: string;
  enquiryId?: string;               // Optional. Won enquiries of the selected customer
  enquiryNo?: string;
  customerPoNo?: string;            // Optional. Customer's PO number
  customerPoDate?: string;          // Optional. Cannot be a future date
  customerPoCopy?: {                // Optional. PDF, JPG, JPEG or PNG, up to 5 MB
    fileName: string;
    fileSize: number;
    fileType: string;
    dataUrl?: string;
  };
  deliveryDate: string;             // Cannot be before salesOrderDate
  deliveryAddress?: string;         // Filled from customer, can be changed
  remarks?: string;                 // Optional
  status: SalesOrderStatus;         // Open, In Production, Partially Dispatched, Completed, Cancelled
  cancellationReason?: string;
  closeRemark?: string;             // Remark when sales user manually closes order with pending qty
  items: SalesOrderGradeItem[];     // At least one grade, cannot have duplicate grades
  linkedBatches: LinkedBatchItem[];
  linkedDispatches: LinkedDispatchItem[];
  history: SalesOrderHistoryItem[];
  createdBy: string;
  createdAt: string;
  lastUpdated: string;
}

// Audit Log Entity
export interface AuditLog {
  entityType: 'RawMaterial' | 'Grade' | 'GradeRecipe' | 'Unit' | 'Category' | 'Stock' | 'Customer' | 'Supplier' | 'Enquiry' | 'SalesOrder' | 'Batch' | 'GradeStock' | 'WasteRecord' | 'Dispatch' | 'RawMaterialReceipt' | 'WasteReason' | 'StorageLocation' | 'User' | 'Role';
  entityId: string;
  entityName: string;
  action: 'CREATE' | 'UPDATE' | 'ACTIVATE' | 'DEACTIVATE' | 'STOCK_ADJUSTMENT' | 'VERSION_INCREMENT' | 'STAGE_CHANGE' | 'CONVERT_SO' | 'CANCEL' | 'CLOSE' | 'CREATE_BATCH' | 'CREATE_DISPATCH' | 'ISSUE_MATERIAL' | 'RECORD_PRODUCTION' | 'COMPLETE_BATCH' | 'TRIAL_RESULT' | 'RECORD_WASTE' | 'DISPATCH' | 'APPROVE_RECEIPT' | 'CANCEL_RECEIPT' | 'DELETE';
  details: string;
  actor: string;
  actorRole: UserRole;
  createdAt: string;
  id: string;
}

// ==========================================
// Batch / Work Order Management Types
// ==========================================
export type BatchType = 'Trial' | 'Main';
export type BatchStatus = 'Draft' | 'Planned' | 'In Progress' | 'Completed' | 'Cancelled';
export type TrialResultStatus = 'Accepted' | 'Rejected';

export interface BatchRawMaterialItem {
  id: string;
  rawMaterialId: string;
  rawMaterialCode: string;
  rawMaterialName: string;
  recipeQty: number;              // Base batch recipe quantity (Main Batch only, 0 for new trial)
  requiredQty: number;            // Calculated scaled quantity with wastage
  finalRequiredQty: number;       // Defaults to requiredQty, can be edited before material issued
  percentageOfBatch: number;      // Share of material in batch (read-only)
  availableStock: number;         // Current available - other reservations
  result: 'Sufficient' | string;  // 'Sufficient' or 'Short by X KG'
  issuedQty: number;              // Total quantity issued so far
  balanceToIssue: number;         // finalRequiredQty - issuedQty
  unit: string;                   // Unit short code (e.g. KG, g, MT)
  changeRemark?: string;          // Mandatory if finalRequiredQty differs from requiredQty
}

export interface BatchProductionEntry {
  id: string;
  productionDate: string;
  producedQty: number;
  wasteQty: number;
  wasteReason?: string;
  remarks?: string;
  recordedBy: string;
  recordedAt: string;
}

/** Quantity taken from one lot. lotNo null = stock without a Lot No. */
export interface LotAllocation {
  lotNo: string | null;
  quantity: number;
}

export interface BatchMaterialIssueEntry {
  id: string;
  lotNo?: string;       // Lot the material came from (empty = stock without a Lot No, or issued before lot-wise issue)
  batchRunNo?: number;  // Production batch 1..N inside this Batch No (batches with a Batch Size)
  issueDate: string;
  rawMaterialId: string;
  rawMaterialName: string;
  rawMaterialCode: string;
  issueQty: number;
  unit: string;
  remarks?: string;
  issuedBy: string;
  issuedAt: string;
}

export interface BatchHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  user: string;
  details: string;
  formulaSnapshot?: {
    requiredQuantity: number;
    scalingFactor: number;
    items: Array<{
      rawMaterialCode: string;
      rawMaterialName: string;
      quantity: number;
      percentage: number;
      unit: string;
    }>;
  };
}

export interface BatchWorkOrder {
  id: string;
  batchNo: string;                // e.g. "112426/A/001" (older batches: "BT-001")
  batchDate: string;              // YYYY-MM-DD (defaults to today)
  batchType: BatchType;           // 'Trial' | 'Main'
  trialVersion?: string;          // 'T1', 'T2', 'T3'... for Trial, '-' for Main
  gradeId: string;
  gradeCode: string;
  gradeName: string;
  customerId?: string;            // Optional. Filled if SO selected; otherwise "General Stock"
  customerName: string;           // "General Stock" if customerId is undefined
  salesOrderId?: string;          // Optional linked Sales Order
  salesOrderNo?: string;
  requiredQuantity: number;       // Numeric > 0
  unit: string;                   // Unit short code of Grade
  recipeId?: string;              // e.g. "REC-001"
  recipeVersion?: string;         // e.g. "REC-001 V2" or "V1", or "New formula"
  // Set only when changed on this batch; absent = show the recipe's value
  f1Pct?: number;                 // F1 % used by this batch (F2 = 100 - F1)
  stdOutputKgHr?: number | null;
  batchSize?: number;         // Quantity per batch, in the batch unit. Total Batches = requiredQuantity ÷ batchSize, rounded up (older batches have none)
  expectedYieldPct?: number | null;
  plannedStartDate?: string;      // Optional YYYY-MM-DD
  expectedCompletionDate?: string;// Optional YYYY-MM-DD (cannot be before plannedStartDate)
  remarks?: string;
  status: BatchStatus;            // Draft, Planned, In Progress, Completed, Cancelled
  producedQty: number;            // Total good quantity entered across production entries
  totalWasteQty: number;          // Total waste quantity recorded
  actualWastePercent?: number;    // Formula 10: (totalWasteQty / requiredQuantity) * 100

  // Trial specific result fields
  trialResult?: TrialResultStatus;// 'Accepted' | 'Rejected'
  testRemarks?: string;           // What was checked and found (melt index, whiteness, etc.)
  testedBy?: string;              // Defaults to user name
  resultDate?: string;            // YYYY-MM-DD
  createdRecipeId?: string;       // Linked Recipe ID if created from Trial

  // Child lists
  rawMaterials: BatchRawMaterialItem[];
  materialIssues: BatchMaterialIssueEntry[];
  productionEntries: BatchProductionEntry[];
  history: BatchHistoryEntry[];

  createdBy: string;
  createdAt: string;
  lastUpdated: string;
}

// ==========================================
// Grade Stock & Waste Management Types
// ==========================================
export type GradeStockMovementType = 'Production Entry' | 'Dispatch' | 'Stock Waste' | 'Stock Adjustment';

export interface GradeStockLedgerEntry {
  id: string;
  date: string;                   // ISO date or YYYY-MM-DD
  gradeId: string;
  gradeCode: string;
  gradeName: string;
  customerName: string;           // Customer Name or "General Stock"
  type: GradeStockMovementType;
  referenceNo: string;            // Batch No, Dispatch No, Waste No or Adjustment Reason
  qtyIn: number;
  qtyOut: number;
  balanceAfter: number;
  unit: string;
  user: string;
  timestamp: string;
}

/** Part of a production waste that belongs to one raw material lot. lotNo null = Without Lot. */
export interface WasteLot {
  rawMaterialId: string;
  rawMaterialCode: string;
  rawMaterialName: string;
  lotNo: string | null;
  quantity: number;           // in the unit of the waste record
}

export interface WasteRecord {
  id: string;
  lotDetails?: WasteLot[];    // Production Waste only; older records have none
  wasteNo: string;                // e.g. "WST-001"
  wasteDate: string;              // Defaults to today
  wasteType: 'Stock Waste' | 'Production Waste';
  gradeId: string;
  gradeCode: string;
  gradeName: string;
  customerName: string;           // Customer Name or "General Stock"
  batchNo?: string;               // Required for Production Waste, optional for Stock Waste
  wasteQuantity: number;
  unit: string;
  wasteReason: string;            // From Waste Reason master
  remarks?: string;               // Mandatory when reason is "Other"
  createdBy: string;
  createdAt: string;
  isCancelled?: boolean;
  cancelledBy?: string;
  cancelledReason?: string;
  cancelledAt?: string;
}

export interface WasteReasonMasterItem {
  id: string;
  reasonName: string;             // Mandatory & unique: Off-Specification, Spillage / Loss in Process, Contamination, Damaged in Storage, Quality Rejection, Expired Stock, Other
  description?: string;
  status: 'Active' | 'Inactive';
}

// ==========================================
// Dispatch Management Types
// ==========================================
export type DispatchType = 'Full Dispatch' | 'Partial Dispatch';
export type DispatchStatus = 'Draft' | 'Dispatched' | 'Cancelled';

export interface DispatchGradeItem {
  id: string;
  gradeId: string;
  gradeCode: string;
  gradeName: string;
  unit: string;
  orderedQty: number;
  alreadyDispatchedQty: number;
  pendingQty: number;
  customerStockAvailable: number;
  generalStockAvailable: number;
  dispatchQty: number;            // Quantity to be sent now
  takenFromCustomerStock: number;
  takenFromGeneralStock: number;
}

export interface DispatchRecord {
  id: string;
  dispatchNo: string;             // e.g. "DSP-001"
  dispatchDate: string;           // Cannot be before Sales Order Date
  customerId: string;
  customerName: string;
  salesOrderId: string;
  salesOrderNo: string;
  dispatchType: DispatchType;
  deliveryAddress?: string;
  vehicleNo?: string;
  driverName?: string;
  driverMobile?: string;
  lrChallanNo?: string;
  remarks?: string;
  status: DispatchStatus;         // Draft, Dispatched, Cancelled
  items: DispatchGradeItem[];
  cancelledReason?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  createdBy: string;
  createdAt: string;
  lastUpdated: string;
}
