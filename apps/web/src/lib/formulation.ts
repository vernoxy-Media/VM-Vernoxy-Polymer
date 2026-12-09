import { FormulaStatus, RecipeStatus } from '../types';

// ---------------------------------------------------------------------------
// Formulation (BOM) F1 / F2 logic  (Change Request: Formulation Master – F1/F2 Auto-Calculation)
//
//   Each raw material is stored as a fixed "% of F1" (its share inside the F1 premix).
//   The user types only F1 %. F2 % (glass fibre) = 100 - F1 %.
//     RM % of total = RM % of F1 x F1 % / 100
//     RM per 1 kg   = RM % of total / 100
//     kg per batch  = RM per 1 kg x batch size   (rounding difference goes to the largest F1 line)
//   Glass line: % of total = F2 %, per 1 kg = F2 % / 100.
//
// Pure functions only: the same code gives the live numbers in the editor and the numbers that are stored.
// ---------------------------------------------------------------------------

export const SUM_TOLERANCE = 0.001;
export const DEFAULT_STD_BATCH_KG = 50;
export const DEFAULT_STD_OUTPUT_KG_HR = 250;

export const round = (v: number, d: number): number => Math.round(v * 10 ** d) / 10 ** d;

/** True when the number has at most `d` decimals (float noise ignored). */
export const hasAtMostDecimals = (v: number, d: number): boolean => Math.abs(round(v, d) - v) < 1e-9;

export interface FormulationLineInput {
  itemId: string;
  pctOfF1: number;
}

export interface FormulationLineResult {
  itemId: string;
  feeder: 'F1' | 'F2';
  pctOfF1: number | null;
  pctOfTotal: number; // 4 decimals
  qtyPerKg: number; // 6 decimals
  kgPerBatch: number; // 3 decimals, rounding difference already applied
  isSystemLine: boolean;
}

export interface FormulationCalculation {
  f1Pct: number;
  f2Pct: number;
  noGlass: boolean; // F1 = 100: the grade carries no glass
  sumPctOfF1: number;
  lines: FormulationLineResult[]; // F1 lines first (input order), then the glass line when there is a glass item
  totalKgPerBatch: number;
}

/**
 * Calculates every line from the frozen % of F1 values and the F1 % typed in the header.
 * `glassItemId` is the Glass Fibre item. The locked glass line is added whenever one is chosen
 * (with 0 values when F1 = 100), and is left out when none is chosen.
 */
export function calculateFormulation(
  rmLines: FormulationLineInput[],
  f1Pct: number,
  batchKg: number = DEFAULT_STD_BATCH_KG,
  glassItemId?: string
): FormulationCalculation {
  const f1 = Number.isFinite(f1Pct) ? Math.min(Math.max(f1Pct, 0), 100) : 0;
  const f2Pct = round(100 - f1, 3);
  const sumPctOfF1 = rmLines.reduce((s, l) => s + (Number.isFinite(l.pctOfF1) ? l.pctOfF1 : 0), 0);

  const lines: FormulationLineResult[] = rmLines.map((l) => {
    const pctOfF1 = Number.isFinite(l.pctOfF1) ? l.pctOfF1 : 0;
    const pctOfTotal = (pctOfF1 * f1) / 100;
    return {
      itemId: l.itemId,
      feeder: 'F1',
      pctOfF1,
      pctOfTotal: round(pctOfTotal, 4),
      qtyPerKg: round(pctOfTotal / 100, 6),
      kgPerBatch: round((pctOfTotal * batchKg) / 100, 3),
      isSystemLine: false
    };
  });

  if (glassItemId) {
    lines.push({
      itemId: glassItemId,
      feeder: 'F2',
      pctOfF1: null,
      pctOfTotal: round(f2Pct, 4),
      qtyPerKg: round(f2Pct / 100, 6),
      kgPerBatch: round((f2Pct * batchKg) / 100, 3),
      isSystemLine: true
    });
  }

  // Rounding difference goes to the largest F1 line so the batch total is exact.
  // Only done when the lines really make up the whole batch (F1 lines add up to 100%).
  const f1Lines = lines.filter((l) => l.feeder === 'F1');
  if (f1Lines.length > 0 && Math.abs(sumPctOfF1 - 100) <= SUM_TOLERANCE && (glassItemId || f2Pct === 0)) {
    const diff = round(batchKg - lines.reduce((s, l) => s + l.kgPerBatch, 0), 3);
    if (diff !== 0) {
      const big = f1Lines.reduce((a, b) => (b.kgPerBatch > a.kgPerBatch ? b : a));
      big.kgPerBatch = round(big.kgPerBatch + diff, 3);
    }
  }

  return {
    f1Pct: f1,
    f2Pct,
    noGlass: f1 >= 100,
    sumPctOfF1: round(sumPctOfF1, 3),
    lines,
    totalKgPerBatch: round(lines.reduce((s, l) => s + l.kgPerBatch, 0), 3)
  };
}

