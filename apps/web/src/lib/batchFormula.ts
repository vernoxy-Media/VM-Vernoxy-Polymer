import { GradeRecipe, UnitOfMeasurement } from '../types';
import { UnitConversionService } from './domainServices';
import { hasAtMostDecimals, round } from './formulation';

// ---------------------------------------------------------------------------
// F1 % of a single batch. The recipe gives the default; the batch may use another F1 %.
// Every F1 material keeps its "% of F1"; F2 (glass) = 100 - F1. The recipe itself is never changed.
// ---------------------------------------------------------------------------

/** Why this F1 % cannot be used for a batch of the recipe, or '' when it can. */
export const batchF1Error = (recipe: GradeRecipe, f1Pct: number): string => {
  if (!Number.isFinite(f1Pct) || f1Pct < 0 || f1Pct > 100) return 'F1 % must be between 0 and 100.';
  if (!hasAtMostDecimals(f1Pct, 3)) return 'F1 % can have up to 3 decimals.';
  if (f1Pct < 100 && !recipe.items.some((i) => i.feeder === 'F2')) {
    return 'This recipe has no glass fibre (F2) material, so F1 % must stay 100.';
  }
  return '';
};

/**
 * The recipe's lines at another F1 %. The same recipe object is returned when F1 % is unchanged (or the recipe
 * is a classic quantity recipe), so such a batch is calculated exactly as before. Check batchF1Error first.
 */
export const recipeAtF1 = (recipe: GradeRecipe, f1Pct: number, units: Map<string, UnitOfMeasurement>): GradeRecipe => {
  if (recipe.formulaType !== 'F1F2' || f1Pct === recipe.f1Pct) return recipe;
  const f2Pct = round(100 - f1Pct, 3);
  const baseUnit = units.get(recipe.baseBatchUnitId);

  const items = recipe.items.map((item) => {
    const pctOfTotal = item.feeder === 'F2' ? f2Pct : ((item.pctOfF1 ?? 0) * f1Pct) / 100;
    let quantity = (pctOfTotal * recipe.baseBatchQuantity) / 100; // in the base batch unit
    const itemUnit = units.get(item.unitId);
    if (itemUnit && baseUnit && itemUnit.family === baseUnit.family) {
      quantity = UnitConversionService.convert(quantity, baseUnit, itemUnit);
    }
    return {
      ...item,
      quantity: round(quantity, 6),
      percentageOfBatch: round(pctOfTotal, 3),
      pctOfTotal: round(pctOfTotal, 4),
      qtyPerKg: round(pctOfTotal / 100, 6)
    };
  });

  return { ...recipe, f1Pct, f2Pct, items };
};
