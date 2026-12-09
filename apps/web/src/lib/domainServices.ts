import { 
  UnitOfMeasurement, 
  StockStatus, 
  GradeRecipe, 
  RawMaterial, 
  RecipeCalculationResult, 
  RecipeCalculationRow 
} from '../types';

/**
 * Unit Conversion Service
 * Implements VM-036 Section 5.5: Converts only within same family (Weight, Volume, Count).
 * Master conversions: 1 MT = 1000 KG, 1 KG = 1000 g (Base unit for weight = KG).
 */
export class UnitConversionService {
  /**
   * Converts a numeric quantity from one unit to another within the same family.
   */
  static convert(
    quantity: number, 
    fromUnit: UnitOfMeasurement, 
    toUnit: UnitOfMeasurement
  ): number {
    if (fromUnit.id === toUnit.id || fromUnit.shortCode === toUnit.shortCode) {
      return quantity;
    }

    if (fromUnit.family !== toUnit.family) {
      throw new Error(`Incompatible unit conversion: Cannot convert ${fromUnit.shortCode} (${fromUnit.family}) to ${toUnit.shortCode} (${toUnit.family}).`);
    }

    // Convert from source unit to the family base unit (factorToBase is quantity of base units per 1 of this unit)
    const quantityInBase = quantity * fromUnit.factorToBase;
    
    // Convert from base unit to target unit
    const converted = quantityInBase / toUnit.factorToBase;
    return converted;
  }
}

/**
 * Stock Status Service
 * Implements VM-036 Section 2.6:
 * - Out of Stock: available stock is zero (or <= 0)
 * - Low Stock: available stock <= reorder level
 * - In Stock: available stock > reorder level
 */
export class StockStatusService {
  static getStatus(availableStock: number, reorderLevel: number): StockStatus {
    if (availableStock <= 0) {
      return 'Out of Stock';
    }
    if (availableStock <= reorderLevel) {
      return 'Low Stock';
    }
    return 'In Stock';
  }
}

/**
 * Recipe Calculation & Formulation Service
 * Standard formulation formulas:
 * 1. Scaling Factor = Required Grade Quantity (in common unit) ÷ Base Batch Quantity (in common unit)
 * 2. Required Raw Material Qty = Recipe Quantity × Scaling Factor
 * 3. Percentage of Batch = (Recipe Quantity in Base Unit ÷ Base Batch Quantity in Base Unit) × 100
 * 4. Total Quantity = Sum of all Recipe Quantities in Base Batch unit
 * 5. Shortage = max(0, Required Raw Material Qty - Usable Stock)
 * 6. Remaining Balance = max(0, Usable Stock - Required Raw Material Qty)
 * 7. Optional Wastage = Required Raw Material Qty × (1 + Wastage % ÷ 100)
 */
export class RecipeCalculationService {
  /**
   * Calculates recipe totals and item percentages for a recipe draft or existing recipe.
   */
  static calculateRecipeTotals(
    baseBatchQty: number,
    baseBatchUnit: UnitOfMeasurement,
    items: Array<{
      rawMaterialId: string;
      quantity: number;
      unit: UnitOfMeasurement;
    }>,
    unitsMap: Map<string, UnitOfMeasurement>
  ): {
    totalQuantity: number;
    totalPercentage: number;
    difference: number;
    percentages: number[];
  } {
    if (baseBatchQty <= 0) {
      return { totalQuantity: 0, totalPercentage: 0, difference: 0, percentages: [] };
    }

    let totalQuantityInBaseUnit = 0;
    const percentages: number[] = [];

    items.forEach((item) => {
      let qtyInBaseBatchUnit = item.quantity;
      if (item.unit && baseBatchUnit && item.unit.family === baseBatchUnit.family) {
        qtyInBaseBatchUnit = UnitConversionService.convert(item.quantity, item.unit, baseBatchUnit);
      }
      totalQuantityInBaseUnit += qtyInBaseBatchUnit;
      
      const pct = (qtyInBaseBatchUnit / baseBatchQty) * 100;
      percentages.push(pct);
    });

    const totalPercentage = (totalQuantityInBaseUnit / baseBatchQty) * 100;
    const difference = baseBatchQty - totalQuantityInBaseUnit;

    return {
      totalQuantity: totalQuantityInBaseUnit,
      totalPercentage,
      difference,
      percentages
    };
  }