// ---------------------------------------------------------------------------
// Validation (CR section 5). Draft saves block only on the "input" checks,
// Submit / Approve block on every check.
// ---------------------------------------------------------------------------

export interface FormulationMaterialInfo {
  name: string;
  status: 'Active' | 'Inactive';
  itemType?: 'GLASS_FIBRE';
}

export interface FormulationValidationInput {
  f1Pct: number | null;
  glassItemId?: string;
  lines: { rawMaterialId: string; pctOfF1: number | null; lineNo?: number }[];
  versionNo: number;
  reasonForChange?: string;
  fillerPercent?: number;
}

export interface FormulationValidation {
  /** Always block (V-01, V-02, V-05, V-07) */
  inputErrors: string[];
  /** Block Submit / Approve (V-03, V-04, V-06, V-08, V-10) */
  submitErrors: string[];
  /** Never block (V-11) */
  warnings: string[];
}

export function validateFormulation(
  input: FormulationValidationInput,
  materials: Map<string, FormulationMaterialInfo>
): FormulationValidation {
  const inputErrors: string[] = [];
  const submitErrors: string[] = [];
  const warnings: string[] = [];
  const nameOf = (id: string) => materials.get(id)?.name || id;

  // V-01 / V-02 F1 %
  const f1Ok = input.f1Pct !== null && Number.isFinite(input.f1Pct) && input.f1Pct >= 0 && input.f1Pct <= 100;
  if (!f1Ok) inputErrors.push('F1 % must be between 0 and 100.');
  else if (!hasAtMostDecimals(input.f1Pct as number, 3)) inputErrors.push('Use up to 3 decimals.');

  const f2 = f1Ok ? round(100 - (input.f1Pct as number), 3) : null;

  // per line checks
  const seen = new Set<string>();
  input.lines.forEach((l, idx) => {
    const n = l.lineNo ?? idx + 1; // the number shown on screen (an F2 line above is not part of these lines)
    // V-04 item and % of F1 > 0
    if (!l.rawMaterialId || l.pctOfF1 === null || !Number.isFinite(l.pctOfF1) || l.pctOfF1 <= 0) {
      submitErrors.push(`Line ${n}: select an item and enter % of F1.`);
    } else if (!hasAtMostDecimals(l.pctOfF1, 3)) {
      inputErrors.push(`Line ${n}: use up to 3 decimals.`);
    }
    if (!l.rawMaterialId) return;
    // V-05 duplicates
    if (seen.has(l.rawMaterialId)) inputErrors.push(`${nameOf(l.rawMaterialId)} is already in this recipe.`);
    seen.add(l.rawMaterialId);
    const info = materials.get(l.rawMaterialId);
    // V-07 no glass fibre as an F1 line
    if (info?.itemType === 'GLASS_FIBRE' || (input.glassItemId && l.rawMaterialId === input.glassItemId)) {
      inputErrors.push('Glass fibre can only be fed through F2.');
    }
    // V-08 item is Active
    if (info && info.status !== 'Active') submitErrors.push(`${info.name} is inactive.`);
  });

  // V-03 sum of % of F1 = 100.000 (+/- 0.001)
  const sum = input.lines.reduce((s, l) => s + (l.pctOfF1 !== null && Number.isFinite(l.pctOfF1) ? l.pctOfF1 : 0), 0);
  if (Math.abs(sum - 100) > SUM_TOLERANCE) {
    submitErrors.push(`RM % of F1 totals ${round(sum, 3)}. It must be 100.000.`);
  }

  // V-06 glass fibre item selected when F2 > 0
  if (f2 !== null && f2 > 0) {
    if (!input.glassItemId) submitErrors.push('Select the glass fibre item for F2.');
  }
  if (input.glassItemId) {
    const g = materials.get(input.glassItemId);
    if (g && g.status !== 'Active') submitErrors.push(`${g.name} is inactive.`);
  }

  // V-10 reason for change when version > 1
  if (input.versionNo > 1 && !(input.reasonForChange || '').trim()) {
    submitErrors.push('Enter the reason for change.');
  }

  // V-11 warning: F1 differs from 100 - grade filler %
  if (f1Ok && f2 !== null && input.fillerPercent !== undefined && Math.abs(f2 - input.fillerPercent) > SUM_TOLERANCE) {
    warnings.push(`Glass ${f2}% differs from grade filler ${input.fillerPercent}%.`);
  }

  return { inputErrors, submitErrors, warnings };
}

