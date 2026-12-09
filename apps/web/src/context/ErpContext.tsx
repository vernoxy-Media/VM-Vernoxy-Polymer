import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { batchF1Error, recipeAtF1 } from '../lib/batchFormula';
import {
  RawMaterial,
  StockLedgerEntry,
  Grade,
  GradeRecipe,
  GradeRecipeItem,
  UnitOfMeasurement,
  RawMaterialCategory,
  GradeCategory,
  AuditLog,
  Supplier,
  SupplierMaterialSupplied,
  SupplierReceiptHistoryItem,
  Customer,
  CustomerEnquiry,
  CustomerSalesOrder,
  CustomerGradeStock,
  CustomerDispatch,
  Enquiry,
  EnquiryStage,
  EnquirySource,
  EnquiryGradeItem,
  EnquiryStageHistoryItem,
  SalesOrder,
  SalesOrderStatus,
  SalesOrderGradeItem,
  LinkedBatchItem,
  SalesOrderHistoryItem,
  BatchWorkOrder,
  BatchType,
  BatchStatus,
  TrialResultStatus,
  BatchRawMaterialItem,
  BatchMaterialIssueEntry,
  LotAllocation,
  WasteLot,
  BatchProductionEntry,
  GradeStockLedgerEntry,
  WasteRecord,
  WasteReasonMasterItem,
  DispatchRecord,
  DispatchType,
  RawMaterialReceipt,
  RawMaterialReceiptItem,
  StockStatus,
  StorageLocation,
  CustomerContact,
  CustomerLocation
} from '../types';
import { nextBatchNo as generateBatchNo } from '../lib/batchNumber';
import { nextRecipeId as makeRecipeId } from '../lib/sequenceCode';
import { assignLotNos } from '../lib/lotNumbers';
import { calculateTotalBatches } from '../lib/batchSize';
import { productionRuns, runBalance, splitAcrossRuns } from '../lib/productionRuns';
import { lotStockOf, lotAllocationError, lotLabel } from '../lib/lotStock';
import { wasteLotSources, wasteLotError } from '../lib/wasteLots';
import {
  calculateFormulation,
  validateFormulation,
  legacyStatusOf,
  formulaNoFor,
  type FormulationMaterialInfo
} from '../lib/formulation';
import { cleanContacts, cleanLocations, validateContacts, validateLocations } from '../lib/customerExtras';
import { StorageService } from '../lib/storage';
import { PermissionService } from '../lib/permissions';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { UnitConversionService, calculateBatchLine, round3, todayLocal, isValidGstNumber } from '../lib/domainServices';
import { isDatabaseConfigured as isSupabaseConfigured } from '../lib/database';
import { getToken, isApiMode } from '../lib/apiClient';
import {
  mastersApi,
  materialsApi,
  gradesApi,
  recipesApi,
  suppliersApi,
  customersApi,
  enquiriesApi,
  salesOrdersApi,
  batchesApi,
  gradeStockApi,
  dispatchApi,
  receiptsApi,
  auditApi,
  systemApi
} from '../services/api';

/**
 * Sales Order <-> Batch linkage is DERIVED from the batches, which are the single source of truth
 * (VM-036 Sections 6.1, 6.5, 6.6):
 *  - Batch Qty of a grade line = required qty of the non-cancelled MAIN batches of that grade
 *    (Trial batches are samples and never count).
 *  - Linked Batches always shows each batch's live status and produced qty.
 *  - Status moves Open -> In Production while a Main batch is Planned / In Progress, and back to
 *    Open if every Main batch is cancelled / removed. Dispatch and manual close/cancel own the rest.
 */
const deriveSalesOrderFromBatches = (so: SalesOrder, allBatches: BatchWorkOrder[]): SalesOrder => {
  const linked = allBatches.filter((b) => b.salesOrderId === so.id);

  const linkedBatches: LinkedBatchItem[] = linked.map((b) => ({
    id: b.id,
    batchNo: b.batchNo,
    gradeCode: b.gradeCode,
    gradeName: b.gradeName,
    type: `${b.batchType} Batch`,
    status: b.status,
    producedQty: b.producedQty,
    unit: b.unit
  }));

  const items = so.items.map((i) => {
    const batchQty =
      Math.round(
        linked
          .filter((b) => b.batchType === 'Main' && b.status !== 'Cancelled' && b.gradeId === i.gradeId)
          .reduce((sum, b) => sum + b.requiredQuantity, 0) * 1000
      ) / 1000;
    return batchQty === (i.batchQty || 0) ? i : { ...i, batchQty };
  });

  const hasActiveMain = linked.some(
    (b) => b.batchType === 'Main' && (b.status === 'Planned' || b.status === 'In Progress')
  );
  const hasMainProduction = linked.some(
    (b) => b.batchType === 'Main' && (b.status === 'Planned' || b.status === 'In Progress' || b.status === 'Completed')
  );
  let status: SalesOrderStatus = so.status;
  if (so.status === 'Open' && hasActiveMain) status = 'In Production';
  else if (so.status === 'In Production' && !hasMainProduction) status = 'Open';

  const itemsChanged = items.some((it, idx) => it !== so.items[idx]);
  const linksChanged = JSON.stringify(linkedBatches) !== JSON.stringify(so.linkedBatches);
  if (!itemsChanged && !linksChanged && status === so.status) return so;

  const next: SalesOrder = { ...so, items, linkedBatches, status };
  if (status !== so.status) {
    next.history = [
      ...so.history,
      {
        id: `so-hist-${Date.now()}-${so.id.slice(-4)}`,
        action: 'Status Changed',
        changedBy: 'System',
        changedByRole: 'Admin',
        timestamp: new Date().toISOString(),
        details: `Order status changed from ${so.status} to ${status} (linked Main batch activity).`
      }
    ];
    next.lastUpdated = new Date().toISOString();
  }
  return next;
};

/** Sends NULL (not "leave unchanged") to the database for cleared optional fields. */
const withNulls = <T extends object>(obj: T, keys: (keyof T)[]): T => {
  const out: any = { ...obj };
  keys.forEach((k) => {
    if (out[k] === undefined) out[k] = null;
  });
  return out as T;
};

interface ErpContextType {
  // Backend & Connection State
  isBackendLive: boolean;
  backendType: 'supabase' | 'local';

  // State
  rawMaterials: RawMaterial[];
  stockLedger: StockLedgerEntry[];
  rawMaterialReceipts: RawMaterialReceipt[];
  grades: Grade[];
  recipes: GradeRecipe[];
  units: UnitOfMeasurement[];
  rmCategories: RawMaterialCategory[];
  gradeCategories: GradeCategory[];
  suppliers: Supplier[];
  customers: Customer[];
  enquiries: Enquiry[];
  salesOrders: SalesOrder[];
  batches: BatchWorkOrder[];
  gradeStockLedger: GradeStockLedgerEntry[];
  wasteRecords: WasteRecord[];
  wasteReasons: WasteReasonMasterItem[];
  dispatches: DispatchRecord[];
  auditLogs: AuditLog[];

  // Lookup maps for fast O(1) relational queries
  unitsMap: Map<string, UnitOfMeasurement>;
  materialsMap: Map<string, RawMaterial>;
  gradesMap: Map<string, Grade>;
  recipesMap: Map<string, GradeRecipe>;
  suppliersMap: Map<string, Supplier>;
  customersMap: Map<string, Customer>;
  enquiriesMap: Map<string, Enquiry>;
  salesOrdersMap: Map<string, SalesOrder>;
  batchesMap: Map<string, BatchWorkOrder>;
  dispatchesMap: Map<string, DispatchRecord>;

  // Raw Material Actions
  createRawMaterial: (data: {
    code?: string;
    name: string;
    categoryId: string;
    unitId: string;
    reorderLevel: number;
    openingStock?: number;
    defaultSupplier?: string;
    storageLocation?: string;
    remarks?: string;
    itemType?: 'GLASS_FIBRE' | null;
  }) => { success: boolean; message: string; data?: RawMaterial };

  /** Adds several materials of one category at once. Saves all of them or none. */
  createRawMaterials: (data: {
    categoryId: string;
    unitId: string;
    reorderLevel: number;
    names: string[];
  }) => { success: boolean; message: string; nameErrors?: Record<number, string> };

  updateRawMaterial:(id: string, data: {
    /** Only for a material that has no stock and no stock history yet */
    openingStock?: number;
    name: string;
    categoryId: string;
    description?: string;
    unitId: string;
    reorderLevel: number;
    defaultSupplier?: string;
    storageLocation?: string;
    remarks?: string;
    itemType?: 'GLASS_FIBRE' | null;
  }) => { success: boolean; message: string };

  toggleRawMaterialStatus: (id: string) => { success: boolean; message: string };

  recordStockAdjustment: (params: {
    rawMaterialId: string;
    adjustmentDelta: number; // positive or negative
    reason: string;
    referenceId?: string;
  }) => { success: boolean; message: string };

  // Full Raw Material Receipt Actions
  createRawMaterialReceipt: (data: {
    receiptDate?: string;
    supplierName: string;
    supplierInvoiceNo: string;
    vehicleNo?: string;
    storageLocation?: string;
    materialCategoryId?: string;
    remarks?: string;
    status?: 'Draft' | 'Approved';
    items: {
      rawMaterialId: string;
      unitId?: string;
      receivedQty: number;
      rejectedQty?: number;
      supplierLotNo?: string;
      remarks?: string;
    }[];
  }) => { success: boolean; message: string; receipt?: RawMaterialReceipt };

  updateRawMaterialReceipt: (id: string, data: {
    receiptDate?: string;
    supplierName: string;
    supplierInvoiceNo: string;
    vehicleNo?: string;
    storageLocation?: string;
    materialCategoryId?: string;
    remarks?: string;
    items?: {
      rawMaterialId: string;
      unitId?: string;
      receivedQty: number;
      rejectedQty?: number;
      supplierLotNo?: string;
      remarks?: string;
    }[];
  }) => { success: boolean; message: string; receipt?: RawMaterialReceipt };

  approveRawMaterialReceipt: (id: string) => { success: boolean; message: string };

  cancelRawMaterialReceipt: (id: string, reason?: string) => { success: boolean; message: string };

  // Grade Actions
  createGrade: (data: {
    code?: string;
    name: string;
    categoryId: string;
    unitId: string;
    specifications?: string;
    description?: string;
    imageUrl?: string;
    reorderLevel?: number;
    fillerPercent?: number | null;
    status?: 'Active' | 'Inactive';
  }) => { success: boolean; message: string; data?: Grade };

  updateGrade: (id: string, data: {
    name: string;
    categoryId: string;
    unitId: string;
    specifications?: string;
    description?: string;
    imageUrl?: string;
    reorderLevel?: number;
    fillerPercent?: number | null;
    status?: 'Active' | 'Inactive';
  }) => { success: boolean; message: string };

  toggleGradeStatus: (id: string) => { success: boolean; message: string };

  // Grade Recipe Actions
  createRecipe: (data: {
    gradeId: string;
    baseBatchQuantity: number;
    baseBatchUnitId: string;
    wastagePercent?: number;
    status: 'Draft' | 'Active';
    remarks?: string;
    varianceReason?: string;
    items: Array<{
      rawMaterialId: string;
      quantity: number;
      unitId: string;
      remarks?: string;
    }>;
  }) => { success: boolean; message: string; recipe?: GradeRecipe };

  editRecipe: (recipeId: string, data: {
    baseBatchQuantity: number;
    baseBatchUnitId: string;
    wastagePercent?: number;
    status: 'Draft' | 'Active';
    remarks?: string;
    varianceReason?: string;
    items: Array<{
      rawMaterialId: string;
      quantity: number;
      unitId: string;
      remarks?: string;
    }>;
  }) => { success: boolean; message: string; recipe?: GradeRecipe };

  activateRecipe: (recipeId: string) => { success: boolean; message: string };
  deactivateRecipe: (recipeId: string) => { success: boolean; message: string };

  // Formulation (BOM) F1 / F2 (Change Request Nov 2026)
  createFormulation: (data: {
    gradeId: string;
    f1Pct: number;
    glassItemId?: string;
    stdBatchKg: number;
    stdOutputKgHr?: number;
    expectedYieldPct?: number;
    /** Process Loss / Wastage %, used when a batch scales the recipe (as for quantity recipes) */
    wastagePercent?: number;
    reasonForChange?: string;
    remarks?: string;
    lines: Array<{ rawMaterialId: string; pctOfF1: number | null; remarks?: string }>;
  }) => { success: boolean; message: string; recipe?: GradeRecipe };
  editFormulation: (recipeId: string, data: {
    gradeId: string;
    f1Pct: number;
    glassItemId?: string;
    stdBatchKg: number;
    stdOutputKgHr?: number;
    expectedYieldPct?: number;
    /** Process Loss / Wastage %, used when a batch scales the recipe (as for quantity recipes) */
    wastagePercent?: number;
    reasonForChange?: string;
    remarks?: string;
    lines: Array<{ rawMaterialId: string; pctOfF1: number | null; remarks?: string }>;
  }) => { success: boolean; message: string; recipe?: GradeRecipe };
  setFormulationTrial: (recipeId: string, trial: boolean) => { success: boolean; message: string };
  approveFormulation: (recipeId: string) => { success: boolean; message: string };

  // Supporting Masters Actions
  saveUnit: (unit: Partial<UnitOfMeasurement> & { name: string; shortCode: string; family: any; factorToBase: number; status?: 'Active' | 'Inactive' }) => { success: boolean; message: string };
  toggleUnitStatus: (id: string) => { success: boolean; message: string };

  saveRmCategory: (cat: Partial<RawMaterialCategory> & { name: string; description?: string; status?: 'Active' | 'Inactive' }) => { success: boolean; message: string };
  toggleRmCategoryStatus: (id: string) => { success: boolean; message: string };

  saveGradeCategory: (cat: Partial<GradeCategory> & { name: string; status?: 'Active' | 'Inactive' }) => { success: boolean; message: string };
  toggleGradeCategoryStatus: (id: string) => { success: boolean; message: string };

  // Supplier Actions (VM-036 Doc 2, Section 2)
  createSupplier: (data: {
    code?: string;
    name: string;
    contactPerson: string;
    mobile: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstNumber?: string;
    paymentTerms?: string;
    remarks?: string;
    materialCategoryIds?: string[];
    materialIds?: string[];
    additionalContacts?: CustomerContact[];
    additionalLocations?: CustomerLocation[];
    status?: 'Active' | 'Inactive';
  }) => { success: boolean; message: string; supplier?: Supplier };

  updateSupplier: (id: string, data: {
    name: string;
    contactPerson: string;
    mobile: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstNumber?: string;
    paymentTerms?: string;
    remarks?: string;
    materialCategoryIds?: string[];
    materialIds?: string[];
    additionalContacts?: CustomerContact[];
    additionalLocations?: CustomerLocation[];
    status?: 'Active' | 'Inactive';
  }) => { success: boolean; message: string; supplier?: Supplier };

  toggleSupplierStatus: (id: string) => { success: boolean; message: string };

  getSupplierMaterialsSupplied: (supplierName: string) => SupplierMaterialSupplied[];
  getSupplierReceiptHistory: (supplierName: string) => SupplierReceiptHistoryItem[];

  // Customer Actions
  createCustomer: (data: {
    code?: string;
    name: string;
    contactPerson: string;
    mobile: string;
    email?: string;
    billingAddress: string;
    deliveryAddress?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstNumber?: string;
    remarks?: string;
    additionalContacts?: CustomerContact[];
    additionalLocations?: CustomerLocation[];
    status?: 'Active' | 'Inactive';
  }) => { success: boolean; message: string; customer?: Customer };

  updateCustomer: (id: string, data: {
    name: string;
    contactPerson: string;
    mobile: string;
    email?: string;
    billingAddress: string;
    deliveryAddress?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstNumber?: string;
    remarks?: string;
    additionalContacts?: CustomerContact[];
    additionalLocations?: CustomerLocation[];
    status?: 'Active' | 'Inactive';
  }) => { success: boolean; message: string; customer?: Customer };

  toggleCustomerStatus: (id: string) => { success: boolean; message: string };

  getCustomerEnquiries: (customerId: string) => CustomerEnquiry[];
  getCustomerSalesOrders: (customerId: string) => CustomerSalesOrder[];
  getCustomerGradeStock: (customerId: string) => CustomerGradeStock[];
  getCustomerDispatches: (customerId: string) => CustomerDispatch[];

  // Enquiry Actions
  createEnquiry: (data: {
    enquiryDate?: string;
    customerId: string;
    contactPerson?: string;
    enquirySource?: EnquirySource;
    expectedDeliveryDate?: string;
    stage?: EnquiryStage;
    followUpDate?: string;
    remarks?: string;
    items: {
      gradeId: string;
      requiredQuantity: number;
      specialRequirement?: string;
    }[];
  }) => { success: boolean; message: string; enquiry?: Enquiry };

  updateEnquiry: (id: string, data: {
    contactPerson?: string;
    enquirySource?: EnquirySource;
    expectedDeliveryDate?: string;
    stage?: EnquiryStage;
    followUpDate?: string;
    lostReason?: string;
    remarks?: string;
    items?: {
      gradeId: string;
      requiredQuantity: number;
      specialRequirement?: string;
    }[];
  }) => { success: boolean; message: string; enquiry?: Enquiry };

  changeEnquiryStage: (id: string, newStage: EnquiryStage, remark?: string, lostReason?: string) => { success: boolean; message: string };

  convertEnquiryToSalesOrder: (id: string) => { success: boolean; message: string; salesOrderNo?: string };

  reopenEnquiry: (id: string, remark?: string) => { success: boolean; message: string };

  // Sales Order Actions
  createSalesOrder: (data: {
    salesOrderDate?: string;
    customerId: string;
    enquiryId?: string;
    customerPoNo?: string;
    customerPoDate?: string;
    customerPoCopy?: {
      fileName: string;
      fileSize: number;
      fileType: string;
      dataUrl?: string;
    };
    deliveryDate: string;
    deliveryAddress?: string;
    remarks?: string;
    items: {
      gradeId: string;
      orderedQty: number;
      lineDeliveryDate?: string;
      remarks?: string;
    }[];
  }) => { success: boolean; message: string; salesOrder?: SalesOrder };

  updateSalesOrder: (id: string, data: {
    customerPoNo?: string;
    customerPoDate?: string;
    customerPoCopy?: {
      fileName: string;
      fileSize: number;
      fileType: string;
      dataUrl?: string;
    };
    deliveryDate: string;
    deliveryAddress?: string;
    remarks?: string;
    items?: {
      id?: string;
      gradeId: string;
      orderedQty: number;
      lineDeliveryDate?: string;
      remarks?: string;
    }[];
  }) => { success: boolean; message: string; salesOrder?: SalesOrder };

  cancelSalesOrder: (id: string, reason: string) => { success: boolean; message: string };

  closeSalesOrder: (id: string, remark: string) => { success: boolean; message: string };

  createBatchForSalesOrder: (salesOrderId: string, gradeId: string, quantity?: number, batchSize?: number) => { success: boolean; message: string };

  createDispatchForSalesOrder: (salesOrderId: string, gradeId: string, quantity: number) => { success: boolean; message: string };

  // Batch / Work Order Actions
  createBatch: (data: {
    /** F1 % for this batch; left out = the recipe's F1 % */
    f1Pct?: number;
    stdOutputKgHr?: number | null;
    expectedYieldPct?: number | null;
    batchDate?: string;
    batchType: BatchType;
    gradeId: string;
    customerId?: string;
    salesOrderId?: string;
    requiredQuantity: number;
    /** Same unit as requiredQuantity and not more than it; a remainder becomes a smaller last batch */
    batchSize?: number;
    plannedStartDate?: string;
    expectedCompletionDate?: string;
    remarks?: string;
    status?: 'Draft' | 'Planned';
    /** Trial only: the supplied rows ARE the trial formula (rows can be added / removed). */
    replaceFormula?: boolean;
    customRawMaterials?: {
      rawMaterialId: string;
      finalRequiredQty: number;
      changeRemark?: string;
    }[];
  }) => { success: boolean; message: string; batch?: BatchWorkOrder };

  updateBatch: (id: string, data: {
    /** Left out = keep as it is; null = go back to the recipe's value */
    stdOutputKgHr?: number | null;
    expectedYieldPct?: number | null;
    batchDate?: string;
    requiredQuantity: number;
    /** Left out = keep the batch's own Batch Size */
    batchSize?: number;
    plannedStartDate?: string;
    expectedCompletionDate?: string;
    remarks?: string;
    replaceFormula?: boolean;
    customRawMaterials?: {
      rawMaterialId: string;
      finalRequiredQty: number;
      changeRemark?: string;
    }[];
  }) => { success: boolean; message: string };

  planBatch: (id: string) => { success: boolean; message: string };

  cancelBatch: (id: string, reason?: string) => { success: boolean; message: string };

  issueMaterialToBatch: (
    batchId: string,
    rawMaterialId: string,
    quantity: number,
    remarks?: string,
    issueDate?: string,
    /** Production batch (1..N) and the lots the quantity is taken from */
    trace?: { batchRunNo?: number; lots?: LotAllocation[] }
  ) => { success: boolean; message: string };

  /** Issue several (normally all) materials of a batch in one step. All-or-nothing: if any line is invalid or short of stock, nothing is issued. */
  issueAllMaterialsToBatch: (
    batchId: string,
    lines: { rawMaterialId: string; quantity: number; lots?: LotAllocation[] }[],
    remarks?: string,
    issueDate?: string,
    /** One production batch, or 'all' to issue every production batch together */
    batchRunNo?: number | 'all'
  ) => { success: boolean; message: string; problems?: { rawMaterialId: string; message: string }[] };

  recordProductionForBatch: (batchId: string, data: {
    productionDate?: string;
    producedQty: number;
    wasteQty?: number;
    wasteReason?: string;
    remarks?: string;
    /** Waste split over the material lots issued to the batch; must add up to wasteQty */
    wasteLots?: WasteLot[];
  }) => { success: boolean; message: string };

  completeBatch: (batchId: string) => { success: boolean; message: string };

  recordTrialResult: (batchId: string, data: {
    trialResult: TrialResultStatus;
    testRemarks: string;
    testedBy?: string;
    resultDate?: string;
  }) => { success: boolean; message: string };

  createNextTrial: (previousBatchId: string) => { success: boolean; message: string; newBatchId?: string };

  createRecipeFromTrial: (batchId: string) => { success: boolean; message: string; recipeId?: string };

  // Grade Stock & Waste Management Actions
  recordGradeWaste: (data: {
    wasteDate?: string;
    wasteType: 'Stock Waste' | 'Production Waste';
    gradeId: string;
    customerName: string;
    batchNo?: string;
    wasteQuantity: number;
    wasteReason: string;
    remarks?: string;
  }) => { success: boolean; message: string; wasteRecord?: WasteRecord };

  cancelGradeWaste: (wasteId: string, reason: string) => { success: boolean; message: string };

  recordGradeStockAdjustment: (params: {
    gradeId: string;
    customerName: string;
    adjustmentDelta: number; // positive or negative
    reason: string;
    referenceNo?: string;
  }) => { success: boolean; message: string };

  saveWasteReason: (data: Partial<WasteReasonMasterItem> & { reasonName: string; description?: string; status?: 'Active' | 'Inactive' }) => { success: boolean; message: string };
  toggleWasteReasonStatus: (id: string) => { success: boolean; message: string };

  storageLocations: StorageLocation[];
  saveStorageLocation: (data: Partial<StorageLocation> & { name: string; description?: string; status?: 'Active' | 'Inactive' }) => { success: boolean; message: string };
  toggleStorageLocationStatus: (id: string) => { success: boolean; message: string };

  // Dispatch Management Actions
  createDispatch: (data: {
    dispatchDate?: string;
    customerId: string;
    salesOrderId: string;
    dispatchType: DispatchType;
    deliveryAddress?: string;
    vehicleNo?: string;
    driverName?: string;
    driverMobile?: string;
    lrChallanNo?: string;
    remarks?: string;
    status?: 'Draft' | 'Dispatched';
    items: {
      gradeId: string;
      dispatchQty: number;
    }[];
  }) => { success: boolean; message: string; dispatch?: DispatchRecord };

  updateDispatch: (id: string, data: {
    dispatchDate?: string;
    deliveryAddress?: string;
    vehicleNo?: string;
    driverName?: string;
    driverMobile?: string;
    lrChallanNo?: string;
    remarks?: string;
    dispatchType?: DispatchType;
    items: {
      gradeId: string;
      dispatchQty: number;
    }[];
  }) => { success: boolean; message: string; dispatch?: DispatchRecord };

  executeDispatch: (dispatchId: string) => { success: boolean; message: string };

  cancelDispatch: (dispatchId: string, reason: string) => { success: boolean; message: string };

  // System Utilities
  resetToDefaultData: () => void;
  flushAllTestData: () => void;
  getRecipesForGrade: (gradeId: string) => GradeRecipe[];
  getActiveRecipeForGrade: (gradeId: string) => GradeRecipe | undefined;
}

const ErpContext = createContext<ErpContextType | undefined>(undefined);

/** Returning to the tab reloads the data from the database when it is older than this */
const BACKGROUND_RELOAD_MS = 2 * 60 * 1000;

export const ErpProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser: authUser, logout, refreshUsers } = useAuth();
  const currentUser = useMemo(() => authUser || {
    id: 'usr-guest',
    name: 'System User',
    email: 'system@jaypolymers.com',
    role: 'Admin' as const,
    avatar: 'SU'
  }, [authUser]);
  const { showSuccess, showError, showWarning } = useToast();


  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>(() => StorageService.getRawMaterials());
  const [stockLedger, setStockLedger] = useState<StockLedgerEntry[]>(() => StorageService.getStockLedger());
  const [rawMaterialReceipts, setRawMaterialReceipts] = useState<RawMaterialReceipt[]>(() => StorageService.getRawMaterialReceipts());
  const [grades, setGrades] = useState<Grade[]>(() => StorageService.getGrades());
  const [recipes, setRecipes] = useState<GradeRecipe[]>(() => StorageService.getRecipes());
  const [units, setUnits] = useState<UnitOfMeasurement[]>(() => StorageService.getUnits());
  const [rmCategories, setRmCategories] = useState<RawMaterialCategory[]>(() => StorageService.getRmCategories());
  const [gradeCategories, setGradeCategories] = useState<GradeCategory[]>(() => StorageService.getGradeCategories());
  // With a database connected, suppliers and storage locations come only from the database (no browser copy)
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => (isSupabaseConfigured() ? [] : StorageService.getSuppliers()));
  const [customers, setCustomers] = useState<Customer[]>(() => StorageService.getCustomers());
  const [enquiries, setEnquiries] = useState<Enquiry[]>(() => StorageService.getEnquiries());
  const [salesOrders, setSalesOrders] = useState<SalesOrder[]>(() => StorageService.getSalesOrders());
  const [batches, setBatches] = useState<BatchWorkOrder[]>(() => StorageService.getBatches());
  const [gradeStockLedger, setGradeStockLedger] = useState<GradeStockLedgerEntry[]>(() => StorageService.getGradeStockLedger());
  const [wasteRecords, setWasteRecords] = useState<WasteRecord[]>(() => StorageService.getWasteRecords());
  const [wasteReasons, setWasteReasons] = useState<WasteReasonMasterItem[]>(() => StorageService.getWasteReasons());
  const [storageLocations, setStorageLocations] = useState<StorageLocation[]>(() => (isSupabaseConfigured() ? [] : StorageService.getStorageLocations()));
  const [dispatches, setDispatches] = useState<DispatchRecord[]>(() => StorageService.getDispatches());
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => StorageService.getAuditLogs());

  // Dual-mode backend detection
  const isBackendLive = isSupabaseConfigured();
  const backendType: 'supabase' | 'local' = isBackendLive ? 'supabase' : 'local';

  // Hydrate data from the database if configured.
  // NB: the browser's "flushed" flag only stops the local demo data from being re-seeded; it must never
  // stop the app from loading the real data from the database.
  const lastDbLoadRef = useRef(0);
  /**
   * Loads every collection from the database. `shouldApply` is asked once the data has arrived, so a
   * caller can drop a result that is no longer wanted (the user signed out, or made a newer change).
   * Returns true when the data was put on screen.
   */
  const loadFromDatabase = useCallback(
    async (shouldApply: () => boolean, reportFailures: boolean): Promise<boolean> => {
      try {
        const results = await Promise.allSettled([
          mastersApi.getUnits(),
          mastersApi.getRmCategories(),
          mastersApi.getGradeCategories(),
          mastersApi.getWasteReasons(),
          materialsApi.getRawMaterials(),
          materialsApi.getStockLedger(),
          gradesApi.getGrades(),
          recipesApi.getRecipes(),
          suppliersApi.getSuppliers(),
          customersApi.getCustomers(),
          enquiriesApi.getEnquiries(),
          salesOrdersApi.getSalesOrders(),
          batchesApi.getBatches(),
          gradeStockApi.getGradeStockLedger(),
          gradeStockApi.getWasteRecords(),
          dispatchApi.getDispatches(),
          auditApi.getAuditLogs(),
          receiptsApi.getReceipts(),
          mastersApi.getStorageLocations()
        ]);

        if (!shouldApply()) return false;

        const [
          uRes, rmCatRes, grCatRes, wstReasonRes,
          rmRes, stockRes, grRes, recRes,
          supRes, custRes, enqRes, soRes, batchRes,
          gslRes, wstRecordRes, dspRes, auditRes, rcptRes, locRes
        ] = results;

        if (uRes.status === 'fulfilled') setUnits(uRes.value);
        if (rmCatRes.status === 'fulfilled') setRmCategories(rmCatRes.value);
        if (grCatRes.status === 'fulfilled') setGradeCategories(grCatRes.value);
        if (wstReasonRes.status === 'fulfilled') setWasteReasons(wstReasonRes.value);
        if (rmRes.status === 'fulfilled') setRawMaterials(rmRes.value);
        if (stockRes.status === 'fulfilled') setStockLedger(stockRes.value);
        if (grRes.status === 'fulfilled') setGrades(grRes.value);
        if (recRes.status === 'fulfilled') setRecipes(recRes.value);
        if (supRes.status === 'fulfilled') setSuppliers(supRes.value);
        if (custRes.status === 'fulfilled') setCustomers(custRes.value);
        if (enqRes.status === 'fulfilled') setEnquiries(enqRes.value);
        if (soRes.status === 'fulfilled') setSalesOrders(soRes.value);
        if (batchRes.status === 'fulfilled') setBatches(batchRes.value);
        if (gslRes.status === 'fulfilled') setGradeStockLedger(gslRes.value);
        if (wstRecordRes.status === 'fulfilled') setWasteRecords(wstRecordRes.value);
        if (dspRes.status === 'fulfilled') setDispatches(dspRes.value);
        if (auditRes.status === 'fulfilled') setAuditLogs(auditRes.value);
        if (rcptRes.status === 'fulfilled') setRawMaterialReceipts(rcptRes.value);
        if (locRes.status === 'fulfilled') setStorageLocations(locRes.value);

        // Anything that could not be loaded keeps its local copy; tell the user instead of hiding it
        const labels = [
          'Units', 'RM categories', 'Grade categories', 'Waste reasons', 'Raw materials', 'Stock ledger',
          'Grades', 'Recipes', 'Suppliers', 'Customers', 'Enquiries', 'Sales orders', 'Batches', 'Grade stock ledger',
          'Waste records', 'Dispatches', 'Audit logs', 'Receipts', 'Storage locations'
        ];
        const failed = results
          .map((r, idx) => (r.status === 'rejected' ? `${labels[idx]} (${(r as PromiseRejectedResult).reason?.message || 'error'})` : null))
          .filter(Boolean);
        if (failed.length > 0) {
          console.error('Database load failed for:', failed);
          if (reportFailures) {
            showError(
              'Some data could not be loaded',
              `Could not load from the database: ${failed.join(', ')}. Run the latest database migration if this is a new setup.`
            );
          }
        }
        lastDbLoadRef.current = Date.now();
        return true;
      } catch (err: any) {
        console.error('Supabase initial fetch error:', err);
        return false;
      }
    },
    [showError]
  );

  // A background reload is allowed only while someone is signed in (same rule as the first load)
  const canLoadFromDatabase = () => isSupabaseConfigured() && !(isApiMode() && (!authUser || !getToken()));

  useEffect(() => {
    if (!canLoadFromDatabase()) return;

    let isMounted = true;
    loadFromDatabase(() => isMounted, true);

    return () => {
      isMounted = false;
    };
  }, [authUser?.id]);

  // Save changes to localStorage as reliable cache/fallback
  useEffect(() => { StorageService.saveRawMaterials(rawMaterials); }, [rawMaterials]);
  useEffect(() => { StorageService.saveStockLedger(stockLedger); }, [stockLedger]);
  useEffect(() => { StorageService.saveRawMaterialReceipts(rawMaterialReceipts); }, [rawMaterialReceipts]);
  useEffect(() => { StorageService.saveGrades(grades); }, [grades]);
  useEffect(() => { StorageService.saveRecipes(recipes); }, [recipes]);
  useEffect(() => { StorageService.saveUnits(units); }, [units]);
  useEffect(() => { StorageService.saveRmCategories(rmCategories); }, [rmCategories]);
  useEffect(() => { StorageService.saveGradeCategories(gradeCategories); }, [gradeCategories]);
  useEffect(() => { if (!isSupabaseConfigured()) StorageService.saveSuppliers(suppliers); }, [suppliers]);
  useEffect(() => { StorageService.saveCustomers(customers); }, [customers]);
  useEffect(() => { StorageService.saveEnquiries(enquiries); }, [enquiries]);
  useEffect(() => { StorageService.saveSalesOrders(salesOrders); }, [salesOrders]);
  useEffect(() => { StorageService.saveBatches(batches); }, [batches]);
  useEffect(() => { StorageService.saveGradeStockLedger(gradeStockLedger); }, [gradeStockLedger]);
  useEffect(() => { StorageService.saveWasteRecords(wasteRecords); }, [wasteRecords]);
  useEffect(() => { StorageService.saveWasteReasons(wasteReasons); }, [wasteReasons]);
  useEffect(() => { if (!isSupabaseConfigured()) StorageService.saveStorageLocations(storageLocations); }, [storageLocations]);
  useEffect(() => { StorageService.saveDispatches(dispatches); }, [dispatches]);
  useEffect(() => { StorageService.saveAuditLogs(auditLogs); }, [auditLogs]);

  // Derived relational lookup maps
  const unitsMap = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const materialsMap = useMemo(() => new Map(rawMaterials.map((m) => [m.id, m])), [rawMaterials]);
  const gradesMap = useMemo(() => new Map(grades.map((g) => [g.id, g])), [grades]);
  const recipesMap = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const suppliersMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers]);
  const customersMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const enquiriesMap = useMemo(() => new Map(enquiries.map((e) => [e.id, e])), [enquiries]);
  const salesOrdersMap = useMemo(() => new Map(salesOrders.map((s) => [s.id, s])), [salesOrders]);
  const batchesMap = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches]);
  const dispatchesMap = useMemo(() => new Map(dispatches.map((d) => [d.id, d])), [dispatches]);

  // Serialized database write queue.
  // Writes run strictly in the order the user performed them (e.g. a Batch row must exist before
  // "Issue Material" runs against it). A failed write is reported to the user instead of being
  // silently logged to the console, because the change is already visible on screen.
  const dbQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  // Writes queued but not finished yet
  const pendingWritesRef = useRef(0);
  // A write failed, so the screen shows something the database does not have
  const resyncNeededRef = useRef(false);
  const canLoadRef = useRef(canLoadFromDatabase);
  canLoadRef.current = canLoadFromDatabase;

  /**
   * Queues a reload of everything from the database, after the writes already queued. The result is
   * dropped if the user made another change meanwhile (it would hide that change); the reload is then
   * tried again once that change is saved.
   */
  const queueReload = useCallback(() => {
    dbQueueRef.current = dbQueueRef.current.then(async () => {
      if (!canLoadRef.current()) return;
      const applied = await loadFromDatabase(() => pendingWritesRef.current === 0, false);
      if (!applied) resyncNeededRef.current = true;
    });
  }, [loadFromDatabase]);

  const resyncIfIdle = useCallback(() => {
    if (!resyncNeededRef.current || pendingWritesRef.current > 0) return;
    resyncNeededRef.current = false;
    queueReload();
  }, [queueReload]);

  const dbWrite = useCallback(
    (label: string, task: () => Promise<unknown>) => {
      if (!isSupabaseConfigured()) return;
      pendingWritesRef.current += 1;
      dbQueueRef.current = dbQueueRef.current
        .then(task)
        .catch((err: any) => {
          console.error(`Database sync failed (${label}):`, err);
          const reason =
            err?.code === '23505'
              ? 'Another user saved a record with the same number at the same time. Please enter it again.'
              : err?.message || 'unknown error';
          showError(
            'Database sync failed',
            `${label}: ${reason}. The change was NOT saved to the database; the screen is being refreshed from the database.`
          );
          resyncNeededRef.current = true;
        })
        .finally(() => {
          pendingWritesRef.current -= 1;
          resyncIfIdle();
        });
    },
    [showError, resyncIfIdle]
  );

  // Closing or reloading the tab while changes are still being saved would lose them: ask first
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingWritesRef.current > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Coming back to the tab: show what other users changed meanwhile (at most every 2 minutes)
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (pendingWritesRef.current > 0 || Date.now() - lastDbLoadRef.current < BACKGROUND_RELOAD_MS) return;
      if (lastDbLoadRef.current === 0) return; // the first load has not finished yet
      queueReload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [queueReload]);

  // Keep every Sales Order's Batch Qty / Linked Batches / status in step with its batches.
  useEffect(() => {
    // Persist status transitions (pure computation, no side effects in the state updater)
    salesOrders.forEach((so) => {
      const next = deriveSalesOrderFromBatches(so, batches);
      if (next.status !== so.status) {
        dbWrite(`Update status of ${so.salesOrderNo}`, async () => {
          await salesOrdersApi.updateSalesOrder(so.id, { status: next.status });
          await salesOrdersApi.addHistory(so.id, next.history[next.history.length - 1]);
        });
      }
    });
    setSalesOrders((prev) => {
      let changed = false;
      const next = prev.map((so) => {
        const derived = deriveSalesOrderFromBatches(so, batches);
        if (derived !== so) changed = true;
        return derived;
      });
      return changed ? next : prev;
    });
  }, [batches, salesOrders, dbWrite]);

  // Internal Audit helper with Supabase persistence
  const addAuditLog = useCallback((
    entityType: AuditLog['entityType'],
    entityId: string,
    entityName: string,
    action: AuditLog['action'],
    details: string
  ) => {
    const log: AuditLog = {
      id: 'aud-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      entityType,
      entityId,
      entityName,
      action,
      details,
      actor: currentUser.name,
      actorRole: currentUser.role,
      createdAt: new Date().toISOString()
    };
    setAuditLogs((prev) => [log, ...prev]);

    if (isSupabaseConfigured()) {
      auditApi.recordAuditLog({
        entityType,
        entityId,
        entityName,
        action,
        details,
        actor: currentUser.name,
        actorRole: currentUser.role
      }).catch((err) => console.error('Supabase audit log error:', err));
    }
  }, [currentUser]);

  // ==========================================
  // RAW MATERIAL MANAGEMENT
  // ==========================================

  const createRawMaterial = useCallback((data: {
    code?: string;
    name: string;
    categoryId: string;
    description?: string;
    unitId: string;
    reorderLevel: number;
    openingStock?: number;
    defaultSupplier?: string;
    storageLocation?: string;
    remarks?: string;
    itemType?: 'GLASS_FIBRE' | null;
  }) => {
    // 1. Validation: required fields & format
    const trimmedName = data.name.trim();
    if (!trimmedName) {
      showError('Validation Failed', 'Material Name is required.');
      return { success: false, message: 'Material Name is required' };
    }
    if (trimmedName.length < 2) {
      showError('Validation Failed', 'Material Name must be at least 2 characters.');
      return { success: false, message: 'Material Name must be at least 2 characters.' };
    }
    if (!/[a-zA-Z]/.test(trimmedName)) {
      showError('Validation Failed', 'Material Name must contain at least one letter.');
      return { success: false, message: 'Material Name must contain at least one letter.' };
    }
    if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedName)) {
      showError('Validation Failed', 'Material Name contains invalid special characters (@, #, $, %, etc.).');
      return { success: false, message: 'Material Name contains invalid special characters.' };
    }

    if (data.code && data.code.trim()) {
      if (/[@#$%^&*()_+={}\[\]|\\<>\s]/.test(data.code.trim())) {
        showError('Validation Failed', 'Material Code cannot contain special characters or spaces.');
        return { success: false, message: 'Material Code cannot contain special characters or spaces.' };
      }
    }

    if (!data.categoryId) {
      showError('Validation Failed', 'Material Category is required.');
      return { success: false, message: 'Material Category is required' };
    }
    if (!data.unitId) {
      showError('Validation Failed', 'Unit of Measurement is required.');
      return { success: false, message: 'Unit of Measurement is required' };
    }
    if (data.reorderLevel < 0) {
      showError('Validation Failed', 'Reorder level cannot be negative.');
      return { success: false, message: 'Reorder level cannot be negative' };
    }

    // 2. Uniqueness check
    const existingName = rawMaterials.find(
      (m) => m.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (existingName) {
      showError('Duplicate Detected', `A material named "${data.name}" already exists.`);
      return { success: false, message: `A material named "${data.name}" already exists.` };
    }

    // Auto-generate code if not provided
    let materialCode = data.code?.trim().toUpperCase();
    if (!materialCode) {
      const existingNumeric = rawMaterials
        .map((r) => {
          const match = r.code.match(/^RM-(\d+)$/i);
          return match ? parseInt(match[1], 10) : 0;
        })
        .filter((n) => !isNaN(n));
      const nextNum = (existingNumeric.length > 0 ? Math.max(...existingNumeric) : 0) + 1;
      materialCode = `RM-${String(nextNum).padStart(3, '0')}`;
    }

    const existingCode = rawMaterials.find((m) => m.code.toUpperCase() === materialCode);
    if (existingCode) {
      showError('Duplicate Code', `Material Code "${materialCode}" is already in use.`);
      return { success: false, message: `Material Code "${materialCode}" is already in use.` };
    }

    const newId = 'rm-' + Date.now();
    const openingQty = data.openingStock && data.openingStock > 0 ? Number(data.openingStock) : 0;

    const newMaterial: RawMaterial = {
      id: newId,
      code: materialCode,
      name: data.name.trim(),
      categoryId: data.categoryId,
      description: data.description?.trim(),
      unitId: data.unitId,
      reorderLevel: Number(data.reorderLevel),
      availableStock: openingQty,
      reservedQty: 0,
      defaultSupplier: data.defaultSupplier?.trim(),
      storageLocation: data.storageLocation?.trim(),
      remarks: data.remarks?.trim(),
      itemType: data.itemType || undefined,
      status: 'Active',
      lastUpdated: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    setRawMaterials((prev) => [newMaterial, ...prev]);

    // If opening stock provided, record Stock Ledger Entry
    let openingLedger: StockLedgerEntry | undefined;
    if (openingQty > 0) {
      openingLedger = {
        id: 'led-' + Date.now(),
        rawMaterialId: newId,
        movementType: 'Opening Stock',
        quantityDelta: openingQty,
        balanceAfter: openingQty,
        unitId: data.unitId,
        referenceType: 'Initial Setup',
        referenceId: 'OPENING',
        reason: 'Initial setup stock registration',
        createdBy: currentUser.name,
        createdAt: new Date().toISOString()
      };
      setStockLedger((prev) => [openingLedger as StockLedgerEntry, ...prev]);
    }

    dbWrite(`Create raw material ${newMaterial.code}`, async () => {
      await materialsApi.createRawMaterial(newMaterial);
      if (openingLedger) await materialsApi.insertStockLedgerEntry(openingLedger);
    });

    addAuditLog(
      'RawMaterial',
      newId,
      `${newMaterial.code} (${newMaterial.name})`,
      'CREATE',
      `Material registered with Opening Stock: ${openingQty}`
    );

    showSuccess('Material Created', `Raw material ${newMaterial.code} created successfully.`);
    return { success: true, message: 'Material created successfully', data: newMaterial };
  }, [rawMaterials, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  // createRawMaterial cannot be called in a loop: every call would see the same old list and reuse the same code
  const createRawMaterials = useCallback((data: {
    categoryId: string;
    unitId: string;
    reorderLevel: number;
    names: string[];
  }) => {
    if (!data.categoryId) return { success: false, message: 'Material Category is required.' };
    if (!data.unitId) return { success: false, message: 'Unit of Measurement is required.' };
    if (data.names.length === 0) return { success: false, message: 'Enter at least one Material Name.' };

    const names = data.names.map((n) => n.trim());
    const taken = new Set(rawMaterials.map((m) => m.name.trim().toLowerCase()));
    const nameErrors: Record<number, string> = {};
    names.forEach((name, i) => {
      const key = name.toLowerCase();
      if (!name) nameErrors[i] = 'Material Name is required.';
      else if (name.length < 2) nameErrors[i] = 'Material Name must be at least 2 characters.';
      else if (!/[a-zA-Z]/.test(name)) nameErrors[i] = 'Material Name must contain at least one letter.';
      else if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(name)) nameErrors[i] = 'Material Name contains invalid special characters.';
      else if (taken.has(key)) nameErrors[i] = `A material named "${name}" already exists or is entered twice.`;
      taken.add(key);
    });
    if (Object.keys(nameErrors).length > 0) {
      return { success: false, message: 'Please correct the material names.', nameErrors };
    }

    const lastNum = rawMaterials.reduce((max, r) => {
      const match = r.code.match(/^RM-(\d+)$/i);
      return match ? Math.max(max, parseInt(match[1], 10)) : max;
    }, 0);
    const stamp = Date.now();
    const now = new Date().toISOString();
    const created: RawMaterial[] = names.map((name, i) => ({
      id: `rm-${stamp}-${i}`,
      code: `RM-${String(lastNum + i + 1).padStart(3, '0')}`,
      name,
      categoryId: data.categoryId,
      unitId: data.unitId,
      reorderLevel: data.reorderLevel,
      availableStock: 0,
      reservedQty: 0,
      status: 'Active',
      lastUpdated: now,
      createdAt: now
    }));

    setRawMaterials((prev) => [...created, ...prev]);

    created.forEach((material) => {
      dbWrite(`Create raw material ${material.code}`, () => materialsApi.createRawMaterial(material));
      addAuditLog(
        'RawMaterial',
        material.id,
        `${material.code} (${material.name})`,
        'CREATE',
        'Material registered from Master Data with Opening Stock: 0'
      );
    });

    const message = `${created.length} raw material${created.length === 1 ? '' : 's'} created successfully.`;
    showSuccess('Materials Created', message);
    return { success: true, message };
  }, [rawMaterials, addAuditLog, dbWrite, showSuccess]);

  const updateRawMaterial =useCallback((id: string, data: {
    openingStock?: number;
    name: string;
    categoryId: string;
    description?: string;
    unitId: string;
    reorderLevel: number;
    defaultSupplier?: string;
    storageLocation?: string;
    remarks?: string;
    itemType?: 'GLASS_FIBRE' | null;
  }) => {
    const existing = rawMaterials.find((m) => m.id === id);
    if (!existing) {
      showError('Not Found', 'Material not found.');
      return { success: false, message: 'Material not found' };
    }

    const trimmedName = data.name.trim();
    if (!trimmedName) {
      showError('Validation Failed', 'Material Name is required.');
      return { success: false, message: 'Material Name is required' };
    }
    if (trimmedName.length < 2) {
      showError('Validation Failed', 'Material Name must be at least 2 characters.');
      return { success: false, message: 'Material Name must be at least 2 characters.' };
    }
    if (!/[a-zA-Z]/.test(trimmedName)) {
      showError('Validation Failed', 'Material Name must contain at least one letter.');
      return { success: false, message: 'Material Name must contain at least one letter.' };
    }
    if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedName)) {
      showError('Validation Failed', 'Material Name contains invalid special characters (@, #, $, %, etc.).');
      return { success: false, message: 'Material Name contains invalid special characters.' };
    }

    // Name uniqueness check (excluding self)
    const duplicate = rawMaterials.find(
      (m) => m.id !== id && m.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (duplicate) {
      showError('Duplicate Name', `Another material named "${data.name}" already exists.`);
      return { success: false, message: 'Duplicate name' };
    }

    // Unit immutability check (VM-036 Section 2.3):
    // Unit cannot be changed once the material has stock entries or is used in a recipe
    if (existing.unitId !== data.unitId) {
      const hasLedger = stockLedger.some((l) => l.rawMaterialId === id);
      const isUsedInRecipe = recipes.some((r) => r.items.some((item) => item.rawMaterialId === id));
      if (hasLedger || isUsedInRecipe) {
        showError('Unit Immutable', 'Unit of measurement cannot be modified because stock entries or recipes depend on it.');
        return { success: false, message: 'Unit cannot be changed once stock or recipe entries exist.' };
      }
    }

    const openingQty = data.openingStock && data.openingStock > 0 ? Number(data.openingStock) : 0;
    if (openingQty > 0 && (existing.availableStock > 0 || stockLedger.some((l) => l.rawMaterialId === id))) {
      showError('Opening Stock Not Allowed', 'This material already has stock or stock history. Use Material Receipt.');
      return { success: false, message: 'This material already has stock or stock history.' };
    }

    const updated: RawMaterial = {
      ...existing,
      name: data.name.trim(),
      categoryId: data.categoryId,
      description: data.description?.trim(),
      unitId: data.unitId,
      reorderLevel: Number(data.reorderLevel),
      defaultSupplier: data.defaultSupplier?.trim(),
      storageLocation: data.storageLocation?.trim(),
      remarks: data.remarks?.trim(),
      // undefined = keep, null = not a glass fibre item any more
      itemType: data.itemType === undefined ? existing.itemType : data.itemType === null ? undefined : data.itemType,
      lastUpdated: new Date().toISOString()
    };

    setRawMaterials((prev) =>
      prev.map((m) => (m.id === id ? { ...updated, availableStock: updated.availableStock + openingQty } : m))
    );

    if (openingQty > 0) {
      const openingLedger: StockLedgerEntry = {
        id: 'led-' + Date.now(),
        rawMaterialId: id,
        movementType: 'Opening Stock',
        quantityDelta: openingQty,
        balanceAfter: openingQty,
        unitId: data.unitId,
        referenceType: 'Initial Setup',
        referenceId: 'OPENING',
        reason: 'Initial setup stock registration',
        createdBy: currentUser.name,
        createdAt: new Date().toISOString()
      };
      setStockLedger((prev) => [openingLedger, ...prev]);
    }

    if (openingQty > 0) {
      // one database call, so the details and the stock are saved together or not at all
      dbWrite(`Set opening stock for ${updated.code}`, () =>
        materialsApi.setOpeningStock(updated, openingQty, currentUser.name)
      );
    } else {
      dbWrite(`Update raw material ${updated.code}`, () =>
        materialsApi.updateRawMaterial(
          id,
          existing.itemType !== undefined && updated.itemType === undefined
            ? { ...updated, itemType: null as unknown as undefined } // clears the column
            : updated
        )
      );
    }

    addAuditLog(
      'RawMaterial',
      id,
      `${updated.code} (${updated.name})`,
      'UPDATE',
      `Material attributes updated by ${currentUser.name}`
    );

    showSuccess('Material Updated', `Details for ${updated.code} updated successfully.`);
    return { success: true, message: 'Updated successfully' };
  }, [rawMaterials, stockLedger, recipes, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const toggleRawMaterialStatus = useCallback((id: string) => {
    const material = rawMaterials.find((m) => m.id === id);
    if (!material) return { success: false, message: 'Material not found' };

    const newStatus = material.status === 'Active' ? 'Inactive' : 'Active';

    // Business Rule: A raw material used in an Active Recipe cannot be made Inactive (VM-036 Section 2.7)
    if (newStatus === 'Inactive') {
      const activeRecipesUsingMaterial = recipes.filter(
        (r) => r.status === 'Active' && r.items.some((item) => item.rawMaterialId === id)
      );

      if (activeRecipesUsingMaterial.length > 0) {
        const recipeNames = activeRecipesUsingMaterial
          .map((r) => {
            const grade = grades.find((g) => g.id === r.gradeId);
            return `${r.id} (${grade?.name || 'Unknown Grade'})`;
          })
          .join(', ');

        showError(
          'Deactivation Blocked',
          `Cannot deactivate ${material.code}: It is used in ${activeRecipesUsingMaterial.length} Active Recipe(s) [${recipeNames}]. Update the recipe first.`
        );
        return { 
          success: false, 
          message: `Cannot deactivate: material is used in Active Recipes: ${recipeNames}` 
        };
      }
    }

    const updated: RawMaterial = {
      ...material,
      status: newStatus,
      lastUpdated: new Date().toISOString()
    };

    setRawMaterials((prev) => prev.map((m) => (m.id === id ? updated : m)));

    dbWrite(`Change status of ${material.code}`, () => materialsApi.updateRawMaterial(id, { status: newStatus }));

    addAuditLog(
      'RawMaterial',
      id,
      `${material.code} (${material.name})`,
      newStatus === 'Active' ? 'ACTIVATE' : 'DEACTIVATE',
      `Status changed to ${newStatus}`
    );

    showSuccess('Status Changed', `${material.code} is now ${newStatus}.`);
    return { success: true, message: `Status changed to ${newStatus}` };
  }, [rawMaterials, recipes, grades, addAuditLog, dbWrite, showError, showSuccess]);

  const recordStockAdjustment = useCallback((params: {
    rawMaterialId: string;
    adjustmentDelta: number;
    reason: string;
    referenceId?: string;
  }) => {
    const material = rawMaterials.find((m) => m.id === params.rawMaterialId);
    if (!material) return { success: false, message: 'Material not found' };

    if (!params.reason.trim()) {
      showError('Validation Error', 'A mandatory reason is required for any Stock Adjustment.');
      return { success: false, message: 'Adjustment reason is required' };
    }

    const newStock = material.availableStock + params.adjustmentDelta;
    if (newStock < 0) {
      showError('Stock Safety Violation', `Cannot adjust stock below zero. Current: ${material.availableStock}, delta: ${params.adjustmentDelta}.`);
      return { success: false, message: 'Stock cannot go below zero' };
    }

    const updatedMaterial: RawMaterial = {
      ...material,
      availableStock: newStock,
      lastUpdated: new Date().toISOString()
    };

    const ledgerEntry: StockLedgerEntry = {
      id: 'led-' + Date.now(),
      rawMaterialId: material.id,
      movementType: 'Stock Adjustment',
      quantityDelta: params.adjustmentDelta,
      balanceAfter: newStock,
      unitId: material.unitId,
      referenceType: 'Stock Audit / Adjustment',
      referenceId: params.referenceId || 'ADJ-' + Date.now().toString().slice(-4),
      reason: params.reason.trim(),
      createdBy: currentUser.name,
      createdAt: new Date().toISOString()
    };

    setRawMaterials((prev) => prev.map((m) => (m.id === material.id ? updatedMaterial : m)));
    setStockLedger((prev) => [ledgerEntry, ...prev]);

    // Atomic PostgreSQL Stored Procedure Transaction with Row Locks
    dbWrite(`Stock adjustment for ${material.code}`, () =>
      materialsApi.recordStockAdjustment({
        rawMaterialId: material.id,
        adjustmentDelta: params.adjustmentDelta,
        reason: params.reason.trim(),
        referenceId: ledgerEntry.referenceId,
        userName: currentUser.name,
        userRole: currentUser.role
      })
    );

    addAuditLog(
      'Stock',
      material.id,
      `${material.code} (${material.name})`,
      'STOCK_ADJUSTMENT',
      `Stock adjusted by ${params.adjustmentDelta > 0 ? '+' : ''}${params.adjustmentDelta}. Reason: ${params.reason}. New balance: ${newStock}`
    );

    showSuccess('Stock Adjusted', `Stock for ${material.code} updated to ${newStock}.`);
    return { success: true, message: 'Stock adjusted successfully' };
  }, [rawMaterials, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  // ==========================================
  // RAW MATERIAL RECEIPT ACTIONS
  // ==========================================

  const createRawMaterialReceipt = useCallback((data: {
    receiptDate?: string;
    supplierName: string;
    supplierInvoiceNo: string;
    vehicleNo?: string;
    storageLocation?: string;
    materialCategoryId?: string;
    remarks?: string;
    status?: 'Draft' | 'Approved';
    items: {
      rawMaterialId: string;
      unitId?: string;
      receivedQty: number;
      rejectedQty?: number;
      supplierLotNo?: string;
      remarks?: string;
    }[];
  }) => {
    if (!data.supplierName || !data.supplierName.trim()) {
      showError('Validation Error', 'Supplier Name is mandatory.');
      return { success: false, message: 'Supplier Name is mandatory' };
    }
    const trimmedInvoice = data.supplierInvoiceNo?.trim() || '';
    if (!trimmedInvoice) {
      showError('Validation Error', 'Supplier Invoice / Challan No is mandatory.');
      return { success: false, message: 'Supplier Invoice / Challan No is mandatory' };
    }
    if (trimmedInvoice.length < 2) {
      showError('Validation Error', 'Supplier Invoice / Challan No must be at least 2 characters.');
      return { success: false, message: 'Supplier Invoice / Challan No must be at least 2 characters.' };
    }
    if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedInvoice)) {
      showError('Validation Error', 'Supplier Invoice / Challan No contains invalid special characters (@, #, $, %, etc.).');
      return { success: false, message: 'Supplier Invoice / Challan No contains invalid special characters.' };
    }

    if (data.vehicleNo && data.vehicleNo.trim() && /[@#$%^&*()_+={}\[\]|\\<>]/.test(data.vehicleNo.trim())) {
      showError('Validation Error', 'Vehicle No contains invalid special characters.');
      return { success: false, message: 'Vehicle No contains invalid special characters.' };
    }

    // a saved location is always allowed (names may contain brackets); only other text is checked
    if (data.storageLocation && data.storageLocation.trim() && !storageLocations.some((l) => l.name === data.storageLocation?.trim()) && /[@#$%^&*()_+={}\[\]|\\<>]/.test(data.storageLocation.trim())) {
      showError('Validation Error', 'Storage Location contains invalid special characters.');
      return { success: false, message: 'Storage Location contains invalid special characters.' };
    }
    const today = todayLocal();
    const rcptDate = data.receiptDate || today;
    if (rcptDate > today) {
      showError('Validation Error', 'Receipt Date cannot be in the future.');
      return { success: false, message: 'Receipt Date cannot be in the future' };
    }

    if (!data.items || data.items.length === 0) {
      showError('Validation Error', 'A Receipt must have at least one Raw Material.');
      return { success: false, message: 'A Receipt must have at least one Raw Material' };
    }

    const matIds = data.items.map((i) => i.rawMaterialId);
    if (new Set(matIds).size !== matIds.length) {
      showError('Validation Error', 'The same Raw Material cannot be added twice in one receipt.');
      return { success: false, message: 'Duplicate material in receipt' };
    }

    const lotNos = assignLotNos(rawMaterialReceipts, matIds);
    const processedItems: RawMaterialReceiptItem[] = [];
    for (const it of data.items) {
      const rm = rawMaterials.find((m) => m.id === it.rawMaterialId);
      if (!rm) {
        showError('Validation Error', 'Selected Raw Material not found.');
        return { success: false, message: 'Raw Material not found' };
      }
      if (rm.status !== 'Active') {
        showError('Validation Error', `Material "${rm.name}" is Inactive. Only Active Raw Materials can be received.`);
        return { success: false, message: 'Material is inactive' };
      }
      if (!it.receivedQty || it.receivedQty <= 0) {
        showError('Validation Error', `Received Quantity for "${rm.name}" must be greater than zero.`);
        return { success: false, message: 'Received Quantity must be greater than zero' };
      }
      const rejQty = it.rejectedQty || 0;
      if (rejQty < 0) {
        showError('Validation Error', 'Rejected Quantity cannot be negative.');
        return { success: false, message: 'Rejected Quantity cannot be negative' };
      }
      if (rejQty > it.receivedQty) {
        showError('Validation Error', `Rejected Quantity (${rejQty}) cannot be more than Received Quantity (${it.receivedQty}).`);
        return { success: false, message: 'Rejected Quantity cannot exceed Received Quantity' };
      }

      const targetUnit = unitsMap.get(rm.unitId);
      const selectedUnit = it.unitId ? unitsMap.get(it.unitId) : targetUnit;
      let factor = 1;
      if (targetUnit && selectedUnit && targetUnit.id !== selectedUnit.id && targetUnit.family === selectedUnit.family) {
        factor = selectedUnit.factorToBase / targetUnit.factorToBase;
      }

      const convertedReceived = Math.round((it.receivedQty * factor) * 1000) / 1000;
      const convertedRejected = Math.round((rejQty * factor) * 1000) / 1000;
      const approvedQty = Math.round((convertedReceived - convertedRejected) * 1000) / 1000;

      processedItems.push({
        id: `rcpti-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        rawMaterialId: rm.id,
        rawMaterialCode: rm.code,
        rawMaterialName: rm.name,
        unitId: rm.unitId,
        unit: targetUnit?.shortCode || 'KG',
        receivedQty: convertedReceived,
        rejectedQty: convertedRejected,
        approvedQty,
        lotNo: lotNos[processedItems.length],
        supplierLotNo: it.supplierLotNo?.trim() || undefined,
        remarks: it.remarks?.trim() || undefined
      });
    }

    const existingNumeric = rawMaterialReceipts
      .map((r) => {
        const match = r.receiptNo.match(/^MR-(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n));
    const nextSeq = (existingNumeric.length > 0 ? Math.max(...existingNumeric) : 0) + 1;
    const receiptNo = `MR-${String(nextSeq).padStart(3, '0')}`;
    const now = new Date().toISOString();
    const initStatus = data.status || 'Draft';

    const newReceipt: RawMaterialReceipt = {
      id: `rcpt-${Date.now()}`,
      receiptNo,
      receiptDate: rcptDate,
      supplierName: data.supplierName.trim(),
      supplierInvoiceNo: data.supplierInvoiceNo.trim(),
      vehicleNo: data.vehicleNo?.trim() || undefined,
      storageLocation: data.storageLocation?.trim() || undefined,
      materialCategoryId: data.materialCategoryId || undefined,
      remarks: data.remarks?.trim() || undefined,
      status: initStatus,
      items: processedItems,
      approvedBy: initStatus === 'Approved' ? currentUser.name : undefined,
      approvedAt: initStatus === 'Approved' ? now : undefined,
      createdBy: currentUser.name,
      createdAt: now,
      lastUpdated: now
    };

    setRawMaterialReceipts((prev) => [newReceipt, ...prev]);

    dbWrite(`Save receipt ${receiptNo}`, async () => {
      await receiptsApi.createReceipt(newReceipt);
      if (initStatus === 'Approved') {
        for (const it of processedItems) {
          await materialsApi.recordStockMovement({
            rawMaterialId: it.rawMaterialId,
            delta: it.approvedQty,
            movementType: 'Material Receipt',
            referenceType: 'Material Receipt',
            referenceId: receiptNo,
            reason: `Receipt from ${newReceipt.supplierName} (Invoice/Challan: ${newReceipt.supplierInvoiceNo})`,
            userName: currentUser.name,
            userRole: currentUser.role
          });
        }
      }
    });

    if (initStatus === 'Approved') {
      processedItems.forEach((it) => {
        const rm = rawMaterials.find((m) => m.id === it.rawMaterialId);
        const currentStock = rm ? rm.availableStock : 0;
        const newStock = currentStock + it.approvedQty;

        setRawMaterials((prev) =>
          prev.map((m) =>
            m.id === it.rawMaterialId ? { ...m, availableStock: m.availableStock + it.approvedQty, lastUpdated: now } : m
          )
        );

        const ledgerEntry: StockLedgerEntry = {
          id: `led-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          rawMaterialId: it.rawMaterialId,
          movementType: 'Material Receipt',
          quantityDelta: it.approvedQty,
          balanceAfter: newStock,
          unitId: it.unitId,
          referenceType: 'Material Receipt',
          referenceId: receiptNo,
          reason: `Receipt from ${data.supplierName.trim()} (Invoice/Challan: ${data.supplierInvoiceNo.trim()})`,
          createdBy: currentUser.name,
          createdAt: now
        };
        setStockLedger((prev) => [ledgerEntry, ...prev]);
      });

      addAuditLog('RawMaterialReceipt', newReceipt.id, receiptNo, 'APPROVE_RECEIPT', `Recorded and approved Material Receipt ${receiptNo}`);
      showSuccess('Receipt Approved', `Material Receipt ${receiptNo} recorded and stock updated.`);
    } else {
      addAuditLog('RawMaterialReceipt', newReceipt.id, receiptNo, 'CREATE', `Recorded draft Material Receipt ${receiptNo}`);
      showSuccess('Draft Saved', `Material Receipt ${receiptNo} saved as Draft (Stock is not changed until approved).`);
    }

    return { success: true, message: 'Receipt created', receipt: newReceipt };
  }, [rawMaterials, rawMaterialReceipts, storageLocations, unitsMap, currentUser, addAuditLog, showError, showSuccess]);

  const updateRawMaterialReceipt = useCallback((id: string, data: {
    receiptDate?: string;
    supplierName: string;
    supplierInvoiceNo: string;
    vehicleNo?: string;
    storageLocation?: string;
    materialCategoryId?: string;
    remarks?: string;
    items?: {
      rawMaterialId: string;
      unitId?: string;
      receivedQty: number;
      rejectedQty?: number;
      supplierLotNo?: string;
      remarks?: string;
    }[];
  }) => {
    const rcpt = rawMaterialReceipts.find((r) => r.id === id);
    if (!rcpt) {
      showError('Error', 'Receipt not found.');
      return { success: false, message: 'Receipt not found' };
    }
    if (rcpt.status !== 'Draft') {
      showError('Action Denied', 'An Approved or Cancelled receipt cannot be edited.');
      return { success: false, message: 'Cannot edit non-draft receipt' };
    }

    if (!data.supplierName || !data.supplierName.trim()) {
      showError('Validation Error', 'Supplier Name is mandatory.');
      return { success: false, message: 'Supplier Name is mandatory' };
    }
    const trimmedInvoice = data.supplierInvoiceNo?.trim() || '';
    if (!trimmedInvoice) {
      showError('Validation Error', 'Supplier Invoice / Challan No is mandatory.');
      return { success: false, message: 'Supplier Invoice / Challan No is mandatory' };
    }
    if (trimmedInvoice.length < 2) {
      showError('Validation Error', 'Supplier Invoice / Challan No must be at least 2 characters.');
      return { success: false, message: 'Supplier Invoice / Challan No must be at least 2 characters.' };
    }
    if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedInvoice)) {
      showError('Validation Error', 'Supplier Invoice / Challan No contains invalid special characters (@, #, $, %, etc.).');
      return { success: false, message: 'Supplier Invoice / Challan No contains invalid special characters.' };
    }

    if (data.vehicleNo && data.vehicleNo.trim() && /[@#$%^&*()_+={}\[\]|\\<>]/.test(data.vehicleNo.trim())) {
      showError('Validation Error', 'Vehicle No contains invalid special characters.');
      return { success: false, message: 'Vehicle No contains invalid special characters.' };
    }

    // a saved location is always allowed (names may contain brackets); only other text is checked
    if (data.storageLocation && data.storageLocation.trim() && !storageLocations.some((l) => l.name === data.storageLocation?.trim()) && /[@#$%^&*()_+={}\[\]|\\<>]/.test(data.storageLocation.trim())) {
      showError('Validation Error', 'Storage Location contains invalid special characters.');
      return { success: false, message: 'Storage Location contains invalid special characters.' };
    }
    const today = todayLocal();
    const rcptDate = data.receiptDate || rcpt.receiptDate;
    if (rcptDate > today) {
      showError('Validation Error', 'Receipt Date cannot be in the future.');
      return { success: false, message: 'Receipt Date cannot be in the future' };
    }

    let processedItems = rcpt.items;
    if (data.items) {
      if (data.items.length === 0) {
        showError('Validation Error', 'A Receipt must have at least one Raw Material.');
        return { success: false, message: 'A Receipt must have at least one Raw Material' };
      }
      const matIds = data.items.map((i) => i.rawMaterialId);
      if (new Set(matIds).size !== matIds.length) {
        showError('Validation Error', 'The same Raw Material cannot be added twice in one receipt.');
        return { success: false, message: 'Duplicate material in receipt' };
      }

      const lotNos = assignLotNos(rawMaterialReceipts, matIds, rcpt.items);
      processedItems = data.items.map((it, idx) => {
        const rm = rawMaterials.find((m) => m.id === it.rawMaterialId);
        const targetUnit = unitsMap.get(rm?.unitId || '');
        const selectedUnit = it.unitId ? unitsMap.get(it.unitId) : targetUnit;
        let factor = 1;
        if (targetUnit && selectedUnit && targetUnit.id !== selectedUnit.id && targetUnit.family === selectedUnit.family) {
          factor = selectedUnit.factorToBase / targetUnit.factorToBase;
        }
        const rejQty = it.rejectedQty || 0;
        const convertedReceived = Math.round((it.receivedQty * factor) * 1000) / 1000;
        const convertedRejected = Math.round((rejQty * factor) * 1000) / 1000;
        const approvedQty = Math.round((convertedReceived - convertedRejected) * 1000) / 1000;

        return {
          id: `rcpti-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          rawMaterialId: it.rawMaterialId,
          rawMaterialCode: rm?.code || 'RM',
          rawMaterialName: rm?.name || 'Raw Material',
          unitId: rm?.unitId || 'unit-kg',
          unit: targetUnit?.shortCode || 'KG',
          receivedQty: convertedReceived,
          rejectedQty: convertedRejected,
          approvedQty,
          lotNo: lotNos[idx],
          supplierLotNo: it.supplierLotNo?.trim() || undefined,
          remarks: it.remarks?.trim() || undefined
        };
      });
    }

    const now = new Date().toISOString();
    const updated: RawMaterialReceipt = {
      ...rcpt,
      receiptDate: rcptDate,
      supplierName: data.supplierName.trim(),
      supplierInvoiceNo: data.supplierInvoiceNo.trim(),
      vehicleNo: data.vehicleNo?.trim() || undefined,
      storageLocation: data.storageLocation?.trim() || undefined,
      materialCategoryId: data.materialCategoryId || (rcpt.materialCategoryId ? '' : undefined),
      remarks: data.remarks?.trim() || undefined,
      items: processedItems,
      lastUpdated: now
    };

    setRawMaterialReceipts((prev) => prev.map((r) => (r.id === id ? updated : r)));
    dbWrite(`Update draft receipt ${updated.receiptNo}`, () => receiptsApi.updateDraftReceipt(updated));
    addAuditLog('RawMaterialReceipt', updated.id, updated.receiptNo, 'UPDATE', `Updated draft receipt ${updated.receiptNo}`);
    showSuccess('Receipt Updated', `Material Receipt ${updated.receiptNo} updated successfully.`);
    return { success: true, message: 'Receipt updated', receipt: updated };
  }, [rawMaterialReceipts, rawMaterials, storageLocations, unitsMap, currentUser, addAuditLog, showError, showSuccess]);

  const approveRawMaterialReceipt = useCallback((id: string) => {
    const rcpt = rawMaterialReceipts.find((r) => r.id === id);
    if (!rcpt) {
      showError('Error', 'Receipt not found.');
      return { success: false, message: 'Receipt not found' };
    }
    if (rcpt.status !== 'Draft') {
      showError('Action Denied', `Receipt is already ${rcpt.status}. Only Draft receipts can be approved.`);
      return { success: false, message: 'Only Draft receipts can be approved' };
    }

    const now = new Date().toISOString();

    rcpt.items.forEach((it) => {
      const rm = rawMaterials.find((m) => m.id === it.rawMaterialId);
      const currentStock = rm ? rm.availableStock : 0;
      const newStock = currentStock + it.approvedQty;

      setRawMaterials((prev) =>
        prev.map((m) =>
          m.id === it.rawMaterialId ? { ...m, availableStock: m.availableStock + it.approvedQty, lastUpdated: now } : m
        )
      );

      const ledgerEntry: StockLedgerEntry = {
        id: `led-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        rawMaterialId: it.rawMaterialId,
        movementType: 'Material Receipt',
        quantityDelta: it.approvedQty,
        balanceAfter: newStock,
        unitId: it.unitId,
        referenceType: 'Material Receipt',
        referenceId: rcpt.receiptNo,
        reason: `Receipt from ${rcpt.supplierName} (Challan: ${rcpt.supplierInvoiceNo})`,
        createdBy: currentUser.name,
        createdAt: now
      };
      setStockLedger((prev) => [ledgerEntry, ...prev]);
    });

    const updated: RawMaterialReceipt = {
      ...rcpt,
      status: 'Approved',
      approvedBy: currentUser.name,
      approvedAt: now,
      lastUpdated: now
    };

    setRawMaterialReceipts((prev) => prev.map((r) => (r.id === id ? updated : r)));
    dbWrite(`Approve receipt ${rcpt.receiptNo}`, async () => {
      await receiptsApi.setReceiptStatus(rcpt.id, {
        status: 'Approved',
        approvedBy: currentUser.name,
        approvedAt: now
      });
      for (const it of rcpt.items) {
        await materialsApi.recordStockMovement({
          rawMaterialId: it.rawMaterialId,
          delta: it.approvedQty,
          movementType: 'Material Receipt',
          referenceType: 'Material Receipt',
          referenceId: rcpt.receiptNo,
          reason: `Receipt from ${rcpt.supplierName} (Challan: ${rcpt.supplierInvoiceNo})`,
          userName: currentUser.name,
          userRole: currentUser.role
        });
      }
    });
    addAuditLog('RawMaterialReceipt', rcpt.id, rcpt.receiptNo, 'APPROVE_RECEIPT', `Approved RM Receipt ${rcpt.receiptNo}`);
    showSuccess('Receipt Approved', `Receipt ${rcpt.receiptNo} approved. Raw Material stock increased.`);
    return { success: true, message: 'Receipt approved' };
  }, [rawMaterialReceipts, rawMaterials, currentUser, addAuditLog, showError, showSuccess]);

  const cancelRawMaterialReceipt = useCallback((id: string, reason?: string) => {
    const rcpt = rawMaterialReceipts.find((r) => r.id === id);
    if (!rcpt) {
      showError('Error', 'Receipt not found.');
      return { success: false, message: 'Receipt not found' };
    }
    if (rcpt.status === 'Cancelled') {
      showError('Error', 'Receipt is already cancelled.');
      return { success: false, message: 'Already cancelled' };
    }

    const now = new Date().toISOString();

    if (rcpt.status === 'Draft') {
      const updated: RawMaterialReceipt = {
        ...rcpt,
        status: 'Cancelled',
        cancelledReason: reason?.trim() || 'User cancelled draft',
        cancelledBy: currentUser.name,
        cancelledAt: now,
        lastUpdated: now
      };
      setRawMaterialReceipts((prev) => prev.map((r) => (r.id === id ? updated : r)));
      dbWrite(`Cancel draft receipt ${rcpt.receiptNo}`, () =>
        receiptsApi.setReceiptStatus(rcpt.id, {
          status: 'Cancelled',
          cancelledReason: updated.cancelledReason,
          cancelledBy: currentUser.name,
          cancelledAt: now
        })
      );
      addAuditLog('RawMaterialReceipt', rcpt.id, rcpt.receiptNo, 'CANCEL_RECEIPT', `Cancelled draft receipt ${rcpt.receiptNo}`);
      showWarning('Receipt Cancelled', `Draft Receipt ${rcpt.receiptNo} has been cancelled.`);
      return { success: true, message: 'Draft cancelled' };
    }

    if (rcpt.status === 'Approved') {
      if (currentUser.role !== 'Admin') {
        showError('Action Denied', 'An Approved receipt can be cancelled only by an Administrator with a reason.');
        return { success: false, message: 'Admin role required' };
      }
      if (!reason || !reason.trim()) {
        showError('Validation Error', 'A cancellation reason is mandatory when cancelling an Approved receipt.');
        return { success: false, message: 'Reason required' };
      }

      const lotsOfReceipt = new Set(rcpt.items.map((i) => i.lotNo).filter(Boolean));
      const usedIn = batches.filter((b) => b.materialIssues.some((i) => i.lotNo && lotsOfReceipt.has(i.lotNo)));
      if (usedIn.length > 0) {
        showError(
          'Cancellation Blocked',
          `Cannot cancel Receipt ${rcpt.receiptNo}: its lot has been issued to Batch ${usedIn.map((b) => b.batchNo).join(', ')}.`
        );
        return { success: false, message: 'Lot already issued to a batch' };
      }

      for (const it of rcpt.items) {
        const rm = rawMaterials.find((m) => m.id === it.rawMaterialId);
        const currentStock = rm ? rm.availableStock : 0;
        if (currentStock < it.approvedQty) {
          showError(
            'Cancellation Blocked',
            `Cannot cancel Receipt ${rcpt.receiptNo}: Deducting ${it.approvedQty} ${it.unit} of "${it.rawMaterialName}" would result in negative available stock (${currentStock - it.approvedQty} ${it.unit}). Material has already been consumed in production.`
          );
          return { success: false, message: 'Would result in negative stock' };
        }
      }

      rcpt.items.forEach((it) => {
        const rm = rawMaterials.find((m) => m.id === it.rawMaterialId);
        const currentStock = rm ? rm.availableStock : 0;
        const newStock = Math.max(0, currentStock - it.approvedQty);

        setRawMaterials((prev) =>
          prev.map((m) =>
            m.id === it.rawMaterialId
              ? { ...m, availableStock: Math.max(0, m.availableStock - it.approvedQty), lastUpdated: now }
              : m
          )
        );

        const ledgerEntry: StockLedgerEntry = {
          id: `led-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          rawMaterialId: it.rawMaterialId,
          movementType: 'Stock Adjustment',
          quantityDelta: -it.approvedQty,
          balanceAfter: newStock,
          unitId: it.unitId,
          referenceType: 'Receipt Cancellation',
          referenceId: rcpt.receiptNo,
          reason: `Cancellation of Receipt ${rcpt.receiptNo}. Reason: ${reason.trim()}`,
          createdBy: currentUser.name,
          createdAt: now
        };
        setStockLedger((prev) => [ledgerEntry, ...prev]);
      });

      const updated: RawMaterialReceipt = {
        ...rcpt,
        status: 'Cancelled',
        cancelledReason: reason.trim(),
        cancelledBy: currentUser.name,
        cancelledAt: now,
        lastUpdated: now
      };
      setRawMaterialReceipts((prev) => prev.map((r) => (r.id === id ? updated : r)));
      dbWrite(`Cancel approved receipt ${rcpt.receiptNo}`, async () => {
        await receiptsApi.setReceiptStatus(rcpt.id, {
          status: 'Cancelled',
          cancelledReason: reason.trim(),
          cancelledBy: currentUser.name,
          cancelledAt: now
        });
        for (const it of rcpt.items) {
          await materialsApi.recordStockMovement({
            rawMaterialId: it.rawMaterialId,
            delta: -it.approvedQty,
            movementType: 'Stock Adjustment',
            referenceType: 'Receipt Cancellation',
            referenceId: rcpt.receiptNo,
            reason: `Cancellation of Receipt ${rcpt.receiptNo}. Reason: ${reason.trim()}`,
            userName: currentUser.name,
            userRole: currentUser.role
          });
        }
      });
      addAuditLog('RawMaterialReceipt', rcpt.id, rcpt.receiptNo, 'CANCEL_RECEIPT', `Admin cancelled Approved receipt ${rcpt.receiptNo}. Reason: ${reason.trim()}`);
      showWarning('Receipt Cancelled', `Receipt ${rcpt.receiptNo} cancelled and stock reversed.`);
      return { success: true, message: 'Receipt cancelled and stock reversed' };
    }

    return { success: false, message: 'Invalid receipt status' };
  }, [rawMaterialReceipts, rawMaterials, batches, currentUser, addAuditLog, showError, showWarning]);

  // ==========================================
  // GRADE MANAGEMENT
  // ==========================================

  const createGrade = useCallback((data: {
    code?: string;
    name: string;
    categoryId: string;
    unitId: string;
    specifications?: string;
    description?: string;
    imageUrl?: string;
    reorderLevel?: number;
    fillerPercent?: number | null;
    status?: 'Active' | 'Inactive';
  }) => {
    if (!data.name.trim()) {
      showError('Validation Failed', 'Grade Name is required.');
      return { success: false, message: 'Grade Name is required' };
    }
    if (!data.categoryId) {
      showError('Validation Failed', 'Grade Category is required.');
      return { success: false, message: 'Grade Category is required' };
    }
    if (!data.unitId) {
      showError('Validation Failed', 'Unit is required.');
      return { success: false, message: 'Unit is required' };
    }

    const existingName = grades.find(
      (g) => g.name.trim().toLowerCase() === data.name.trim().toLowerCase()
    );
    if (existingName) {
      showError('Duplicate Grade', `A Grade named "${data.name}" already exists.`);
      return { success: false, message: 'Duplicate name' };
    }

    let gradeCode = data.code?.trim().toUpperCase();
    if (!gradeCode) {
      const existingNumeric = grades
        .map((g) => {
          const match = g.code.match(/^GR-(\d+)$/i);
          return match ? parseInt(match[1], 10) : 0;
        })
        .filter((n) => !isNaN(n));
      const nextNum = (existingNumeric.length > 0 ? Math.max(...existingNumeric) : 0) + 1;
      gradeCode = `GR-${String(nextNum).padStart(3, '0')}`;
    }

    const existingCode = grades.find((g) => g.code.toUpperCase() === gradeCode);
    if (existingCode) {
      showError('Duplicate Code', `Grade Code "${gradeCode}" already exists.`);
      return { success: false, message: 'Duplicate code' };
    }

    const newGrade: Grade = {
      id: 'gr-' + Date.now(),
      code: gradeCode,
      name: data.name.trim(),
      categoryId: data.categoryId,
      unitId: data.unitId,
      specifications: data.specifications?.trim(),
      description: data.description?.trim(),
      imageUrl: data.imageUrl?.trim(),
      reorderLevel: data.reorderLevel ? Number(data.reorderLevel) : undefined,
      fillerPercent: data.fillerPercent !== undefined && data.fillerPercent !== null ? Number(data.fillerPercent) : undefined,
      status: data.status || 'Active',
      activeRecipeVersion: undefined, // "Not Available" per VM-036 Section 3.4
      lastUpdated: new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    setGrades((prev) => [newGrade, ...prev]);
    dbWrite(`Create grade ${newGrade.code}`, () => gradesApi.createGrade(newGrade));

    addAuditLog(
      'Grade',
      newGrade.id,
      `${newGrade.code} (${newGrade.name})`,
      'CREATE',
      'Grade registered. Active recipe status set to Not Available.'
    );

    showSuccess('Grade Created', `Grade ${newGrade.code} created successfully.`);
    return { success: true, message: 'Grade created successfully', data: newGrade };
  }, [grades, addAuditLog, showError, showSuccess]);

  const updateGrade = useCallback((id: string, data: {
    name: string;
    categoryId: string;
    unitId: string;
    specifications?: string;
    description?: string;
    imageUrl?: string;
    reorderLevel?: number;
    fillerPercent?: number | null;
    status?: 'Active' | 'Inactive';
  }) => {
    const existing = grades.find((g) => g.id === id);
    if (!existing) return { success: false, message: 'Grade not found' };

    const duplicate = grades.find(
      (g) => g.id !== id && g.name.trim().toLowerCase() === data.name.trim().toLowerCase()
    );
    if (duplicate) {
      showError('Duplicate Name', `Another Grade named "${data.name}" already exists.`);
      return { success: false, message: 'Duplicate name' };
    }

    // Unit immutability check (VM-036 Section 3.6):
    // Unit of a Grade cannot be changed once it is used in any Sales Order / Enquiry, Batch, recipe or stock entry
    if (existing.unitId !== data.unitId) {
      const usedIn: string[] = [];
      if (recipes.some((r) => r.gradeId === id)) usedIn.push('a recipe');
      if (enquiries.some((e) => e.items.some((i) => i.gradeId === id))) usedIn.push('an enquiry');
      if (salesOrders.some((so) => so.items.some((i) => i.gradeId === id))) usedIn.push('a Sales Order');
      if (batches.some((b) => b.gradeId === id)) usedIn.push('a Batch');
      if (gradeStockLedger.some((l) => l.gradeId === id)) usedIn.push('a stock entry');
      if (usedIn.length > 0) {
        showError('Unit Immutable', `Grade unit cannot be changed because the Grade is already used in ${usedIn.join(', ')}.`);
        return { success: false, message: `Unit cannot be changed once used in ${usedIn.join(', ')}.` };
      }
    }

    const updated: Grade = {
      ...existing,
      name: data.name.trim(),
      categoryId: data.categoryId,
      unitId: data.unitId,
      specifications: data.specifications?.trim(),
      description: data.description?.trim(),
      imageUrl: data.imageUrl?.trim(),
      reorderLevel: data.reorderLevel !== undefined ? Number(data.reorderLevel) : undefined,
      // undefined = keep, null = clear, number = set
      fillerPercent:
        data.fillerPercent === undefined
          ? existing.fillerPercent
          : data.fillerPercent === null
            ? undefined
            : Number(data.fillerPercent),
      status: data.status !== undefined ? data.status : existing.status,
      lastUpdated: new Date().toISOString()
    };

    setGrades((prev) => prev.map((g) => (g.id === id ? updated : g)));
    dbWrite(`Update grade ${updated.code}`, () =>
      gradesApi.updateGrade(
        id,
        withNulls(updated, [
          'specifications',
          'description',
          'imageUrl',
          'reorderLevel',
          'activeRecipeVersion',
          // only reset the column when the grade really had a Filler % that was cleared
          ...(existing.fillerPercent !== undefined ? (['fillerPercent'] as (keyof Grade)[]) : [])
        ])
      )
    );

    addAuditLog(
      'Grade',
      id,
      `${updated.code} (${updated.name})`,
      'UPDATE',
      `Grade details modified by ${currentUser.name}`
    );

    showSuccess('Grade Updated', `Grade ${updated.code} updated successfully.`);
    return { success: true, message: 'Grade updated successfully' };
  }, [grades, recipes, enquiries, salesOrders, batches, gradeStockLedger, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const toggleGradeStatus = useCallback((id: string) => {
    const grade = grades.find((g) => g.id === id);
    if (!grade) return { success: false, message: 'Grade not found' };

    const newStatus = grade.status === 'Active' ? 'Inactive' : 'Active';

    const updated: Grade = {
      ...grade,
      status: newStatus,
      lastUpdated: new Date().toISOString()
    };

    setGrades((prev) => prev.map((g) => (g.id === id ? updated : g)));
    dbWrite(`Change status of grade ${grade.code}`, () => gradesApi.updateGrade(id, { status: newStatus }));

    addAuditLog(
      'Grade',
      id,
      `${grade.code} (${grade.name})`,
      newStatus === 'Active' ? 'ACTIVATE' : 'DEACTIVATE',
      `Status toggled to ${newStatus}`
    );

    showSuccess('Status Changed', `Grade ${grade.code} is now ${newStatus}.`);
    return { success: true, message: `Status is now ${newStatus}` };
  }, [grades, addAuditLog, showSuccess]);

  // ==========================================
  // GRADE RECIPE MANAGEMENT
  // ==========================================

  const getRecipesForGrade = useCallback((gradeId: string) => {
    return recipes.filter((r) => r.gradeId === gradeId);
  }, [recipes]);

  const getActiveRecipeForGrade = useCallback((gradeId: string) => {
    return recipes.find((r) => r.gradeId === gradeId && r.status === 'Active');
  }, [recipes]);

  const createRecipe = useCallback((data: {
    gradeId: string;
    baseBatchQuantity: number;
    baseBatchUnitId: string;
    wastagePercent?: number;
    status: 'Draft' | 'Active';
    remarks?: string;
    varianceReason?: string;
    items: Array<{
      rawMaterialId: string;
      quantity: number;
      unitId: string;
      remarks?: string;
    }>;
  }) => {
    const recipePerm = PermissionService.getRecipePermission(currentUser.role);
    if (!recipePerm.canCreate) {
      showError('Permission Denied', 'Your role is not allowed to create recipes.');
      return { success: false, message: 'Permission denied' };
    }
    if (data.status === 'Active' && !recipePerm.canActivateRecipe) {
      showError('Permission Denied', 'Only the Admin can activate a recipe. Save it as a Draft instead.');
      return { success: false, message: 'Only Admin can activate' };
    }

    const grade = grades.find((g) => g.id === data.gradeId);
    if (!grade) {
      showError('Validation Error', 'Selected Grade not found.');
      return { success: false, message: 'Grade not found' };
    }
    if (grade.status !== 'Active') {
      showError('Validation Error', `Grade "${grade.name}" is Inactive. Only Active Grades can have a new recipe.`);
      return { success: false, message: 'Grade is inactive' };
    }

    if (data.baseBatchQuantity <= 0) {
      showError('Validation Error', 'Base Batch Quantity must be greater than zero.');
      return { success: false, message: 'Base batch qty must be > 0' };
    }

    if (!data.items || data.items.length === 0) {
      showError('Validation Error', 'A recipe must contain at least one raw material item.');
      return { success: false, message: 'Recipe requires at least 1 item' };
    }

    // Check duplicate raw materials
    const rawMatIds = new Set<string>();
    for (const item of data.items) {
      if (rawMatIds.has(item.rawMaterialId)) {
        const mat = rawMaterials.find((m) => m.id === item.rawMaterialId);
        showError('Duplicate Item', `The raw material "${mat?.name || item.rawMaterialId}" is listed more than once.`);
        return { success: false, message: 'Duplicate raw material row' };
      }
      rawMatIds.add(item.rawMaterialId);

      if (item.quantity <= 0) {
        showError('Invalid Quantity', 'Every recipe item quantity must be greater than zero.');
        return { success: false, message: 'Item qty must be > 0' };
      }

      const usedMaterial = rawMaterials.find((m) => m.id === item.rawMaterialId);
      if (!usedMaterial || usedMaterial.status !== 'Active') {
        showError('Invalid Material', `Raw material "${usedMaterial?.name || item.rawMaterialId}" is not Active and cannot be used in a recipe.`);
        return { success: false, message: 'Raw material inactive' };
      }
    }

    const existingVersions = recipes
      .filter((r) => r.gradeId === data.gradeId)
      .map((r) => {
        const match = r.version.match(/^V(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n));
    const version = `V${(existingVersions.length > 0 ? Math.max(...existingVersions) : 0) + 1}`;

    const nextRecipeId = makeRecipeId(recipes);

    // Base unit conversion for percentage calculation
    const baseUnit = units.find((u) => u.id === data.baseBatchUnitId);

    const recipeItems: GradeRecipeItem[] = data.items.map((it, idx) => {
      const itemUnit = units.find((u) => u.id === it.unitId) || baseUnit;
      let qtyInBaseUnit = it.quantity;
      if (itemUnit && baseUnit && itemUnit.family === baseUnit.family) {
        qtyInBaseUnit = UnitConversionService.convert(it.quantity, itemUnit, baseUnit);
      }
      const pct = (qtyInBaseUnit / data.baseBatchQuantity) * 100;

      return {
        id: `item-${Date.now()}-${idx}`,
        recipeId: nextRecipeId,
        rawMaterialId: it.rawMaterialId,
        quantity: it.quantity,
        unitId: it.unitId,
        percentageOfBatch: round3(pct),
        remarks: it.remarks
      };
    });

    const newRecipe: GradeRecipe = {
      id: nextRecipeId,
      gradeId: data.gradeId,
      version,
      baseBatchQuantity: data.baseBatchQuantity,
      baseBatchUnitId: data.baseBatchUnitId,
      wastagePercent: data.wastagePercent || 0,
      status: data.status,
      remarks: data.remarks?.trim(),
      varianceReason: data.varianceReason?.trim(),
      items: recipeItems,
      createdBy: currentUser.name,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // If status is Active:
    // Atomic activation: the previous ACTIVE recipe of this grade becomes Inactive (VM-036 Section 4.7).
    // Draft recipes are left alone.
    const previouslyActiveIds = recipes
      .filter((r) => r.gradeId === data.gradeId && r.status === 'Active')
      .map((r) => r.id);
    if (data.status === 'Active') {
      setRecipes((prev) => [
        newRecipe,
        ...prev.map((r) =>
          r.gradeId === data.gradeId && r.status === 'Active' ? { ...r, status: 'Inactive' as const } : r
        )
      ]);

      // Update Grade active recipe version
      setGrades((prev) =>
        prev.map((g) => (g.id === data.gradeId ? { ...g, activeRecipeVersion: version, lastUpdated: new Date().toISOString() } : g))
      );

      addAuditLog(
        'GradeRecipe',
        newRecipe.id,
        `${newRecipe.id} (${version}) for ${grade.name}`,
        'ACTIVATE',
        `Recipe version ${version} created and ACTIVATED. Previous active recipes retired.`
      );
    } else {
      setRecipes((prev) => [newRecipe, ...prev]);

      addAuditLog(
        'GradeRecipe',
        newRecipe.id,
        `${newRecipe.id} (${version}) for ${grade.name}`,
        'CREATE',
        `Draft recipe version ${version} created.`
      );
    }

    dbWrite(`Save recipe ${newRecipe.id}`, async () => {
      if (data.status === 'Active') {
        for (const rid of previouslyActiveIds) await recipesApi.updateRecipeStatus(rid, 'Inactive');
      }
      await recipesApi.createRecipe(newRecipe, recipeItems);
      if (data.status === 'Active') await gradesApi.updateGrade(data.gradeId, { activeRecipeVersion: version });
    });

    showSuccess('Recipe Saved', `Recipe ${newRecipe.id} (${version}) saved successfully as ${data.status}.`);
    return { success: true, message: 'Recipe created successfully', recipe: newRecipe };
  }, [grades, rawMaterials, recipes, units, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const editRecipe = useCallback((recipeId: string, data: {
    baseBatchQuantity: number;
    baseBatchUnitId: string;
    wastagePercent?: number;
    status: 'Draft' | 'Active';
    remarks?: string;
    varianceReason?: string;
    items: Array<{
      rawMaterialId: string;
      quantity: number;
      unitId: string;
      remarks?: string;
    }>;
  }) => {
    const existingRecipe = recipes.find((r) => r.id === recipeId);
    if (existingRecipe?.formulaType === 'F1F2') {
      showError('Use the Formulation editor', 'A formulation (F1/F2) is changed in the Formulation editor, not as a classic recipe.');
      return { success: false, message: 'Use the Formulation editor' };
    }
    if (!existingRecipe) {
      showError('Not Found', 'Recipe not found.');
      return { success: false, message: 'Recipe not found' };
    }

    const editPerm = PermissionService.getRecipePermission(currentUser.role);
    if (!editPerm.canEdit) {
      showError('Permission Denied', 'Your role is not allowed to edit recipes.');
      return { success: false, message: 'Permission denied' };
    }
    if (data.status === 'Active' && !editPerm.canActivateRecipe) {
      showError('Permission Denied', 'Only the Admin can activate a recipe. Save it as a Draft instead.');
      return { success: false, message: 'Only Admin can activate' };
    }

    const grade = grades.find((g) => g.id === existingRecipe.gradeId);
    if (!grade) return { success: false, message: 'Grade not found' };

    // VM-036 Section 4.6: an Inactive recipe is retired history and must never be rewritten.
    if (existingRecipe.status === 'Inactive') {
      showError(
        'Recipe is Inactive',
        'An Inactive recipe is kept for history and cannot be edited. Create a new version from the Active recipe instead.'
      );
      return { success: false, message: 'Inactive recipes cannot be edited' };
    }

    // VM-036 Section 4.6 & VM-036-TECH Section 6.3 Rule:
    // Editing an Active recipe does NOT overwrite historical version!
    // It creates a NEW version (e.g. V2, V3) and preserves the old one.
    if (existingRecipe.status === 'Active') {
      const existingVersions = recipes
        .filter((r) => r.gradeId === existingRecipe.gradeId)
        .map((r) => {
          const match = r.version.match(/^V(\d+)$/i);
          return match ? parseInt(match[1], 10) : 0;
        })
        .filter((n) => !isNaN(n));
      const currentVersionNum = parseInt(existingRecipe.version.replace('V', ''), 10) || 1;
      const newVersion = `V${Math.max(currentVersionNum, ...existingVersions) + 1}`;

      const newRecipeId = makeRecipeId(recipes);

      const baseUnit = units.find((u) => u.id === data.baseBatchUnitId);
      const recipeItems: GradeRecipeItem[] = data.items.map((it, idx) => {
        const itemUnit = units.find((u) => u.id === it.unitId) || baseUnit;
        let qtyInBaseUnit = it.quantity;
        if (itemUnit && baseUnit && itemUnit.family === baseUnit.family) {
          qtyInBaseUnit = UnitConversionService.convert(it.quantity, itemUnit, baseUnit);
        }
        const pct = (qtyInBaseUnit / data.baseBatchQuantity) * 100;

        return {
          id: `item-${Date.now()}-${idx}`,
          recipeId: newRecipeId,
          rawMaterialId: it.rawMaterialId,
          quantity: it.quantity,
          unitId: it.unitId,
          percentageOfBatch: round3(pct),
          remarks: it.remarks
        };
      });

      const newVersionRecipe: GradeRecipe = {
        id: newRecipeId,
        gradeId: existingRecipe.gradeId,
        version: newVersion,
        baseBatchQuantity: data.baseBatchQuantity,
        baseBatchUnitId: data.baseBatchUnitId,
        wastagePercent: data.wastagePercent || 0,
        status: data.status,
        remarks: data.remarks?.trim(),
        varianceReason: data.varianceReason?.trim(),
        items: recipeItems,
        createdBy: currentUser.name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      if (data.status === 'Active') {
        // Atomic switch: previous ACTIVE recipe becomes Inactive (Drafts are left alone)
        setRecipes((prev) => [
          newVersionRecipe,
          ...prev.map((r) =>
            r.gradeId === existingRecipe.gradeId && r.status === 'Active'
              ? { ...r, status: 'Inactive' as const }
              : r
          )
        ]);

        setGrades((prev) =>
          prev.map((g) =>
            g.id === existingRecipe.gradeId
              ? { ...g, activeRecipeVersion: newVersion, lastUpdated: new Date().toISOString() }
              : g
          )
        );

        addAuditLog(
          'GradeRecipe',
          newVersionRecipe.id,
          `${newVersionRecipe.id} (${newVersion}) for ${grade.name}`,
          'VERSION_INCREMENT',
          `New version ${newVersion} created from ${existingRecipe.version} and ACTIVATED. Historical version preserved.`
        );
      } else {
        setRecipes((prev) => [newVersionRecipe, ...prev]);

        addAuditLog(
          'GradeRecipe',
          newVersionRecipe.id,
          `${newVersionRecipe.id} (${newVersion}) for ${grade.name}`,
          'VERSION_INCREMENT',
          `New draft version ${newVersion} created from ${existingRecipe.version}. Old active recipe retained.`
        );
      }

      dbWrite(`Save recipe ${newVersionRecipe.id}`, async () => {
        if (data.status === 'Active') await recipesApi.updateRecipeStatus(existingRecipe.id, 'Inactive');
        await recipesApi.createRecipe(newVersionRecipe, recipeItems);
        if (data.status === 'Active') {
          await gradesApi.updateGrade(existingRecipe.gradeId, { activeRecipeVersion: newVersion });
        }
      });

      showSuccess(
        'New Version Created',
        `Active recipe preserved in history. New version ${newVersion} created successfully.`
      );
      return { success: true, message: 'New version created', recipe: newVersionRecipe };
    } else {
      // If editing a Draft recipe, update in-place
      const baseUnit = units.find((u) => u.id === data.baseBatchUnitId);
      const recipeItems: GradeRecipeItem[] = data.items.map((it, idx) => {
        const itemUnit = units.find((u) => u.id === it.unitId) || baseUnit;
        let qtyInBaseUnit = it.quantity;
        if (itemUnit && baseUnit && itemUnit.family === baseUnit.family) {
          qtyInBaseUnit = UnitConversionService.convert(it.quantity, itemUnit, baseUnit);
        }
        const pct = (qtyInBaseUnit / data.baseBatchQuantity) * 100;

        return {
          id: `item-${Date.now()}-${idx}`,
          recipeId: existingRecipe.id,
          rawMaterialId: it.rawMaterialId,
          quantity: it.quantity,
          unitId: it.unitId,
          percentageOfBatch: round3(pct),
          remarks: it.remarks
        };
      });

      const updatedRecipe: GradeRecipe = {
        ...existingRecipe,
        baseBatchQuantity: data.baseBatchQuantity,
        baseBatchUnitId: data.baseBatchUnitId,
        wastagePercent: data.wastagePercent || 0,
        status: data.status,
        remarks: data.remarks?.trim(),
        varianceReason: data.varianceReason?.trim(),
        items: recipeItems,
        updatedAt: new Date().toISOString()
      };

      if (data.status === 'Active') {
        // Atomic activation
        setRecipes((prev) =>
          prev.map((r) => {
            if (r.id === existingRecipe.id) return updatedRecipe;
            if (r.gradeId === existingRecipe.gradeId && r.status === 'Active') {
              return { ...r, status: 'Inactive' as const };
            }
            return r;
          })
        );

        setGrades((prev) =>
          prev.map((g) =>
            g.id === existingRecipe.gradeId
              ? { ...g, activeRecipeVersion: existingRecipe.version, lastUpdated: new Date().toISOString() }
              : g
          )
        );

        addAuditLog(
          'GradeRecipe',
          updatedRecipe.id,
          `${updatedRecipe.id} (${updatedRecipe.version}) for ${grade.name}`,
          'ACTIVATE',
          `Draft recipe ${existingRecipe.version} updated and ACTIVATED.`
        );
      } else {
        setRecipes((prev) => prev.map((r) => (r.id === existingRecipe.id ? updatedRecipe : r)));

        addAuditLog(
          'GradeRecipe',
          updatedRecipe.id,
          `${updatedRecipe.id} (${updatedRecipe.version}) for ${grade.name}`,
          'UPDATE',
          `Draft recipe updated.`
        );
      }

      dbWrite(`Update recipe ${updatedRecipe.id}`, async () => {
        if (data.status === 'Active') {
          const others = recipes.filter(
            (r) => r.gradeId === existingRecipe.gradeId && r.status === 'Active' && r.id !== existingRecipe.id
          );
          for (const o of others) await recipesApi.updateRecipeStatus(o.id, 'Inactive');
        }
        await recipesApi.editRecipe(updatedRecipe.id, updatedRecipe, recipeItems);
        if (data.status === 'Active') {
          await gradesApi.updateGrade(existingRecipe.gradeId, { activeRecipeVersion: existingRecipe.version });
        }
      });

      showSuccess('Recipe Updated', `Recipe ${existingRecipe.id} updated successfully.`);
      return { success: true, message: 'Recipe updated successfully', recipe: updatedRecipe };
    }
  }, [recipes, grades, units, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const activateRecipe = useCallback((recipeId: string) => {
    if (recipes.find((r) => r.id === recipeId)?.formulaType === 'F1F2') {
      showError('Use Approve', 'A formulation (F1/F2) is activated with the Approve action, which validates it first.');
      return { success: false, message: 'Use Approve for a formulation' };
    }
    const targetRecipe = recipes.find((r) => r.id === recipeId);
    if (!targetRecipe) return { success: false, message: 'Recipe not found' };

    if (!PermissionService.getRecipePermission(currentUser.role).canActivateRecipe) {
      showError('Permission Denied', 'Only the Admin can activate a recipe.');
      return { success: false, message: 'Only Admin can activate' };
    }
    if (targetRecipe.status === 'Active') {
      return { success: true, message: 'Recipe is already active' };
    }

    // VM-036 Section 4.8: only Active Grades and Active Raw Materials can be used in a recipe
    const recipeGrade = grades.find((g) => g.id === targetRecipe.gradeId);
    if (!recipeGrade || recipeGrade.status !== 'Active') {
      showError('Activation Blocked', 'The Grade of this recipe is Inactive.');
      return { success: false, message: 'Grade is inactive' };
    }
    const inactiveMaterial = targetRecipe.items
      .map((it) => rawMaterials.find((m) => m.id === it.rawMaterialId))
      .find((m) => !m || m.status !== 'Active');
    if (inactiveMaterial !== undefined || targetRecipe.items.some((it) => !rawMaterials.some((m) => m.id === it.rawMaterialId))) {
      showError(
        'Activation Blocked',
        `The recipe uses a raw material that is no longer Active${inactiveMaterial ? ` (${inactiveMaterial.name})` : ''}. Edit the recipe first.`
      );
      return { success: false, message: 'Recipe uses an inactive raw material' };
    }

    const grade = grades.find((g) => g.id === targetRecipe.gradeId);

    // Atomic activation: set target to Active, the grade's current Active recipe to Inactive
    setRecipes((prev) =>
      prev.map((r) => {
        if (r.id === recipeId) {
          return { ...r, status: 'Active' as const, updatedAt: new Date().toISOString() };
        }
        if (r.gradeId === targetRecipe.gradeId && r.status === 'Active') {
          return { ...r, status: 'Inactive' as const, updatedAt: new Date().toISOString() };
        }
        return r;
      })
    );

    // Update grade
    setGrades((prev) =>
      prev.map((g) =>
        g.id === targetRecipe.gradeId
          ? { ...g, activeRecipeVersion: targetRecipe.version, lastUpdated: new Date().toISOString() }
          : g
      )
    );

    dbWrite(`Activate recipe ${targetRecipe.id}`, async () => {
      const others = recipes.filter(
        (r) => r.gradeId === targetRecipe.gradeId && r.status === 'Active' && r.id !== recipeId
      );
      for (const o of others) await recipesApi.updateRecipeStatus(o.id, 'Inactive');
      await recipesApi.updateRecipeStatus(recipeId, 'Active');
      await gradesApi.updateGrade(targetRecipe.gradeId, { activeRecipeVersion: targetRecipe.version });
    });

    addAuditLog(
      'GradeRecipe',
      targetRecipe.id,
      `${targetRecipe.id} (${targetRecipe.version}) for ${grade?.name || 'Grade'}`,
      'ACTIVATE',
      `Recipe version ${targetRecipe.version} atomically activated. Previous active version retired.`
    );

    showSuccess('Recipe Activated', `${targetRecipe.id} (${targetRecipe.version}) is now the active formula for ${grade?.name}.`);
    return { success: true, message: 'Recipe activated' };
  }, [recipes, grades, rawMaterials, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const deactivateRecipe = useCallback((recipeId: string) => {
    const targetRecipe = recipes.find((r) => r.id === recipeId);
    if (!targetRecipe) return { success: false, message: 'Recipe not found' };

    if (!PermissionService.getRecipePermission(currentUser.role).canDeactivate) {
      showError('Permission Denied', 'Only the Admin can deactivate a recipe.');
      return { success: false, message: 'Only Admin can deactivate' };
    }

    const grade = grades.find((g) => g.id === targetRecipe.gradeId);

    setRecipes((prev) =>
      prev.map((r) =>
        r.id === recipeId
          ? {
              ...r,
              status: 'Inactive' as const,
              ...(r.formulaType === 'F1F2' ? { formulaStatus: 'OBSOLETE' as const } : {}),
              updatedAt: new Date().toISOString()
            }
          : r
      )
    );

    // If it was the active version, remove active tag from Grade
    if (targetRecipe.status === 'Active') {
      setGrades((prev) =>
        prev.map((g) =>
          g.id === targetRecipe.gradeId
            ? { ...g, activeRecipeVersion: undefined, lastUpdated: new Date().toISOString() }
            : g
        )
      );
    }

    dbWrite(`Deactivate recipe ${targetRecipe.id}`, async () => {
      if (targetRecipe.formulaType === 'F1F2') {
        await recipesApi.setFormulaStatus(recipeId, { formulaStatus: 'OBSOLETE', status: 'Inactive' });
      } else {
        await recipesApi.updateRecipeStatus(recipeId, 'Inactive');
      }
      if (targetRecipe.status === 'Active') {
        await gradesApi.updateGrade(targetRecipe.gradeId, { activeRecipeVersion: null as unknown as undefined });
      }
    });

    addAuditLog(
      'GradeRecipe',
      targetRecipe.id,
      `${targetRecipe.id} (${targetRecipe.version}) for ${grade?.name || 'Grade'}`,
      'DEACTIVATE',
      `Recipe marked as Inactive.`
    );

    showSuccess('Recipe Deactivated', `${targetRecipe.id} marked as Inactive.`);
    return { success: true, message: 'Recipe deactivated' };
  }, [recipes, grades, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  // ==========================================
  // FORMULATION (BOM) F1 / F2  (Change Request Nov 2026)
  // The numbers are calculated by lib/formulation.ts. Every line also gets the equivalent kg quantity of the
  // standard batch, so batches, reservations and stock issue read it exactly like a classic recipe.
  // ==========================================

  const formulationMaterialInfo = useCallback(
    () =>
      new Map<string, FormulationMaterialInfo>(
        rawMaterials.map((m) => [m.id, { name: m.name, status: m.status, itemType: m.itemType }])
      ),
    [rawMaterials]
  );

  /** Builds the stored recipe lines (F1 lines then the locked glass line) for a formulation. */
  const buildFormulationItems = useCallback(
    (
      recipeId: string,
      baseUnit: UnitOfMeasurement,
      f1Pct: number,
      stdBatchKg: number,
      glassItemId: string | undefined,
      lines: Array<{ rawMaterialId: string; pctOfF1: number | null; remarks?: string }>
    ): GradeRecipeItem[] => {
      const calc = calculateFormulation(
        lines.map((l) => ({ itemId: l.rawMaterialId, pctOfF1: l.pctOfF1 ?? 0 })),
        f1Pct,
        stdBatchKg,
        glassItemId
      );
      return calc.lines.map((cl, idx) => {
        const mat = rawMaterials.find((m) => m.id === cl.itemId);
        const itemUnit = mat ? unitsMap.get(mat.unitId) : undefined;
        let qty = cl.kgPerBatch;
        if (itemUnit && itemUnit.family === baseUnit.family) {
          qty = Math.round(UnitConversionService.convert(cl.kgPerBatch, baseUnit, itemUnit) * 1e6) / 1e6;
        }
        return {
          id: `item-${Date.now()}-${idx}`,
          recipeId,
          rawMaterialId: cl.itemId,
          quantity: qty,
          unitId: mat?.unitId || baseUnit.id,
          percentageOfBatch: round3(cl.pctOfTotal),
          remarks: cl.isSystemLine ? 'Glass fibre (F2)' : lines.find((l) => l.rawMaterialId === cl.itemId)?.remarks,
          feeder: cl.feeder,
          pctOfF1: cl.pctOfF1 ?? undefined,
          pctOfTotal: cl.pctOfTotal,
          qtyPerKg: cl.qtyPerKg,
          isSystemLine: cl.isSystemLine,
          seq: idx + 1
        };
      });
    },
    [rawMaterials, unitsMap]
  );

  const checkFormulationInput = useCallback(
    (
      data: { f1Pct: number; glassItemId?: string; lines: Array<{ rawMaterialId: string; pctOfF1: number | null }>; reasonForChange?: string; stdBatchKg: number; stdOutputKgHr?: number; expectedYieldPct?: number; wastagePercent?: number },
      versionNo: number,
      fillerPercent: number | undefined
    ) => {
      const v = validateFormulation(
        { f1Pct: data.f1Pct, glassItemId: data.glassItemId, lines: data.lines, versionNo, reasonForChange: data.reasonForChange, fillerPercent },
        formulationMaterialInfo()
      );
      let message: string | null = v.inputErrors[0] || null;
      if (!message && !(data.stdBatchKg > 0)) message = 'Std batch size must be greater than zero.';
      if (!message && data.stdOutputKgHr !== undefined && !(data.stdOutputKgHr >= 0)) message = 'Std output cannot be negative.';
      if (!message && data.expectedYieldPct !== undefined && !(data.expectedYieldPct >= 0 && data.expectedYieldPct <= 100)) message = 'Expected yield % must be between 0 and 100.';
      if (!message && data.wastagePercent !== undefined && !(data.wastagePercent >= 0 && data.wastagePercent <= 100)) message = 'Process Loss / Wastage % must be between 0 and 100.';
      return { validation: v, message };
    },
    [formulationMaterialInfo]
  );

  const createFormulation = useCallback((data: {
    gradeId: string;
    f1Pct: number;
    glassItemId?: string;
    stdBatchKg: number;
    stdOutputKgHr?: number;
    expectedYieldPct?: number;
    /** Process Loss / Wastage %, used when a batch scales the recipe (as for quantity recipes) */
    wastagePercent?: number;
    reasonForChange?: string;
    remarks?: string;
    lines: Array<{ rawMaterialId: string; pctOfF1: number | null; remarks?: string }>;
  }) => {
    const perm = PermissionService.getRecipePermission(currentUser.role);
    if (!perm.canCreate) {
      showError('Permission Denied', 'Your role is not allowed to create recipes.');
      return { success: false, message: 'Permission denied' };
    }
    const grade = grades.find((g) => g.id === data.gradeId);
    if (!grade) {
      showError('Validation Error', 'Selected Grade not found.');
      return { success: false, message: 'Grade not found' };
    }
    if (grade.status !== 'Active') {
      showError('Validation Error', `Grade "${grade.name}" is Inactive. Only Active Grades can have a new formulation.`);
      return { success: false, message: 'Grade is inactive' };
    }
    const baseUnit = units.find((u) => u.shortCode === 'KG') || unitsMap.get(grade.unitId);
    if (!baseUnit) {
      showError('Validation Error', 'No KG unit is configured.');
      return { success: false, message: 'No KG unit' };
    }

    const versionNums = recipes
      .filter((r) => r.gradeId === data.gradeId)
      .map((r) => {
        const match = r.version.match(/^V(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      });
    const versionNo = (versionNums.length > 0 ? Math.max(...versionNums) : 0) + 1;

    const { message, validation } = checkFormulationInput(data, versionNo, grade.fillerPercent);
    if (message) {
      showError('Validation Failed', message);
      return { success: false, message };
    }
    if (data.lines.length === 0) {
      showError('Validation Failed', 'A formulation must contain at least one raw material.');
      return { success: false, message: 'No lines' };
    }

    const recipeId = makeRecipeId(recipes);
    const now = new Date().toISOString();
    const items = buildFormulationItems(recipeId, baseUnit, data.f1Pct, data.stdBatchKg, data.glassItemId, data.lines);

    const newRecipe: GradeRecipe = {
      id: recipeId,
      gradeId: data.gradeId,
      version: `V${versionNo}`,
      baseBatchQuantity: data.stdBatchKg,
      baseBatchUnitId: baseUnit.id,
      wastagePercent: data.wastagePercent ?? 0,
      status: 'Draft',
      remarks: data.remarks?.trim() || undefined,
      formulaType: 'F1F2',
      formulaNo: formulaNoFor(grade.code, versionNo),
      formulaStatus: 'DRAFT',
      f1Pct: data.f1Pct,
      f2Pct: Math.round((100 - data.f1Pct) * 1000) / 1000,
      glassItemId: data.glassItemId || undefined,
      stdBatchKg: data.stdBatchKg,
      stdOutputKgHr: data.stdOutputKgHr,
      expectedYieldPct: data.expectedYieldPct,
      reasonForChange: data.reasonForChange?.trim() || undefined,
      preparedBy: currentUser.name,
      items,
      createdBy: currentUser.name,
      createdAt: now,
      updatedAt: now
    };

    setRecipes((prev) => [newRecipe, ...prev]);
    dbWrite(`Save formulation ${newRecipe.id}`, () => recipesApi.createRecipe(newRecipe, items));
    addAuditLog('GradeRecipe', newRecipe.id, `${newRecipe.formulaNo} for ${grade.name}`, 'CREATE', `Draft formulation ${newRecipe.formulaNo} created (F1 ${data.f1Pct}%, F2 ${newRecipe.f2Pct}%).`);
    showSuccess('Formulation Saved', `${newRecipe.formulaNo} saved as Draft.${validation.warnings.length ? ' ' + validation.warnings[0] : ''}`);
    return { success: true, message: 'Formulation created', recipe: newRecipe };
  }, [grades, units, unitsMap, recipes, currentUser, checkFormulationInput, buildFormulationItems, addAuditLog, dbWrite, showError, showSuccess]);

  const editFormulation = useCallback((recipeId: string, data: {
    gradeId: string;
    f1Pct: number;
    glassItemId?: string;
    stdBatchKg: number;
    stdOutputKgHr?: number;
    expectedYieldPct?: number;
    /** Process Loss / Wastage %, used when a batch scales the recipe (as for quantity recipes) */
    wastagePercent?: number;
    reasonForChange?: string;
    remarks?: string;
    lines: Array<{ rawMaterialId: string; pctOfF1: number | null; remarks?: string }>;
  }) => {
    const perm = PermissionService.getRecipePermission(currentUser.role);
    if (!perm.canEdit) {
      showError('Permission Denied', 'Your role is not allowed to edit recipes.');
      return { success: false, message: 'Permission denied' };
    }
    const existing = recipes.find((r) => r.id === recipeId);
    if (!existing || existing.formulaType !== 'F1F2') {
      showError('Error', 'Formulation not found.');
      return { success: false, message: 'Formulation not found' };
    }
    // V-09: an Approved or Obsolete formulation is locked. Changes go through "Copy to new version".
    if (existing.formulaStatus === 'APPROVED' || existing.formulaStatus === 'OBSOLETE') {
      showError('Formulation Locked', 'An approved formulation cannot be changed. Use "Copy to new version".');
      return { success: false, message: 'Formulation is locked' };
    }
    const grade = grades.find((g) => g.id === existing.gradeId);
    const baseUnit = unitsMap.get(existing.baseBatchUnitId) || units.find((u) => u.shortCode === 'KG');
    if (!baseUnit) {
      showError('Validation Error', 'No KG unit is configured.');
      return { success: false, message: 'No KG unit' };
    }
    const versionNo = parseInt(existing.version.replace(/\D/g, ''), 10) || 1;
    const { message, validation } = checkFormulationInput(data, versionNo, grade?.fillerPercent);
    if (message) {
      showError('Validation Failed', message);
      return { success: false, message };
    }
    if (data.lines.length === 0) {
      showError('Validation Failed', 'A formulation must contain at least one raw material.');
      return { success: false, message: 'No lines' };
    }

    const items = buildFormulationItems(recipeId, baseUnit, data.f1Pct, data.stdBatchKg, data.glassItemId, data.lines);
    const updated: GradeRecipe = {
      ...existing,
      baseBatchQuantity: data.stdBatchKg,
      remarks: data.remarks?.trim() || undefined,
      f1Pct: data.f1Pct,
      f2Pct: Math.round((100 - data.f1Pct) * 1000) / 1000,
      glassItemId: data.glassItemId || undefined,
      stdBatchKg: data.stdBatchKg,
      stdOutputKgHr: data.stdOutputKgHr,
      expectedYieldPct: data.expectedYieldPct,
      wastagePercent: data.wastagePercent ?? existing.wastagePercent ?? 0,
      reasonForChange: data.reasonForChange?.trim() || undefined,
      items,
      updatedAt: new Date().toISOString()
    };
    setRecipes((prev) => prev.map((r) => (r.id === recipeId ? updated : r)));
    dbWrite(`Update formulation ${recipeId}`, () => recipesApi.editRecipe(recipeId, updated, items));
    addAuditLog('GradeRecipe', recipeId, `${updated.formulaNo} for ${grade?.name || 'Grade'}`, 'UPDATE', `Formulation ${updated.formulaNo} updated (F1 ${data.f1Pct}%, F2 ${updated.f2Pct}%).`);
    showSuccess('Formulation Saved', `${updated.formulaNo} updated.${validation.warnings.length ? ' ' + validation.warnings[0] : ''}`);
    return { success: true, message: 'Formulation updated', recipe: updated };
  }, [grades, units, unitsMap, recipes, currentUser, checkFormulationInput, buildFormulationItems, addAuditLog, dbWrite, showError, showSuccess]);

  const setFormulationTrial = useCallback((recipeId: string, trial: boolean) => {
    const perm = PermissionService.getRecipePermission(currentUser.role);
    if (!perm.canEdit) {
      showError('Permission Denied', 'Your role is not allowed to edit recipes.');
      return { success: false, message: 'Permission denied' };
    }
    const existing = recipes.find((r) => r.id === recipeId);
    if (!existing || existing.formulaType !== 'F1F2') return { success: false, message: 'Formulation not found' };
    const from = trial ? 'DRAFT' : 'TRIAL';
    if (existing.formulaStatus !== from) {
      showError('Action Denied', `Only a ${from === 'DRAFT' ? 'Draft' : 'Trial'} formulation can be moved to ${trial ? 'Trial' : 'Draft'}.`);
      return { success: false, message: 'Invalid status change' };
    }
    const next = trial ? ('TRIAL' as const) : ('DRAFT' as const);
    setRecipes((prev) =>
      prev.map((r) => (r.id === recipeId ? { ...r, formulaStatus: next, updatedAt: new Date().toISOString() } : r))
    );
    dbWrite(`Formulation ${recipeId} to ${next}`, () =>
      recipesApi.setFormulaStatus(recipeId, { formulaStatus: next, status: legacyStatusOf(next) })
    );
    addAuditLog('GradeRecipe', recipeId, existing.formulaNo || recipeId, 'UPDATE', `Formulation ${existing.formulaNo} moved to ${next}.`);
    showSuccess('Status Updated', `${existing.formulaNo} is now ${trial ? 'Trial' : 'Draft'}.`);
    return { success: true, message: 'Status updated' };
  }, [recipes, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const approveFormulation = useCallback((recipeId: string) => {
    const perm = PermissionService.getRecipePermission(currentUser.role);
    if (!perm.canActivateRecipe) {
      showError('Permission Denied', 'Only the Admin can approve a formulation.');
      return { success: false, message: 'Only Admin can approve' };
    }
    const target = recipes.find((r) => r.id === recipeId);
    if (!target || target.formulaType !== 'F1F2') {
      showError('Error', 'Formulation not found.');
      return { success: false, message: 'Formulation not found' };
    }
    if (target.formulaStatus !== 'DRAFT' && target.formulaStatus !== 'TRIAL') {
      showError('Action Denied', 'Only a Draft or Trial formulation can be approved.');
      return { success: false, message: 'Not approvable' };
    }
    const grade = grades.find((g) => g.id === target.gradeId);
    if (!grade || grade.status !== 'Active') {
      showError('Approval Blocked', 'The Grade of this formulation is Inactive.');
      return { success: false, message: 'Grade is inactive' };
    }

    // Approve is blocked until every check passes (CR section 5)
    const versionNo = parseInt(target.version.replace(/\D/g, ''), 10) || 1;
    const v = validateFormulation(
      {
        f1Pct: target.f1Pct ?? null,
        glassItemId: target.glassItemId,
        lines: target.items
          .filter((it) => it.feeder !== 'F2')
          .map((it) => ({ rawMaterialId: it.rawMaterialId, pctOfF1: it.pctOfF1 ?? null })),
        versionNo,
        reasonForChange: target.reasonForChange,
        fillerPercent: grade.fillerPercent
      },
      formulationMaterialInfo()
    );
    const blocking = [...v.inputErrors, ...v.submitErrors];
    if (blocking.length > 0) {
      showError('Approval Blocked', blocking[0]);
      return { success: false, message: blocking[0] };
    }

    const now = new Date().toISOString();
    const retiring = recipes.filter((r) => r.gradeId === target.gradeId && r.status === 'Active' && r.id !== recipeId);
    setRecipes((prev) =>
      prev.map((r) => {
        if (r.id === recipeId) {
          return { ...r, status: 'Active' as const, formulaStatus: 'APPROVED' as const, approvedBy: currentUser.name, approvedAt: now, updatedAt: now };
        }
        if (r.gradeId === target.gradeId && r.status === 'Active') {
          return { ...r, status: 'Inactive' as const, ...(r.formulaType === 'F1F2' ? { formulaStatus: 'OBSOLETE' as const } : {}), updatedAt: now };
        }
        return r;
      })
    );
    setGrades((prev) =>
      prev.map((g) => (g.id === target.gradeId ? { ...g, activeRecipeVersion: target.version, lastUpdated: now } : g))
    );
    dbWrite(`Approve formulation ${target.id}`, async () => {
      for (const o of retiring) {
        if (o.formulaType === 'F1F2') await recipesApi.setFormulaStatus(o.id, { formulaStatus: 'OBSOLETE', status: 'Inactive' });
        else await recipesApi.updateRecipeStatus(o.id, 'Inactive');
      }
      await recipesApi.setFormulaStatus(recipeId, { formulaStatus: 'APPROVED', status: 'Active', approvedBy: currentUser.name, approvedAt: now });
      await gradesApi.updateGrade(target.gradeId, { activeRecipeVersion: target.version });
    });
    addAuditLog('GradeRecipe', target.id, `${target.formulaNo} for ${grade.name}`, 'ACTIVATE', `Formulation ${target.formulaNo} approved. Previous approved version marked Obsolete.`);
    showSuccess('Formulation Approved', `${target.formulaNo} is now the approved formulation for ${grade.name}.`);
    return { success: true, message: 'Formulation approved' };
  }, [recipes, grades, currentUser, formulationMaterialInfo, addAuditLog, dbWrite, showError, showSuccess]);

  // ==========================================
  // SUPPORTING MASTERS
  // ==========================================

  const saveUnit = useCallback((unitData: Partial<UnitOfMeasurement> & { name: string; shortCode: string; family: any; factorToBase: number; status?: 'Active' | 'Inactive' }) => {
    const cleanName = unitData.name.trim();
    const cleanShortCode = unitData.shortCode.trim().toUpperCase();

    if (!cleanName || !cleanShortCode) {
      showError('Validation Error', 'Unit Name and Short Code are required.');
      return { success: false, message: 'Missing fields' };
    }
    if (cleanName.length < 2) {
      showError('Validation Error', 'Unit Name must be at least 2 characters long.');
      return { success: false, message: 'Unit Name must be at least 2 characters long.' };
    }
    if (!/[a-zA-Z]/.test(cleanName)) {
      showError('Validation Error', 'Unit Name must contain at least one letter.');
      return { success: false, message: 'Unit Name must contain at least one letter.' };
    }
    if (!/^[a-zA-Z0-9\s\-_()&/.,]+$/.test(cleanName)) {
      showError('Validation Error', 'Unit Name contains invalid special characters.');
      return { success: false, message: 'Unit Name contains invalid special characters.' };
    }
    if (!/^[a-zA-Z0-9]+$/.test(cleanShortCode)) {
      showError('Validation Error', 'Short Code must contain only letters and numbers (e.g. KG, MT, G).');
      return { success: false, message: 'Short Code must contain only letters and numbers.' };
    }

    // Check duplicate Short Code
    const duplicateCode = units.find(
      (u) => u.shortCode.toUpperCase() === cleanShortCode && u.id !== unitData.id
    );
    if (duplicateCode) {
      showError('Duplicate Short Code', `Unit short code "${cleanShortCode}" already exists.`);
      return { success: false, message: `Unit short code "${cleanShortCode}" already exists.` };
    }

    // Check duplicate Name
    const duplicateName = units.find(
      (u) => u.name.trim().toLowerCase() === cleanName.toLowerCase() && u.id !== unitData.id
    );
    if (duplicateName) {
      showError('Duplicate Unit Name', `Unit with name "${cleanName}" already exists.`);
      return { success: false, message: `Unit with name "${cleanName}" already exists.` };
    }

    if (unitData.id) {
      setUnits((prev) =>
        prev.map((u) => (u.id === unitData.id ? { ...u, ...unitData, name: cleanName, shortCode: cleanShortCode, status: unitData.status || u.status } : u))
      );
      dbWrite('Save master data', () => mastersApi.saveUnit({ ...unitData, name: cleanName, shortCode: cleanShortCode }));
      showSuccess('Unit Updated', `Unit ${cleanShortCode} updated.`);
    } else {
      const newUnit: UnitOfMeasurement = {
        id: 'unit-' + Date.now(),
        name: cleanName,
        shortCode: cleanShortCode,
        family: unitData.family,
        factorToBase: unitData.factorToBase > 0 ? unitData.factorToBase : 1,
        status: unitData.status || 'Active'
      };
      setUnits((prev) => [...prev, newUnit]);
      dbWrite('Save master data', () => mastersApi.saveUnit(newUnit));
      showSuccess('Unit Created', `Unit ${newUnit.shortCode} created.`);
    }
    return { success: true, message: 'Unit saved' };
  }, [units, showError, showSuccess]);

  const toggleUnitStatus = useCallback((id: string) => {
    setUnits((prev) =>
      prev.map((u) => {
        if (u.id === id) {
          const updated = { ...u, status: u.status === 'Active' ? ('Inactive' as const) : ('Active' as const) };
          dbWrite('Save master data', () => mastersApi.saveUnit(updated));
          return updated;
        }
        return u;
      })
    );
    showSuccess('Status Changed', 'Unit status toggled.');
    return { success: true, message: 'Status updated' };
  }, [showSuccess]);

  const saveRmCategory = useCallback((catData: Partial<RawMaterialCategory> & { name: string; description?: string; status?: 'Active' | 'Inactive' }) => {
    const cleanName = catData.name.trim();
    if (!cleanName) {
      showError('Validation Error', 'Category Name is required.');
      return { success: false, message: 'Category Name is required.' };
    }
    if (cleanName.length < 2) {
      showError('Validation Error', 'Category Name must be at least 2 characters long.');
      return { success: false, message: 'Category Name must be at least 2 characters long.' };
    }
    if (!/[a-zA-Z]/.test(cleanName)) {
      showError('Validation Error', 'Category Name must contain at least one letter.');
      return { success: false, message: 'Category Name must contain at least one letter.' };
    }
    if (!/^[a-zA-Z0-9\s\-_()&/.,]+$/.test(cleanName)) {
      showError('Validation Error', 'Category Name contains invalid special characters.');
      return { success: false, message: 'Category Name contains invalid special characters.' };
    }

    const duplicate = rmCategories.find(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase() && c.id !== catData.id
    );
    if (duplicate) {
      showError('Duplicate Category', `Raw Material Category "${cleanName}" already exists.`);
      return { success: false, message: `Raw Material Category "${cleanName}" already exists.` };
    }

    if (catData.id) {
      setRmCategories((prev) =>
        prev.map((c) => (c.id === catData.id ? { ...c, ...catData, name: cleanName, status: catData.status || c.status } : c))
      );
      dbWrite('Save master data', () => mastersApi.saveRmCategory({ ...catData, name: cleanName }));
      showSuccess('Category Updated', `Category ${cleanName} updated.`);
    } else {
      const newCat: RawMaterialCategory = {
        id: 'cat-rm-' + Date.now(),
        name: cleanName,
        description: catData.description?.trim(),
        status: catData.status || 'Active'
      };
      setRmCategories((prev) => [...prev, newCat]);
      dbWrite('Save master data', () => mastersApi.saveRmCategory(newCat));
      showSuccess('Category Created', `Category ${newCat.name} created.`);
    }
    return { success: true, message: 'Category saved' };
  }, [rmCategories, showError, showSuccess]);

  const toggleRmCategoryStatus = useCallback((id: string) => {
    setRmCategories((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const updated = { ...c, status: c.status === 'Active' ? ('Inactive' as const) : ('Active' as const) };
          dbWrite('Save master data', () => mastersApi.saveRmCategory(updated));
          return updated;
        }
        return c;
      })
    );
    showSuccess('Status Changed', 'Category status toggled.');
    return { success: true, message: 'Status updated' };
  }, [showSuccess]);

  const saveGradeCategory = useCallback((catData: Partial<GradeCategory> & { name: string; status?: 'Active' | 'Inactive' }) => {
    const cleanName = catData.name.trim();
    if (!cleanName) {
      showError('Validation Error', 'Category Name is required.');
      return { success: false, message: 'Category Name is required.' };
    }
    if (cleanName.length < 2) {
      showError('Validation Error', 'Category Name must be at least 2 characters long.');
      return { success: false, message: 'Category Name must be at least 2 characters long.' };
    }
    if (!/[a-zA-Z]/.test(cleanName)) {
      showError('Validation Error', 'Category Name must contain at least one letter.');
      return { success: false, message: 'Category Name must contain at least one letter.' };
    }
    if (!/^[a-zA-Z0-9\s\-_()&/.,]+$/.test(cleanName)) {
      showError('Validation Error', 'Category Name contains invalid special characters.');
      return { success: false, message: 'Category Name contains invalid special characters.' };
    }

    const duplicate = gradeCategories.find(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase() && c.id !== catData.id
    );
    if (duplicate) {
      showError('Duplicate Category', `Grade Category "${cleanName}" already exists.`);
      return { success: false, message: `Grade Category "${cleanName}" already exists.` };
    }

    if (catData.id) {
      setGradeCategories((prev) =>
        prev.map((c) => (c.id === catData.id ? { ...c, ...catData, name: cleanName, status: catData.status || c.status } : c))
      );
      dbWrite('Save master data', () => mastersApi.saveGradeCategory({ ...catData, name: cleanName }));
      showSuccess('Category Updated', `Grade Category ${cleanName} updated.`);
    } else {
      const newCat: GradeCategory = {
        id: 'cat-gr-' + Date.now(),
        name: cleanName,
        status: catData.status || 'Active'
      };
      setGradeCategories((prev) => [...prev, newCat]);
      dbWrite('Save master data', () => mastersApi.saveGradeCategory(newCat));
      showSuccess('Category Created', `Grade Category ${newCat.name} created.`);
    }
    return { success: true, message: 'Grade category saved' };
  }, [gradeCategories, showError, showSuccess]);

  const toggleGradeCategoryStatus = useCallback((id: string) => {
    setGradeCategories((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const updated = { ...c, status: c.status === 'Active' ? ('Inactive' as const) : ('Active' as const) };
          dbWrite('Save master data', () => mastersApi.saveGradeCategory(updated));
          return updated;
        }
        return c;
      })
    );
    showSuccess('Status Changed', 'Grade category status toggled.');
    return { success: true, message: 'Status updated' };
  }, [showSuccess]);

  // ==========================================
  // SUPPLIER MANAGEMENT (VM-036 Doc 2, Section 2)
  // ==========================================

  // Section 2.5: A Supplier who is the Default Supplier of an Active Raw Material cannot be made Inactive
  // until the Default Supplier of those materials is changed. The system shows the list of materials.
  const getSupplierDeactivationBlockers = useCallback(
    (supplierName: string) => {
      const activeMaterialsUsingSupplier = rawMaterials.filter(
        (m) => m.status === 'Active' && m.defaultSupplier && m.defaultSupplier.trim().toLowerCase() === supplierName.trim().toLowerCase()
      );
      return activeMaterialsUsingSupplier;
    },
    [rawMaterials]
  );

  const getSupplierMaterialsSupplied = useCallback(
    (supplierName: string): SupplierMaterialSupplied[] => {
      const trimmed = supplierName.trim().toLowerCase();
      // "Materials Supplied" = the materials picked on the supplier form
      const picked = new Set(suppliers.find((s) => s.name.trim().toLowerCase() === trimmed)?.materialIds || []);
      return rawMaterials
        .filter((m) => picked.has(m.id))
        .map((m) => {
          const uom = unitsMap.get(m.unitId);
          const unit = uom ? uom.shortCode : 'KG';
          let stockStatus: StockStatus = 'In Stock';
          if (m.availableStock <= 0) {
            stockStatus = 'Out of Stock';
          } else if (m.availableStock <= m.reorderLevel) {
            stockStatus = 'Low Stock';
          }
          return {
            id: m.id,
            code: m.code,
            name: m.name,
            availableStock: m.availableStock,
            unit,
            stockStatus
          };
        });
    },
    [rawMaterials, suppliers, unitsMap]
  );

  const getSupplierReceiptHistory = useCallback(
    (supplierName: string): SupplierReceiptHistoryItem[] => {
      const trimmed = supplierName.trim().toLowerCase();
      const receiptsForSupplier = rawMaterialReceipts.filter(
        (r) => r.supplierName && r.supplierName.trim().toLowerCase() === trimmed
      );

      const items: SupplierReceiptHistoryItem[] = [];
      receiptsForSupplier.forEach((rcpt) => {
        if (rcpt.items && rcpt.items.length > 0) {
          rcpt.items.forEach((it) => {
            items.push({
              id: `${rcpt.id}-${it.id}`,
              receiptNo: rcpt.receiptNo,
              receiptDate: rcpt.receiptDate,
              rawMaterialName: it.rawMaterialName,
              approvedQty: it.approvedQty,
              unit: it.unit,
              status: rcpt.status
            });
          });
        } else {
          items.push({
            id: rcpt.id,
            receiptNo: rcpt.receiptNo,
            receiptDate: rcpt.receiptDate,
            rawMaterialName: '-',
            approvedQty: 0,
            unit: 'KG',
            status: rcpt.status
          });
        }
      });

      return items.sort((a, b) => new Date(b.receiptDate).getTime() - new Date(a.receiptDate).getTime());
    },
    [rawMaterialReceipts]
  );

  const createSupplier = useCallback((data: {
    code?: string;
    name: string;
    contactPerson: string;
    mobile: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstNumber?: string;
    paymentTerms?: string;
    remarks?: string;
    materialCategoryIds?: string[];
    materialIds?: string[];
    additionalContacts?: CustomerContact[];
    additionalLocations?: CustomerLocation[];
    status?: 'Active' | 'Inactive';
  }) => {
    // 1. Mandatory Validations
    const trimmedName = data.name?.trim() || '';
    if (!trimmedName) {
      showError('Validation Failed', 'Supplier Name is mandatory.');
      return { success: false, message: 'Supplier Name is mandatory.' };
    }
    if (trimmedName.length < 2) {
      showError('Validation Failed', 'Supplier Name must be at least 2 characters.');
      return { success: false, message: 'Supplier Name must be at least 2 characters.' };
    }
    if (!/[a-zA-Z]/.test(trimmedName)) {
      showError('Validation Failed', 'Supplier Name must contain at least one alphabet letter.');
      return { success: false, message: 'Supplier Name must contain at least one alphabet letter.' };
    }
    if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedName)) {
      showError('Validation Failed', 'Supplier Name contains invalid special characters.');
      return { success: false, message: 'Supplier Name contains invalid special characters.' };
    }

    const trimmedPerson = data.contactPerson?.trim() || '';
    if (!trimmedPerson) {
      showError('Validation Failed', 'Contact Person is mandatory.');
      return { success: false, message: 'Contact Person is mandatory.' };
    }
    if (trimmedPerson.length < 2) {
      showError('Validation Failed', 'Contact Person must be at least 2 characters.');
      return { success: false, message: 'Contact Person must be at least 2 characters.' };
    }
    if (!/[a-zA-Z]/.test(trimmedPerson)) {
      showError('Validation Failed', 'Contact Person must contain alphabet characters.');
      return { success: false, message: 'Contact Person must contain alphabet characters.' };
    }

    if (data.address && data.address.trim().length < 3) {
      showError('Validation Failed', 'Address must be at least 3 characters.');
      return { success: false, message: 'Address must be at least 3 characters.' };
    }
    if (data.city && data.city.trim().length < 2) {
      showError('Validation Failed', 'City must be at least 2 characters.');
      return { success: false, message: 'City must be at least 2 characters.' };
    }
    if (data.state && data.state.trim().length < 2) {
      showError('Validation Failed', 'State must be at least 2 characters.');
      return { success: false, message: 'State must be at least 2 characters.' };
    }
    if (data.remarks && data.remarks.trim().length < 2) {
      showError('Validation Failed', 'Remarks must be at least 2 characters.');
      return { success: false, message: 'Remarks must be at least 2 characters.' };
    }
    if (!data.mobile || !data.mobile.trim() || !/^\d{10}$/.test(data.mobile.trim())) {
      showError('Validation Failed', 'Valid 10-digit Mobile Number is mandatory.');
      return { success: false, message: 'Valid 10-digit Mobile Number is mandatory.' };
    }
    if (data.email && data.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      showError('Validation Failed', 'Please provide a valid Email address.');
      return { success: false, message: 'Please provide a valid Email address.' };
    }
    if (data.pincode && data.pincode.trim() && !/^\d{6}$/.test(data.pincode.trim())) {
      showError('Validation Failed', 'Pincode must be exactly 6 digits.');
      return { success: false, message: 'Pincode must be exactly 6 digits.' };
    }
    if (data.gstNumber && data.gstNumber.trim() && !isValidGstNumber(data.gstNumber)) {
      showError('Validation Failed', 'Invalid GST Number. Expected 15-character valid Indian GSTIN format.');
      return { success: false, message: 'Invalid GST Number.' };
    }

    // 2. Auto-generated Code (SUP-001, SUP-002, ...)
    let finalCode = data.code?.trim().toUpperCase();
    if (!finalCode) {
      const existingNumeric = suppliers
        .map((s) => {
          const match = s.code.match(/^SUP-(\d+)$/i);
          return match ? parseInt(match[1], 10) : 0;
        })
        .filter((n) => !isNaN(n));
      const nextNum = (existingNumeric.length > 0 ? Math.max(...existingNumeric) : 0) + 1;
      finalCode = `SUP-${nextNum.toString().padStart(3, '0')}`;
    }

    // 3. Uniqueness checks (case-insensitive)
    const duplicateCode = suppliers.find((s) => s.code.toUpperCase() === finalCode);
    if (duplicateCode) {
      showError('Validation Failed', `Supplier Code "${finalCode}" is already in use.`);
      return { success: false, message: `Supplier Code "${finalCode}" is already in use.` };
    }
    const duplicateName = suppliers.find((s) => s.name.trim().toLowerCase() === data.name.trim().toLowerCase());
    if (duplicateName) {
      showError('Validation Failed', `Supplier Name "${data.name.trim()}" already exists.`);
      return { success: false, message: `Supplier Name "${data.name.trim()}" already exists.` };
    }

    const newContacts = cleanContacts(data.additionalContacts);
    const newLocations = cleanLocations(data.additionalLocations);
    const extrasError = validateContacts(newContacts) || validateLocations(newLocations);
    if (extrasError) {
      showError('Validation Failed', extrasError);
      return { success: false, message: extrasError };
    }

    const now = new Date().toISOString();
    const newSupplier: Supplier = {
      id: 'sup-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      code: finalCode,
      name: data.name.trim(),
      contactPerson: data.contactPerson.trim(),
      mobile: data.mobile.trim(),
      email: data.email?.trim() || undefined,
      address: data.address?.trim() || undefined,
      city: data.city?.trim() || undefined,
      state: data.state?.trim() || undefined,
      pincode: data.pincode?.trim() || undefined,
      gstNumber: data.gstNumber ? data.gstNumber.trim().toUpperCase() : undefined,
      paymentTerms: data.paymentTerms?.trim() || undefined,
      remarks: data.remarks?.trim() || undefined,
      materialCategoryIds: data.materialCategoryIds && data.materialCategoryIds.length > 0 ? data.materialCategoryIds : undefined,
      materialIds: data.materialIds && data.materialIds.length > 0 ? data.materialIds : undefined,
      ...(newContacts.length > 0 ? { additionalContacts: newContacts } : {}),
      ...(newLocations.length > 0 ? { additionalLocations: newLocations } : {}),
      status: data.status || 'Active',
      createdAt: now,
      lastUpdated: now
    };

    setSuppliers((prev) => [newSupplier, ...prev]);
    dbWrite(`Create supplier ${newSupplier.code}`, () => suppliersApi.createSupplier(newSupplier));
    addAuditLog('Supplier', newSupplier.id, newSupplier.name, 'CREATE', `Created supplier ${newSupplier.code} - ${newSupplier.name}`);
    showSuccess('Supplier Created', `Supplier ${newSupplier.name} (${newSupplier.code}) registered successfully.`);
    return { success: true, message: 'Supplier created successfully', supplier: newSupplier };
  }, [suppliers, addAuditLog, dbWrite, showError, showSuccess]);

  const updateSupplier = useCallback((id: string, data: {
    name: string;
    contactPerson: string;
    mobile: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstNumber?: string;
    paymentTerms?: string;
    remarks?: string;
    materialCategoryIds?: string[];
    materialIds?: string[];
    additionalContacts?: CustomerContact[];
    additionalLocations?: CustomerLocation[];
    status?: 'Active' | 'Inactive';
  }) => {
    const existing = suppliers.find((s) => s.id === id);
    if (!existing) {
      showError('Error', 'Supplier not found.');
      return { success: false, message: 'Supplier not found' };
    }

    // 1. Mandatory Validations
    const trimmedName = data.name?.trim() || '';
    if (!trimmedName) {
      showError('Validation Failed', 'Supplier Name is mandatory.');
      return { success: false, message: 'Supplier Name is mandatory.' };
    }
    if (trimmedName.length < 2) {
      showError('Validation Failed', 'Supplier Name must be at least 2 characters.');
      return { success: false, message: 'Supplier Name must be at least 2 characters.' };
    }
    if (!/[a-zA-Z]/.test(trimmedName)) {
      showError('Validation Failed', 'Supplier Name must contain at least one alphabet letter.');
      return { success: false, message: 'Supplier Name must contain at least one alphabet letter.' };
    }
    if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedName)) {
      showError('Validation Failed', 'Supplier Name contains invalid special characters.');
      return { success: false, message: 'Supplier Name contains invalid special characters.' };
    }

    const trimmedPerson = data.contactPerson?.trim() || '';
    if (!trimmedPerson) {
      showError('Validation Failed', 'Contact Person is mandatory.');
      return { success: false, message: 'Contact Person is mandatory.' };
    }
    if (trimmedPerson.length < 2) {
      showError('Validation Failed', 'Contact Person must be at least 2 characters.');
      return { success: false, message: 'Contact Person must be at least 2 characters.' };
    }
    if (!/[a-zA-Z]/.test(trimmedPerson)) {
      showError('Validation Failed', 'Contact Person must contain alphabet characters.');
      return { success: false, message: 'Contact Person must contain alphabet characters.' };
    }

    if (data.address && data.address.trim().length < 3) {
      showError('Validation Failed', 'Address must be at least 3 characters.');
      return { success: false, message: 'Address must be at least 3 characters.' };
    }
    if (data.city && data.city.trim().length < 2) {
      showError('Validation Failed', 'City must be at least 2 characters.');
      return { success: false, message: 'City must be at least 2 characters.' };
    }
    if (data.state && data.state.trim().length < 2) {
      showError('Validation Failed', 'State must be at least 2 characters.');
      return { success: false, message: 'State must be at least 2 characters.' };
    }
    if (data.remarks && data.remarks.trim().length < 2) {
      showError('Validation Failed', 'Remarks must be at least 2 characters.');
      return { success: false, message: 'Remarks must be at least 2 characters.' };
    }
    if (!data.mobile || !data.mobile.trim() || !/^\d{10}$/.test(data.mobile.trim())) {
      showError('Validation Failed', 'Valid 10-digit Mobile Number is mandatory.');
      return { success: false, message: 'Valid 10-digit Mobile Number is mandatory.' };
    }
    if (data.email && data.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      showError('Validation Failed', 'Please provide a valid Email address.');
      return { success: false, message: 'Please provide a valid Email address.' };
    }
    if (data.pincode && data.pincode.trim() && !/^\d{6}$/.test(data.pincode.trim())) {
      showError('Validation Failed', 'Pincode must be exactly 6 digits.');
      return { success: false, message: 'Pincode must be exactly 6 digits.' };
    }
    if (data.gstNumber && data.gstNumber.trim() && !isValidGstNumber(data.gstNumber)) {
      showError('Validation Failed', 'Invalid GST Number. Expected 15-character valid Indian GSTIN format.');
      return { success: false, message: 'Invalid GST Number.' };
    }

    // 2. Uniqueness check for name (excluding this supplier)
    const duplicateName = suppliers.find(
      (s) => s.id !== id && s.name.trim().toLowerCase() === data.name.trim().toLowerCase()
    );
    if (duplicateName) {
      showError('Validation Failed', `Supplier Name "${data.name.trim()}" is already used by another supplier.`);
      return { success: false, message: `Supplier Name "${data.name.trim()}" is already used.` };
    }

    // 3. Status rule check: if setting to Inactive, check active RM defaultSupplier usage
    const targetStatus = data.status || existing.status;
    if (existing.status === 'Active' && targetStatus === 'Inactive') {
      const blockers = getSupplierDeactivationBlockers(existing.name);
      if (blockers.length > 0) {
        const matList = blockers.map((m) => `${m.code} (${m.name})`).join(', ');
        showError(
          'Deactivation Blocked',
          `Cannot deactivate "${existing.name}". It is the Default Supplier of ${blockers.length} active raw material(s): ${matList}. Please change their Default Supplier first.`
        );
        return { success: false, message: 'Cannot deactivate supplier currently assigned as default supplier to active raw materials.' };
      }
    }

    // Additional contacts / locations: untouched unless the form sent them
    let extraContacts = existing.additionalContacts;
    let extraLocations = existing.additionalLocations;
    if (data.additionalContacts !== undefined || data.additionalLocations !== undefined) {
      const newContacts = cleanContacts(data.additionalContacts ?? existing.additionalContacts);
      const newLocations = cleanLocations(data.additionalLocations ?? existing.additionalLocations);
      const extrasError = validateContacts(newContacts) || validateLocations(newLocations);
      if (extrasError) {
        showError('Validation Failed', extrasError);
        return { success: false, message: extrasError };
      }
      // Never write an empty list to a supplier that has none yet (keeps saves identical before migration 25)
      extraContacts = newContacts.length === 0 && existing.additionalContacts === undefined ? undefined : newContacts;
      extraLocations = newLocations.length === 0 && existing.additionalLocations === undefined ? undefined : newLocations;
    }

    const updated: Supplier = {
      ...existing,
      ...(extraContacts !== undefined ? { additionalContacts: extraContacts } : {}),
      ...(extraLocations !== undefined ? { additionalLocations: extraLocations } : {}),
      name: data.name.trim(),
      contactPerson: data.contactPerson.trim(),
      mobile: data.mobile.trim(),
      email: data.email?.trim() || undefined,
      address: data.address?.trim() || undefined,
      city: data.city?.trim() || undefined,
      state: data.state?.trim() || undefined,
      pincode: data.pincode?.trim() || undefined,
      gstNumber: data.gstNumber ? data.gstNumber.trim().toUpperCase() : undefined,
      paymentTerms: data.paymentTerms?.trim() || undefined,
      remarks: data.remarks?.trim() || undefined,
      materialCategoryIds:
        data.materialCategoryIds === undefined
          ? existing.materialCategoryIds
          : data.materialCategoryIds.length === 0 && existing.materialCategoryIds === undefined
            ? undefined
            : data.materialCategoryIds,
      materialIds:
        data.materialIds === undefined || (data.materialIds.length === 0 && existing.materialIds === undefined)
          ? existing.materialIds
          : data.materialIds,
      status: targetStatus,
      lastUpdated: new Date().toISOString()
    };

    setSuppliers((prev) => prev.map((s) => (s.id === id ? updated : s)));

    // Cascade name rename to defaultSupplier on raw materials and raw material receipts
    const renamed = existing.name !== updated.name;
    if (renamed) {
      const oldName = existing.name;
      const newName = updated.name;
      setRawMaterials((prev) =>
        prev.map((m) => (m.defaultSupplier === oldName ? { ...m, defaultSupplier: newName } : m))
      );
      setRawMaterialReceipts((prev) =>
        prev.map((r) => (r.supplierName === oldName ? { ...r, supplierName: newName } : r))
      );
    }

    dbWrite(`Update supplier ${updated.code}`, async () => {
      await suppliersApi.updateSupplier(
        id,
        withNulls(updated, ['email', 'address', 'city', 'state', 'pincode', 'gstNumber', 'paymentTerms', 'remarks'])
      );
    });

    addAuditLog('Supplier', updated.id, updated.name, 'UPDATE', `Updated details for supplier ${updated.code} - ${updated.name}`);
    showSuccess('Supplier Updated', `Supplier ${updated.name} (${updated.code}) updated successfully.`);
    return { success: true, message: 'Supplier updated successfully', supplier: updated };
  }, [suppliers, getSupplierDeactivationBlockers, addAuditLog, dbWrite, showError, showSuccess]);

  const toggleSupplierStatus = useCallback((id: string) => {
    const sup = suppliers.find((s) => s.id === id);
    if (!sup) {
      showError('Error', 'Supplier not found.');
      return { success: false, message: 'Supplier not found' };
    }

    if (sup.status === 'Active') {
      const blockers = getSupplierDeactivationBlockers(sup.name);
      if (blockers.length > 0) {
        const matList = blockers.map((m) => `${m.code} (${m.name})`).join(', ');
        showError(
          'Deactivation Blocked',
          `Cannot deactivate "${sup.name}". It is the Default Supplier of ${blockers.length} active raw material(s): ${matList}. Please change their Default Supplier first.`
        );
        return {
          success: false,
          message: 'Cannot deactivate supplier currently assigned as default supplier to active raw materials.'
        };
      }

      setSuppliers((prev) => prev.map((s) => (s.id === id ? { ...s, status: 'Inactive', lastUpdated: new Date().toISOString() } : s)));
      dbWrite(`Deactivate supplier ${sup.code}`, () => suppliersApi.updateSupplier(id, { status: 'Inactive' }));
      addAuditLog('Supplier', sup.id, sup.name, 'DEACTIVATE', `Deactivated supplier ${sup.code} - ${sup.name}`);
      showWarning('Supplier Deactivated', `Supplier ${sup.name} is now Inactive.`);
      return { success: true, message: 'Supplier deactivated' };
    } else {
      setSuppliers((prev) => prev.map((s) => (s.id === id ? { ...s, status: 'Active', lastUpdated: new Date().toISOString() } : s)));
      dbWrite(`Activate supplier ${sup.code}`, () => suppliersApi.updateSupplier(id, { status: 'Active' }));
      addAuditLog('Supplier', sup.id, sup.name, 'ACTIVATE', `Activated supplier ${sup.code} - ${sup.name}`);
      showSuccess('Supplier Activated', `Supplier ${sup.name} is now Active.`);
      return { success: true, message: 'Supplier activated' };
    }
  }, [suppliers, getSupplierDeactivationBlockers, addAuditLog, dbWrite, showError, showSuccess, showWarning]);

  // ==========================================
  // CUSTOMER MANAGEMENT
  // ==========================================

  // VM-036 Section 4.6: a Customer with an open Sales Order or Grade Stock cannot be made Inactive.
  // Computed live from the orders and the stock ledger (the ledger is newest-first).
  const getCustomerDeactivationBlockers = useCallback(
    (customer: Customer) => {
      const openOrders = salesOrders.filter(
        (s) => s.customerId === customer.id && s.status !== 'Completed' && s.status !== 'Cancelled'
      ).length;
      const customerLedgers = gradeStockLedger.filter((l) => l.customerName === customer.name);
      const gradeIds = Array.from(new Set(customerLedgers.map((l) => l.gradeId)));
      const stockGrades = gradeIds.filter((gId) => {
        const latest = customerLedgers.find((l) => l.gradeId === gId);
        return Boolean(latest && latest.balanceAfter > 0);
      }).length;
      return { openOrders, stockGrades };
    },
    [salesOrders, gradeStockLedger]
  );

  const createCustomer = useCallback((data: {
    code?: string;
    name: string;
    contactPerson: string;
    mobile: string;
    email?: string;
    billingAddress: string;
    deliveryAddress?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstNumber?: string;
    remarks?: string;
    additionalContacts?: CustomerContact[];
    additionalLocations?: CustomerLocation[];
    status?: 'Active' | 'Inactive';
  }) => {
    // 1. Mandatory Validations
    const trimmedName = data.name?.trim() || '';
    if (!trimmedName) {
      showError('Validation Failed', 'Customer Name is mandatory.');
      return { success: false, message: 'Customer Name is mandatory.' };
    }
    if (trimmedName.length < 2) {
      showError('Validation Failed', 'Customer Name must be at least 2 characters.');
      return { success: false, message: 'Customer Name must be at least 2 characters.' };
    }
    if (!/[a-zA-Z]/.test(trimmedName)) {
      showError('Validation Failed', 'Customer Name must contain at least one alphabet letter.');
      return { success: false, message: 'Customer Name must contain at least one alphabet letter.' };
    }
    if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedName)) {
      showError('Validation Failed', 'Customer Name contains invalid special characters (@, #, $, %, etc.).');
      return { success: false, message: 'Customer Name contains invalid special characters.' };
    }

    const trimmedContact = data.contactPerson?.trim() || '';
    if (!trimmedContact) {
      showError('Validation Failed', 'Contact Person is mandatory.');
      return { success: false, message: 'Contact Person is mandatory.' };
    }
    if (!/[a-zA-Z]/.test(trimmedContact)) {
      showError('Validation Failed', 'Contact Person must contain at least one alphabet letter.');
      return { success: false, message: 'Contact Person must contain at least one alphabet letter.' };
    }
    if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedContact)) {
      showError('Validation Failed', 'Contact Person contains invalid special characters.');
      return { success: false, message: 'Contact Person contains invalid special characters.' };
    }

    if (!data.mobile.trim() || !/^\d{10}$/.test(data.mobile.trim())) {
      showError('Validation Failed', 'Valid 10-digit Mobile Number is mandatory.');
      return { success: false, message: 'Valid 10-digit Mobile Number is mandatory.' };
    }

    const trimmedBilling = data.billingAddress?.trim() || '';
    if (!trimmedBilling) {
      showError('Validation Failed', 'Billing Address is mandatory.');
      return { success: false, message: 'Billing Address is mandatory.' };
    }
    if (/[@$%^&*_+={}\[\]|\\<>]/.test(trimmedBilling)) {
      showError('Validation Failed', 'Billing Address contains invalid special characters.');
      return { success: false, message: 'Billing Address contains invalid special characters.' };
    }

    if (data.deliveryAddress && data.deliveryAddress.trim()) {
      if (data.deliveryAddress.trim().length < 3) {
        showError('Validation Failed', 'Delivery Address must be at least 3 characters.');
        return { success: false, message: 'Delivery Address must be at least 3 characters.' };
      }
      if (/[@$%^&*_+={}\[\]|\\<>]/.test(data.deliveryAddress.trim())) {
        showError('Validation Failed', 'Delivery Address contains invalid special characters.');
        return { success: false, message: 'Delivery Address contains invalid special characters.' };
      }
    }

    if (data.city && data.city.trim()) {
      if (data.city.trim().length < 2) {
        showError('Validation Failed', 'City must be at least 2 characters.');
        return { success: false, message: 'City must be at least 2 characters.' };
      }
      if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(data.city.trim())) {
        showError('Validation Failed', 'City contains invalid special characters.');
        return { success: false, message: 'City contains invalid special characters.' };
      }
    }

    if (data.state && data.state.trim()) {
      if (data.state.trim().length < 2) {
        showError('Validation Failed', 'State must be at least 2 characters.');
        return { success: false, message: 'State must be at least 2 characters.' };
      }
      if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(data.state.trim())) {
        showError('Validation Failed', 'State contains invalid special characters.');
        return { success: false, message: 'State contains invalid special characters.' };
      }
    }
    if (data.email && data.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      showError('Validation Failed', 'Please provide a valid Email address.');
      return { success: false, message: 'Please provide a valid Email address.' };
    }
    if (data.pincode && data.pincode.trim() && !/^\d{6}$/.test(data.pincode.trim())) {
      showError('Validation Failed', 'Pincode must be exactly 6 digits.');
      return { success: false, message: 'Pincode must be exactly 6 digits.' };
    }
    if (data.gstNumber && data.gstNumber.trim() && !isValidGstNumber(data.gstNumber)) {
      showError('Validation Failed', 'GST Number must be 15 characters in the valid GSTIN format (e.g. 24ABCDE1234F1Z5).');
      return { success: false, message: 'GST Number must be a valid 15-character GSTIN.' };
    }

    if (data.name.trim().toLowerCase() === 'general stock') {
      showError('Validation Failed', '"General Stock" is reserved for stock without a customer and cannot be used as a customer name.');
      return { success: false, message: '"General Stock" is a reserved name.' };
    }

    // 2. Customer Code generation or validation
    let finalCode = data.code?.trim().toUpperCase();
    if (!finalCode) {
      const existingNumeric = customers
        .map((c) => {
          const match = c.code.match(/^(?:CU(?:ST)?|CS)-?(\d+)$/i);
          return match ? parseInt(match[1], 10) : 0;
        })
        .filter((n) => !isNaN(n) && n > 0);
      let nextNum = (existingNumeric.length > 0 ? Math.max(...existingNumeric) : 0) + 1;
      while (customers.some((c) => c.code.toLowerCase() === `cus-${nextNum.toString().padStart(3, '0')}`.toLowerCase())) {
        nextNum++;
      }
      finalCode = `CUS-${nextNum.toString().padStart(3, '0')}`;
    }

    // Uniqueness checks (case-insensitive)
    if (customers.some((c) => c.code.toLowerCase() === finalCode.toLowerCase())) {
      showError('Duplicate Code', `Customer Code "${finalCode}" already exists.`);
      return { success: false, message: `Customer Code "${finalCode}" already exists.` };
    }

    if (customers.some((c) => c.name.toLowerCase() === data.name.trim().toLowerCase())) {
      showError('Duplicate Name', `Customer "${data.name.trim()}" already exists.`);
      return { success: false, message: `Customer "${data.name.trim()}" already exists.` };
    }

    // Additional contacts / locations (optional; the contact and address above are the Primary ones)
    const extraContacts = cleanContacts(data.additionalContacts);
    const extraLocations = cleanLocations(data.additionalLocations);
    const extrasError = validateContacts(extraContacts) || validateLocations(extraLocations);
    if (extrasError) {
      showError('Validation Failed', extrasError);
      return { success: false, message: extrasError };
    }

    const now = new Date().toISOString();
    const newCustomer: Customer = {
      id: 'cust-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      code: finalCode,
      name: data.name.trim(),
      contactPerson: data.contactPerson.trim(),
      mobile: data.mobile.trim(),
      email: data.email?.trim() || undefined,
      billingAddress: data.billingAddress.trim(),
      deliveryAddress: data.deliveryAddress?.trim() || undefined,
      city: data.city?.trim() || undefined,
      state: data.state?.trim() || undefined,
      pincode: data.pincode?.trim() || undefined,
      gstNumber: data.gstNumber?.trim().toUpperCase() || undefined,
      remarks: data.remarks?.trim() || undefined,
      additionalContacts: extraContacts.length > 0 ? extraContacts : undefined,
      additionalLocations: extraLocations.length > 0 ? extraLocations : undefined,
      status: data.status || 'Active',
      openEnquiriesCount: 0,
      openSalesOrdersCount: 0,
      gradeStockCount: 0,
      createdAt: now,
      lastUpdated: now
    };

    setCustomers((prev) => [newCustomer, ...prev]);
    dbWrite(`Create customer ${newCustomer.code}`, () => customersApi.createCustomer(newCustomer));
    addAuditLog('Customer', newCustomer.id, newCustomer.name, 'CREATE', `Created customer ${newCustomer.code} - ${newCustomer.name}`);
    showSuccess('Customer Created', `Customer ${newCustomer.name} (${newCustomer.code}) registered successfully.`);
    return { success: true, message: 'Customer created successfully', customer: newCustomer };
  }, [customers, addAuditLog, dbWrite, showError, showSuccess]);

  const updateCustomer = useCallback((id: string, data: {
    name: string;
    contactPerson: string;
    mobile: string;
    email?: string;
    billingAddress: string;
    deliveryAddress?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstNumber?: string;
    remarks?: string;
    additionalContacts?: CustomerContact[];
    additionalLocations?: CustomerLocation[];
    status?: 'Active' | 'Inactive';
  }) => {
    const existing = customers.find((c) => c.id === id);
    if (!existing) {
      showError('Error', 'Customer not found.');
      return { success: false, message: 'Customer not found' };
    }

    // Mandatory Validations
    const trimmedName = data.name?.trim() || '';
    if (!trimmedName) {
      showError('Validation Failed', 'Customer Name is mandatory.');
      return { success: false, message: 'Customer Name is mandatory.' };
    }
    if (trimmedName.length < 2) {
      showError('Validation Failed', 'Customer Name must be at least 2 characters.');
      return { success: false, message: 'Customer Name must be at least 2 characters.' };
    }
    if (!/[a-zA-Z]/.test(trimmedName)) {
      showError('Validation Failed', 'Customer Name must contain at least one alphabet letter.');
      return { success: false, message: 'Customer Name must contain at least one alphabet letter.' };
    }
    if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedName)) {
      showError('Validation Failed', 'Customer Name contains invalid special characters (@, #, $, %, etc.).');
      return { success: false, message: 'Customer Name contains invalid special characters.' };
    }

    const trimmedContact = data.contactPerson?.trim() || '';
    if (!trimmedContact) {
      showError('Validation Failed', 'Contact Person is mandatory.');
      return { success: false, message: 'Contact Person is mandatory.' };
    }
    if (!/[a-zA-Z]/.test(trimmedContact)) {
      showError('Validation Failed', 'Contact Person must contain at least one alphabet letter.');
      return { success: false, message: 'Contact Person must contain at least one alphabet letter.' };
    }
    if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedContact)) {
      showError('Validation Failed', 'Contact Person contains invalid special characters.');
      return { success: false, message: 'Contact Person contains invalid special characters.' };
    }

    if (!data.mobile.trim() || !/^\d{10}$/.test(data.mobile.trim())) {
      showError('Validation Failed', 'Valid 10-digit Mobile Number is mandatory.');
      return { success: false, message: 'Valid 10-digit Mobile Number is mandatory.' };
    }

    const trimmedBilling = data.billingAddress?.trim() || '';
    if (!trimmedBilling) {
      showError('Validation Failed', 'Billing Address is mandatory.');
      return { success: false, message: 'Billing Address is mandatory.' };
    }
    if (/[@$%^&*_+={}\[\]|\\<>]/.test(trimmedBilling)) {
      showError('Validation Failed', 'Billing Address contains invalid special characters.');
      return { success: false, message: 'Billing Address contains invalid special characters.' };
    }

    if (data.deliveryAddress && data.deliveryAddress.trim()) {
      if (data.deliveryAddress.trim().length < 3) {
        showError('Validation Failed', 'Delivery Address must be at least 3 characters.');
        return { success: false, message: 'Delivery Address must be at least 3 characters.' };
      }
      if (/[@$%^&*_+={}\[\]|\\<>]/.test(data.deliveryAddress.trim())) {
        showError('Validation Failed', 'Delivery Address contains invalid special characters.');
        return { success: false, message: 'Delivery Address contains invalid special characters.' };
      }
    }

    if (data.city && data.city.trim()) {
      if (data.city.trim().length < 2) {
        showError('Validation Failed', 'City must be at least 2 characters.');
        return { success: false, message: 'City must be at least 2 characters.' };
      }
      if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(data.city.trim())) {
        showError('Validation Failed', 'City contains invalid special characters.');
        return { success: false, message: 'City contains invalid special characters.' };
      }
    }

    if (data.state && data.state.trim()) {
      if (data.state.trim().length < 2) {
        showError('Validation Failed', 'State must be at least 2 characters.');
        return { success: false, message: 'State must be at least 2 characters.' };
      }
      if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(data.state.trim())) {
        showError('Validation Failed', 'State contains invalid special characters.');
        return { success: false, message: 'State contains invalid special characters.' };
      }
    }
    if (data.email && data.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
      showError('Validation Failed', 'Please provide a valid Email address.');
      return { success: false, message: 'Please provide a valid Email address.' };
    }
    if (data.pincode && data.pincode.trim() && !/^\d{6}$/.test(data.pincode.trim())) {
      showError('Validation Failed', 'Pincode must be exactly 6 digits.');
      return { success: false, message: 'Pincode must be exactly 6 digits.' };
    }
    if (data.gstNumber && data.gstNumber.trim() && !isValidGstNumber(data.gstNumber)) {
      showError('Validation Failed', 'GST Number must be 15 characters in the valid GSTIN format (e.g. 24ABCDE1234F1Z5).');
      return { success: false, message: 'GST Number must be a valid 15-character GSTIN.' };
    }

    if (data.name.trim().toLowerCase() === 'general stock') {
      showError('Validation Failed', '"General Stock" is reserved for stock without a customer and cannot be used as a customer name.');
      return { success: false, message: '"General Stock" is a reserved name.' };
    }

    // Name uniqueness check excluding current record
    if (customers.some((c) => c.id !== id && c.name.toLowerCase() === data.name.trim().toLowerCase())) {
      showError('Duplicate Name', `Customer "${data.name.trim()}" already exists.`);
      return { success: false, message: `Customer "${data.name.trim()}" already exists.` };
    }

    // Business Rule: Deactivation blocked if customer has open Sales Orders or Grade Stock
    const targetStatus = data.status || existing.status;
    if (targetStatus === 'Inactive' && existing.status === 'Active') {
      const blockers = getCustomerDeactivationBlockers(existing);
      if (blockers.openOrders > 0 || blockers.stockGrades > 0) {
        showError('Deactivation Blocked', `Cannot deactivate "${existing.name}". Customer has open Sales Orders (${blockers.openOrders}) or allocated Grade Stock (${blockers.stockGrades} grade(s)).`);
        return { success: false, message: 'Cannot deactivate customer with open Sales Orders or allocated Grade Stock.' };
      }
    }

    // Additional contacts / locations: untouched unless the form sent them
    let extraContacts = existing.additionalContacts;
    let extraLocations = existing.additionalLocations;
    if (data.additionalContacts !== undefined || data.additionalLocations !== undefined) {
      const newContacts = cleanContacts(data.additionalContacts ?? existing.additionalContacts);
      const newLocations = cleanLocations(data.additionalLocations ?? existing.additionalLocations);
      const extrasError = validateContacts(newContacts) || validateLocations(newLocations);
      if (extrasError) {
        showError('Validation Failed', extrasError);
        return { success: false, message: extrasError };
      }
      // Never write an empty array to a customer that has none yet (keeps saves identical before migration 13)
      extraContacts = newContacts.length === 0 && existing.additionalContacts === undefined ? undefined : newContacts;
      extraLocations = newLocations.length === 0 && existing.additionalLocations === undefined ? undefined : newLocations;
    }

    const updated: Customer = {
      ...existing,
      additionalContacts: extraContacts,
      additionalLocations: extraLocations,
      name: data.name.trim(),
      contactPerson: data.contactPerson.trim(),
      mobile: data.mobile.trim(),
      email: data.email?.trim() || undefined,
      billingAddress: data.billingAddress.trim(),
      deliveryAddress: data.deliveryAddress?.trim() || undefined,
      city: data.city?.trim() || undefined,
      state: data.state?.trim() || undefined,
      pincode: data.pincode?.trim() || undefined,
      gstNumber: data.gstNumber?.trim().toUpperCase() || undefined,
      remarks: data.remarks?.trim() || undefined,
      status: targetStatus,
      lastUpdated: new Date().toISOString()
    };

    setCustomers((prev) => prev.map((c) => (c.id === id ? updated : c)));

    // Stock, batches, dispatches, waste, orders and enquiries refer to the customer by NAME,
    // so a rename must be carried through or the customer's Grade Stock is orphaned.
    const renamed = existing.name !== updated.name;
    if (renamed) {
      const oldName = existing.name;
      const newName = updated.name;
      setGradeStockLedger((prev) => prev.map((l) => (l.customerName === oldName ? { ...l, customerName: newName } : l)));
      setWasteRecords((prev) => prev.map((w) => (w.customerName === oldName ? { ...w, customerName: newName } : w)));
      setBatches((prev) => prev.map((b) => (b.customerName === oldName ? { ...b, customerName: newName } : b)));
      setDispatches((prev) => prev.map((d) => (d.customerName === oldName ? { ...d, customerName: newName } : d)));
      setSalesOrders((prev) => prev.map((so) => (so.customerId === id ? { ...so, customerName: newName } : so)));
      setEnquiries((prev) => prev.map((e) => (e.customerId === id ? { ...e, customerName: newName } : e)));
    }
    dbWrite(`Update customer ${updated.code}`, async () => {
      await customersApi.updateCustomer(
        id,
        withNulls(updated, ['email', 'deliveryAddress', 'city', 'state', 'pincode', 'gstNumber', 'remarks'])
      );
      if (renamed) await customersApi.cascadeRename(existing.name, updated.name);
    });
    addAuditLog('Customer', updated.id, updated.name, 'UPDATE', `Updated details for customer ${updated.code} - ${updated.name}`);
    showSuccess('Customer Updated', `Customer ${updated.name} updated successfully.`);
    return { success: true, message: 'Customer updated successfully', customer: updated };
  }, [customers, getCustomerDeactivationBlockers, addAuditLog, dbWrite, showError, showSuccess]);

  const toggleCustomerStatus = useCallback((id: string) => {
    const cust = customers.find((c) => c.id === id);
    if (!cust) {
      showError('Error', 'Customer not found.');
      return { success: false, message: 'Customer not found' };
    }

    if (cust.status === 'Active') {
      // Check deactivation block rule: cannot deactivate if customer has open Sales Orders or Grade Stock (Rule 4.6)
      const blockers = getCustomerDeactivationBlockers(cust);
      if (blockers.openOrders > 0 || blockers.stockGrades > 0) {
        showError(
          'Deactivation Blocked',
          `Cannot deactivate "${cust.name}". Customer has open Sales Orders (${blockers.openOrders}) or allocated Grade Stock in warehouse (${blockers.stockGrades} grade(s)).`
        );
        return { success: false, message: 'Cannot deactivate customer with open Sales Orders or Grade Stock.' };
      }

      setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, status: 'Inactive', lastUpdated: new Date().toISOString() } : c)));
      dbWrite(`Deactivate customer ${cust.code}`, () => customersApi.updateCustomer(id, { status: 'Inactive' }));
      addAuditLog('Customer', cust.id, cust.name, 'DEACTIVATE', `Deactivated customer ${cust.code} - ${cust.name}`);
      showWarning('Customer Deactivated', `Customer ${cust.name} is now Inactive.`);
      return { success: true, message: 'Customer deactivated' };
    } else {
      setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, status: 'Active', lastUpdated: new Date().toISOString() } : c)));
      dbWrite(`Activate customer ${cust.code}`, () => customersApi.updateCustomer(id, { status: 'Active' }));
      addAuditLog('Customer', cust.id, cust.name, 'ACTIVATE', `Activated customer ${cust.code} - ${cust.name}`);
      showSuccess('Customer Activated', `Customer ${cust.name} is now Active.`);
      return { success: true, message: 'Customer activated' };
    }
  }, [customers, getCustomerDeactivationBlockers, addAuditLog, dbWrite, showError, showSuccess, showWarning]);

  // Tab Data Getters
  const getCustomerEnquiries = useCallback((customerId: string): CustomerEnquiry[] => {
    const customerEnquiries = enquiries.filter((e) => e.customerId === customerId);
    return customerEnquiries.map((enq) => {
      const firstItem = enq.items[0];
      return {
        id: enq.id,
        enquiryNo: enq.enquiryNo,
        date: enq.enquiryDate,
        gradeCode: firstItem ? firstItem.gradeCode : '—',
        gradeName: firstItem
          ? `${firstItem.gradeName}${enq.items.length > 1 ? ` (+${enq.items.length - 1})` : ''}`
          : '—',
        quantity: enq.items.reduce((sum, it) => sum + (it.requiredQuantity || 0), 0),
        unit: firstItem?.unit || 'KG',
        stage: (enq.stage === 'In Discussion' || enq.stage === 'Quotation Sent' || enq.stage === 'On Hold'
          ? 'In Progress'
          : enq.stage) as any
      };
    });
  }, [enquiries]);

  const getCustomerSalesOrders = useCallback((customerId: string): CustomerSalesOrder[] => {
    const custOrders = salesOrders.filter((s) => s.customerId === customerId);
    return custOrders.map((so) => {
      const firstItem = so.items[0];
      return {
        id: so.id,
        orderNo: so.salesOrderNo,
        orderDate: so.salesOrderDate,
        deliveryDate: so.deliveryDate,
        gradeCode: firstItem ? firstItem.gradeCode : '—',
        gradeName: firstItem
          ? `${firstItem.gradeName}${so.items.length > 1 ? ` (+${so.items.length - 1})` : ''}`
          : '—',
        quantity: so.items.reduce((sum, it) => sum + (it.orderedQty || 0), 0),
        unit: firstItem?.unit || 'KG',
        status: (so.status === 'Open' ? 'Draft' : so.status === 'Completed' ? 'Completed' : so.status === 'Cancelled' ? 'Cancelled' : 'In Production') as any
      };
    });
  }, [salesOrders]);

  const getCustomerGradeStock = useCallback((customerId: string): CustomerGradeStock[] => {
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return [];

    const customerLedgers = gradeStockLedger.filter((l) => l.customerName === cust.name);
    const uniqueGradeIds = Array.from(new Set(customerLedgers.map((l) => l.gradeId)));

    return uniqueGradeIds.map((gId) => {
      const gLedgers = customerLedgers.filter((l) => l.gradeId === gId);
      const latest = gLedgers[0];
      const grade = grades.find((g) => g.id === gId);
      const unit = latest?.unit || (grade ? unitsMap.get(grade.unitId)?.shortCode : 'KG') || 'KG';

      return {
        id: `stk-${gId}-${cust.id}`,
        gradeCode: grade?.code || latest?.gradeCode || 'GR',
        gradeName: grade?.name || latest?.gradeName || 'Grade',
        allocatedStock: latest ? latest.balanceAfter : 0,
        unit,
        warehouseLocation: 'FG Warehouse Bay',
        lastUpdated: latest ? latest.date : '-'
      };
    }).filter((s) => s.allocatedStock > 0);
  }, [customers, gradeStockLedger, grades, unitsMap]);

  const getCustomerDispatches = useCallback((customerId: string): CustomerDispatch[] => {
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return [];
    return dispatches
      .filter((d) => d.customerId === customerId || d.customerName === cust.name)
      .map((d) => ({
        id: d.id,
        dispatchNo: d.dispatchNo,
        dispatchDate: d.dispatchDate,
        gradeName: d.items.map((i) => i.gradeName).join(', '),
        dispatchedQuantity: d.items.reduce((sum, i) => sum + i.dispatchQty, 0),
        unit: d.items[0]?.unit || 'KG',
        transporterName: d.vehicleNo ? `Vehicle: ${d.vehicleNo}` : 'Consignment Direct',
        vehicleNo: d.vehicleNo || '—',
        status: d.status === 'Dispatched' ? 'Dispatched' : 'Delivered'
      }));
  }, [customers, dispatches]);

  // Enquiry Operations
  const createEnquiry = useCallback((data: {
    enquiryDate?: string;
    customerId: string;
    contactPerson?: string;
    enquirySource?: EnquirySource;
    expectedDeliveryDate?: string;
    stage?: EnquiryStage;
    followUpDate?: string;
    remarks?: string;
    items: {
      gradeId: string;
      requiredQuantity: number;
      specialRequirement?: string;
    }[];
  }) => {
    const customer = customers.find((c) => c.id === data.customerId);
    if (!customer) {
      showError('Validation Error', 'Customer is required.');
      return { success: false, message: 'Invalid customer' };
    }
    if (customer.status !== 'Active') {
      showError('Validation Error', 'Only Active Customers can be selected for an enquiry.');
      return { success: false, message: 'Customer is inactive' };
    }

    if (!data.items || data.items.length === 0) {
      showError('Validation Error', 'An Enquiry must have at least one Grade item.');
      return { success: false, message: 'At least one Grade is required' };
    }

    // Check duplicate grades
    const gradeIds = data.items.map((it) => it.gradeId);
    const uniqueGradeIds = new Set(gradeIds);
    if (uniqueGradeIds.size !== gradeIds.length) {
      showError('Validation Error', 'The same Grade cannot be added twice in one enquiry.');
      return { success: false, message: 'Duplicate grade in enquiry' };
    }

    const processedItems: EnquiryGradeItem[] = [];
    for (const it of data.items) {
      const grade = grades.find((g) => g.id === it.gradeId);
      if (!grade) {
        showError('Validation Error', 'Selected grade not found.');
        return { success: false, message: 'Grade not found' };
      }
      if (grade.status !== 'Active') {
        showError('Validation Error', `Grade "${grade.name}" is inactive. Only Active Grades can be used.`);
        return { success: false, message: 'Grade is inactive' };
      }
      if (!it.requiredQuantity || it.requiredQuantity <= 0) {
        showError('Validation Error', `Required quantity for "${grade.name}" must be greater than zero.`);
        return { success: false, message: 'Quantity must be > 0' };
      }

      const activeRecipe = recipes.find((r) => r.gradeId === grade.id && r.status === 'Active');
      const unit = unitsMap.get(grade.unitId)?.shortCode || 'KG';

      processedItems.push({
        id: 'item-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        gradeId: grade.id,
        gradeCode: grade.code,
        gradeName: grade.name,
        requiredQuantity: Number(it.requiredQuantity),
        unit,
        activeRecipeVersion: activeRecipe ? activeRecipe.version : 'Not Available',
        specialRequirement: it.specialRequirement?.trim() || undefined
      });
    }

    const existingEnquiryNums = enquiries
      .map((e) => {
        const match = e.enquiryNo.match(/^ENQ-(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n));
    const seq = (existingEnquiryNums.length > 0 ? Math.max(...existingEnquiryNums) : 0) + 1;
    const enquiryNo = `ENQ-${String(seq).padStart(3, '0')}`;
    const initialStage = data.stage || 'New';
    const now = new Date().toISOString();
    const todayStr = todayLocal();

    const initialHistory: EnquiryStageHistoryItem = {
      id: 'hist-' + Date.now(),
      stage: initialStage,
      changedBy: currentUser.name,
      changedByRole: currentUser.role,
      timestamp: now,
      remark: 'Enquiry created'
    };

    const newEnquiry: Enquiry = {
      id: 'enq-' + Date.now(),
      enquiryNo,
      enquiryDate: data.enquiryDate || todayStr,
      customerId: customer.id,
      customerName: customer.name,
      contactPerson: data.contactPerson?.trim() || customer.contactPerson,
      enquirySource: data.enquirySource,
      expectedDeliveryDate: data.expectedDeliveryDate || undefined,
      stage: initialStage,
      followUpDate: data.followUpDate || undefined,
      remarks: data.remarks?.trim() || undefined,
      items: processedItems,
      stageHistory: [initialHistory],
      createdBy: currentUser.name,
      createdAt: now,
      lastUpdated: now
    };

    setEnquiries((prev) => [newEnquiry, ...prev]);
    dbWrite(`Create enquiry ${enquiryNo}`, () =>
      enquiriesApi.createEnquiry(newEnquiry, processedItems, [initialHistory])
    );
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customer.id
          ? { ...c, openEnquiriesCount: (c.openEnquiriesCount || 0) + 1, lastUpdated: now }
          : c
      )
    );

    addAuditLog('Enquiry', newEnquiry.id, newEnquiry.enquiryNo, 'CREATE', `Created enquiry ${newEnquiry.enquiryNo} for customer ${customer.name}`);
    showSuccess('Enquiry Created', `Enquiry ${enquiryNo} has been created successfully.`);
    return { success: true, message: 'Enquiry created successfully', enquiry: newEnquiry };
  }, [customers, grades, recipes, unitsMap, enquiries, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const updateEnquiry = useCallback((id: string, data: {
    contactPerson?: string;
    enquirySource?: EnquirySource;
    expectedDeliveryDate?: string;
    stage?: EnquiryStage;
    followUpDate?: string;
    lostReason?: string;
    remarks?: string;
    items?: {
      gradeId: string;
      requiredQuantity: number;
      specialRequirement?: string;
    }[];
  }) => {
    const existing = enquiries.find((e) => e.id === id);
    if (!existing) {
      showError('Error', 'Enquiry not found.');
      return { success: false, message: 'Enquiry not found' };
    }

    const isClosed = existing.stage === 'Won' || existing.stage === 'Lost';
    if (isClosed) {
      const updated: Enquiry = {
        ...existing,
        remarks: data.remarks !== undefined ? data.remarks.trim() : existing.remarks,
        lastUpdated: new Date().toISOString()
      };
      setEnquiries((prev) => prev.map((e) => (e.id === id ? updated : e)));
      dbWrite(`Update remarks of ${updated.enquiryNo}`, () =>
        enquiriesApi.updateEnquiry(id, withNulls({ remarks: updated.remarks } as Partial<Enquiry>, ['remarks']))
      );
      addAuditLog('Enquiry', updated.id, updated.enquiryNo, 'UPDATE', `Updated remarks for closed enquiry ${updated.enquiryNo}`);
      showSuccess('Enquiry Updated', `Remarks updated for ${updated.enquiryNo}.`);
      return { success: true, message: 'Remarks updated successfully', enquiry: updated };
    }

    let updatedItems = existing.items;
    if (data.items && data.items.length > 0 && !isClosed) {
      const gradeIds = data.items.map((it) => it.gradeId);
      const uniqueGradeIds = new Set(gradeIds);
      if (uniqueGradeIds.size !== gradeIds.length) {
        showError('Validation Error', 'The same Grade cannot be added twice in one enquiry.');
        return { success: false, message: 'Duplicate grade in enquiry' };
      }

      const processedItems: EnquiryGradeItem[] = [];
      for (const it of data.items) {
        const grade = grades.find((g) => g.id === it.gradeId);
        if (!grade) continue;
        const activeRecipe = recipes.find((r) => r.gradeId === grade.id && r.status === 'Active');
        const unit = unitsMap.get(grade.unitId)?.shortCode || 'KG';
        processedItems.push({
          id: 'item-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
          gradeId: grade.id,
          gradeCode: grade.code,
          gradeName: grade.name,
          requiredQuantity: Number(it.requiredQuantity),
          unit,
          activeRecipeVersion: activeRecipe ? activeRecipe.version : 'Not Available',
          specialRequirement: it.specialRequirement?.trim() || undefined
        });
      }
      updatedItems = processedItems;
    }

    let newStage = existing.stage;
    let newHistory = existing.stageHistory;
    let newLostReason = existing.lostReason;

    if (data.stage && data.stage !== existing.stage && !isClosed) {
      newStage = data.stage;
      if (newStage === 'Lost') {
        if (!data.lostReason || !data.lostReason.trim()) {
          showError('Validation Error', 'Lost Reason is mandatory when stage is set to Lost.');
          return { success: false, message: 'Lost reason is mandatory' };
        }
        newLostReason = data.lostReason.trim();
      }
      newHistory = [
        ...existing.stageHistory,
        {
          id: 'hist-' + Date.now(),
          stage: newStage,
          changedBy: currentUser.name,
          changedByRole: currentUser.role,
          timestamp: new Date().toISOString(),
          remark: 'Stage changed via Enquiry Edit form',
          lostReason: newStage === 'Lost' ? newLostReason : undefined
        }
      ];
    }

    const updated: Enquiry = {
      ...existing,
      contactPerson: data.contactPerson !== undefined ? data.contactPerson.trim() : existing.contactPerson,
      enquirySource: data.enquirySource !== undefined ? data.enquirySource : existing.enquirySource,
      expectedDeliveryDate: data.expectedDeliveryDate !== undefined ? data.expectedDeliveryDate : existing.expectedDeliveryDate,
      stage: newStage,
      lostReason: newLostReason,
      stageHistory: newHistory,
      followUpDate: data.followUpDate !== undefined ? data.followUpDate : existing.followUpDate,
      remarks: data.remarks !== undefined ? data.remarks.trim() : existing.remarks,
      items: updatedItems,
      lastUpdated: new Date().toISOString()
    };

    setEnquiries((prev) => prev.map((e) => (e.id === id ? updated : e)));
    dbWrite(`Update enquiry ${updated.enquiryNo}`, async () => {
      await enquiriesApi.updateEnquiry(
        id,
        withNulls(updated, ['contactPerson', 'enquirySource', 'expectedDeliveryDate', 'followUpDate', 'lostReason', 'remarks']),
        data.items && data.items.length > 0 && !isClosed ? updatedItems : undefined
      );
      for (const h of newHistory.slice(existing.stageHistory.length)) {
        await enquiriesApi.addStageHistory(id, h);
      }
    });
    addAuditLog('Enquiry', updated.id, updated.enquiryNo, 'UPDATE', `Updated enquiry ${updated.enquiryNo}`);
    showSuccess('Enquiry Updated', `Enquiry ${updated.enquiryNo} details saved.`);
    return { success: true, message: 'Enquiry updated successfully', enquiry: updated };
  }, [enquiries, grades, recipes, unitsMap, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const changeEnquiryStage = useCallback((id: string, newStage: EnquiryStage, remark?: string, lostReason?: string) => {
    const existing = enquiries.find((e) => e.id === id);
    if (!existing) {
      showError('Error', 'Enquiry not found.');
      return { success: false, message: 'Enquiry not found' };
    }

    if (existing.stage === newStage) {
      return { success: true, message: 'Stage is already ' + newStage };
    }

    if ((existing.stage === 'Won' || existing.stage === 'Lost') && currentUser.role !== 'Admin') {
      showError('Permission Denied', 'A Won or Lost enquiry is closed. Only an Administrator can reopen it.');
      return { success: false, message: 'Only Admin can modify closed enquiry' };
    }

    if (newStage === 'Lost' && (!lostReason || !lostReason.trim())) {
      showError('Validation Error', 'Lost Reason is mandatory when stage is set to Lost.');
      return { success: false, message: 'Lost reason is mandatory' };
    }

    const now = new Date().toISOString();
    const historyItem: EnquiryStageHistoryItem = {
      id: 'hist-' + Date.now(),
      stage: newStage,
      changedBy: currentUser.name,
      changedByRole: currentUser.role,
      timestamp: now,
      remark: remark?.trim() || undefined,
      lostReason: newStage === 'Lost' ? lostReason?.trim() : undefined
    };

    const updated: Enquiry = {
      ...existing,
      stage: newStage,
      lostReason: newStage === 'Lost' ? lostReason?.trim() : existing.lostReason,
      stageHistory: [...existing.stageHistory, historyItem],
      lastUpdated: now
    };

    setEnquiries((prev) => prev.map((e) => (e.id === id ? updated : e)));
    dbWrite(`Change stage of ${updated.enquiryNo}`, async () => {
      await enquiriesApi.updateEnquiry(id, { stage: updated.stage, lostReason: updated.lostReason });
      await enquiriesApi.addStageHistory(id, historyItem);
    });
    addAuditLog(
      'Enquiry',
      updated.id,
      updated.enquiryNo,
      'STAGE_CHANGE',
      `Changed stage from "${existing.stage}" to "${newStage}" for enquiry ${updated.enquiryNo}. Remark: ${remark || 'N/A'}`
    );
    showSuccess('Stage Updated', `Enquiry ${updated.enquiryNo} stage changed to "${newStage}".`);
    return { success: true, message: 'Stage updated successfully' };
  }, [enquiries, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const convertEnquiryToSalesOrder = useCallback((id: string) => {
    const existing = enquiries.find((e) => e.id === id);
    if (!existing) {
      showError('Error', 'Enquiry not found.');
      return { success: false, message: 'Enquiry not found' };
    }

    if (existing.stage !== 'Won') {
      showError('Action Denied', 'A Sales Order can be created only from an enquiry with Stage = Won.');
      return { success: false, message: 'Enquiry stage must be Won' };
    }

    const enquiryCustomer = customers.find((c) => c.id === existing.customerId);
    if (!enquiryCustomer || enquiryCustomer.status !== 'Active') {
      showError('Validation Error', 'Only an Active Customer can be used for a Sales Order. Reactivate the customer first.');
      return { success: false, message: 'Customer is inactive' };
    }

    if (existing.linkedSalesOrderNo) {
      showWarning('Already Converted', `This enquiry is already linked to Sales Order ${existing.linkedSalesOrderNo}.`);
      return { success: true, message: 'Already linked', salesOrderNo: existing.linkedSalesOrderNo };
    }

    const existingSO = salesOrders.find((s) => s.enquiryId === id);
    if (existingSO) {
      showWarning('Already Converted', `This enquiry is already linked to Sales Order ${existingSO.salesOrderNo}.`);
      return { success: true, message: 'Already linked', salesOrderNo: existingSO.salesOrderNo };
    }

    const existingSONums = salesOrders
      .map((s) => {
        const match = s.salesOrderNo.match(/^SO-(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n));
    const nextSeq = (existingSONums.length > 0 ? Math.max(...existingSONums) : 0) + 1;
    const salesOrderNo = `SO-${String(nextSeq).padStart(3, '0')}`;
    const now = new Date().toISOString();
    const today = todayLocal();

    const soItems: SalesOrderGradeItem[] = existing.items.map((it) => ({
      id: 'so-item-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      gradeId: it.gradeId,
      gradeCode: it.gradeCode,
      gradeName: it.gradeName,
      unit: it.unit,
      activeRecipeVersion: it.activeRecipeVersion,
      orderedQty: it.requiredQuantity,
      batchQty: 0,
      dispatchedQty: 0,
      pendingQty: it.requiredQuantity,
      lineDeliveryDate: existing.expectedDeliveryDate || today,
      remarks: it.specialRequirement
    }));

    const newSO: SalesOrder = {
      id: 'so-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      salesOrderNo,
      salesOrderDate: today,
      customerId: existing.customerId,
      customerName: existing.customerName,
      enquiryId: existing.id,
      enquiryNo: existing.enquiryNo,
      deliveryDate: existing.expectedDeliveryDate || today,
      deliveryAddress: customers.find((c) => c.id === existing.customerId)?.deliveryAddress || customers.find((c) => c.id === existing.customerId)?.billingAddress,
      remarks: existing.remarks ? `Converted from enquiry ${existing.enquiryNo}: ${existing.remarks}` : `Converted from enquiry ${existing.enquiryNo}`,
      status: 'Open',
      items: soItems,
      linkedBatches: [],
      linkedDispatches: [],
      history: [
        {
          id: 'so-hist-' + Date.now(),
          action: 'Created',
          changedBy: currentUser.name,
          changedByRole: currentUser.role,
          timestamp: now,
          details: `Sales Order created from Won enquiry ${existing.enquiryNo}`
        }
      ],
      createdBy: currentUser.name,
      createdAt: now,
      lastUpdated: now
    };

    const updatedEnquiry: Enquiry = {
      ...existing,
      linkedSalesOrderNo: salesOrderNo,
      lastUpdated: now
    };

    setSalesOrders((prev) => [newSO, ...prev]);
    setEnquiries((prev) => prev.map((e) => (e.id === id ? updatedEnquiry : e)));
    dbWrite(`Create sales order ${salesOrderNo}`, async () => {
      await salesOrdersApi.createSalesOrder(newSO, soItems, newSO.history);
      await enquiriesApi.updateEnquiry(id, { linkedSalesOrderNo: salesOrderNo });
    });

    addAuditLog('SalesOrder', newSO.id, newSO.salesOrderNo, 'CREATE', `Created Sales Order ${salesOrderNo} from enquiry ${existing.enquiryNo}`);
    addAuditLog('Enquiry', existing.id, existing.enquiryNo, 'CONVERT_SO', `Converted enquiry ${existing.enquiryNo} to Sales Order ${salesOrderNo}`);

    showSuccess('Sales Order Created', `Enquiry ${existing.enquiryNo} successfully converted to Sales Order ${salesOrderNo}.`);
    return { success: true, message: 'Sales Order created', salesOrderNo };
  }, [enquiries, salesOrders, customers, currentUser, addAuditLog, dbWrite, showError, showSuccess, showWarning]);

  // ==========================================
  // SALES ORDER ACTIONS
  // ==========================================

  const createSalesOrder = useCallback((data: {
    salesOrderDate?: string;
    customerId: string;
    enquiryId?: string;
    customerPoNo?: string;
    customerPoDate?: string;
    customerPoCopy?: {
      fileName: string;
      fileSize: number;
      fileType: string;
      dataUrl?: string;
    };
    deliveryDate: string;
    deliveryAddress?: string;
    remarks?: string;
    items: {
      gradeId: string;
      orderedQty: number;
      lineDeliveryDate?: string;
      remarks?: string;
    }[];
  }) => {
    const customer = customers.find((c) => c.id === data.customerId);
    if (!customer) {
      showError('Validation Error', 'Customer is required.');
      return { success: false, message: 'Customer is required' };
    }
    if (customer.status !== 'Active') {
      showError('Validation Error', 'Only Active Customers can be selected.');
      return { success: false, message: 'Customer is inactive' };
    }

    // VM-036 Section 6.4: Enquiry No offers only the WON enquiries of the selected customer
    if (data.enquiryId) {
      const linkedEnquiry = enquiries.find((e) => e.id === data.enquiryId);
      if (!linkedEnquiry || linkedEnquiry.stage !== 'Won' || linkedEnquiry.customerId !== data.customerId) {
        showError('Validation Error', 'The selected Enquiry must be a Won enquiry of the same customer.');
        return { success: false, message: 'Invalid enquiry link' };
      }
      if (linkedEnquiry.linkedSalesOrderNo) {
        showError('Validation Error', `Enquiry ${linkedEnquiry.enquiryNo} is already linked to Sales Order ${linkedEnquiry.linkedSalesOrderNo}.`);
        return { success: false, message: 'Enquiry already converted' };
      }
    }

    if (!data.items || data.items.length === 0) {
      showError('Validation Error', 'A Sales Order must have at least one Grade.');
      return { success: false, message: 'At least one Grade is required' };
    }

    // Check duplicate grades
    const gradeIds = data.items.map((it) => it.gradeId);
    if (new Set(gradeIds).size !== gradeIds.length) {
      showError('Validation Error', 'The same Grade cannot be added twice in one Sales Order.');
      return { success: false, message: 'Duplicate grade in Sales Order' };
    }

    const orderDate = data.salesOrderDate || todayLocal();
    if (data.deliveryDate < orderDate) {
      showError('Validation Error', 'Delivery Date cannot be before Sales Order Date.');
      return { success: false, message: 'Delivery Date before Sales Order Date' };
    }

    // Customer PO Date cannot be future date
    if (data.customerPoDate) {
      const today = todayLocal();
      if (data.customerPoDate > today) {
        showError('Validation Error', 'Customer PO Date cannot be a future date.');
        return { success: false, message: 'Customer PO Date cannot be in the future' };
      }
    }

    // Warning if same Customer PO No exists for this customer (Rule 6.7)
    if (data.customerPoNo && data.customerPoNo.trim()) {
      const dupPO = salesOrders.find(
        (s) => s.customerId === data.customerId && s.customerPoNo?.toLowerCase() === data.customerPoNo?.trim().toLowerCase()
      );
      if (dupPO) {
        showWarning('Duplicate Customer PO Warning', `Customer PO "${data.customerPoNo}" is already recorded on Sales Order ${dupPO.salesOrderNo}.`);
      }
    }

    const processedItems: SalesOrderGradeItem[] = [];
    for (const it of data.items) {
      const grade = grades.find((g) => g.id === it.gradeId);
      if (!grade) {
        showError('Validation Error', 'Selected grade not found.');
        return { success: false, message: 'Grade not found' };
      }
      if (grade.status !== 'Active') {
        showError('Validation Error', `Grade "${grade.name}" is inactive. Only Active Grades can be used.`);
        return { success: false, message: 'Grade is inactive' };
      }
      if (!it.orderedQty || it.orderedQty <= 0) {
        showError('Validation Error', `Ordered quantity for "${grade.name}" must be greater than zero.`);
        return { success: false, message: 'Ordered quantity must be > 0' };
      }

      const activeRecipe = recipes.find((r) => r.gradeId === grade.id && r.status === 'Active');
      const unit = unitsMap.get(grade.unitId)?.shortCode || 'KG';

      processedItems.push({
        id: 'so-item-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        gradeId: grade.id,
        gradeCode: grade.code,
        gradeName: grade.name,
        unit,
        activeRecipeVersion: activeRecipe ? activeRecipe.version : 'Not Available',
        orderedQty: Number(it.orderedQty),
        batchQty: 0,
        dispatchedQty: 0,
        pendingQty: Number(it.orderedQty),
        lineDeliveryDate: it.lineDeliveryDate || data.deliveryDate,
        remarks: it.remarks?.trim() || undefined
      });
    }

    const existingSONums = salesOrders
      .map((s) => {
        const match = s.salesOrderNo.match(/^SO-(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n));
    const seq = (existingSONums.length > 0 ? Math.max(...existingSONums) : 0) + 1;
    const salesOrderNo = `SO-${String(seq).padStart(3, '0')}`;
    const now = new Date().toISOString();

    const newSO: SalesOrder = {
      id: 'so-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      salesOrderNo,
      salesOrderDate: orderDate,
      customerId: customer.id,
      customerName: customer.name,
      enquiryId: data.enquiryId,
      enquiryNo: data.enquiryId ? enquiries.find((e) => e.id === data.enquiryId)?.enquiryNo : undefined,
      customerPoNo: data.customerPoNo?.trim() || undefined,
      customerPoDate: data.customerPoDate || undefined,
      customerPoCopy: data.customerPoCopy,
      deliveryDate: data.deliveryDate,
      deliveryAddress: data.deliveryAddress?.trim() || customer.deliveryAddress || customer.billingAddress,
      remarks: data.remarks?.trim() || undefined,
      status: 'Open',
      items: processedItems,
      linkedBatches: [],
      linkedDispatches: [],
      history: [
        {
          id: 'so-hist-' + Date.now(),
          action: 'Created',
          changedBy: currentUser.name,
          changedByRole: currentUser.role,
          timestamp: now,
          details: `Sales Order ${salesOrderNo} created with ${processedItems.length} grade line(s).`
        }
      ],
      createdBy: currentUser.name,
      createdAt: now,
      lastUpdated: now
    };

    setSalesOrders((prev) => [newSO, ...prev]);

    // If linked to an enquiry, update enquiry's linkedSalesOrderNo
    if (data.enquiryId) {
      setEnquiries((prev) =>
        prev.map((e) => (e.id === data.enquiryId ? { ...e, linkedSalesOrderNo: salesOrderNo, lastUpdated: now } : e))
      );
    }

    dbWrite(`Create sales order ${salesOrderNo}`, async () => {
      await salesOrdersApi.createSalesOrder(newSO, processedItems, newSO.history);
      if (data.enquiryId) await enquiriesApi.updateEnquiry(data.enquiryId, { linkedSalesOrderNo: salesOrderNo });
    });

    addAuditLog('SalesOrder', newSO.id, newSO.salesOrderNo, 'CREATE', `Created Sales Order ${newSO.salesOrderNo} for ${customer.name}`);
    showSuccess('Sales Order Created', `Sales Order ${salesOrderNo} has been successfully created.`);
    return { success: true, message: 'Sales Order created', salesOrder: newSO };
  }, [customers, salesOrders, grades, recipes, unitsMap, enquiries, currentUser, addAuditLog, dbWrite, showError, showSuccess, showWarning]);

  const updateSalesOrder = useCallback((id: string, data: {
    customerPoNo?: string;
    customerPoDate?: string;
    customerPoCopy?: {
      fileName: string;
      fileSize: number;
      fileType: string;
      dataUrl?: string;
    };
    deliveryDate: string;
    deliveryAddress?: string;
    remarks?: string;
    items?: {
      id?: string;
      gradeId: string;
      orderedQty: number;
      lineDeliveryDate?: string;
      remarks?: string;
    }[];
  }) => {
    const existing = salesOrders.find((s) => s.id === id);
    if (!existing) {
      showError('Error', 'Sales Order not found.');
      return { success: false, message: 'Sales Order not found' };
    }

    if (existing.status === 'Cancelled' || existing.status === 'Completed') {
      showError('Action Denied', `Cannot edit a ${existing.status} Sales Order.`);
      return { success: false, message: 'Order is closed' };
    }

    if (data.deliveryDate < existing.salesOrderDate) {
      showError('Validation Error', 'Delivery Date cannot be before Sales Order Date.');
      return { success: false, message: 'Delivery date invalid' };
    }

    if (data.customerPoDate) {
      const today = todayLocal();
      if (data.customerPoDate > today) {
        showError('Validation Error', 'Customer PO Date cannot be a future date.');
        return { success: false, message: 'Customer PO Date cannot be future' };
      }
    }

    // Process items if provided
    let updatedItems = existing.items;
    if (data.items) {
      if (data.items.length === 0) {
        showError('Validation Error', 'A Sales Order must contain at least one Grade.');
        return { success: false, message: 'At least one grade required' };
      }

      // Check duplicates
      const gradeIds = data.items.map((i) => i.gradeId);
      if (new Set(gradeIds).size !== gradeIds.length) {
        showError('Validation Error', 'Duplicate grades are not allowed in the same Sales Order.');
        return { success: false, message: 'Duplicate grades' };
      }

      // A grade line that already has dispatches or batches cannot simply be removed from the order.
      for (const prevItem of existing.items) {
        const stillThere = data.items.some((it) => it.gradeId === prevItem.gradeId || it.id === prevItem.id);
        if (!stillThere && ((prevItem.dispatchedQty || 0) > 0 || (prevItem.batchQty || 0) > 0)) {
          showError(
            'Validation Error',
            `Grade ${prevItem.gradeName} cannot be removed because it already has ${
              (prevItem.dispatchedQty || 0) > 0 ? 'dispatched quantity' : 'batches'
            } against this order.`
          );
          return { success: false, message: 'Cannot remove a grade line that has dispatches or batches' };
        }
      }

      // Invariant: Ordered Quantity cannot be reduced below the Dispatched Qty.
      for (const it of data.items) {
        const prevItem = existing.items.find((prev) => prev.gradeId === it.gradeId || prev.id === it.id);
        const dispatched = prevItem?.dispatchedQty || 0;
        if (Number(it.orderedQty) < dispatched) {
          showError('Validation Error', `Ordered Quantity for grade cannot be reduced below Dispatched Quantity (${dispatched} ${prevItem?.unit || 'KG'}).`);
          return { success: false, message: 'Ordered qty cannot be less than dispatched qty' };
        }
      }

      updatedItems = data.items.map((it) => {
        const prevItem = existing.items.find((prev) => prev.gradeId === it.gradeId || prev.id === it.id);
        const grade = grades.find((g) => g.id === it.gradeId) || { name: 'Unknown', code: '—', unitId: '' };
        const unit = prevItem?.unit || unitsMap.get(grade.unitId)?.shortCode || 'KG';
        const activeRecipe = recipes.find((r) => r.gradeId === it.gradeId && r.status === 'Active');
        const batchQty = prevItem?.batchQty || 0;
        const dispatchedQty = prevItem?.dispatchedQty || 0;
        const orderedQty = Number(it.orderedQty);
        const pendingQty = Math.max(0, orderedQty - dispatchedQty);

        return {
          id: prevItem?.id || ('so-item-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6)),
          gradeId: it.gradeId,
          gradeCode: prevItem?.gradeCode || grade.code,
          gradeName: prevItem?.gradeName || grade.name,
          unit,
          activeRecipeVersion: activeRecipe ? activeRecipe.version : (prevItem?.activeRecipeVersion || 'Not Available'),
          orderedQty,
          batchQty,
          dispatchedQty,
          pendingQty,
          lineDeliveryDate: it.lineDeliveryDate || data.deliveryDate,
          remarks: it.remarks?.trim() || undefined
        };
      });
    }

    const now = new Date().toISOString();
    const historyItem: SalesOrderHistoryItem = {
      id: 'so-hist-' + Date.now(),
      action: 'Edited',
      changedBy: currentUser.name,
      changedByRole: currentUser.role,
      timestamp: now,
      details: `Updated header fields / line items.`
    };

    // VM-036 Section 6.6: Completed = Pending Qty is zero for every Grade (set automatically)
    const anyDispatched = updatedItems.some((i) => (i.dispatchedQty || 0) > 0);
    const allPendingZero = updatedItems.every((i) => i.pendingQty <= 0);
    const newStatus: SalesOrderStatus = anyDispatched && allPendingZero ? 'Completed' : existing.status;

    const updated: SalesOrder = {
      ...existing,
      status: newStatus,
      customerPoNo: data.customerPoNo !== undefined ? (data.customerPoNo.trim() || undefined) : existing.customerPoNo,
      customerPoDate: data.customerPoDate !== undefined ? (data.customerPoDate || undefined) : existing.customerPoDate,
      customerPoCopy: data.customerPoCopy !== undefined ? data.customerPoCopy : existing.customerPoCopy,
      deliveryDate: data.deliveryDate || existing.deliveryDate,
      deliveryAddress: data.deliveryAddress !== undefined ? (data.deliveryAddress.trim() || undefined) : existing.deliveryAddress,
      remarks: data.remarks !== undefined ? (data.remarks.trim() || undefined) : existing.remarks,
      items: updatedItems,
      history: [...existing.history, historyItem],
      lastUpdated: now
    };

    setSalesOrders((prev) => prev.map((s) => (s.id === id ? updated : s)));
    dbWrite(`Update sales order ${updated.salesOrderNo}`, async () => {
      await salesOrdersApi.updateSalesOrder(
        id,
        withNulls(updated, ['customerPoNo', 'customerPoDate', 'customerPoCopy', 'deliveryAddress', 'remarks']),
        data.items ? updatedItems : undefined
      );
      await salesOrdersApi.addHistory(id, historyItem);
    });
    addAuditLog('SalesOrder', updated.id, updated.salesOrderNo, 'UPDATE', `Updated Sales Order ${updated.salesOrderNo}`);
    showSuccess('Sales Order Updated', `Sales Order ${updated.salesOrderNo} updated successfully.`);
    return { success: true, message: 'Sales Order updated', salesOrder: updated };
  }, [salesOrders, grades, unitsMap, recipes, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const cancelSalesOrder = useCallback((id: string, reason: string) => {
    const existing = salesOrders.find((s) => s.id === id);
    if (!existing) {
      showError('Error', 'Sales Order not found.');
      return { success: false, message: 'Sales Order not found' };
    }

    if (existing.status === 'Cancelled' || existing.status === 'Completed') {
      showError('Action Denied', `Sales Order ${existing.salesOrderNo} is already ${existing.status}.`);
      return { success: false, message: `Order is already ${existing.status}` };
    }

    // VM-036 Section 6.7: with batches, the user must decide about them first.
    const openBatches = batches.filter(
      (b) =>
        b.salesOrderId === id &&
        (b.status === 'Draft' || b.status === 'Planned' || b.status === 'In Progress')
    );
    if (openBatches.length > 0) {
      showError(
        'Cancellation Denied',
        `Sales Order ${existing.salesOrderNo} still has open batches (${openBatches
          .map((b) => b.batchNo)
          .join(', ')}). Cancel or complete them first.`
      );
      return { success: false, message: 'Order has open batches' };
    }

    // A Sales Order with a dispatch cannot be cancelled.
    const totalDispatched = existing.items.reduce((sum, it) => sum + (it.dispatchedQty || 0), 0);
    if (totalDispatched > 0 || existing.linkedDispatches.length > 0) {
      showError('Cancellation Denied', 'A Sales Order with a dispatch cannot be cancelled.');
      return { success: false, message: 'Cannot cancel order with dispatches' };
    }

    if (!reason || !reason.trim()) {
      showError('Validation Error', 'A cancellation reason is required.');
      return { success: false, message: 'Reason required' };
    }

    const now = new Date().toISOString();
    const historyItem: SalesOrderHistoryItem = {
      id: 'so-hist-' + Date.now(),
      action: 'Cancelled',
      changedBy: currentUser.name,
      changedByRole: currentUser.role,
      timestamp: now,
      details: `Order cancelled. Reason: ${reason.trim()}`
    };

    const updated: SalesOrder = {
      ...existing,
      status: 'Cancelled',
      cancellationReason: reason.trim(),
      history: [...existing.history, historyItem],
      lastUpdated: now
    };

    setSalesOrders((prev) => prev.map((s) => (s.id === id ? updated : s)));
    dbWrite(`Cancel sales order ${updated.salesOrderNo}`, async () => {
      await salesOrdersApi.updateSalesOrder(id, { status: 'Cancelled', cancellationReason: reason.trim() });
      await salesOrdersApi.addHistory(id, historyItem);
    });
    addAuditLog('SalesOrder', updated.id, updated.salesOrderNo, 'CANCEL', `Cancelled Sales Order ${updated.salesOrderNo}. Reason: ${reason.trim()}`);
    showWarning('Sales Order Cancelled', `Sales Order ${updated.salesOrderNo} has been marked Cancelled.`);
    return { success: true, message: 'Sales Order cancelled' };
  }, [salesOrders, batches, currentUser, addAuditLog, dbWrite, showError, showWarning]);

  const closeSalesOrder = useCallback((id: string, remark: string) => {
    const existing = salesOrders.find((s) => s.id === id);
    if (!existing) {
      showError('Error', 'Sales Order not found.');
      return { success: false, message: 'Sales Order not found' };
    }

    if (existing.status === 'Completed' || existing.status === 'Cancelled') {
      showError('Action Denied', `Order is already ${existing.status}.`);
      return { success: false, message: 'Order already closed' };
    }

    if (!remark || !remark.trim()) {
      showError('Validation Error', 'A remark is required to manually close an order with pending quantity.');
      return { success: false, message: 'Close remark required' };
    }

    const now = new Date().toISOString();
    const historyItem: SalesOrderHistoryItem = {
      id: 'so-hist-' + Date.now(),
      action: 'Closed',
      changedBy: currentUser.name,
      changedByRole: currentUser.role,
      timestamp: now,
      details: `Order closed with remaining pending quantity by ${currentUser.name}. Remark: ${remark.trim()}`
    };

    const updated: SalesOrder = {
      ...existing,
      status: 'Completed',
      closeRemark: remark.trim(),
      history: [...existing.history, historyItem],
      lastUpdated: now
    };

    setSalesOrders((prev) => prev.map((s) => (s.id === id ? updated : s)));
    dbWrite(`Close sales order ${updated.salesOrderNo}`, async () => {
      await salesOrdersApi.updateSalesOrder(id, { status: 'Completed', closeRemark: remark.trim() });
      await salesOrdersApi.addHistory(id, historyItem);
    });
    addAuditLog('SalesOrder', updated.id, updated.salesOrderNo, 'CLOSE', `Manually closed Sales Order ${updated.salesOrderNo}. Remark: ${remark.trim()}`);
    showSuccess('Sales Order Closed', `Sales Order ${updated.salesOrderNo} has been marked Completed.`);
    return { success: true, message: 'Sales Order closed' };
  }, [salesOrders, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const reopenEnquiry = useCallback((id: string, remark?: string) => {
    if (currentUser.role !== 'Admin') {
      showError('Permission Denied', 'Only an Administrator can re-open a Won or Lost enquiry.');
      return { success: false, message: 'Admin role required' };
    }

    const existing = enquiries.find((e) => e.id === id);
    if (!existing) {
      showError('Error', 'Enquiry not found.');
      return { success: false, message: 'Enquiry not found' };
    }
    if (existing.stage !== 'Won' && existing.stage !== 'Lost') {
      showError('Action Denied', 'Only a Won or Lost enquiry can be re-opened.');
      return { success: false, message: 'Enquiry is not closed' };
    }

    const now = new Date().toISOString();
    const historyItem: EnquiryStageHistoryItem = {
      id: 'hist-' + Date.now(),
      stage: 'In Discussion',
      changedBy: currentUser.name,
      changedByRole: currentUser.role,
      timestamp: now,
      remark: remark?.trim() || 'Enquiry re-opened by Admin'
    };

    const updated: Enquiry = {
      ...existing,
      stage: 'In Discussion',
      stageHistory: [...existing.stageHistory, historyItem],
      lastUpdated: now
    };

    setEnquiries((prev) => prev.map((e) => (e.id === id ? updated : e)));
    dbWrite(`Re-open enquiry ${updated.enquiryNo}`, async () => {
      await enquiriesApi.updateEnquiry(id, { stage: 'In Discussion' });
      await enquiriesApi.addStageHistory(id, historyItem);
    });
    addAuditLog('Enquiry', updated.id, updated.enquiryNo, 'UPDATE', `Admin re-opened enquiry ${updated.enquiryNo}.`);
    showSuccess('Enquiry Re-opened', `Enquiry ${updated.enquiryNo} has been re-opened into "In Discussion" stage.`);
    return { success: true, message: 'Enquiry re-opened' };
  }, [currentUser, enquiries, addAuditLog, dbWrite, showError, showSuccess]);

  // ==========================================
  // Batch / Work Order Management
  // ==========================================
  // ---- shared batch helpers -------------------------------------------------------------------

  /**
   * Atomically changes Reserved Qty (batch planned / edited / cancelled / completed).
   * Local state is updated immediately; the database uses an atomic, clamped RPC.
   */
  const adjustReservations = useCallback(
    (label: string, deltas: Array<{ rawMaterialId: string; delta: number }>) => {
      const effective = deltas.filter((d) => Math.abs(d.delta) > 1e-9);
      if (effective.length === 0) return;
      setRawMaterials((prev) =>
        prev.map((m) => {
          const delta = effective
            .filter((d) => d.rawMaterialId === m.id)
            .reduce((sum, d) => sum + d.delta, 0);
          return delta !== 0 ? { ...m, reservedQty: Math.max(0, round3(m.reservedQty + delta)) } : m;
        })
      );
      dbWrite(label, async () => {
        for (const d of effective) await materialsApi.adjustReservedQty(d.rawMaterialId, d.delta);
      });
    },
    [dbWrite]
  );

  /** Builds one row of a batch's raw material list (VM-036 Section 7.4 B). */
  const buildBatchRow = useCallback(
    (p: {
      idx: number;
      material: RawMaterial;
      recipeQty: number;
      requiredQty: number;
      finalRequiredQty: number;
      batchRequiredQty: number;
      gradeUnit?: UnitOfMeasurement;
      issuedQty?: number;
      changeRemark?: string;
      /** Quantity this same batch already reserved (editing a Planned batch). */
      ownReservation?: number;
      id?: string;
    }): BatchRawMaterialItem => {
      const matUnit = unitsMap.get(p.material.unitId);
      const unitCode = matUnit?.shortCode || 'KG';
      // Available Stock minus the Reserved Qty of OTHER batches (VM-036 Section 11.1)
      const avail = p.material.availableStock - p.material.reservedQty + (p.ownReservation || 0);
      const shortBy = round3(p.finalRequiredQty - avail);
      let pct = 0;
      if (p.batchRequiredQty > 0) {
        let inGradeUnit = p.finalRequiredQty;
        if (matUnit && p.gradeUnit && matUnit.family === p.gradeUnit.family) {
          inGradeUnit = UnitConversionService.convert(p.finalRequiredQty, matUnit, p.gradeUnit);
        }
        pct = round3((inGradeUnit / p.batchRequiredQty) * 100);
      }
      const issued = p.issuedQty || 0;
      return {
        id: p.id || `brm-${Date.now()}-${p.idx}-${Math.random().toString(36).substring(2, 5)}`,
        rawMaterialId: p.material.id,
        rawMaterialCode: p.material.code,
        rawMaterialName: p.material.name,
        recipeQty: p.recipeQty,
        requiredQty: p.requiredQty,
        finalRequiredQty: p.finalRequiredQty,
        percentageOfBatch: pct,
        availableStock: Math.max(0, avail),
        result: shortBy > 0 ? `Short by ${shortBy} ${unitCode}` : 'Sufficient',
        issuedQty: issued,
        balanceToIssue: Math.max(0, round3(p.finalRequiredQty - issued)),
        unit: unitCode,
        changeRemark: p.changeRemark
      };
    },
    [unitsMap]
  );

  /** Persists a batch header/status change plus (optionally) its history entry. */
  const persistBatchChange = useCallback(
    (
      label: string,
      batchId: string,
      patch: Partial<BatchWorkOrder>,
      history?: BatchWorkOrder['history'][number],
      rows?: BatchRawMaterialItem[]
    ) => {
      dbWrite(label, async () => {
        await batchesApi.updateBatch(batchId, patch, rows);
        if (history) await batchesApi.addBatchHistory(batchId, history);
      });
    },
    [dbWrite]
  );

  // ---- create ---------------------------------------------------------------------------------
  // Saves a new batch. It has no permission check of its own: call it only through createBatch or
  // createBatchForSalesOrder, which each check their own permission.
  const saveNewBatch = useCallback((data: {
    f1Pct?: number;
    stdOutputKgHr?: number | null;
    expectedYieldPct?: number | null;
    batchDate?: string;
    batchType: BatchType;
    gradeId: string;
    customerId?: string;
    salesOrderId?: string;
    requiredQuantity: number;
    batchSize?: number;
    plannedStartDate?: string;
    expectedCompletionDate?: string;
    remarks?: string;
    status?: 'Draft' | 'Planned';
    replaceFormula?: boolean;
    customRawMaterials?: {
      rawMaterialId: string;
      finalRequiredQty: number;
      changeRemark?: string;
    }[];
  }) => {
    const grade = grades.find((g) => g.id === data.gradeId);
    if (!grade) {
      showError('Error', 'Selected Grade not found.');
      return { success: false, message: 'Grade not found' };
    }

    if (grade.status === 'Inactive') {
      showError('Error', 'Cannot create a Batch for an Inactive Grade.');
      return { success: false, message: 'Grade is inactive' };
    }

    if (!data.requiredQuantity || data.requiredQuantity <= 0) {
      showError('Validation Error', 'Required quantity must be a positive number greater than 0.');
      return { success: false, message: 'Required quantity must be > 0' };
    }

    if (data.plannedStartDate && data.expectedCompletionDate && data.expectedCompletionDate < data.plannedStartDate) {
      showError('Validation Error', 'Expected Completion Date cannot be before the Planned Start Date.');
      return { success: false, message: 'Expected completion before planned start' };
    }

    const gradeUnitObj = unitsMap.get(grade.unitId);
    if (!gradeUnitObj) {
      showError('Error', 'The Grade has no valid unit of measurement.');
      return { success: false, message: 'Grade unit missing' };
    }
    const gradeUnit = gradeUnitObj.shortCode;

    if (data.batchSize !== undefined) {
      const count = calculateTotalBatches(data.requiredQuantity, data.batchSize, gradeUnit);
      if (count.error) {
        showError('Validation Error', count.error);
        return { success: false, message: count.error };
      }
    }

    // Main Batch requires active recipe
    let activeRecipe = recipes.find((r) => r.gradeId === data.gradeId && r.status === 'Active');
    let batchF1Pct: number | undefined;
    let recipeF1Pct: number | undefined;
    if (data.f1Pct !== undefined && activeRecipe?.formulaType === 'F1F2' && data.f1Pct !== activeRecipe.f1Pct) {
      const problem = batchF1Error(activeRecipe, data.f1Pct);
      if (problem) {
        showError('Validation Error', problem);
        return { success: false, message: problem };
      }
      recipeF1Pct = activeRecipe.f1Pct;
      batchF1Pct = data.f1Pct;
      activeRecipe = recipeAtF1(activeRecipe, data.f1Pct, unitsMap);
    }
    if (data.batchType === 'Main' && !activeRecipe) {
      showError('Validation Error', `A Main Batch cannot be created because Grade "${grade.name}" has no Active recipe.`);
      return { success: false, message: 'Main Batch requires active recipe' };
    }

    // Customer / Sales Order (VM-036 Sections 7.4 and 7.11)
    let customerName = 'General Stock';
    let customerId = data.customerId;
    const linkedSO = data.salesOrderId ? salesOrders.find((s) => s.id === data.salesOrderId) : undefined;
    if (data.salesOrderId) {
      if (!linkedSO) {
        showError('Validation Error', 'Selected Sales Order not found.');
        return { success: false, message: 'Sales Order not found' };
      }
      if (linkedSO.status === 'Cancelled' || linkedSO.status === 'Completed') {
        showError('Validation Error', `Sales Order ${linkedSO.salesOrderNo} is ${linkedSO.status}. A batch cannot be linked to it.`);
        return { success: false, message: 'Sales Order is closed' };
      }
      if (!linkedSO.items.some((i) => i.gradeId === data.gradeId)) {
        showError('Validation Error', `Grade "${grade.name}" is not part of Sales Order ${linkedSO.salesOrderNo}.`);
        return { success: false, message: 'Grade not in Sales Order' };
      }
      if (data.customerId && data.customerId !== linkedSO.customerId) {
        showError('Validation Error', 'The selected customer does not match the customer of the Sales Order.');
        return { success: false, message: 'Customer mismatch' };
      }
      customerId = linkedSO.customerId;
      customerName = linkedSO.customerName;
    } else if (data.customerId) {
      const cust = customers.find((c) => c.id === data.customerId);
      if (!cust || cust.status !== 'Active') {
        showError('Validation Error', 'Only an Active Customer can be used for a batch.');
        return { success: false, message: 'Customer is inactive' };
      }
      customerName = cust.name;
    }
    const soNo = linkedSO ? linkedSO.salesOrderNo : undefined;

    // Generate Batch No: MMDDYY/A/001 (date of the batch, fixed series A, running sequence)
    const batchNo = generateBatchNo(batches.map((b) => b.batchNo), data.batchDate || todayLocal());

    // Trial Version: T1, T2... if Trial
    let trialVersion: string | undefined = undefined;
    const previousTrials = batches
      .filter((b) => b.gradeId === data.gradeId && b.batchType === 'Trial' && b.trialVersion)
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
    if (data.batchType === 'Trial') {
      const existingTrialNums = previousTrials.map((b) => {
        const match = b.trialVersion?.match(/^T(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      });
      trialVersion = `T${(existingTrialNums.length > 0 ? Math.max(...existingTrialNums) : 0) + 1}`;
    } else {
      trialVersion = '–';
    }

    // ---- Formula source rows (quantities already in each material's own unit) ----
    type SourceRow = { material: RawMaterial; recipeQty: number; requiredQty: number };
    const sourceRows: SourceRow[] = [];
    let formulaOrigin = 'New formula';

    if (activeRecipe) {
      const baseUnit = unitsMap.get(activeRecipe.baseBatchUnitId) || gradeUnitObj;
      for (const item of activeRecipe.items) {
        const material = rawMaterials.find((m) => m.id === item.rawMaterialId);
        if (!material) {
          showError('Error', 'A raw material of the recipe could not be found.');
          return { success: false, message: 'Raw material missing' };
        }
        const itemUnit = unitsMap.get(item.unitId) || baseUnit;
        const matUnit = unitsMap.get(material.unitId) || itemUnit;
        try {
          // Formula 1 + 2 (+ 6) with unit conversion (VM-036 Section 5.5)
          const line = calculateBatchLine({
            baseBatchQuantity: activeRecipe.baseBatchQuantity,
            baseBatchUnit: baseUnit,
            requiredGradeQty: data.requiredQuantity,
            requiredGradeUnit: gradeUnitObj,
            recipeItemQty: item.quantity,
            recipeItemUnit: itemUnit,
            materialUnit: matUnit,
            wastagePercent: activeRecipe.wastagePercent || 0
          });
          sourceRows.push({
            material,
            recipeQty: item.quantity,
            requiredQty: round3(line.requiredInMaterialUnit)
          });
        } catch (err: any) {
          showError('Unit Mismatch', err?.message || 'Units of the recipe cannot be converted.');
          return { success: false, message: 'Unit conversion failed' };
        }
      }
      formulaOrigin =
        data.batchType === 'Main'
          ? `${activeRecipe.id} ${activeRecipe.version}`
          : `Active recipe ${activeRecipe.id} ${activeRecipe.version}`;
    } else if (data.batchType === 'Trial' && previousTrials.length > 0 && previousTrials[0].rawMaterials.length > 0) {
      // VM-036 Section 7.5 step 2: with no Active recipe the previous Trial is the starting point
      const prev = previousTrials[0];
      const factor = data.requiredQuantity / prev.requiredQuantity;
      for (const prevRow of prev.rawMaterials) {
        const material = rawMaterials.find((m) => m.id === prevRow.rawMaterialId);
        if (!material) continue;
        sourceRows.push({ material, recipeQty: 0, requiredQty: round3(prevRow.finalRequiredQty * factor) });
      }
      formulaOrigin = `Copied from Trial ${prev.trialVersion}`;
    }

    // ---- Apply the user's quantities (Final Required Qty) / ad-hoc trial rows ----
    type FinalRow = SourceRow & { finalQty: number; remark?: string };
    const finalRows: FinalRow[] = [];
    const customList = data.customRawMaterials || [];

    for (const c of customList) {
      if (!(c.finalRequiredQty >= 0) || isNaN(c.finalRequiredQty)) {
        showError('Validation Error', 'Final Required Qty must be zero or more.');
        return { success: false, message: 'Invalid final required qty' };
      }
    }

    if (data.replaceFormula && data.batchType === 'Trial') {
      // Trial formula is whatever the Production Manager entered (rows can be added / removed)
      const seen = new Set<string>();
      for (const c of customList) {
        if (seen.has(c.rawMaterialId)) {
          showError('Validation Error', 'The same raw material cannot be added twice in one trial formula.');
          return { success: false, message: 'Duplicate material' };
        }
        seen.add(c.rawMaterialId);
        const src = sourceRows.find((r) => r.material.id === c.rawMaterialId);
        const material = src?.material || rawMaterials.find((m) => m.id === c.rawMaterialId);
        if (!material) {
          showError('Validation Error', 'A selected raw material was not found.');
          return { success: false, message: 'Raw material not found' };
        }
        if (!src && material.status !== 'Active') {
          showError('Validation Error', `Raw material "${material.name}" is Inactive and cannot be added.`);
          return { success: false, message: 'Raw material inactive' };
        }
        finalRows.push({
          material,
          recipeQty: src?.recipeQty || 0,
          requiredQty: src ? src.requiredQty : c.finalRequiredQty,
          finalQty: c.finalRequiredQty,
          remark: c.changeRemark
        });
      }
    } else {
      for (const src of sourceRows) {
        const custom = customList.find((c) => c.rawMaterialId === src.material.id);
        finalRows.push({
          ...src,
          finalQty: custom ? custom.finalRequiredQty : src.requiredQty,
          remark: custom?.changeRemark
        });
      }
      const unknown = customList.find((c) => !sourceRows.some((r) => r.material.id === c.rawMaterialId));
      if (unknown) {
        showError('Validation Error', 'A raw material that is not part of the formula cannot be added to this batch.');
        return { success: false, message: 'Material not in formula' };
      }
    }

    if (finalRows.length === 0) {
      showError('Validation Error', 'The batch needs at least one raw material. Add the trial formula materials first.');
      return { success: false, message: 'Batch has no raw materials' };
    }

    // Remark is mandatory when the Final Required Qty differs from the calculated Required Qty (7.4 B)
    for (const r of finalRows) {
      if (Math.abs(r.finalQty - r.requiredQty) > 0.0005 && !(r.remark && r.remark.trim())) {
        showError('Validation Error', `A remark is mandatory when changing the Final Required Qty of "${r.material.name}".`);
        return { success: false, message: 'Remark required for changed quantity' };
      }
    }

    const batchRMs: BatchRawMaterialItem[] = finalRows.map((r, idx) =>
      buildBatchRow({
        idx,
        material: r.material,
        recipeQty: data.batchType === 'Main' ? r.recipeQty : 0,
        requiredQty: r.requiredQty,
        finalRequiredQty: r.finalQty,
        batchRequiredQty: data.requiredQuantity,
        gradeUnit: gradeUnitObj,
        changeRemark: r.remark?.trim() || undefined
      })
    );

    const now = new Date().toISOString();
    const initStatus = data.status || 'Draft';

    // Rule 7.6 step 4: Batch can be moved to Planned only when no material is short
    if (initStatus === 'Planned') {
      const shortRM = batchRMs.find((rm) => rm.result !== 'Sufficient');
      if (shortRM) {
        showError('Shortage Detected', `Cannot Plan Batch: Raw Material shortage detected for "${shortRM.rawMaterialName}" (${shortRM.result}). Batch can only be saved as Draft.`);
        return { success: false, message: 'Raw material shortage detected' };
      }
    }

    const newBatch: BatchWorkOrder = {
      id: `batch-${Date.now()}`,
      batchNo,
      batchDate: data.batchDate || todayLocal(),
      batchType: data.batchType,
      trialVersion,
      gradeId: data.gradeId,
      gradeCode: grade.code,
      gradeName: grade.name,
      customerId,
      customerName,
      salesOrderId: data.salesOrderId,
      salesOrderNo: soNo,
      requiredQuantity: data.requiredQuantity,
      ...(data.batchSize !== undefined ? { batchSize: data.batchSize } : {}),
      unit: gradeUnit,
      recipeId: activeRecipe?.id,
      recipeVersion: formulaOrigin,
      ...(batchF1Pct !== undefined ? { f1Pct: batchF1Pct } : {}),
      ...(data.stdOutputKgHr != null ? { stdOutputKgHr: data.stdOutputKgHr } : {}),
      ...(data.expectedYieldPct != null ? { expectedYieldPct: data.expectedYieldPct } : {}),
      plannedStartDate: data.plannedStartDate,
      expectedCompletionDate: data.expectedCompletionDate,
      remarks: data.remarks,
      status: initStatus,
      producedQty: 0,
      totalWasteQty: 0,
      rawMaterials: batchRMs,
      materialIssues: [],
      productionEntries: [],
      history: [
        {
          id: `bhist-${Date.now()}`,
          timestamp: now,
          action: `Created ${data.batchType} Batch`,
          user: currentUser.name,
          details: `Batch ${batchNo} created in ${initStatus} status for ${data.requiredQuantity} ${gradeUnit}. Formula: ${formulaOrigin}.${batchF1Pct !== undefined ? ` F1 % changed from ${recipeF1Pct} to ${batchF1Pct}.` : ''}`
        }
      ],
      createdBy: currentUser.name,
      createdAt: now,
      lastUpdated: now
    };

    setBatches((prev) => [newBatch, ...prev]);
    dbWrite(`Create batch ${batchNo}`, () => batchesApi.createBatch(newBatch, batchRMs, newBatch.history));

    // If planned immediately, reserve raw material
    if (initStatus === 'Planned') {
      adjustReservations(
        `Reserve material for ${batchNo}`,
        batchRMs.map((r) => ({ rawMaterialId: r.rawMaterialId, delta: r.finalRequiredQty }))
      );
    }

    // Sales Order Batch Qty / Linked Batches / status are derived from the batches (effect above).
    // Only the audit entry on the order is written here.
    if (linkedSO) {
      const soHistory: SalesOrderHistoryItem = {
        id: `so-hist-${Date.now()}-b`,
        action: 'Batch Linked',
        changedBy: currentUser.name,
        changedByRole: currentUser.role,
        timestamp: now,
        details: `${data.batchType} Batch ${batchNo} linked (${data.requiredQuantity} ${gradeUnit} of ${grade.name}).`
      };
      setSalesOrders((prev) =>
        prev.map((so) => (so.id === linkedSO.id ? { ...so, history: [...so.history, soHistory], lastUpdated: now } : so))
      );
      dbWrite(`Log batch link on ${linkedSO.salesOrderNo}`, () => salesOrdersApi.addHistory(linkedSO.id, soHistory));
    }

    addAuditLog('Batch', newBatch.id, batchNo, 'CREATE_BATCH', `Created ${data.batchType} Batch ${batchNo} for ${grade.name}`);
    showSuccess('Batch Created', `${data.batchType} Batch ${batchNo} created successfully.`);
    return { success: true, message: 'Batch created successfully', batch: newBatch };
  }, [grades, recipes, rawMaterials, unitsMap, customers, salesOrders, batches, currentUser, buildBatchRow, adjustReservations, addAuditLog, dbWrite, showError, showSuccess]);

  // Creating from Production
  const createBatch = useCallback((data: Parameters<typeof saveNewBatch>[0]) => {
    if (!PermissionService.getBatchPermission(currentUser.role).canCreate) {
      showError('Permission Denied', 'Your role is not allowed to create a batch.');
      return { success: false, message: 'Permission denied' };
    }
    return saveNewBatch(data);
  }, [saveNewBatch, currentUser, showError]);

  // ---- edit -----------------------------------------------------------------------------------
  const updateBatch = useCallback((id: string, data: {
    stdOutputKgHr?: number | null;
    expectedYieldPct?: number | null;
    batchDate?: string;
    requiredQuantity: number;
    /** Left out = keep the batch's own Batch Size */
    batchSize?: number;
    plannedStartDate?: string;
    expectedCompletionDate?: string;
    remarks?: string;
    replaceFormula?: boolean;
    customRawMaterials?: {
      rawMaterialId: string;
      finalRequiredQty: number;
      changeRemark?: string;
    }[];
  }) => {
    const existing = batches.find((b) => b.id === id);
    if (!existing) {
      showError('Error', 'Batch not found.');
      return { success: false, message: 'Batch not found' };
    }

    if (existing.status !== 'Draft' && existing.status !== 'Planned') {
      showError('Action Denied', `Cannot edit batch in "${existing.status}" status.`);
      return { success: false, message: 'Cannot edit in this status' };
    }
    if (existing.materialIssues.length > 0) {
      showError('Action Denied', 'Material has already been issued; the batch formula can no longer be changed.');
      return { success: false, message: 'Material already issued' };
    }

    if (!data.requiredQuantity || data.requiredQuantity <= 0) {
      showError('Validation Error', 'Required quantity must be a positive number greater than 0.');
      return { success: false, message: 'Required quantity must be > 0' };
    }
    if (data.plannedStartDate && data.expectedCompletionDate && data.expectedCompletionDate < data.plannedStartDate) {
      showError('Validation Error', 'Expected Completion Date cannot be before the Planned Start Date.');
      return { success: false, message: 'Expected completion before planned start' };
    }

    const gradeUnitObj = unitsMap.get(grades.find((g) => g.id === existing.gradeId)?.unitId || '');

    // The Batch Size must still fit the Required Quantity, whether or not the size is changed
    const batchSize = data.batchSize ?? existing.batchSize;
    if (batchSize !== undefined) {
      const count = calculateTotalBatches(data.requiredQuantity, batchSize, existing.unit);
      if (count.error) {
        showError('Validation Error', count.error);
        return { success: false, message: count.error };
      }
    }
    const customList = data.customRawMaterials || [];
    for (const c of customList) {
      if (!(c.finalRequiredQty >= 0) || isNaN(c.finalRequiredQty)) {
        showError('Validation Error', 'Final Required Qty must be zero or more.');
        return { success: false, message: 'Invalid final required qty' };
      }
    }

    // Changing the Required Quantity rescales every row in proportion (Formula 1 is linear)
    const scale = data.requiredQuantity / existing.requiredQuantity;
    const scaled = existing.rawMaterials.map((rm) => ({
      ...rm,
      requiredQty: round3(rm.requiredQty * scale),
      finalRequiredQty: round3(rm.finalRequiredQty * scale)
    }));

    // Rows after applying the user's quantities
    type EditRow = { row: BatchRawMaterialItem; material: RawMaterial; finalQty: number; remark?: string };
    const editRows: EditRow[] = [];
    if (data.replaceFormula && existing.batchType === 'Trial') {
      const seen = new Set<string>();
      for (const c of customList) {
        if (seen.has(c.rawMaterialId)) {
          showError('Validation Error', 'The same raw material cannot be added twice in one trial formula.');
          return { success: false, message: 'Duplicate material' };
        }
        seen.add(c.rawMaterialId);
        const material = rawMaterials.find((m) => m.id === c.rawMaterialId);
        if (!material) {
          showError('Validation Error', 'A selected raw material was not found.');
          return { success: false, message: 'Raw material not found' };
        }
        const prevRow = scaled.find((r) => r.rawMaterialId === c.rawMaterialId);
        if (!prevRow && material.status !== 'Active') {
          showError('Validation Error', `Raw material "${material.name}" is Inactive and cannot be added.`);
          return { success: false, message: 'Raw material inactive' };
        }
        const base: BatchRawMaterialItem =
          prevRow ||
          buildBatchRow({
            idx: editRows.length,
            material,
            recipeQty: 0,
            requiredQty: c.finalRequiredQty,
            finalRequiredQty: c.finalRequiredQty,
            batchRequiredQty: data.requiredQuantity,
            gradeUnit: gradeUnitObj
          });
        editRows.push({ row: base, material, finalQty: c.finalRequiredQty, remark: c.changeRemark });
      }
    } else {
      for (const row of scaled) {
        const material = rawMaterials.find((m) => m.id === row.rawMaterialId);
        if (!material) continue;
        const custom = customList.find((c) => c.rawMaterialId === row.rawMaterialId);
        editRows.push({
          row,
          material,
          finalQty: custom ? custom.finalRequiredQty : row.finalRequiredQty,
          remark: custom ? custom.changeRemark || row.changeRemark : row.changeRemark
        });
      }
    }

    if (editRows.length === 0) {
      showError('Validation Error', 'The batch needs at least one raw material.');
      return { success: false, message: 'Batch has no raw materials' };
    }

    for (const r of editRows) {
      if (Math.abs(r.finalQty - r.row.requiredQty) > 0.0005 && !(r.remark && r.remark.trim())) {
        showError('Validation Error', `A remark is mandatory when changing the Final Required Qty of "${r.material.name}".`);
        return { success: false, message: 'Remark required for changed quantity' };
      }
    }

    const isPlanned = existing.status === 'Planned';
    const oldFinals = new Map(existing.rawMaterials.map((r) => [r.rawMaterialId, r.finalRequiredQty]));

    const updatedRMs: BatchRawMaterialItem[] = editRows.map((r, idx) =>
      buildBatchRow({
        idx,
        id: r.row.id,
        material: r.material,
        recipeQty: r.row.recipeQty,
        requiredQty: r.row.requiredQty,
        finalRequiredQty: r.finalQty,
        batchRequiredQty: data.requiredQuantity,
        gradeUnit: gradeUnitObj,
        changeRemark: r.remark?.trim() || undefined,
        ownReservation: isPlanned ? oldFinals.get(r.material.id) || 0 : 0
      })
    );

    // A Planned batch must still be fully covered by stock after the change
    if (isPlanned) {
      const shortRM = updatedRMs.find((rm) => rm.result !== 'Sufficient');
      if (shortRM) {
        showError('Shortage Detected', `Cannot save: raw material shortage for "${shortRM.rawMaterialName}" (${shortRM.result}).`);
        return { success: false, message: 'Raw material shortage detected' };
      }
    }

    const now = new Date().toISOString();

    // Keep Reserved Qty in step with the new formula (changed, added and removed rows)
    if (isPlanned) {
      const deltas: Array<{ rawMaterialId: string; delta: number }> = [];
      updatedRMs.forEach((r) =>
        deltas.push({ rawMaterialId: r.rawMaterialId, delta: r.finalRequiredQty - (oldFinals.get(r.rawMaterialId) || 0) })
      );
      existing.rawMaterials.forEach((oldRm) => {
        if (!updatedRMs.some((r) => r.rawMaterialId === oldRm.rawMaterialId)) {
          deltas.push({ rawMaterialId: oldRm.rawMaterialId, delta: -oldRm.finalRequiredQty });
        }
      });
      adjustReservations(`Update reservations for ${existing.batchNo}`, deltas);
    }

    const historyItem = {
      id: `bhist-${Date.now()}`,
      timestamp: now,
      action: 'Batch Updated',
      user: currentUser.name,
      details: `Batch header and formula updated${
        Math.abs(scale - 1) > 1e-9 ? ` (Required Quantity ${existing.requiredQuantity} → ${data.requiredQuantity} ${existing.unit})` : ''
      }.`
    };

    const updatedBatch: BatchWorkOrder = {
      ...existing,
      batchDate: data.batchDate || existing.batchDate,
      requiredQuantity: data.requiredQuantity,
      ...(data.batchSize !== undefined ? { batchSize: data.batchSize } : {}),
      ...(data.stdOutputKgHr !== undefined ? { stdOutputKgHr: data.stdOutputKgHr } : {}),
      ...(data.expectedYieldPct !== undefined ? { expectedYieldPct: data.expectedYieldPct } : {}),
      plannedStartDate: data.plannedStartDate,
      expectedCompletionDate: data.expectedCompletionDate,
      remarks: data.remarks,
      rawMaterials: updatedRMs,
      history: [...existing.history, historyItem],
      lastUpdated: now
    };

    setBatches((prev) => prev.map((b) => (b.id === id ? updatedBatch : b)));
    persistBatchChange(
      `Update batch ${existing.batchNo}`,
      id,
      withNulls(
        {
          batchDate: updatedBatch.batchDate,
          requiredQuantity: updatedBatch.requiredQuantity,
          ...(data.batchSize !== undefined ? { batchSize: data.batchSize } : {}),
          ...(data.stdOutputKgHr !== undefined ? { stdOutputKgHr: data.stdOutputKgHr } : {}),
          ...(data.expectedYieldPct !== undefined ? { expectedYieldPct: data.expectedYieldPct } : {}),
          plannedStartDate: updatedBatch.plannedStartDate,
          expectedCompletionDate: updatedBatch.expectedCompletionDate,
          remarks: updatedBatch.remarks
        } as Partial<BatchWorkOrder>,
        ['plannedStartDate', 'expectedCompletionDate', 'remarks']
      ),
      historyItem,
      updatedRMs
    );
    addAuditLog('Batch', existing.id, existing.batchNo, 'UPDATE', `Updated Batch ${existing.batchNo}`);
    showSuccess('Batch Updated', `Batch ${existing.batchNo} saved successfully.`);
    return { success: true, message: 'Batch updated' };
  }, [batches, grades, rawMaterials, unitsMap, currentUser, buildBatchRow, adjustReservations, persistBatchChange, addAuditLog, showError, showSuccess]);

  // ---- plan -----------------------------------------------------------------------------------
  const planBatch = useCallback((id: string) => {
    const b = batches.find((x) => x.id === id);
    if (!b) return { success: false, message: 'Batch not found' };
    if (b.status !== 'Draft') return { success: false, message: 'Only Draft batches can be Planned' };

    // Check material availability before planning (Rule 7.6 point 4)
    const shortMaterials = b.rawMaterials.filter((rm) => {
      const mat = rawMaterials.find((m) => m.id === rm.rawMaterialId);
      const avail = mat ? mat.availableStock - mat.reservedQty : 0;
      return avail < rm.finalRequiredQty;
    });

    if (shortMaterials.length > 0) {
      showError(
        'Shortage Detected',
        `Cannot Plan Batch: Insufficient stock for ${shortMaterials.map((s) => s.rawMaterialName).join(', ')}. Batch can be moved to Planned only when all required materials are in stock.`
      );
      return { success: false, message: 'Raw material shortage detected' };
    }

    // Reserve Raw Material stock
    adjustReservations(
      `Reserve material for ${b.batchNo}`,
      b.rawMaterials.map((rm) => ({ rawMaterialId: rm.rawMaterialId, delta: rm.finalRequiredQty }))
    );

    const now = new Date().toISOString();
    const historyItem = {
      id: `bhist-${Date.now()}`,
      timestamp: now,
      action: 'Status Changed to Planned',
      user: currentUser.name,
      details: `Materials reserved. Recipe version locked.`
    };
    const updated: BatchWorkOrder = {
      ...b,
      status: 'Planned',
      history: [...b.history, historyItem],
      lastUpdated: now
    };

    setBatches((prev) => prev.map((item) => (item.id === id ? updated : item)));
    persistBatchChange(`Plan batch ${b.batchNo}`, id, { status: 'Planned' }, historyItem);
    addAuditLog('Batch', b.id, b.batchNo, 'UPDATE', `Batch ${b.batchNo} moved to Planned status`);
    showSuccess('Batch Planned', `Batch ${b.batchNo} is now Planned. Raw materials reserved.`);
    return { success: true, message: 'Batch planned' };
  }, [batches, rawMaterials, currentUser, adjustReservations, persistBatchChange, addAuditLog, showError, showSuccess]);

  // ---- cancel ---------------------------------------------------------------------------------
  const cancelBatch = useCallback((id: string, reason?: string) => {
    const b = batches.find((x) => x.id === id);
    if (!b) return { success: false, message: 'Batch not found' };
    if (!PermissionService.getBatchPermission(currentUser.role).canCancel) {
      showError('Permission Denied', 'Your role is not allowed to cancel a batch.');
      return { success: false, message: 'Permission denied' };
    }
    if (b.status === 'Cancelled') {
      showError('Action Denied', 'This batch is already cancelled.');
      return { success: false, message: 'Already cancelled' };
    }
    if (b.status === 'In Progress' || b.status === 'Completed' || b.materialIssues.length > 0) {
      showError('Action Denied', 'A batch with material already issued cannot be cancelled.');
      return { success: false, message: 'Cannot cancel batch with issued materials' };
    }

    // Release reservations if it was planned
    if (b.status === 'Planned') {
      adjustReservations(
        `Release reservations of ${b.batchNo}`,
        b.rawMaterials.map((rm) => ({ rawMaterialId: rm.rawMaterialId, delta: -rm.finalRequiredQty }))
      );
    }

    const now = new Date().toISOString();
    const historyItem = {
      id: `bhist-${Date.now()}`,
      timestamp: now,
      action: 'Batch Cancelled',
      user: currentUser.name,
      details: `Batch cancelled. Reason: ${reason || 'User cancelled'}. Reservations released.`
    };
    const updated: BatchWorkOrder = {
      ...b,
      status: 'Cancelled',
      history: [...b.history, historyItem],
      lastUpdated: now
    };

    setBatches((prev) => prev.map((item) => (item.id === id ? updated : item)));
    persistBatchChange(`Cancel batch ${b.batchNo}`, id, { status: 'Cancelled' }, historyItem);
    addAuditLog('Batch', b.id, b.batchNo, 'CANCEL', `Cancelled Batch ${b.batchNo}`);
    showWarning('Batch Cancelled', `Batch ${b.batchNo} cancelled and stock reservations released.`);
    return { success: true, message: 'Batch cancelled' };
  }, [batches, currentUser, adjustReservations, persistBatchChange, addAuditLog, showError, showWarning]);

  // The production batch and the lots of one material line. '' = fine.
  const issueTraceError = useCallback(
    (b: BatchWorkOrder, line: BatchRawMaterialItem, quantity: number, batchRunNo?: number, lots?: LotAllocation[]): string => {
      if (batchRunNo !== undefined) {
        const runs = productionRuns(b);
        if (!runs.some((r) => r.no === batchRunNo)) return `Production batch ${batchRunNo} does not exist in Batch ${b.batchNo}.`;
        const balance = runBalance(b, line, batchRunNo);
        if (quantity > balance + 1e-9) {
          return `${line.rawMaterialName}: ${quantity} ${line.unit} is more than production batch ${batchRunNo} still needs (${balance} ${line.unit}).`;
        }
      }
      if (lots) {
        const material = rawMaterials.find((m) => m.id === line.rawMaterialId);
        const options = material ? lotStockOf(material, rawMaterialReceipts, batches) : [];
        const problem = lotAllocationError(options, lots, quantity, line.unit);
        if (problem) return `${line.rawMaterialName}: ${problem}`;
      }
      return '';
    },
    [rawMaterials, rawMaterialReceipts, batches]
  );

  // ---- issue material -------------------------------------------------------------------------
  const issueMaterialToBatch = useCallback((batchId: string, rawMaterialId: string, quantity: number, remarks?: string, issueDate?: string, trace?: { batchRunNo?: number; lots?: LotAllocation[] }) => {
    const b = batches.find((x) => x.id === batchId);
    if (!b) return { success: false, message: 'Batch not found' };
    // VM-036 Section 7.11: not from a Draft or Cancelled batch; a finished batch takes no more material either
    if (b.status !== 'Planned' && b.status !== 'In Progress') {
      showError('Action Denied', `Cannot issue material to a batch in ${b.status} status.`);
      return { success: false, message: 'Cannot issue material' };
    }

    const rmLine = b.rawMaterials.find((r) => r.rawMaterialId === rawMaterialId);
    if (!rmLine) {
      showError('Error', 'Raw material is not part of this batch recipe.');
      return { success: false, message: 'Material not in batch' };
    }

    if (!quantity || isNaN(quantity) || quantity <= 0) {
      showError('Validation Error', 'Issue quantity must be greater than zero.');
      return { success: false, message: 'Quantity must be > 0' };
    }

    if (quantity > rmLine.balanceToIssue + 1e-9) {
      showError('Validation Error', `Issue quantity (${quantity} ${rmLine.unit}) exceeds balance to issue (${rmLine.balanceToIssue} ${rmLine.unit}).`);
      return { success: false, message: 'Exceeds balance to issue' };
    }

    const rm = rawMaterials.find((m) => m.id === rawMaterialId);
    if (!rm || rm.availableStock < quantity) {
      showError('Stock Shortage', `Available stock (${rm?.availableStock || 0} ${rmLine.unit}) is less than issue quantity.`);
      return { success: false, message: 'Insufficient stock' };
    }

    const traceProblem = issueTraceError(b, rmLine, quantity, trace?.batchRunNo, trace?.lots);
    if (traceProblem) {
      showError('Validation Error', traceProblem);
      return { success: false, message: traceProblem };
    }
    // one issue record per lot; without a lot choice the whole quantity is one record, as before
    const parts: LotAllocation[] = trace?.lots || [{ lotNo: null, quantity }];
    const runNo = trace?.batchRunNo;
    const runText = runNo ? ` (production batch ${runNo})` : '';

    const now = new Date().toISOString();

    // 1. Reduce RM stock and reserved stock (VM-036 Section 7.7)
    setRawMaterials((prev) =>
      prev.map((m) => {
        if (m.id === rawMaterialId) {
          return {
            ...m,
            availableStock: Math.max(0, round3(m.availableStock - quantity)),
            reservedQty: Math.max(0, round3(m.reservedQty - quantity)),
            lastUpdated: now
          };
        }
        return m;
      })
    );

    // 2. Add Stock Ledger entry
    let balance = rm.availableStock;
    const ledgerEntries: StockLedgerEntry[] = parts.map((part) => {
      balance = round3(balance - part.quantity);
      return {
        id: `led-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        rawMaterialId,
        movementType: 'Issue to Batch',
        quantityDelta: -part.quantity,
        balanceAfter: balance,
        unitId: rm.unitId,
        referenceType: 'Issue to Batch',
        referenceId: b.batchNo,
        reason: remarks || `Issued to Batch ${b.batchNo}`,
        createdBy: currentUser.name,
        createdAt: now
      };
    });
    setStockLedger((prev) => [...[...ledgerEntries].reverse(), ...prev]);

    // 3. Update Batch (first issue transitions Planned -> In Progress)
    const newStatus: BatchStatus = b.status === 'Planned' ? 'In Progress' : b.status;
    const updatedRMs = b.rawMaterials.map((r) => {
      if (r.rawMaterialId === rawMaterialId) {
        const issuedQty = round3(r.issuedQty + quantity);
        const balanceToIssue = Math.max(0, round3(r.finalRequiredQty - issuedQty));
        return { ...r, issuedQty, balanceToIssue };
      }
      return r;
    });

    const stamp = Date.now();
    const issueRecords: BatchMaterialIssueEntry[] = parts.map((part, i) => ({
      id: parts.length > 1 ? `iss-${stamp}-${i}` : `iss-${stamp}`,
      issueDate: issueDate || todayLocal(),
      rawMaterialId,
      rawMaterialName: rmLine.rawMaterialName,
      rawMaterialCode: rmLine.rawMaterialCode,
      issueQty: part.quantity,
      unit: rmLine.unit,
      ...(part.lotNo ? { lotNo: part.lotNo } : {}),
      ...(runNo ? { batchRunNo: runNo } : {}),
      remarks,
      issuedBy: currentUser.name,
      issuedAt: now
    }));
    const lotText = trace?.lots ? ` from ${parts.map((x) => `${lotLabel(x.lotNo)}: ${x.quantity}`).join(', ')}` : '';

    const updatedBatch: BatchWorkOrder = {
      ...b,
      status: newStatus,
      rawMaterials: updatedRMs,
      materialIssues: [...[...issueRecords].reverse(), ...b.materialIssues],
      history: [
        ...b.history,
        {
          id: `bhist-${Date.now()}`,
          timestamp: now,
          action: 'Material Issued',
          user: currentUser.name,
          details: `Issued ${quantity} ${rmLine.unit} of ${rmLine.rawMaterialName}${lotText}${runText}.`
        }
      ],
      lastUpdated: now
    };

    setBatches((prev) => prev.map((item) => (item.id === batchId ? updatedBatch : item)));

    // Atomic database transaction: stock, reservation, batch row, ledger and history in one step
    dbWrite(`Issue material to ${b.batchNo}`, async () => {
      for (const part of parts) {
        await batchesApi.issueMaterialToBatch({
          batchId: b.id,
          rawMaterialId,
          quantity: part.quantity,
          lotNo: part.lotNo || undefined,
          batchRunNo: runNo,
          remarks,
          userName: currentUser.name,
          userRole: currentUser.role
        });
      }
    });

    addAuditLog('Batch', b.id, b.batchNo, 'ISSUE_MATERIAL', `Issued ${quantity} ${rmLine.unit} to Batch ${b.batchNo}${runText}${lotText}`);
    showSuccess('Material Issued', `Successfully issued ${quantity} ${rmLine.unit} to Batch ${b.batchNo}.`);
    return { success: true, message: 'Material issued successfully' };
  }, [batches, rawMaterials, currentUser, issueTraceError, addAuditLog, dbWrite, showError, showSuccess]);

  // ---- issue ALL materials of a batch in one step -----------------------------------------------
  // The single-material function above works from a snapshot of state, so calling it several times in a row
  // would overwrite its own changes. This one validates every line first, then applies everything at once.
  const issueAllMaterialsToBatch = useCallback(
    (
      batchId: string,
      lines: { rawMaterialId: string; quantity: number; lots?: LotAllocation[] }[],
      remarks?: string,
      issueDate?: string,
      batchRunNo?: number | 'all'
    ): { success: boolean; message: string; problems?: { rawMaterialId: string; message: string }[] } => {
      const b = batches.find((x) => x.id === batchId);
      if (!b) return { success: false, message: 'Batch not found' };
      if (b.status !== 'Planned' && b.status !== 'In Progress') {
        showError('Action Denied', `Cannot issue material to a batch in ${b.status} status.`);
        return { success: false, message: 'Cannot issue material' };
      }

      // Lines with no quantity are simply skipped (for example a material that is already fully issued)
      const active = lines.filter((l) => Number(l.quantity) > 0);
      if (active.length === 0) {
        showError('Nothing to issue', 'Enter a quantity for at least one material.');
        return { success: false, message: 'Nothing to issue' };
      }

      const allRuns = batchRunNo === 'all';
      const oneRun = batchRunNo === 'all' ? undefined : batchRunNo;
      if (allRuns && productionRuns(b).length === 0) {
        showError('Validation Error', `Batch ${b.batchNo} has no production batches.`);
        return { success: false, message: 'No production batches' };
      }

      // 1. Validate EVERY line before changing anything
      const problems: { rawMaterialId: string; message: string }[] = [];
      const seen = new Set<string>();
      for (const l of active) {
        const rmLine = b.rawMaterials.find((r) => r.rawMaterialId === l.rawMaterialId);
        if (!rmLine) {
          problems.push({ rawMaterialId: l.rawMaterialId, message: 'Not part of this batch recipe.' });
          continue;
        }
        if (seen.has(l.rawMaterialId)) {
          problems.push({ rawMaterialId: l.rawMaterialId, message: `${rmLine.rawMaterialName} is listed twice.` });
          continue;
        }
        seen.add(l.rawMaterialId);
        if (l.quantity > rmLine.balanceToIssue + 1e-9) {
          problems.push({
            rawMaterialId: l.rawMaterialId,
            message: `${rmLine.rawMaterialName}: ${l.quantity} ${rmLine.unit} is more than the balance to issue (${rmLine.balanceToIssue} ${rmLine.unit}).`
          });
          continue;
        }
        const rm = rawMaterials.find((m) => m.id === l.rawMaterialId);
        if (!rm || rm.availableStock + 1e-9 < l.quantity) {
          problems.push({
            rawMaterialId: l.rawMaterialId,
            message: `${rmLine.rawMaterialName}: not enough stock (need ${l.quantity} ${rmLine.unit}, available ${rm?.availableStock || 0} ${rmLine.unit}).`
          });
          continue;
        }
        const traceProblem = issueTraceError(b, rmLine, l.quantity, oneRun, l.lots);
        if (traceProblem) problems.push({ rawMaterialId: l.rawMaterialId, message: traceProblem });
      }
      if (problems.length > 0) {
        showError(
          'Cannot issue materials',
          `Nothing was issued. ${problems.length} material${problems.length === 1 ? '' : 's'} need attention: ${problems.map((p) => p.message).join(' ')}`
        );
        return { success: false, message: 'Validation failed', problems };
      }

      // 2. Apply everything in one go
      const now = new Date().toISOString();
      const stamp = Date.now();

      setRawMaterials((prev) =>
        prev.map((m) => {
          const l = active.find((x) => x.rawMaterialId === m.id);
          if (!l) return m;
          return {
            ...m,
            availableStock: Math.max(0, round3(m.availableStock - l.quantity)),
            reservedQty: Math.max(0, round3(m.reservedQty - l.quantity)),
            lastUpdated: now
          };
        })
      );

      // one record per material and lot (and per production batch when all are issued together)
      const parts = active.flatMap((l) => {
        const lots = l.lots || [{ lotNo: null, quantity: l.quantity }];
        const split: Array<LotAllocation & { batchRunNo?: number }> = allRuns
          ? splitAcrossRuns(b, b.rawMaterials.find((r) => r.rawMaterialId === l.rawMaterialId)!, lots)
          : lots.map((a) => ({ ...a, batchRunNo: oneRun }));
        let before = 0;
        return split.map((a) => {
          before = round3(before + a.quantity);
          return { rawMaterialId: l.rawMaterialId, quantity: a.quantity, lotNo: a.lotNo, batchRunNo: a.batchRunNo, issuedUpToHere: before };
        });
      });
      const runText = allRuns ? ' (all production batches)' : oneRun ? ` (production batch ${oneRun})` : '';
      const ofRun = (n?: number) => (n ? ` (production batch ${n})` : '');
      const fromLot = (lotNo: string | null) => (lotNo ? ` from ${lotNo}` : '');

      const ledgerEntries: StockLedgerEntry[] = parts.map((l, i) => {
        const rm = rawMaterials.find((m) => m.id === l.rawMaterialId)!;
        return {
          id: `led-${stamp}-${i}-${Math.random().toString(36).substring(2, 6)}`,
          rawMaterialId: l.rawMaterialId,
          movementType: 'Issue to Batch',
          quantityDelta: -l.quantity,
          balanceAfter: round3(rm.availableStock - l.issuedUpToHere),
          unitId: rm.unitId,
          referenceType: 'Issue to Batch',
          referenceId: b.batchNo,
          reason: remarks || `Issued to Batch ${b.batchNo}`,
          createdBy: currentUser.name,
          createdAt: now
        };
      });
      setStockLedger((prev) => [...[...ledgerEntries].reverse(), ...prev]);

      const newStatus: BatchStatus = b.status === 'Planned' ? 'In Progress' : b.status;
      const updatedRMs = b.rawMaterials.map((r) => {
        const l = active.find((x) => x.rawMaterialId === r.rawMaterialId);
        if (!l) return r;
        const issuedQty = round3(r.issuedQty + l.quantity);
        return { ...r, issuedQty, balanceToIssue: Math.max(0, round3(r.finalRequiredQty - issuedQty)) };
      });

      const issueRecords: BatchMaterialIssueEntry[] = parts.map((l, i) => {
        const rmLine = b.rawMaterials.find((r) => r.rawMaterialId === l.rawMaterialId)!;
        return {
          id: `iss-${stamp}-${i}`,
          issueDate: issueDate || todayLocal(),
          rawMaterialId: l.rawMaterialId,
          rawMaterialName: rmLine.rawMaterialName,
          rawMaterialCode: rmLine.rawMaterialCode,
          issueQty: l.quantity,
          unit: rmLine.unit,
          ...(l.lotNo ? { lotNo: l.lotNo } : {}),
          ...(l.batchRunNo ? { batchRunNo: l.batchRunNo } : {}),
          remarks,
          issuedBy: currentUser.name,
          issuedAt: now
        };
      });

      const historyEntries = parts.map((l, i) => {
        const rmLine = b.rawMaterials.find((r) => r.rawMaterialId === l.rawMaterialId)!;
        return {
          id: `bhist-${stamp}-${i}`,
          timestamp: now,
          action: 'Material Issued',
          user: currentUser.name,
          details: `Issued ${l.quantity} ${rmLine.unit} of ${rmLine.rawMaterialName}${fromLot(l.lotNo)}${ofRun(l.batchRunNo)}.`
        };
      });

      setBatches((prev) =>
        prev.map((item) =>
          item.id === batchId
            ? {
                ...b,
                status: newStatus,
                rawMaterials: updatedRMs,
                materialIssues: [...[...issueRecords].reverse(), ...b.materialIssues],
                history: [...b.history, ...historyEntries],
                lastUpdated: now
              }
            : item
        )
      );

      // Database: each material is its own atomic transaction (stock, reservation, ledger, history), run in order
      dbWrite(`Issue ${active.length} materials to ${b.batchNo}`, async () => {
        for (const l of parts) {
          await batchesApi.issueMaterialToBatch({
            batchId: b.id,
            rawMaterialId: l.rawMaterialId,
            quantity: l.quantity,
            lotNo: l.lotNo || undefined,
            batchRunNo: l.batchRunNo,
            remarks,
            userName: currentUser.name,
            userRole: currentUser.role
          });
        }
      });

      addAuditLog(
        'Batch',
        b.id,
        b.batchNo,
        'ISSUE_MATERIAL',
        `Issued ${active.length} material${active.length === 1 ? '' : 's'} to Batch ${b.batchNo}${runText}: ${parts
          .map((l) => {
            const rmLine = b.rawMaterials.find((r) => r.rawMaterialId === l.rawMaterialId)!;
            return `${rmLine.rawMaterialCode} ${l.quantity} ${rmLine.unit}${fromLot(l.lotNo)}`;
          })
          .join(', ')}`
      );
      showSuccess(
        'Materials Issued',
        `${active.length} material${active.length === 1 ? '' : 's'} issued to Batch ${b.batchNo}.`
      );
      return { success: true, message: 'Materials issued successfully' };
    },
    [batches, rawMaterials, currentUser, issueTraceError, addAuditLog, dbWrite, showError, showSuccess]
  );

  // ---- production entry -----------------------------------------------------------------------
  const recordProductionForBatch = useCallback((batchId: string, data: {
    productionDate?: string;
    producedQty: number;
    wasteQty?: number;
    wasteReason?: string;
    remarks?: string;
    wasteLots?: WasteLot[];
  }) => {
    const b = batches.find((x) => x.id === batchId);
    if (!b) return { success: false, message: 'Batch not found' };
    if (b.batchType !== 'Main') {
      showError('Action Denied', 'Production entry is only recorded for Main Batches. For Trial Batches, enter Trial Result.');
      return { success: false, message: 'Only for Main Batch' };
    }
    // Output can only come from material that has actually been issued
    if (b.status !== 'In Progress') {
      showError(
        'Action Denied',
        b.status === 'Planned'
          ? 'Issue material to the batch first. Production can be recorded once the batch is In Progress.'
          : `Production cannot be recorded for a batch in ${b.status} status.`
      );
      return { success: false, message: 'Batch is not In Progress' };
    }

    if (!data.producedQty || data.producedQty <= 0) {
      showError('Validation Error', 'Produced quantity must be greater than zero.');
      return { success: false, message: 'Produced quantity must be > 0' };
    }

    const wasteQty = data.wasteQty || 0;
    if (wasteQty < 0) {
      showError('Validation Error', 'Waste quantity cannot be negative.');
      return { success: false, message: 'Waste quantity cannot be negative' };
    }
    if (wasteQty > 0 && !data.wasteReason) {
      showError('Validation Error', 'Waste Reason is mandatory when Waste Quantity is greater than zero.');
      return { success: false, message: 'Waste reason required' };
    }
    const wasteLots = data.wasteLots?.length ? data.wasteLots : undefined;
    if (wasteLots) {
      const problem = wasteLotError(wasteLotSources(b, wasteRecords, units), wasteLots, wasteQty, b.unit);
      if (problem) {
        showError('Validation Error', problem);
        return { success: false, message: problem };
      }
    }
    const lotText = wasteLots
      ? `; by lot: ${wasteLots.map((l) => `${l.rawMaterialName} ${lotLabel(l.lotNo)} ${l.quantity}`).join(', ')}`
      : '';

    const now = new Date().toISOString();
    const prodDate = data.productionDate || todayLocal();

    // 1. Calculate Grade Stock Ledger addition for this Customer (or General Stock)
    const existingLedger = gradeStockLedger.filter((l) => l.gradeId === b.gradeId && l.customerName === b.customerName);
    const currentBalance = existingLedger.length > 0 ? existingLedger[0].balanceAfter : 0;
    const newBalance = round3(currentBalance + data.producedQty);

    const gslEntry: GradeStockLedgerEntry = {
      id: `gsl-${Date.now()}`,
      date: prodDate,
      gradeId: b.gradeId,
      gradeCode: b.gradeCode,
      gradeName: b.gradeName,
      customerName: b.customerName,
      type: 'Production Entry',
      referenceNo: b.batchNo,
      qtyIn: data.producedQty,
      qtyOut: 0,
      balanceAfter: newBalance,
      unit: b.unit,
      user: currentUser.name,
      timestamp: now
    };
    setGradeStockLedger((prev) => [gslEntry, ...prev]);

    // 2. If Waste recorded, create Production Waste record (never enters Grade Stock, VM-036 Section 9.7)
    let wasteId: string | undefined;
    let wasteNo: string | undefined;
    if (wasteQty > 0) {
      const existingWasteNums = wasteRecords
        .map((w) => {
          const match = w.wasteNo.match(/^WST-(\d+)$/i);
          return match ? parseInt(match[1], 10) : 0;
        })
        .filter((n) => !isNaN(n));
      const nextWasteNum = (existingWasteNums.length > 0 ? Math.max(...existingWasteNums) : 0) + 1;
      wasteNo = `WST-${String(nextWasteNum).padStart(3, '0')}`;
      wasteId = `wst-${Date.now()}`;
      const newWaste: WasteRecord = {
        id: wasteId,
        wasteNo,
        wasteDate: prodDate,
        wasteType: 'Production Waste',
        gradeId: b.gradeId,
        gradeCode: b.gradeCode,
        gradeName: b.gradeName,
        customerName: b.customerName,
        batchNo: b.batchNo,
        wasteQuantity: wasteQty,
        unit: b.unit,
        wasteReason: data.wasteReason || 'Spillage / Loss in Process',
        ...(wasteLots ? { lotDetails: wasteLots } : {}),
        remarks: data.remarks,
        createdBy: currentUser.name,
        createdAt: now
      };
      setWasteRecords((prev) => [newWaste, ...prev]);
    }

    // 3. Update Batch producedQty & waste. Formula 4: Waste % = Waste Qty / Required Quantity x 100
    const totalProduced = round3(b.producedQty + data.producedQty);
    const totalWaste = round3(b.totalWasteQty + wasteQty);
    const actualWastePercent = Math.round(((totalWaste / b.requiredQuantity) * 100) * 100) / 100;

    const prodEntry: BatchProductionEntry = {
      id: `prod-${Date.now()}`,
      productionDate: prodDate,
      producedQty: data.producedQty,
      wasteQty,
      wasteReason: data.wasteReason,
      remarks: data.remarks,
      recordedBy: currentUser.name,
      recordedAt: now
    };

    const updatedBatch: BatchWorkOrder = {
      ...b,
      producedQty: totalProduced,
      totalWasteQty: totalWaste,
      actualWastePercent,
      productionEntries: [prodEntry, ...b.productionEntries],
      history: [
        ...b.history,
        {
          id: `bhist-${Date.now()}`,
          timestamp: now,
          action: 'Production Entry Recorded',
          user: currentUser.name,
          details: `Produced ${data.producedQty} ${b.unit}${wasteQty > 0 ? `, Waste: ${wasteQty} ${b.unit} (${data.wasteReason}${lotText})` : ''}.`
        }
      ],
      lastUpdated: now
    };

    setBatches((prev) => prev.map((item) => (item.id === batchId ? updatedBatch : item)));

    // Atomic database transaction: batch totals, entry, Grade Stock ledger and waste record
    dbWrite(`Record production for ${b.batchNo}`, () =>
      batchesApi.recordProductionForBatch({
        batchId: b.id,
        productionDate: prodDate,
        producedQty: data.producedQty,
        wasteQty,
        wasteReason: data.wasteReason,
        remarks: data.remarks,
        userName: currentUser.name,
        userRole: currentUser.role,
        wasteId,
        wasteNo,
        wasteLots
      })
    );

    addAuditLog('Batch', b.id, b.batchNo, 'RECORD_PRODUCTION', `Recorded production ${data.producedQty} ${b.unit} for Batch ${b.batchNo}`);
    showSuccess('Production Recorded', `Added ${data.producedQty} ${b.unit} to Grade Stock (${b.customerName}).`);
    return { success: true, message: 'Production recorded successfully' };
  }, [batches, gradeStockLedger, wasteRecords, units, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  // ---- complete (Main) --------------------------------------------------------------------------
  const completeBatch = useCallback((batchId: string) => {
    const b = batches.find((x) => x.id === batchId);
    if (!b) return { success: false, message: 'Batch not found' };

    const perm = PermissionService.getBatchPermission(currentUser.role);
    if (!perm.canRecordProduction) {
      showError('Permission Denied', 'Only the Production Manager or Admin can complete a batch.');
      return { success: false, message: 'Permission denied' };
    }
    if (b.batchType !== 'Main') {
      showError('Action Denied', 'A Trial batch is completed by entering its Trial Result.');
      return { success: false, message: 'Not a Main batch' };
    }
    if (b.status !== 'In Progress') {
      showError('Action Denied', `Only an In Progress batch can be completed (current status: ${b.status}).`);
      return { success: false, message: 'Batch is not In Progress' };
    }
    if (b.producedQty <= 0) {
      showError('Action Denied', 'Record at least one Production Entry before completing the batch.');
      return { success: false, message: 'No production recorded' };
    }

    // Material that was reserved for this batch but never issued must be released
    const leftovers = b.rawMaterials
      .map((rm) => ({ rawMaterialId: rm.rawMaterialId, delta: -Math.max(0, round3(rm.finalRequiredQty - rm.issuedQty)) }))
      .filter((d) => d.delta !== 0);
    adjustReservations(`Release unused reservations of ${b.batchNo}`, leftovers);

    const now = new Date().toISOString();
    const historyItem = {
      id: `bhist-${Date.now()}`,
      timestamp: now,
      action: 'Batch Marked Completed',
      user: currentUser.name,
      details: `Batch production officially completed.${
        leftovers.length > 0 ? ' Unused reserved material released.' : ''
      }`
    };
    const updated: BatchWorkOrder = {
      ...b,
      status: 'Completed',
      history: [...b.history, historyItem],
      lastUpdated: now
    };

    setBatches((prev) => prev.map((item) => (item.id === batchId ? updated : item)));
    persistBatchChange(`Complete batch ${b.batchNo}`, batchId, { status: 'Completed' }, historyItem);
    addAuditLog('Batch', b.id, b.batchNo, 'COMPLETE_BATCH', `Completed Batch ${b.batchNo}`);
    showSuccess('Batch Completed', `Batch ${b.batchNo} is now marked as Completed.`);
    return { success: true, message: 'Batch marked completed' };
  }, [batches, currentUser, adjustReservations, persistBatchChange, addAuditLog, showError, showSuccess]);

  // ---- trial result ---------------------------------------------------------------------------
  const recordTrialResult = useCallback((batchId: string, data: {
    trialResult: TrialResultStatus;
    testRemarks: string;
    testedBy?: string;
    resultDate?: string;
  }) => {
    const b = batches.find((x) => x.id === batchId);
    if (!b) return { success: false, message: 'Batch not found' };
    if (b.batchType !== 'Trial') {
      showError('Action Denied', 'Trial Results can only be recorded on Trial Batches.');
      return { success: false, message: 'Not a trial batch' };
    }
    // The trial is made first (material issued), then its quality result is entered (VM-036 Section 7.5)
    if (b.status !== 'In Progress') {
      showError(
        'Action Denied',
        b.status === 'Completed'
          ? 'The Trial Result is already recorded and locked. Create the next Trial instead.'
          : 'Issue material and make the trial first. The result is entered once the trial batch is In Progress.'
      );
      return { success: false, message: 'Trial is not In Progress' };
    }

    if (!data.testRemarks || !data.testRemarks.trim()) {
      showError('Validation Error', 'Test remarks are required (e.g. melt index, whiteness, strength findings).');
      return { success: false, message: 'Test remarks required' };
    }

    const resultDate = data.resultDate || todayLocal();
    if (resultDate > todayLocal()) {
      showError('Validation Error', 'Result Date cannot be in the future.');
      return { success: false, message: 'Result date in the future' };
    }

    // Unused reserved material is released when the trial is completed
    const leftovers = b.rawMaterials
      .map((rm) => ({ rawMaterialId: rm.rawMaterialId, delta: -Math.max(0, round3(rm.finalRequiredQty - rm.issuedQty)) }))
      .filter((d) => d.delta !== 0);
    adjustReservations(`Release unused reservations of ${b.batchNo}`, leftovers);

    const now = new Date().toISOString();
    const historyItem = {
      id: `bhist-${Date.now()}`,
      timestamp: now,
      action: `Trial Result: ${data.trialResult}`,
      user: currentUser.name,
      details: `Remarks: ${data.testRemarks.trim()}`
    };
    const updated: BatchWorkOrder = {
      ...b,
      status: 'Completed',
      trialResult: data.trialResult,
      testRemarks: data.testRemarks.trim(),
      testedBy: data.testedBy || currentUser.name,
      resultDate,
      history: [...b.history, historyItem],
      lastUpdated: now
    };

    setBatches((prev) => prev.map((item) => (item.id === batchId ? updated : item)));
    persistBatchChange(
      `Save trial result of ${b.batchNo}`,
      batchId,
      {
        status: 'Completed',
        trialResult: updated.trialResult,
        testRemarks: updated.testRemarks,
        testedBy: updated.testedBy,
        resultDate: updated.resultDate
      },
      historyItem
    );
    addAuditLog('Batch', b.id, b.batchNo, 'TRIAL_RESULT', `Recorded Trial Result "${data.trialResult}" for ${b.batchNo}`);
    showSuccess('Trial Result Saved', `Trial ${b.trialVersion} result recorded as ${data.trialResult}.`);
    return { success: true, message: 'Trial result recorded' };
  }, [batches, currentUser, adjustReservations, persistBatchChange, addAuditLog, showError, showSuccess]);

  // ---- next trial -----------------------------------------------------------------------------
  const createNextTrial = useCallback((previousBatchId: string) => {
    if (!PermissionService.getBatchPermission(currentUser.role).canCreate) {
      showError('Permission Denied', 'Your role is not allowed to create a batch.');
      return { success: false, message: 'Permission denied' };
    }
    const prev = batches.find((x) => x.id === previousBatchId);
    if (!prev || prev.batchType !== 'Trial') {
      showError('Error', 'Previous trial batch not found.');
      return { success: false, message: 'Trial not found' };
    }
    // VM-036 Section 7.5 step 5: the next Trial follows a Rejected result
    if (prev.trialResult !== 'Rejected') {
      showError('Action Denied', 'A next Trial can only be created from a Rejected trial result.');
      return { success: false, message: 'Trial was not rejected' };
    }
    const successor = batches.find(
      (b) => b.gradeId === prev.gradeId && b.batchType === 'Trial' && b.id !== prev.id && b.createdAt > prev.createdAt
    );
    if (successor) {
      showError('Action Denied', `A newer trial already exists for this grade (${successor.batchNo} ${successor.trialVersion}).`);
      return { success: false, message: 'A newer trial already exists' };
    }

    // Determine next trial version e.g. T2, T3...
    const existingTrialNums = batches
      .filter((b) => b.gradeId === prev.gradeId && b.batchType === 'Trial' && b.trialVersion)
      .map((b) => {
        const match = b.trialVersion?.match(/^T(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n));
    const nextTrialVersion = `T${(existingTrialNums.length > 0 ? Math.max(...existingTrialNums) : 0) + 1}`;

    const nextBatchNo = generateBatchNo(batches.map((b) => b.batchNo), todayLocal());
    const now = new Date().toISOString();
    const gradeUnitObj = unitsMap.get(grades.find((g) => g.id === prev.gradeId)?.unitId || '');

    // Same formula as the rejected trial; the user then adjusts the quantities
    const copiedRows: BatchRawMaterialItem[] = [];
    prev.rawMaterials.forEach((row, idx) => {
      const material = rawMaterials.find((m) => m.id === row.rawMaterialId);
      if (!material) return;
      copiedRows.push(
        buildBatchRow({
          idx,
          material,
          recipeQty: 0,
          requiredQty: row.finalRequiredQty,
          finalRequiredQty: row.finalRequiredQty,
          batchRequiredQty: prev.requiredQuantity,
          gradeUnit: gradeUnitObj
        })
      );
    });

    const newTrial: BatchWorkOrder = {
      id: `batch-${Date.now()}`,
      batchNo: nextBatchNo,
      batchDate: todayLocal(),
      batchType: 'Trial',
      trialVersion: nextTrialVersion,
      gradeId: prev.gradeId,
      gradeCode: prev.gradeCode,
      gradeName: prev.gradeName,
      customerName: 'General Stock',
      requiredQuantity: prev.requiredQuantity,
      ...(prev.batchSize !== undefined ? { batchSize: prev.batchSize } : {}),
      unit: prev.unit,
      recipeId: prev.recipeId,
      recipeVersion: `Copied from Trial ${prev.trialVersion}`,
      ...(prev.f1Pct !== undefined ? { f1Pct: prev.f1Pct } : {}),
      status: 'Draft',
      producedQty: 0,
      totalWasteQty: 0,
      rawMaterials: copiedRows,
      materialIssues: [],
      productionEntries: [],
      history: [
        {
          id: `bhist-${Date.now()}`,
          timestamp: now,
          action: 'Created Next Trial',
          user: currentUser.name,
          details: `Created Trial ${nextTrialVersion} copied from ${prev.trialVersion} (${prev.batchNo}).`
        }
      ],
      createdBy: currentUser.name,
      createdAt: now,
      lastUpdated: now
    };

    setBatches((prevBatches) => [newTrial, ...prevBatches]);
    dbWrite(`Create trial ${newTrial.batchNo}`, () =>
      batchesApi.createBatch(newTrial, copiedRows, newTrial.history)
    );
    addAuditLog('Batch', newTrial.id, newTrial.batchNo, 'CREATE_BATCH', `Created next trial ${nextTrialVersion} from ${prev.trialVersion}`);
    showSuccess('Next Trial Created', `Trial Batch ${newTrial.batchNo} (${nextTrialVersion}) created. You can now tweak the formula.`);
    return { success: true, message: 'Next trial created', newBatchId: newTrial.id };
  }, [batches, grades, rawMaterials, unitsMap, currentUser, buildBatchRow, addAuditLog, dbWrite, showError, showSuccess]);

  // ---- recipe from accepted trial -------------------------------------------------------------
  const createRecipeFromTrial = useCallback((batchId: string) => {
    const b = batches.find((x) => x.id === batchId);
    if (!b || b.trialResult !== 'Accepted') {
      showError('Action Denied', 'A Recipe can only be created from an Accepted Trial.');
      return { success: false, message: 'Trial not accepted' };
    }
    if (b.createdRecipeId) {
      showError('Action Denied', `A recipe (${b.createdRecipeId}) was already created from this trial.`);
      return { success: false, message: 'Recipe already created' };
    }

    const grade = grades.find((g) => g.id === b.gradeId);
    const gradeUnitId = grade?.unitId || 'unit-kg';
    const gradeUnitObj = unitsMap.get(gradeUnitId);

    // The accepted trial quantities are scaled to the standard Base Batch of 100 (Grade unit),
    // exactly as in the BRD example (VM-036 Section 7.5).
    const baseBatchQuantity = 100;
    const factor = baseBatchQuantity / b.requiredQuantity;

    // If the trial's quantities came from a recipe that plans wastage, take that wastage out again
    // so it is not counted twice (it is stored as the new recipe's Wastage %).
    const sourceRecipe = b.recipeId ? recipes.find((r) => r.id === b.recipeId) : undefined;
    const wastagePercent = sourceRecipe?.wastagePercent || 0;
    const wastageDivisor = 1 + wastagePercent / 100;

    const recipeId = makeRecipeId(recipes);

    const existingVersionNums = recipes
      .filter((r) => r.gradeId === b.gradeId)
      .map((r) => {
        const match = r.version.match(/^V(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      });
    const versionNum = (existingVersionNums.length > 0 ? Math.max(...existingVersionNums) : 0) + 1;
    const now = new Date().toISOString();

    const recipeItems: GradeRecipeItem[] = b.rawMaterials.map((rm, idx) => {
      const material = rawMaterials.find((m) => m.id === rm.rawMaterialId);
      const matUnit = unitsMap.get(material?.unitId || '');
      const qty = round3((rm.finalRequiredQty / wastageDivisor) * factor);
      let pct = 0;
      if (matUnit && gradeUnitObj && matUnit.family === gradeUnitObj.family) {
        pct = round3((UnitConversionService.convert(qty, matUnit, gradeUnitObj) / baseBatchQuantity) * 100);
      }
      return {
        id: `rc-item-${Date.now()}-${idx}`,
        recipeId,
        rawMaterialId: rm.rawMaterialId,
        quantity: qty,
        unitId: material?.unitId || gradeUnitId,
        percentageOfBatch: pct,
        remarks: `Copied from Trial ${b.trialVersion} (${b.batchNo})`
      };
    });

    const draftRecipe: GradeRecipe = {
      id: recipeId,
      gradeId: b.gradeId,
      version: `V${versionNum}`,
      baseBatchQuantity,
      baseBatchUnitId: gradeUnitId,
      wastagePercent,
      status: 'Draft',
      remarks: `Created from Trial ${b.trialVersion} (${b.batchNo})`,
      items: recipeItems,
      createdBy: currentUser.name,
      createdAt: now,
      updatedAt: now
    };

    setRecipes((prev) => [draftRecipe, ...prev]);

    // Update batch link
    const historyItem = {
      id: `bhist-${Date.now()}`,
      timestamp: now,
      action: 'Created Recipe Draft',
      user: currentUser.name,
      details: `Promoted to Recipe Draft ${recipeId} V${versionNum}. Admin can now activate it.`
    };
    const updatedBatch: BatchWorkOrder = {
      ...b,
      createdRecipeId: recipeId,
      history: [...b.history, historyItem],
      lastUpdated: now
    };

    setBatches((prev) => prev.map((item) => (item.id === batchId ? updatedBatch : item)));
    dbWrite(`Create recipe ${recipeId} from trial`, async () => {
      await recipesApi.createRecipe(draftRecipe, recipeItems);
      await batchesApi.updateBatch(batchId, { createdRecipeId: recipeId });
      await batchesApi.addBatchHistory(batchId, historyItem);
    });
    addAuditLog('GradeRecipe', recipeId, `${recipeId} V${versionNum}`, 'CREATE', `Created Draft recipe ${recipeId} V${versionNum} from Trial ${b.trialVersion}`);
    showSuccess('Recipe Draft Created', `Draft recipe ${recipeId} V${versionNum} created for "${b.gradeName}". Requires Admin activation.`);
    return { success: true, message: 'Recipe created from trial', recipeId };
  }, [batches, recipes, rawMaterials, grades, unitsMap, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  // ==========================================
  // Grade Stock & Waste Management Actions
  // ==========================================
  const recordGradeWaste = useCallback((data: {
    wasteDate?: string;
    wasteType: 'Stock Waste' | 'Production Waste';
    gradeId: string;
    customerName: string;
    batchNo?: string;
    wasteQuantity: number;
    wasteReason: string;
    remarks?: string;
  }) => {
    if (!PermissionService.getStockPermission(currentUser.role).canRecordWaste) {
      showError('Permission Denied', 'Your role is not allowed to record waste.');
      return { success: false, message: 'Permission denied' };
    }

    const grade = grades.find((g) => g.id === data.gradeId);
    if (!grade) {
      showError('Error', 'Grade not found.');
      return { success: false, message: 'Grade not found' };
    }

    if (!data.wasteQuantity || data.wasteQuantity <= 0) {
      showError('Validation Error', 'Waste quantity must be greater than zero.');
      return { success: false, message: 'Waste quantity must be > 0' };
    }

    if (!data.wasteReason) {
      showError('Validation Error', 'Waste Reason is mandatory.');
      return { success: false, message: 'Waste reason required' };
    }

    if (data.wasteReason === 'Other' && (!data.remarks || !data.remarks.trim())) {
      showError('Validation Error', 'Remarks are mandatory when reason is "Other".');
      return { success: false, message: 'Remarks required for Other' };
    }

    // VM-036 Section 9.7: Batch No is required for Production Waste
    if (data.wasteType === 'Production Waste') {
      const wasteBatch = data.batchNo ? batches.find((b) => b.batchNo === data.batchNo) : undefined;
      if (!wasteBatch) {
        showError('Validation Error', 'Batch No is required for Production Waste.');
        return { success: false, message: 'Batch No required for Production Waste' };
      }
      if (wasteBatch.gradeId !== data.gradeId) {
        showError('Validation Error', `Batch ${wasteBatch.batchNo} is not a batch of the selected Grade.`);
        return { success: false, message: 'Batch grade mismatch' };
      }
    }

    // Available Stock Check for Stock Waste
    const customerLedger = gradeStockLedger.filter((l) => l.gradeId === data.gradeId && l.customerName === data.customerName);
    const available = customerLedger.length > 0 ? customerLedger[0].balanceAfter : 0;

    if (data.wasteType === 'Stock Waste' && data.wasteQuantity > available) {
      showError('Validation Error', `Waste quantity (${data.wasteQuantity}) exceeds available stock (${available}) for ${data.customerName}.`);
      return { success: false, message: 'Exceeds available stock' };
    }

    const now = new Date().toISOString();
    const wasteDate = data.wasteDate || todayLocal();
    if (wasteDate > todayLocal()) {
      showError('Validation Error', 'Waste Date cannot be in the future.');
      return { success: false, message: 'Waste date in the future' };
    }
    const existingWasteNums = wasteRecords
      .map((w) => {
        const match = w.wasteNo.match(/^WST-(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n));
    const nextWasteNum = (existingWasteNums.length > 0 ? Math.max(...existingWasteNums) : 0) + 1;
    const wasteNo = `WST-${String(nextWasteNum).padStart(3, '0')}`;
    const unitCode = units.find((u) => u.id === grade.unitId)?.shortCode || 'KG';

    const newRecord: WasteRecord = {
      id: `wst-${Date.now()}`,
      wasteNo,
      wasteDate,
      wasteType: data.wasteType,
      gradeId: data.gradeId,
      gradeCode: grade.code,
      gradeName: grade.name,
      customerName: data.customerName,
      batchNo: data.batchNo,
      wasteQuantity: data.wasteQuantity,
      unit: unitCode,
      wasteReason: data.wasteReason,
      remarks: data.remarks,
      createdBy: currentUser.name,
      createdAt: now
    };

    setWasteRecords((prev) => [newRecord, ...prev]);

    // For Stock Waste, reduce Available Stock in Grade Stock Ledger
    if (data.wasteType === 'Stock Waste') {
      const gslEntry: GradeStockLedgerEntry = {
        id: `gsl-${Date.now()}`,
        date: wasteDate,
        gradeId: data.gradeId,
        gradeCode: grade.code,
        gradeName: grade.name,
        customerName: data.customerName,
        type: 'Stock Waste',
        referenceNo: wasteNo,
        qtyIn: 0,
        qtyOut: data.wasteQuantity,
        balanceAfter: available - data.wasteQuantity,
        unit: unitCode,
        user: currentUser.name,
        timestamp: now
      };
      setGradeStockLedger((prev) => [gslEntry, ...prev]);
    }

    dbWrite(`Record waste ${wasteNo}`, () =>
      gradeStockApi.recordGradeWaste({
        wasteDate,
        wasteType: data.wasteType,
        gradeId: data.gradeId,
        customerName: data.customerName,
        batchNo: data.batchNo,
        wasteQuantity: data.wasteQuantity,
        wasteReason: data.wasteReason,
        remarks: data.remarks,
        userName: currentUser.name,
        userRole: currentUser.role,
        wasteId: newRecord.id,
        wasteNo
      })
    );

    addAuditLog('WasteRecord', newRecord.id, wasteNo, 'RECORD_WASTE', `Recorded ${data.wasteType} of ${data.wasteQuantity} ${unitCode} (${data.wasteReason})`);
    showSuccess('Waste Recorded', `Waste record ${wasteNo} created successfully.`);
    return { success: true, message: 'Waste recorded', wasteRecord: newRecord };
  }, [grades, units, batches, gradeStockLedger, wasteRecords, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const cancelGradeWaste = useCallback((wasteId: string, reason: string) => {
    if (currentUser.role !== 'Admin') {
      showError('Action Denied', 'Only Admin can cancel a Waste Record.');
      return { success: false, message: 'Admin only' };
    }

    const existing = wasteRecords.find((w) => w.id === wasteId);
    if (!existing || existing.isCancelled) {
      showError('Error', 'Waste Record not found or already cancelled.');
      return { success: false, message: 'Invalid waste record' };
    }

    if (!reason || !reason.trim()) {
      showError('Validation Error', 'A cancellation reason is required.');
      return { success: false, message: 'Reason required' };
    }

    const now = new Date().toISOString();

    // If it was Stock Waste, add the quantity back to the Grade Stock Ledger
    if (existing.wasteType === 'Stock Waste') {
      const customerLedger = gradeStockLedger.filter((l) => l.gradeId === existing.gradeId && l.customerName === existing.customerName);
      const current = customerLedger.length > 0 ? customerLedger[0].balanceAfter : 0;

      const restorationEntry: GradeStockLedgerEntry = {
        id: `gsl-${Date.now()}`,
        date: todayLocal(),
        gradeId: existing.gradeId,
        gradeCode: existing.gradeCode,
        gradeName: existing.gradeName,
        customerName: existing.customerName,
        type: 'Stock Adjustment',
        referenceNo: `CANCEL-${existing.wasteNo}`,
        qtyIn: existing.wasteQuantity,
        qtyOut: 0,
        balanceAfter: current + existing.wasteQuantity,
        unit: existing.unit,
        user: currentUser.name,
        timestamp: now
      };
      setGradeStockLedger((prev) => [restorationEntry, ...prev]);
    }

    const updatedWaste: WasteRecord = {
      ...existing,
      isCancelled: true,
      cancelledBy: currentUser.name,
      cancelledReason: reason.trim(),
      cancelledAt: now
    };

    setWasteRecords((prev) => prev.map((w) => (w.id === wasteId ? updatedWaste : w)));

    dbWrite(`Cancel waste ${existing.wasteNo}`, () =>
      gradeStockApi.cancelGradeWaste({
        wasteId,
        cancelReason: reason.trim(),
        userName: currentUser.name,
        userRole: currentUser.role
      })
    );

    addAuditLog('WasteRecord', existing.id, existing.wasteNo, 'CANCEL', `Admin cancelled waste ${existing.wasteNo}. Reason: ${reason.trim()}`);
    showWarning('Waste Cancelled', `Waste ${existing.wasteNo} cancelled. Stock restored.`);
    return { success: true, message: 'Waste cancelled' };
  }, [wasteRecords, gradeStockLedger, currentUser, addAuditLog, dbWrite, showError, showWarning]);

  const recordGradeStockAdjustment = useCallback((params: {
    gradeId: string;
    customerName: string;
    adjustmentDelta: number;
    reason: string;
    referenceNo?: string;
  }) => {
    if (!PermissionService.getStockPermission(currentUser.role).canAdjustStock) {
      showError('Permission Denied', 'Only an authorized user (Admin) can adjust Grade Stock.');
      return { success: false, message: 'Permission denied' };
    }

    const grade = grades.find((g) => g.id === params.gradeId);
    if (!grade) {
      showError('Error', 'Grade not found.');
      return { success: false, message: 'Grade not found' };
    }

    if (!params.reason || !params.reason.trim()) {
      showError('Validation Error', 'Adjustment reason is mandatory.');
      return { success: false, message: 'Reason required' };
    }

    const customerLedger = gradeStockLedger.filter((l) => l.gradeId === params.gradeId && l.customerName === params.customerName);
    const current = customerLedger.length > 0 ? customerLedger[0].balanceAfter : 0;
    const newBalance = current + params.adjustmentDelta;

    if (newBalance < 0) {
      showError('Validation Error', `Stock adjustment would result in negative balance (${newBalance}). Stock cannot go below zero.`);
      return { success: false, message: 'Stock cannot go below 0' };
    }

    const now = new Date().toISOString();
    const unitCode = units.find((u) => u.id === grade.unitId)?.shortCode || 'KG';

    const entry: GradeStockLedgerEntry = {
      id: `gsl-${Date.now()}`,
      date: todayLocal(),
      gradeId: params.gradeId,
      gradeCode: grade.code,
      gradeName: grade.name,
      customerName: params.customerName,
      type: 'Stock Adjustment',
      referenceNo: params.referenceNo || 'Physical Count',
      qtyIn: params.adjustmentDelta > 0 ? params.adjustmentDelta : 0,
      qtyOut: params.adjustmentDelta < 0 ? Math.abs(params.adjustmentDelta) : 0,
      balanceAfter: newBalance,
      unit: unitCode,
      user: currentUser.name,
      timestamp: now
    };

    setGradeStockLedger((prev) => [entry, ...prev]);

    dbWrite(`Grade stock adjustment for ${grade.code}`, () =>
      gradeStockApi.recordGradeStockAdjustment({
        gradeId: params.gradeId,
        customerName: params.customerName,
        adjustmentDelta: params.adjustmentDelta,
        reason: params.reason,
        referenceNo: entry.referenceNo,
        userName: currentUser.name,
        userRole: currentUser.role
      })
    );

    addAuditLog('GradeStock', grade.id, grade.code, 'STOCK_ADJUSTMENT', `Adjusted ${grade.name} stock (${params.customerName}) by ${params.adjustmentDelta} ${unitCode}. Reason: ${params.reason}`);
    showSuccess('Stock Adjusted', `Grade Stock adjusted to ${newBalance} ${unitCode} for ${params.customerName}.`);
    return { success: true, message: 'Stock adjusted' };
  }, [grades, units, gradeStockLedger, currentUser, addAuditLog, dbWrite, showError, showSuccess]);

  const saveWasteReason = useCallback((data: Partial<WasteReasonMasterItem> & { reasonName: string; description?: string; status?: 'Active' | 'Inactive' }) => {
    const trimmedName = data.reasonName?.trim();
    if (!trimmedName) {
      showError('Validation Error', 'Reason Name is mandatory.');
      return { success: false, message: 'Reason Name is required.' };
    }
    if (trimmedName.length < 2) {
      showError('Validation Error', 'Reason Name must be at least 2 characters long.');
      return { success: false, message: 'Reason Name must be at least 2 characters long.' };
    }
    if (!/[a-zA-Z]/.test(trimmedName)) {
      showError('Validation Error', 'Reason Name must contain at least one letter.');
      return { success: false, message: 'Reason Name must contain at least one letter.' };
    }
    if (!/^[a-zA-Z0-9\s\-_()&/.,]+$/.test(trimmedName)) {
      showError('Validation Error', 'Reason Name contains invalid special characters.');
      return { success: false, message: 'Reason Name contains invalid special characters.' };
    }

    const duplicate = wasteReasons.find(
      (r) => r.reasonName.toLowerCase() === trimmedName.toLowerCase() && r.id !== data.id
    );
    if (duplicate) {
      showError('Validation Error', `Waste Reason "${trimmedName}" already exists.`);
      return { success: false, message: 'Reason name must be unique' };
    }

    if (data.id) {
      setWasteReasons((prev) =>
        prev.map((r) => (r.id === data.id ? { ...r, ...data, reasonName: trimmedName } : r))
      );
      dbWrite('Save waste reason', () => mastersApi.saveWasteReason({ ...data, reasonName: trimmedName }));
      addAuditLog('WasteReason', data.id, trimmedName, 'UPDATE', `Updated Waste Reason "${trimmedName}".`);
      showSuccess('Reason Updated', `Waste Reason updated.`);
    } else {
      const newReason: WasteReasonMasterItem = {
        id: `wst-reason-${Date.now()}`,
        reasonName: trimmedName,
        description: data.description?.trim(),
        status: data.status || 'Active'
      };
      setWasteReasons((prev) => [...prev, newReason]);
      dbWrite('Save waste reason', () => mastersApi.saveWasteReason(newReason));
      addAuditLog('WasteReason', newReason.id, trimmedName, 'CREATE', `Created Waste Reason "${trimmedName}".`);
      showSuccess('Reason Added', `Waste Reason "${newReason.reasonName}" created.`);
    }
    return { success: true, message: 'Reason saved' };
  }, [wasteReasons, addAuditLog, dbWrite, showError, showSuccess]);

  const toggleWasteReasonStatus = useCallback((id: string) => {
    const reason = wasteReasons.find((r) => r.id === id);
    if (!reason) return { success: false, message: 'Waste reason not found' };
    const updated: WasteReasonMasterItem = {
      ...reason,
      status: reason.status === 'Active' ? 'Inactive' : 'Active'
    };
    setWasteReasons((prev) => prev.map((r) => (r.id === id ? updated : r)));
    dbWrite('Save waste reason', () => mastersApi.saveWasteReason(updated));
    showSuccess('Status Changed', 'Waste reason status updated.');
    return { success: true, message: 'Status updated' };
  }, [wasteReasons, dbWrite, showSuccess]);

  const saveStorageLocation = useCallback((data: Partial<StorageLocation> & { name: string; description?: string; status?: 'Active' | 'Inactive' }) => {
    const trimmedName = data.name?.trim();
    if (!trimmedName) {
      showError('Validation Error', 'Storage Location Name is mandatory.');
      return { success: false, message: 'Name required' };
    }
    if (trimmedName.length < 2) {
      showError('Validation Error', 'Storage Location Name must be at least 2 characters long.');
      return { success: false, message: 'Storage Location Name must be at least 2 characters long.' };
    }
    if (!/[a-zA-Z]/.test(trimmedName)) {
      showError('Validation Error', 'Storage Location Name must contain at least one letter.');
      return { success: false, message: 'Storage Location Name must contain at least one letter.' };
    }
    if (!/^[a-zA-Z0-9\s\-_()&/.,]+$/.test(trimmedName)) {
      showError('Validation Error', 'Storage Location Name contains invalid special characters.');
      return { success: false, message: 'Storage Location Name contains invalid special characters.' };
    }

    const trimmedDesc = data.description?.trim();
    if (trimmedDesc && !/^[a-zA-Z0-9\s\-_()&/.,]+$/.test(trimmedDesc)) {
      showError('Validation Error', 'Description contains invalid special characters.');
      return { success: false, message: 'Description contains invalid special characters.' };
    }

    const duplicate = storageLocations.find(
      (l) => l.name.toLowerCase() === trimmedName.toLowerCase() && l.id !== data.id
    );
    if (duplicate) {
      showError('Validation Error', `Storage Location "${trimmedName}" already exists.`);
      return { success: false, message: 'Location name must be unique' };
    }

    if (data.id) {
      setStorageLocations((prev) =>
        prev.map((l) => (l.id === data.id ? { ...l, ...data, name: trimmedName } : l))
      );
      dbWrite('Save storage location', () => mastersApi.saveStorageLocation({ ...data, name: trimmedName }));
      addAuditLog('StorageLocation', data.id, trimmedName, 'UPDATE', `Updated Storage Location "${trimmedName}".`);
      showSuccess('Location Updated', `Storage Location updated.`);
    } else {
      const newLoc: StorageLocation = {
        id: `loc-${Date.now()}`,
        name: trimmedName,
        description: data.description?.trim(),
        status: data.status || 'Active'
      };
      setStorageLocations((prev) => [...prev, newLoc]);
      dbWrite('Save storage location', () => mastersApi.saveStorageLocation(newLoc));
      addAuditLog('StorageLocation', newLoc.id, trimmedName, 'CREATE', `Created Storage Location "${trimmedName}".`);
      showSuccess('Location Added', `Storage Location "${newLoc.name}" created.`);
    }
    return { success: true, message: 'Location saved' };
  }, [storageLocations, addAuditLog, dbWrite, showError, showSuccess]);

  const toggleStorageLocationStatus = useCallback((id: string) => {
    const loc = storageLocations.find((l) => l.id === id);
    if (!loc) return { success: false, message: 'Storage location not found' };
    const updated: StorageLocation = {
      ...loc,
      status: loc.status === 'Active' ? 'Inactive' : 'Active'
    };
    setStorageLocations((prev) => prev.map((l) => (l.id === id ? updated : l)));
    dbWrite('Save storage location', () => mastersApi.saveStorageLocation(updated));
    showSuccess('Status Changed', 'Storage location status updated.');
    return { success: true, message: 'Status updated' };
  }, [storageLocations, dbWrite, showSuccess]);

  // ==========================================
  // Dispatch Management Actions
  // ==========================================
  // ---- dispatch helpers -----------------------------------------------------------------------
  // The Grade Stock ledger is kept newest-first, so the first match is the current balance.
  const latestGradeBalance = useCallback(
    (gradeId: string, customerName: string) => {
      const latest = gradeStockLedger.find((l) => l.gradeId === gradeId && l.customerName === customerName);
      return latest ? latest.balanceAfter : 0;
    },
    [gradeStockLedger]
  );

  /**
   * Checks dispatch lines against the CURRENT Sales Order and CURRENT stock (VM-036 Section 10.8).
   * Used when a dispatch is created and again when a Draft is executed, because stock and
   * Pending Qty may have changed in between. Returns an error message, or null when valid.
   */
  const validateDispatchLines = useCallback(
    (
      lines: Array<{ gradeId: string; gradeName: string; dispatchQty: number }>,
      so: SalesOrder,
      customerName: string
    ): string | null => {
      for (const line of lines) {
        if (!line.dispatchQty || line.dispatchQty <= 0) continue;
        const soItem = so.items.find((i) => i.gradeId === line.gradeId);
        if (!soItem) return `Grade ${line.gradeName} is not part of Sales Order ${so.salesOrderNo}.`;
        if (line.dispatchQty > soItem.pendingQty + 1e-9) {
          return `Dispatch quantity (${line.dispatchQty} ${soItem.unit}) exceeds the Pending Quantity (${soItem.pendingQty} ${soItem.unit}) for ${line.gradeName}.`;
        }
        const totalAvail =
          latestGradeBalance(line.gradeId, customerName) + latestGradeBalance(line.gradeId, 'General Stock');
        if (line.dispatchQty > totalAvail + 1e-9) {
          return `Stock is not enough for ${line.gradeName}: available ${totalAvail} ${soItem.unit}, needed ${line.dispatchQty} ${soItem.unit}.`;
        }
      }
      return null;
    },
    [latestGradeBalance]
  );

  /**
   * Moves the stock (customer stock first, then General Stock), updates the Sales Order and returns
   * the finished Dispatch. Assumes validateDispatchLines has already passed.
   */
  const applyDispatchExecution = useCallback(
    (d: DispatchRecord, so: SalesOrder, now: string): { dispatch: DispatchRecord; order: SalesOrder } => {
      const newLedgerEntries: GradeStockLedgerEntry[] = [];

      const items = d.items.map((item) => {
        if (item.dispatchQty <= 0) {
          return { ...item, takenFromCustomerStock: 0, takenFromGeneralStock: 0 };
        }
        const custAvail = latestGradeBalance(item.gradeId, d.customerName);
        const genAvail = latestGradeBalance(item.gradeId, 'General Stock');
        const takeFromCust = round3(Math.min(item.dispatchQty, custAvail));
        const takeFromGen = round3(item.dispatchQty - takeFromCust);
        const uid = Math.random().toString(36).substring(2, 7);

        if (takeFromCust > 0) {
          newLedgerEntries.push({
            id: `gsl-${Date.now()}-${uid}-c`,
            date: d.dispatchDate,
            gradeId: item.gradeId,
            gradeCode: item.gradeCode,
            gradeName: item.gradeName,
            customerName: d.customerName,
            type: 'Dispatch',
            referenceNo: d.dispatchNo,
            qtyIn: 0,
            qtyOut: takeFromCust,
            balanceAfter: round3(custAvail - takeFromCust),
            unit: item.unit,
            user: currentUser.name,
            timestamp: now
          });
        }
        if (takeFromGen > 0) {
          newLedgerEntries.push({
            id: `gsl-${Date.now()}-${uid}-g`,
            date: d.dispatchDate,
            gradeId: item.gradeId,
            gradeCode: item.gradeCode,
            gradeName: item.gradeName,
            customerName: 'General Stock',
            type: 'Dispatch',
            referenceNo: d.dispatchNo,
            qtyIn: 0,
            qtyOut: takeFromGen,
            balanceAfter: round3(genAvail - takeFromGen),
            unit: item.unit,
            user: currentUser.name,
            timestamp: now
          });
        }

        const soItem = so.items.find((i) => i.gradeId === item.gradeId);
        return {
          ...item,
          orderedQty: soItem ? soItem.orderedQty : item.orderedQty,
          alreadyDispatchedQty: soItem ? soItem.dispatchedQty || 0 : item.alreadyDispatchedQty,
          pendingQty: soItem ? soItem.pendingQty : item.pendingQty,
          customerStockAvailable: custAvail,
          generalStockAvailable: genAvail,
          takenFromCustomerStock: takeFromCust,
          takenFromGeneralStock: takeFromGen
        };
      });

      // newest-first ledger
      setGradeStockLedger((prev) => [...newLedgerEntries.slice().reverse(), ...prev]);

      // Sales Order: Dispatched Qty up, Pending Qty down (Formula 2), status Partially Dispatched / Completed
      const updatedSOItems = so.items.map((i) => {
        const match = items.find((di) => di.gradeId === i.gradeId);
        if (match && match.dispatchQty > 0) {
          const dispatchedQty = round3((i.dispatchedQty || 0) + match.dispatchQty);
          const pendingQty = Math.max(0, round3(i.orderedQty - dispatchedQty));
          return { ...i, dispatchedQty, pendingQty };
        }
        return i;
      });
      const allPendingZero = updatedSOItems.every((i) => i.pendingQty <= 0);
      const newSOStatus: SalesOrderStatus = allPendingZero ? 'Completed' : 'Partially Dispatched';

      const historyItem: SalesOrderHistoryItem = {
        id: `so-hist-${Date.now()}-d`,
        action: 'Dispatch Recorded',
        changedBy: currentUser.name,
        changedByRole: currentUser.role,
        timestamp: now,
        details: `Consignment dispatched under ${d.dispatchNo}. Order status: ${newSOStatus}`
      };

      const order: SalesOrder = {
        ...so,
        status: newSOStatus,
        items: updatedSOItems,
        history: [...so.history, historyItem],
        linkedDispatches: [
          ...so.linkedDispatches,
          {
            id: `dsp-link-${Date.now()}`,
            dispatchNo: d.dispatchNo,
            gradeName: items.filter((di) => di.dispatchQty > 0).map((di) => di.gradeName).join(', '),
            type: d.dispatchType,
            quantity: items.reduce((acc, curr) => acc + curr.dispatchQty, 0),
            unit: items[0]?.unit || 'KG',
            dispatchDate: d.dispatchDate
          }
        ],
        lastUpdated: now
      };

      return { dispatch: { ...d, items, status: 'Dispatched', lastUpdated: now }, order };
    },
    [latestGradeBalance, currentUser]
  );

  // ---- create dispatch ------------------------------------------------------------------------
  const createDispatch = useCallback((data: {
    dispatchDate?: string;
    customerId: string;
    salesOrderId: string;
    dispatchType: DispatchType;
    deliveryAddress?: string;
    vehicleNo?: string;
    driverName?: string;
    driverMobile?: string;
    lrChallanNo?: string;
    remarks?: string;
    status?: 'Draft' | 'Dispatched';
    items: {
      gradeId: string;
      dispatchQty: number;
    }[];
  }) => {
    const so = salesOrders.find((s) => s.id === data.salesOrderId);
    if (!so) {
      showError('Error', 'Sales Order not found.');
      return { success: false, message: 'Sales Order not found' };
    }

    if (so.status === 'Cancelled' || so.status === 'Completed') {
      showError('Action Denied', `Cannot dispatch against a ${so.status} Sales Order.`);
      return { success: false, message: 'Order closed or cancelled' };
    }

    const cust = customers.find((c) => c.id === so.customerId);
    if (!cust || cust.status !== 'Active') {
      showError('Validation Error', 'Only an Active Customer can be used for a dispatch.');
      return { success: false, message: 'Customer is inactive' };
    }
    if (data.customerId && data.customerId !== so.customerId) {
      showError('Validation Error', 'The customer does not match the customer of the Sales Order.');
      return { success: false, message: 'Customer mismatch' };
    }
    const customerName = cust.name;

    const dispatchDate = data.dispatchDate || todayLocal();
    if (dispatchDate < so.salesOrderDate) {
      showError('Validation Error', `Dispatch Date (${dispatchDate}) cannot be before Sales Order Date (${so.salesOrderDate}).`);
      return { success: false, message: 'Dispatch Date cannot be before Sales Order Date' };
    }

    const requestedLines = data.items.map((item) => {
      const soItem = so.items.find((i) => i.gradeId === item.gradeId);
      return {
        gradeId: item.gradeId,
        gradeName: soItem?.gradeName || 'Grade',
        dispatchQty: Number(item.dispatchQty) || 0
      };
    });

    if (requestedLines.some((l) => l.dispatchQty < 0)) {
      showError('Validation Error', 'Dispatch quantity cannot be negative.');
      return { success: false, message: 'Dispatch quantity cannot be negative' };
    }
    if (!requestedLines.some((l) => l.dispatchQty > 0)) {
      showError('Validation Error', 'At least one Grade must have a dispatch quantity greater than zero.');
      return { success: false, message: 'Dispatch quantity required' };
    }

    const lineError = validateDispatchLines(requestedLines, so, customerName);
    if (lineError) {
      showError('Validation Error', lineError);
      return { success: false, message: lineError };
    }

    // VM-036 Section 10.5: Full Dispatch = the whole Pending Qty of every Grade; anything less is Partial.
    const coversWholePending = so.items
      .filter((i) => i.pendingQty > 0)
      .every((i) => {
        const line = requestedLines.find((l) => l.gradeId === i.gradeId);
        return line && Math.abs(line.dispatchQty - i.pendingQty) < 1e-9;
      });
    if (data.dispatchType === 'Full Dispatch' && !coversWholePending) {
      showError('Validation Error', 'A Full Dispatch must cover the whole Pending Qty of every Grade. Use Partial Dispatch.');
      return { success: false, message: 'Full Dispatch must cover the whole Pending Qty' };
    }
    const dispatchType: DispatchType = coversWholePending ? 'Full Dispatch' : 'Partial Dispatch';

    const dispatchItems = data.items.map((item) => {
      const soItem = so.items.find((i) => i.gradeId === item.gradeId);
      const grade = grades.find((g) => g.id === item.gradeId);
      const custAvail = latestGradeBalance(item.gradeId, customerName);
      const genAvail = latestGradeBalance(item.gradeId, 'General Stock');
      const qty = Number(item.dispatchQty) || 0;
      const takeFromCust = round3(Math.min(qty, custAvail));
      const takeFromGen = round3(Math.max(0, qty - takeFromCust));

      return {
        id: `dspi-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        gradeId: item.gradeId,
        gradeCode: grade?.code || soItem?.gradeCode || 'GR-001',
        gradeName: grade?.name || soItem?.gradeName || 'Grade',
        unit: soItem?.unit || 'KG',
        orderedQty: soItem?.orderedQty || 0,
        alreadyDispatchedQty: soItem?.dispatchedQty || 0,
        // NB: 0 is a valid pending quantity, so no "||" fallback here
        pendingQty: soItem ? soItem.pendingQty : 0,
        customerStockAvailable: custAvail,
        generalStockAvailable: genAvail,
        dispatchQty: qty,
        takenFromCustomerStock: takeFromCust,
        takenFromGeneralStock: takeFromGen
      };
    });

    const now = new Date().toISOString();
    const existingDispatchNums = dispatches
      .map((d) => {
        const match = d.dispatchNo.match(/^DSP-(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n));
    const count = (existingDispatchNums.length > 0 ? Math.max(...existingDispatchNums) : 0) + 1;
    const dispatchNo = `DSP-${String(count).padStart(3, '0')}`;
    const initStatus = data.status || 'Draft';

    const draftDispatch: DispatchRecord = {
      id: `dsp-${Date.now()}`,
      dispatchNo,
      dispatchDate,
      customerId: so.customerId,
      customerName,
      salesOrderId: data.salesOrderId,
      salesOrderNo: so.salesOrderNo,
      dispatchType,
      deliveryAddress: data.deliveryAddress || so.deliveryAddress,
      vehicleNo: data.vehicleNo,
      driverName: data.driverName,
      driverMobile: data.driverMobile,
      lrChallanNo: data.lrChallanNo,
      remarks: data.remarks,
      status: 'Draft',
      items: dispatchItems,
      createdBy: currentUser.name,
      createdAt: now,
      lastUpdated: now
    };

    // The row is always stored as a Draft first; "Save & Dispatch" then executes it atomically.
    dbWrite(`Create dispatch ${dispatchNo}`, () => dispatchApi.createDispatch(draftDispatch, dispatchItems));

    if (initStatus === 'Dispatched') {
      const { dispatch, order } = applyDispatchExecution(draftDispatch, so, now);
      setDispatches((prev) => [dispatch, ...prev]);
      setSalesOrders((prev) => prev.map((s) => (s.id === so.id ? order : s)));
      dbWrite(`Execute dispatch ${dispatchNo}`, () =>
        dispatchApi.executeDispatch({
          dispatchId: draftDispatch.id,
          userName: currentUser.name,
          userRole: currentUser.role
        })
      );
      addAuditLog('Dispatch', dispatch.id, dispatchNo, 'DISPATCH', `Created and dispatched ${dispatchNo} for ${so.salesOrderNo}`);
      showSuccess('Dispatch Created', `Dispatch ${dispatchNo} created in Dispatched status.`);
      return { success: true, message: 'Dispatch created', dispatch };
    }

    setDispatches((prev) => [draftDispatch, ...prev]);
    addAuditLog('Dispatch', draftDispatch.id, dispatchNo, 'DISPATCH', `Created dispatch ${dispatchNo} for ${so.salesOrderNo}`);
    showSuccess('Dispatch Created', `Dispatch ${dispatchNo} created in Draft status.`);
    return { success: true, message: 'Dispatch created', dispatch: draftDispatch };
  }, [salesOrders, customers, grades, dispatches, currentUser, latestGradeBalance, validateDispatchLines, applyDispatchExecution, addAuditLog, dbWrite, showError, showSuccess]);

  // ---- update a Draft dispatch ----------------------------------------------------------------
  const updateDispatch = useCallback((id: string, data: {
    dispatchDate?: string;
    deliveryAddress?: string;
    vehicleNo?: string;
    driverName?: string;
    driverMobile?: string;
    lrChallanNo?: string;
    remarks?: string;
    dispatchType?: DispatchType;
    items: {
      gradeId: string;
      dispatchQty: number;
    }[];
  }) => {
    const existing = dispatches.find((d) => d.id === id);
    if (!existing) {
      showError('Error', 'Dispatch record not found.');
      return { success: false, message: 'Dispatch not found' };
    }
    if (existing.status !== 'Draft') {
      showError('Action Denied', 'Only Draft dispatches can be edited.');
      return { success: false, message: 'Only draft dispatches can be edited' };
    }

    const so = salesOrders.find((s) => s.id === existing.salesOrderId);
    if (!so) {
      showError('Error', 'Associated Sales Order not found.');
      return { success: false, message: 'Sales Order not found' };
    }

    const dispatchDate = data.dispatchDate || existing.dispatchDate;
    if (dispatchDate < so.salesOrderDate) {
      showError('Validation Error', `Dispatch Date (${dispatchDate}) cannot be before Sales Order Date (${so.salesOrderDate}).`);
      return { success: false, message: 'Dispatch Date cannot be before Sales Order Date' };
    }

    const requestedLines = data.items.map((item) => {
      const soItem = so.items.find((i) => i.gradeId === item.gradeId);
      return {
        gradeId: item.gradeId,
        gradeName: soItem?.gradeName || 'Grade',
        dispatchQty: Number(item.dispatchQty) || 0
      };
    });

    if (requestedLines.some((l) => l.dispatchQty < 0)) {
      showError('Validation Error', 'Dispatch quantity cannot be negative.');
      return { success: false, message: 'Dispatch quantity cannot be negative' };
    }
    if (!requestedLines.some((l) => l.dispatchQty > 0)) {
      showError('Validation Error', 'At least one Grade must have a dispatch quantity greater than zero.');
      return { success: false, message: 'Dispatch quantity required' };
    }

    const lineError = validateDispatchLines(requestedLines, so, existing.customerName);
    if (lineError) {
      showError('Validation Error', lineError);
      return { success: false, message: lineError };
    }

    const coversWholePending = so.items
      .filter((i) => i.pendingQty > 0)
      .every((i) => {
        const line = requestedLines.find((l) => l.gradeId === i.gradeId);
        return line && Math.abs(line.dispatchQty - i.pendingQty) < 1e-9;
      });
    const dispatchType: DispatchType = coversWholePending ? 'Full Dispatch' : 'Partial Dispatch';

    const dispatchItems = data.items.map((item) => {
      const soItem = so.items.find((i) => i.gradeId === item.gradeId);
      const grade = grades.find((g) => g.id === item.gradeId);
      const custAvail = latestGradeBalance(item.gradeId, existing.customerName);
      const genAvail = latestGradeBalance(item.gradeId, 'General Stock');
      const qty = Number(item.dispatchQty) || 0;
      const takeFromCust = round3(Math.min(qty, custAvail));
      const takeFromGen = round3(Math.max(0, qty - takeFromCust));

      return {
        id: `dspi-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        gradeId: item.gradeId,
        gradeCode: grade?.code || soItem?.gradeCode || 'GR-001',
        gradeName: grade?.name || soItem?.gradeName || 'Grade',
        unit: soItem?.unit || 'KG',
        orderedQty: soItem?.orderedQty || 0,
        alreadyDispatchedQty: soItem?.dispatchedQty || 0,
        pendingQty: soItem ? soItem.pendingQty : 0,
        customerStockAvailable: custAvail,
        generalStockAvailable: genAvail,
        dispatchQty: qty,
        takenFromCustomerStock: takeFromCust,
        takenFromGeneralStock: takeFromGen
      };
    });

    const now = new Date().toISOString();
    const updatedDispatch: DispatchRecord = {
      ...existing,
      dispatchDate,
      dispatchType,
      deliveryAddress: data.deliveryAddress !== undefined ? data.deliveryAddress : existing.deliveryAddress,
      vehicleNo: data.vehicleNo !== undefined ? data.vehicleNo : existing.vehicleNo,
      driverName: data.driverName !== undefined ? data.driverName : existing.driverName,
      driverMobile: data.driverMobile !== undefined ? data.driverMobile : existing.driverMobile,
      lrChallanNo: data.lrChallanNo !== undefined ? data.lrChallanNo : existing.lrChallanNo,
      remarks: data.remarks !== undefined ? data.remarks : existing.remarks,
      items: dispatchItems,
      lastUpdated: now
    };

    setDispatches((prev) => prev.map((d) => (d.id === id ? updatedDispatch : d)));
    dbWrite(`Update draft dispatch ${updatedDispatch.dispatchNo}`, () =>
      dispatchApi.createDispatch(updatedDispatch, dispatchItems)
    );
    addAuditLog('Dispatch', updatedDispatch.id, updatedDispatch.dispatchNo, 'UPDATE', `Updated draft dispatch ${updatedDispatch.dispatchNo}`);
    showSuccess('Dispatch Updated', `Draft dispatch ${updatedDispatch.dispatchNo} updated successfully.`);
    return { success: true, message: 'Dispatch updated successfully', dispatch: updatedDispatch };
  }, [dispatches, salesOrders, grades, latestGradeBalance, validateDispatchLines, addAuditLog, dbWrite, showError, showSuccess]);

  // ---- execute a Draft dispatch ---------------------------------------------------------------
  const executeDispatch = useCallback((dispatchId: string) => {
    const d = dispatches.find((x) => x.id === dispatchId);
    if (!d || d.status !== 'Draft') {
      showError('Error', 'Only Draft dispatches can be executed.');
      return { success: false, message: 'Cannot execute dispatch' };
    }

    const perm = PermissionService.getDispatchPermission(currentUser.role);
    if (!perm.canDispatch) {
      showError('Permission Denied', 'You are not allowed to execute a dispatch.');
      return { success: false, message: 'Permission denied' };
    }

    const so = salesOrders.find((s) => s.id === d.salesOrderId);
    if (!so) {
      showError('Error', 'Sales Order not found.');
      return { success: false, message: 'Order not found' };
    }

    // Everything may have changed since the Draft was saved: re-check the order and the stock.
    if (so.status === 'Cancelled' || so.status === 'Completed') {
      showError('Action Denied', `Sales Order ${so.salesOrderNo} is ${so.status}; this Draft can no longer be dispatched.`);
      return { success: false, message: 'Order closed or cancelled' };
    }
    const lineError = validateDispatchLines(d.items, so, d.customerName);
    if (lineError) {
      showError('Dispatch Blocked', lineError);
      return { success: false, message: lineError };
    }

    const now = new Date().toISOString();
    const { dispatch, order } = applyDispatchExecution(d, so, now);

    setSalesOrders((prev) => prev.map((s) => (s.id === so.id ? order : s)));
    setDispatches((prev) => prev.map((item) => (item.id === dispatchId ? dispatch : item)));

    dbWrite(`Execute dispatch ${d.dispatchNo}`, () =>
      dispatchApi.executeDispatch({
        dispatchId,
        userName: currentUser.name,
        userRole: currentUser.role
      })
    );

    addAuditLog('Dispatch', d.id, d.dispatchNo, 'DISPATCH', `Dispatched consignment ${d.dispatchNo} against ${so.salesOrderNo}`);
    showSuccess('Dispatch Finalized', `Dispatch ${d.dispatchNo} completed. Stock and Sales Order updated.`);
    return { success: true, message: 'Dispatch completed' };
  }, [dispatches, salesOrders, currentUser, validateDispatchLines, applyDispatchExecution, addAuditLog, dbWrite, showError, showSuccess]);

  // ---- cancel dispatch ------------------------------------------------------------------------
  const cancelDispatch = useCallback((dispatchId: string, reason: string) => {
    const d = dispatches.find((x) => x.id === dispatchId);
    if (!d || d.status === 'Cancelled') {
      showError('Error', 'Dispatch not found or already cancelled.');
      return { success: false, message: 'Cannot cancel' };
    }

    if (!reason || !reason.trim()) {
      showError('Validation Error', 'A cancellation reason is required.');
      return { success: false, message: 'Reason required' };
    }

    const now = new Date().toISOString();

    // If it was already dispatched, restore stock and Sales Order quantities (VM-036 Section 10.7)
    if (d.status === 'Dispatched') {
      if (currentUser.role !== 'Admin') {
        showError('Action Denied', 'Only Admin can cancel a Dispatched record.');
        return { success: false, message: 'Admin only' };
      }

      // Restore Stock in Ledger (newest-first)
      const restoreEntries: GradeStockLedgerEntry[] = [];
      d.items.forEach((dItem) => {
        const uid = Math.random().toString(36).substring(2, 7);
        if (dItem.takenFromCustomerStock > 0) {
          const currentBal = latestGradeBalance(dItem.gradeId, d.customerName);
          restoreEntries.push({
            id: `gsl-${Date.now()}-${uid}-rc`,
            date: todayLocal(),
            gradeId: dItem.gradeId,
            gradeCode: dItem.gradeCode,
            gradeName: dItem.gradeName,
            customerName: d.customerName,
            type: 'Stock Adjustment',
            referenceNo: `CANCEL-${d.dispatchNo}`,
            qtyIn: dItem.takenFromCustomerStock,
            qtyOut: 0,
            balanceAfter: round3(currentBal + dItem.takenFromCustomerStock),
            unit: dItem.unit,
            user: currentUser.name,
            timestamp: now
          });
        }
        if (dItem.takenFromGeneralStock > 0) {
          const currentBal = latestGradeBalance(dItem.gradeId, 'General Stock');
          restoreEntries.push({
            id: `gsl-${Date.now()}-${uid}-rg`,
            date: todayLocal(),
            gradeId: dItem.gradeId,
            gradeCode: dItem.gradeCode,
            gradeName: dItem.gradeName,
            customerName: 'General Stock',
            type: 'Stock Adjustment',
            referenceNo: `CANCEL-${d.dispatchNo}`,
            qtyIn: dItem.takenFromGeneralStock,
            qtyOut: 0,
            balanceAfter: round3(currentBal + dItem.takenFromGeneralStock),
            unit: dItem.unit,
            user: currentUser.name,
            timestamp: now
          });
        }
      });
      if (restoreEntries.length > 0) {
        setGradeStockLedger((prev) => [...restoreEntries.slice().reverse(), ...prev]);
      }

      // Restore Sales Order pending quantities
      const so = salesOrders.find((s) => s.id === d.salesOrderId);
      if (so) {
        const restoredItems = so.items.map((i) => {
          const match = d.items.find((di) => di.gradeId === i.gradeId);
          if (match && match.dispatchQty > 0) {
            const dispatchedQty = Math.max(0, round3((i.dispatchedQty || 0) - match.dispatchQty));
            const pendingQty = round3(i.orderedQty - dispatchedQty);
            return { ...i, dispatchedQty, pendingQty };
          }
          return i;
        });

        const anyDispatched = restoredItems.some((i) => (i.dispatchedQty || 0) > 0);
        const hasBatches = batches.some(
          (b) =>
            b.salesOrderId === so.id &&
            b.batchType === 'Main' &&
            (b.status === 'Planned' || b.status === 'In Progress' || b.status === 'Completed')
        );
        const restoredSOStatus: SalesOrderStatus =
          so.status === 'Cancelled'
            ? 'Cancelled'
            : anyDispatched
              ? 'Partially Dispatched'
              : hasBatches
                ? 'In Production'
                : 'Open';

        const historyItem: SalesOrderHistoryItem = {
          id: `so-hist-${Date.now()}-c`,
          action: 'Status Changed',
          changedBy: currentUser.name,
          changedByRole: currentUser.role,
          timestamp: now,
          details: `Dispatch ${d.dispatchNo} cancelled; dispatched quantity restored. Order status: ${restoredSOStatus}`
        };

        const updatedSO: SalesOrder = {
          ...so,
          status: restoredSOStatus,
          items: restoredItems,
          history: [...so.history, historyItem],
          linkedDispatches: so.linkedDispatches.filter((ld) => ld.dispatchNo !== d.dispatchNo),
          lastUpdated: now
        };
        setSalesOrders((prev) => prev.map((s) => (s.id === so.id ? updatedSO : s)));
      }
    }

    const updatedDispatch: DispatchRecord = {
      ...d,
      status: 'Cancelled',
      cancelledReason: reason.trim(),
      cancelledBy: currentUser.name,
      cancelledAt: now,
      lastUpdated: now
    };

    setDispatches((prev) => prev.map((item) => (item.id === dispatchId ? updatedDispatch : item)));

    // Atomic database cancel: restores Grade Stock and Sales Order quantities for a Dispatched record
    dbWrite(`Cancel dispatch ${d.dispatchNo}`, () =>
      dispatchApi.cancelDispatch(dispatchId, reason.trim(), currentUser.name, currentUser.role)
    );

    addAuditLog('Dispatch', d.id, d.dispatchNo, 'CANCEL', `Cancelled Dispatch ${d.dispatchNo}. Reason: ${reason.trim()}`);
    showWarning('Dispatch Cancelled', `Dispatch ${d.dispatchNo} cancelled${d.status === 'Dispatched' ? ' and quantities restored' : ''}.`);
    return { success: true, message: 'Dispatch cancelled' };
  }, [dispatches, salesOrders, batches, currentUser, latestGradeBalance, addAuditLog, dbWrite, showError, showWarning]);

  const createBatchForSalesOrder = useCallback((salesOrderId: string, gradeId: string, quantity?: number, batchSize?: number) => {
    if (!PermissionService.canCreateBatchFromSalesOrder(currentUser.role)) {
      showError('Permission Denied', 'Your role is not allowed to create a batch from a sales order.');
      return { success: false, message: 'Permission denied' };
    }
    const so = salesOrders.find((s) => s.id === salesOrderId);
    if (!so) {
      showError('Error', 'Sales Order not found.');
      return { success: false, message: 'Sales Order not found' };
    }

    const item = so.items.find((i) => i.gradeId === gradeId);
    if (!item) {
      showError('Error', 'Selected Grade is not part of this Sales Order.');
      return { success: false, message: 'Grade not in order' };
    }

    // A Main Batch cannot be created until the Grade has an Active recipe
    const activeRecipe = recipes.find((r) => r.gradeId === gradeId && r.status === 'Active');
    if (!activeRecipe) {
      showError('Recipe Required', `Cannot create Main Batch for "${item.gradeName}". The Grade has no Active recipe.`);
      return { success: false, message: 'Grade has no Active recipe' };
    }

    // Default to what is still un-batched, not the whole pending quantity (that would batch it twice)
    const notYetBatched = Math.max(0, round3(item.orderedQty - (item.batchQty || 0)));
    const batchQty = quantity && quantity > 0 ? quantity : notYetBatched;
    if (batchQty <= 0) {
      showError('Validation Error', `The whole ordered quantity of ${item.gradeName} is already batched. Enter a quantity to create another batch.`);
      return { success: false, message: 'Nothing left to batch' };
    }

    return saveNewBatch({
      batchType: 'Main',
      gradeId,
      customerId: so.customerId,
      salesOrderId: so.id,
      requiredQuantity: batchQty,
      batchSize,
      status: 'Planned'
    });
  }, [salesOrders, recipes, saveNewBatch, currentUser, showError]);

  const createDispatchForSalesOrder = useCallback((salesOrderId: string, gradeId: string, quantity: number) => {
    const so = salesOrders.find((s) => s.id === salesOrderId);
    if (!so) {
      showError('Error', 'Sales Order not found.');
      return { success: false, message: 'Sales Order not found' };
    }

    const item = so.items.find((i) => i.gradeId === gradeId);
    if (!item) {
      showError('Error', 'Selected Grade is not part of this Sales Order.');
      return { success: false, message: 'Grade not in order' };
    }

    if (!quantity || quantity <= 0) {
      showError('Validation Error', 'Dispatch quantity must be greater than zero.');
      return { success: false, message: 'Dispatch quantity must be > 0' };
    }

    if (quantity > item.pendingQty) {
      showError('Validation Error', `Dispatch quantity (${quantity} ${item.unit}) cannot exceed pending quantity (${item.pendingQty} ${item.unit}).`);
      return { success: false, message: 'Quantity exceeds pending' };
    }

    // Full Dispatch only when this dispatch clears the Pending Qty of EVERY grade of the order
    const clearsWholeOrder = so.items
      .filter((i) => i.pendingQty > 0)
      .every((i) => (i.gradeId === gradeId ? quantity >= i.pendingQty : false));
    const dispatchType: DispatchType = clearsWholeOrder ? 'Full Dispatch' : 'Partial Dispatch';

    return createDispatch({
      customerId: so.customerId,
      salesOrderId: so.id,
      dispatchType,
      status: 'Dispatched',
      items: [
        {
          gradeId,
          dispatchQty: quantity
        }
      ]
    });
  }, [salesOrders, createDispatch, showError]);

  const flushAllTestData = useCallback(async () => {
    if (currentUser.role !== 'Admin') {
      showError('Permission Denied', 'Only an Admin can flush the data.');
      return;
    }
    StorageService.flushAllData();
    setRawMaterials([]);
    setStockLedger([]);
    setRawMaterialReceipts([]);
    setGrades([]);
    setRecipes([]);
    setSuppliers([]);
    setCustomers([]);
    setEnquiries([]);
    setSalesOrders([]);
    setBatches([]);
    setGradeStockLedger([]);
    setWasteRecords([]);
    setDispatches([]);
    setAuditLogs([]);
    setUnits([]);
    setRmCategories([]);
    setGradeCategories([]);
    setWasteReasons([]);
    setStorageLocations([]);

    if (isSupabaseConfigured()) {
      const result = await systemApi.flushDatabase();
      if (!result.success) {
        console.warn('Backend database flush failed:', result.message);
        showError(
          'Database Flush Failed',
          `This screen was cleared, but the database was NOT fully cleared (${result.message}). The data will reappear on reload.`
        );
        return;
      }
    }

    showSuccess('Database Flushed', 'All data records, master items, and users (except admin@jaypolymers.com) have been cleared.');
    // Users were deleted too: if this session's user is gone, sign out; otherwise reload the user list
    if (isSupabaseConfigured()) {
      if (authUser?.email?.toLowerCase() !== 'admin@jaypolymers.com') logout();
      else await refreshUsers();
    }
  }, [currentUser, authUser, logout, refreshUsers, showError, showSuccess]);

  const resetToDefaultData = useCallback(() => {
    StorageService.resetDatabase();
    setUnits(StorageService.getUnits());
    setRmCategories(StorageService.getRmCategories());
    setGradeCategories(StorageService.getGradeCategories());
    setRawMaterials(StorageService.getRawMaterials());
    setStockLedger(StorageService.getStockLedger());
    setRawMaterialReceipts(StorageService.getRawMaterialReceipts());
    setGrades(StorageService.getGrades());
    setRecipes(StorageService.getRecipes());
    setSuppliers(StorageService.getSuppliers());
    setCustomers(StorageService.getCustomers());
    setEnquiries(StorageService.getEnquiries());
    setSalesOrders(StorageService.getSalesOrders());
    setBatches(StorageService.getBatches());
    setGradeStockLedger(StorageService.getGradeStockLedger());
    setWasteRecords(StorageService.getWasteRecords());
    setWasteReasons(StorageService.getWasteReasons());
    setStorageLocations(StorageService.getStorageLocations());
    setDispatches(StorageService.getDispatches());
    setAuditLogs(StorageService.getAuditLogs());
    showSuccess('Database Reset', 'System data restored to official Jay Polymers seed baseline.');
  }, [showSuccess]);

  return (
    <ErpContext.Provider
      value={{
        rawMaterials,
        stockLedger,
        rawMaterialReceipts,
        grades,
        recipes,
        units,
        rmCategories,
        gradeCategories,
        suppliers,
        customers,
        enquiries,
        salesOrders,
        batches,
        gradeStockLedger,
        wasteRecords,
        wasteReasons,
        dispatches,
        auditLogs,
        unitsMap,
        materialsMap,
        gradesMap,
        recipesMap,
        suppliersMap,
        customersMap,
        enquiriesMap,
        salesOrdersMap,
        batchesMap,
        dispatchesMap,
        createRawMaterial,
        createRawMaterials,
        updateRawMaterial,
        toggleRawMaterialStatus,
        recordStockAdjustment,
        createRawMaterialReceipt,
        updateRawMaterialReceipt,
        approveRawMaterialReceipt,
        cancelRawMaterialReceipt,
        createGrade,
        updateGrade,
        toggleGradeStatus,
        createRecipe,
        editRecipe,
        activateRecipe,
        deactivateRecipe,
        createFormulation,
        editFormulation,
        setFormulationTrial,
        approveFormulation,
        saveUnit,
        toggleUnitStatus,
        saveRmCategory,
        toggleRmCategoryStatus,
        saveGradeCategory,
        toggleGradeCategoryStatus,
        createSupplier,
        updateSupplier,
        toggleSupplierStatus,
        getSupplierMaterialsSupplied,
        getSupplierReceiptHistory,
        createCustomer,
        updateCustomer,
        toggleCustomerStatus,
        getCustomerEnquiries,
        getCustomerSalesOrders,
        getCustomerGradeStock,
        getCustomerDispatches,
        createEnquiry,
        updateEnquiry,
        changeEnquiryStage,
        convertEnquiryToSalesOrder,
        reopenEnquiry,
        createSalesOrder,
        updateSalesOrder,
        cancelSalesOrder,
        closeSalesOrder,
        createBatchForSalesOrder,
        createDispatchForSalesOrder,
        createBatch,
        updateBatch,
        planBatch,
        cancelBatch,
        issueMaterialToBatch,
        issueAllMaterialsToBatch,
        recordProductionForBatch,
        completeBatch,
        recordTrialResult,
        createNextTrial,
        createRecipeFromTrial,
        recordGradeWaste,
        cancelGradeWaste,
        recordGradeStockAdjustment,
        saveWasteReason,
        toggleWasteReasonStatus,
        storageLocations,
        saveStorageLocation,
        toggleStorageLocationStatus,
        createDispatch,
        updateDispatch,
        executeDispatch,
        cancelDispatch,
        resetToDefaultData,
        flushAllTestData,
        getRecipesForGrade,
        getActiveRecipeForGrade,
        isBackendLive,
        backendType
      }}
    >
      {children}
    </ErpContext.Provider>
  );
};

export const useErp = () => {
  const context = useContext(ErpContext);
  if (!context) {
    throw new Error('useErp must be used within an ErpProvider');
  }
  return context;
};