  /**
   * Calculates the exact material requirements, availability check, and shortage analysis.
   */
  static calculateRequirements(params: {
    gradeId: string;
    gradeCode: string;
    gradeName: string;
    recipe: GradeRecipe;
    recipeUnit: UnitOfMeasurement;
    requiredGradeQty: number;
    requiredGradeUnit: UnitOfMeasurement;
    materialsMap: Map<string, RawMaterial>;
    unitsMap: Map<string, UnitOfMeasurement>;
    applyWastage?: boolean;
    considerReservedStock?: boolean;
    customWastagePercent?: number;
  }): RecipeCalculationResult {
    const {
      gradeId,
      gradeCode,
      gradeName,
      recipe,
      recipeUnit,
      requiredGradeQty,
      requiredGradeUnit,
      materialsMap,
      unitsMap,
      applyWastage = false,
      considerReservedStock = true,
      customWastagePercent
    } = params;

    // 1. Convert Required Grade Qty and Base Batch Qty to a common unit (Base unit of the family)
    // E.g., if recipe is in 100 KG, and user asks for 5,000 KG:
    // Required Grade Qty converted to Base Batch Unit:
    const requiredGradeQtyInRecipeUnit = UnitConversionService.convert(
      requiredGradeQty,
      requiredGradeUnit,
      recipeUnit
    );

    // Scaling Factor = Required Grade Qty (in recipe unit) ÷ Base Batch Qty
    const scalingFactor = requiredGradeQtyInRecipeUnit / recipe.baseBatchQuantity;

    const effectiveWastagePercent = applyWastage 
      ? (customWastagePercent !== undefined ? customWastagePercent : recipe.wastagePercent || 0)
      : 0;

    const rows: RecipeCalculationRow[] = [];
    let isOverallSufficient = true;
    let totalShortageWeight = 0;

    for (const item of recipe.items) {
      const material = materialsMap.get(item.rawMaterialId);
      const itemUnit = unitsMap.get(item.unitId) || recipeUnit;
      const matUnit = material ? unitsMap.get(material.unitId) || itemUnit : itemUnit;

      // Recipe quantity scaled by scaling factor (still in the recipe row's unit)
      const baseRequiredQty = item.quantity * scalingFactor;

      // With optional wastage (Formula 6)
      const wastageAdjustedQtyInItemUnit = effectiveWastagePercent > 0
        ? baseRequiredQty * (1 + effectiveWastagePercent / 100)
        : baseRequiredQty;

      // VM-036 Section 5.5: the result is shown in the unit of each raw material.
      const sameUnit = itemUnit.id === matUnit.id || itemUnit.shortCode === matUnit.shortCode;
      const toMaterialUnit = (q: number) =>
        sameUnit || itemUnit.family !== matUnit.family
          ? q
          : UnitConversionService.convert(q, itemUnit, matUnit);
      const requiredBaseInMaterialUnit = toMaterialUnit(baseRequiredQty);
      const requiredInMaterialUnit = toMaterialUnit(wastageAdjustedQtyInItemUnit);

      const availableStock = material ? material.availableStock : 0;
      const reservedQty = material ? material.reservedQty : 0;
      const usableStock = considerReservedStock
        ? Math.max(0, availableStock - reservedQty)
        : availableStock;

      const shortage = Math.max(0, requiredInMaterialUnit - usableStock);
      const remainingBalance = Math.max(0, usableStock - requiredInMaterialUnit);
      const isSufficient = shortage === 0;

      if (!isSufficient) {
        isOverallSufficient = false;
        totalShortageWeight += shortage;
      }

      rows.push({
        rawMaterialId: item.rawMaterialId,
        rawMaterialCode: material ? material.code : 'UNKNOWN',
        rawMaterialName: material ? material.name : 'Unknown Raw Material',
        recipeQty: item.quantity,
        recipeUnit: itemUnit.shortCode,
        materialUnit: matUnit.shortCode,
        requiredQty: requiredBaseInMaterialUnit,
        wastageAdjustedQty: requiredInMaterialUnit,
        availableStock,
        reservedQty,
        usableStock,
        shortage,
        remainingBalance,
        isSufficient
      });
    }

    return {
      gradeId,
      gradeCode,
      gradeName,
      recipeId: recipe.id,
      recipeVersion: recipe.version,
      baseBatchQty: recipe.baseBatchQuantity,
      baseBatchUnit: recipeUnit.shortCode,
      requiredGradeQty,
      requiredGradeUnit: requiredGradeUnit.shortCode,
      scalingFactor,
      wastagePercent: effectiveWastagePercent,
      considerReservedStock,
      isOverallSufficient,
      totalShortageWeight,
      rows
    };
  }
}

/**
 * Batch line calculation (VM-036 Section 5.2 Formulas 1, 2 and 6, with Section 5.5 unit handling).
 * The required Grade quantity is converted to the recipe's Base Batch unit before scaling, and the
 * scaled recipe row is converted from the row unit to the raw material's stock unit.
 */
export interface BatchLineInput {
  baseBatchQuantity: number;
  baseBatchUnit: UnitOfMeasurement;
  requiredGradeQty: number;
  requiredGradeUnit: UnitOfMeasurement;
  recipeItemQty: number;
  recipeItemUnit: UnitOfMeasurement;
  materialUnit: UnitOfMeasurement;
  wastagePercent?: number;
}