// ---------------------------------------------------------------------------
// Status helpers
// ---------------------------------------------------------------------------

/** The classic recipe status kept in step with the formulation status, so batches etc. keep working. */
export const legacyStatusOf = (s: FormulaStatus): RecipeStatus =>
  s === 'APPROVED' ? 'Active' : s === 'OBSOLETE' ? 'Inactive' : 'Draft';

export const formulaStatusLabel = (s?: FormulaStatus): string =>
  s === 'DRAFT' ? 'Draft' : s === 'TRIAL' ? 'Trial' : s === 'APPROVED' ? 'Approved' : s === 'OBSOLETE' ? 'Obsolete' : '';

/** FRM-<grade code>-V02 */
export const formulaNoFor = (gradeCode: string, versionNo: number): string =>
  `FRM-${gradeCode}-V${String(versionNo).padStart(2, '0')}`;

/** Default F1 % of a grade: 100 - Filler % (no filler = 100). */
export const defaultF1Pct = (fillerPercent?: number): number =>
  fillerPercent === undefined || !Number.isFinite(fillerPercent) ? 100 : round(100 - fillerPercent, 3);

/**
 * What the F1 % box is pre-filled with when a grade is chosen: 100 - Filler %.
 * A grade with no Filler % set gives an empty box (the user types F1 %), instead of assuming 100.
 */
export const f1PrefillText = (fillerPercent?: number): string =>
  fillerPercent === undefined || !Number.isFinite(fillerPercent) ? '' : String(defaultF1Pct(fillerPercent));

// ---------------------------------------------------------------------------
// Conversion of an existing quantity recipe (CR 4.1: % of F1 = current % of total / F1 % x 100)
// ---------------------------------------------------------------------------

export interface LegacyConversion {
  f1Pct: number;
  lines: { rawMaterialId: string; pctOfF1: number }[];
}

/**
 * Turns the "% of batch" values of an existing recipe into % of F1.
 * F1 % is the total of those percentages (capped at 100); the rest is the glass share. The converted
 * % of F1 values are forced to add up to exactly 100.000 (any rounding difference goes to the largest line).
 */
export function convertLegacyToF1F2(items: { rawMaterialId: string; percentOfBatch: number }[]): LegacyConversion {
  const total = items.reduce((s, i) => s + (i.percentOfBatch > 0 ? i.percentOfBatch : 0), 0);
  if (items.length === 0 || total <= 0) return { f1Pct: 100, lines: [] };
  const f1Pct = Math.min(100, round(total, 3));
  const lines = items.map((i) => ({
    rawMaterialId: i.rawMaterialId,
    pctOfF1: round((Math.max(i.percentOfBatch, 0) / total) * 100, 3)
  }));
  const diff = round(100 - lines.reduce((s, l) => s + l.pctOfF1, 0), 3);
  if (diff !== 0) {
    const big = lines.reduce((a, b) => (b.pctOfF1 > a.pctOfF1 ? b : a));
    big.pctOfF1 = round(big.pctOfF1 + diff, 3);
  }
  return { f1Pct, lines };
}

// ---------------------------------------------------------------------------
// Shown on a batch. A batch keeps its formula as text such as "REC-003 (Version V2) - Active", so the recipe is
// found from that text. Display only: nothing here is stored on the batch.
// ---------------------------------------------------------------------------

export const recipeFromText = <R extends { id: string }>(recipes: R[], text?: string): R | undefined =>
  text ? recipes.find((r) => new RegExp(`(^|[^A-Za-z0-9-])${r.id}($|[^A-Za-z0-9-])`).test(text)) : undefined;

/** F1 / F2 of a material in a formulation; "—" for a classic recipe or a material that is not in it. */
export const feederOf = (recipe: { items: { rawMaterialId: string; feeder?: string }[] } | undefined, rawMaterialId: string): string =>
  recipe?.items.find((i) => i.rawMaterialId === rawMaterialId)?.feeder || '—';

export const shownValue = (v: number | null | undefined, suffix = ''): string => (v === undefined || v === null ? '—' : `${v}${suffix}`);

/** Output of one feeder in kg/hr = Std output x feeder % / 100. Null when no Std output is entered. */
export const feederOutput = (stdOutput: number | null, pct: number): number | null =>
  stdOutput === null || !Number.isFinite(stdOutput) || stdOutput < 0 ? null : round((stdOutput * pct) / 100, 3);
