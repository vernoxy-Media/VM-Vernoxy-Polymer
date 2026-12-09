// Total Batches = Required Quantity ÷ Batch Size, rounded up: what is left over becomes one last, smaller batch.
// Example: 1000 KG at 75 KG = 14 batches (13 batches of 75 KG and 1 last batch of 25 KG). The Required Quantity itself never changes.
// Both quantities must be in the same unit. A batch keeps up to 3 decimals, so the split is done on
// whole thousandths: plain division would give 0.3 ÷ 0.1 = 2.9999999999999996.

export type BatchCount =
  | { total: number; breakdown: string; error: '' }
  | { total: null; breakdown: ''; error: string };

const thousandths = (value: number): number | null => {
  const scaled = value * 1000;
  const whole = Math.round(scaled);
  return Math.abs(scaled - whole) < 1e-6 ? whole : null;
};

const shown = (value: number) => String(Math.round(value * 1000) / 1000);

export function calculateTotalBatches(requiredQty: number, batchSize: number, unit = ''): BatchCount {
  const fail = (error: string): BatchCount => ({ total: null, breakdown: '', error });
  const u = unit ? ` ${unit}` : '';

  if (!(requiredQty > 0)) return fail('Required quantity must be a positive number greater than zero.');
  if (!(batchSize > 0)) return fail('Batch Size must be a positive number greater than zero.');

  const required = thousandths(requiredQty);
  const size = thousandths(batchSize);
  if (required === null || size === null || size === 0) {
    return fail(`Required Quantity and Batch Size can have at most 3 decimal places${unit ? ` in ${unit}` : ''}.`);
  }
  if (size > required) return fail(`Batch Size (${shown(batchSize)}${u}) cannot be more than the Required Quantity (${shown(requiredQty)}${u}).`);

  const left = required % size;
  const fullBatches = (required - left) / size;
  const full = `${fullBatches} ${fullBatches === 1 ? 'batch' : 'batches'} of ${shown(batchSize)}${u}`;
  return {
    total: fullBatches + (left ? 1 : 0),
    breakdown: left
      ? `${full} and 1 last batch of ${shown(left / 1000)}${u}`
      : `${full}${fullBatches === 1 ? '' : ' each'}`,
    error: ''
  };
}