export function calculateBatchLine(input: BatchLineInput): {
  scalingFactor: number;
  /** Required quantity in the raw material's own unit, including wastage. Full precision. */
  requiredInMaterialUnit: number;
} {
  const requiredInBaseUnit = UnitConversionService.convert(
    input.requiredGradeQty,
    input.requiredGradeUnit,
    input.baseBatchUnit
  );
  const scalingFactor = input.baseBatchQuantity > 0 ? requiredInBaseUnit / input.baseBatchQuantity : 0;
  const scaledInItemUnit = input.recipeItemQty * scalingFactor;
  const withWastage =
    input.wastagePercent && input.wastagePercent > 0
      ? scaledInItemUnit * (1 + input.wastagePercent / 100)
      : scaledInItemUnit;
  const requiredInMaterialUnit = UnitConversionService.convert(
    withWastage,
    input.recipeItemUnit,
    input.materialUnit
  );
  return { scalingFactor, requiredInMaterialUnit };
}

/**
 * Grade Stock summary of a set of ledger rows (one Grade, one customer / General Stock).
 * VM-036 Section 11.2 Formula 3: Available = Produced - Dispatched - Waste +/- Adjustments.
 * A cancelled dispatch / waste writes a restoring "CANCEL-..." adjustment row; it is netted off the
 * Dispatched / Waste column instead of being shown as a stock adjustment, so the columns reconcile.
 */
export function summarizeGradeLedger(
  entries: Array<{ type: string; referenceNo: string; qtyIn: number; qtyOut: number }>
): { produced: number; dispatched: number; waste: number; adjustments: number; available: number } {
  let produced = 0;
  let dispatched = 0;
  let waste = 0;
  let adjustments = 0;
  entries.forEach((l) => {
    if (l.type === 'Production Entry') produced += l.qtyIn;
    else if (l.type === 'Dispatch') dispatched += l.qtyOut;
    else if (l.type === 'Stock Waste') waste += l.qtyOut;
    else if (l.type === 'Stock Adjustment') {
      if (l.referenceNo.startsWith('CANCEL-DSP')) dispatched -= l.qtyIn;
      else if (l.referenceNo.startsWith('CANCEL-WST')) waste -= l.qtyIn;
      else adjustments += l.qtyIn - l.qtyOut;
    }
  });
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return {
    produced: r(produced),
    dispatched: r(dispatched),
    waste: r(waste),
    adjustments: r(adjustments),
    available: r(produced - dispatched - waste + adjustments)
  };
}

/**
 * GST Number: 15 characters and the GSTIN format is checked (VM-036 Section 4.4):
 * 2-digit state code, 5 letters, 4 digits, 1 letter, 1 entity code, the letter Z, 1 check character.
 */
export function isValidGstNumber(gst: string): boolean {
  return /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gst.trim().toUpperCase());
}

/** Quantities are stored to 3 decimal places (VM-036 Section 7.4). */
export function round3(val: number): number {
  return Math.round(val * 1000) / 1000;
}

/**
 * Today's date as YYYY-MM-DD in the user's LOCAL time zone.
 * (new Date().toISOString() is UTC and shows "yesterday" in India before 05:30.)
 */
export function localDateString(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

export function todayLocal(): string {
  return localDateString(new Date());
}

/**
 * Format number with clean 3 decimal places (as specified in VM-036 Section 7.4 & VM-036-TECH)
 * Displays without trailing zeros if integer, otherwise up to 3 decimals.
 */
export function formatQuantity(val: number, maxDecimals: number = 3): string {
  if (val === undefined || val === null || isNaN(val)) return '0';
  // Avoid negative zeroes
  const sanitized = Math.abs(val) < 0.0000001 ? 0 : val;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(sanitized);
}

/**
 * Format date strictly as DD-MM-YYYY (conforming to VM-036 Section 1.5 Document Conventions)
 */
export function formatDate(val: string | Date | undefined, includeTime: boolean = false): string {
  if (!val) return '—';
  const d = typeof val === 'string' ? new Date(val) : val;
  if (isNaN(d.getTime())) return String(val);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const dateFormatted = `${day}-${month}-${year}`;
  if (!includeTime) return dateFormatted;
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${dateFormatted} ${hours}:${mins}`;
}

/**
 * Returns structured date (DD-MM-YYYY) and formatted 12-hour time (HH:MM AM/PM)
 * for clean, modern two-line tabular rendering.
 */
export function formatDateTimeParts(val: string | Date | undefined): { dateStr: string; timeStr: string } {
  if (!val) return { dateStr: '—', timeStr: '' };
  const d = typeof val === 'string' ? new Date(val) : val;
  if (isNaN(d.getTime())) return { dateStr: String(val), timeStr: '' };
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const dateStr = `${day}-${month}-${year}`;
  const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  return { dateStr, timeStr };
}


