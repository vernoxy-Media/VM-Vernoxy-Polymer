// The production batches (runs) inside one Batch No: 1000 KG at 75 KG = runs 1..14, the last one 25 KG.
// Nothing is stored for a run. It is derived from the Batch Size, and each material issue remembers its run number.

import { BatchRawMaterialItem, BatchWorkOrder, LotAllocation } from '../types';
import { calculateTotalBatches } from './batchSize';

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export interface ProductionRun {
  no: number;
  size: number; // in the batch unit
}

export type RunStatus = 'Pending' | 'Partially Issued' | 'Issued';

/** Empty for a batch without a Batch Size: such a batch is issued as a whole, as before. */
export function productionRuns(batch: BatchWorkOrder): ProductionRun[] {
  if (!batch.batchSize) return [];
  const { total } = calculateTotalBatches(batch.requiredQuantity, batch.batchSize);
  if (total === null) return [];
  return Array.from({ length: total }, (_, i) => ({
    no: i + 1,
    size: i + 1 < total ? batch.batchSize! : r3(batch.requiredQuantity - batch.batchSize! * (total - 1))
  }));
}

/**
 * This run's share of a material's Final Required Qty, in proportion to the run size.
 * Shares are taken as differences of running totals, so rounding never loses or adds quantity:
 * the runs always add up to exactly the Final Required Qty.
 */
export function runRequirement(batch: BatchWorkOrder, line: BatchRawMaterialItem, runNo: number): number {
  const runs = productionRuns(batch);
  if (runNo < 1 || runNo > runs.length) return 0;
  const upTo = (n: number) =>
    n >= runs.length ? line.finalRequiredQty : r3((line.finalRequiredQty * n * batch.batchSize!) / batch.requiredQuantity);
  return r3(upTo(runNo) - upTo(runNo - 1));
}

export function runIssued(batch: BatchWorkOrder, rawMaterialId: string, runNo: number): number {
  return r3(
    batch.materialIssues
      .filter((i) => i.batchRunNo === runNo && i.rawMaterialId === rawMaterialId)
      .reduce((sum, i) => sum + i.issueQty, 0)
  );
}

/** What can still be issued to this run. Never more than the material's balance for the whole batch. */
export function runBalance(batch: BatchWorkOrder, line: BatchRawMaterialItem, runNo: number): number {
  const left = r3(runRequirement(batch, line, runNo) - runIssued(batch, line.rawMaterialId, runNo));
  return Math.max(0, Math.min(left, line.balanceToIssue));
}

export function runStatus(batch: BatchWorkOrder, runNo: number): RunStatus {
  if (batch.rawMaterials.every((line) => runBalance(batch, line, runNo) <= 0)) return 'Issued';
  return batch.materialIssues.some((i) => i.batchRunNo === runNo) ? 'Partially Issued' : 'Pending';
}

/**
 * "All Batches" issue: splits one material's quantity over the runs, Batch 1 first, so every run keeps its
 * own record. The chosen lots are used up in the order given.
 */
export function splitAcrossRuns(
  batch: BatchWorkOrder,
  line: BatchRawMaterialItem,
  lots: LotAllocation[]
): Array<LotAllocation & { batchRunNo?: number }> {
  const result: Array<LotAllocation & { batchRunNo?: number }> = [];
  const queue = lots.map((l) => ({ ...l }));
  for (const run of productionRuns(batch)) {
    let room = runBalance(batch, line, run.no);
    while (room > 0 && queue.length > 0) {
      const take = r3(Math.min(room, queue[0].quantity));
      if (take > 0) result.push({ lotNo: queue[0].lotNo, quantity: take, batchRunNo: run.no });
      room = r3(room - take);
      queue[0].quantity = r3(queue[0].quantity - take);
      if (queue[0].quantity <= 0) queue.shift();
    }
  }
  // nothing is ever dropped: a quantity no run has room for is kept without a run number
  return [...result, ...queue.filter((l) => l.quantity > 0)];
}

/** The first run that still needs material (the last run when everything is issued). */
export function nextRunNo(batch: BatchWorkOrder, rawMaterialId?: string): number {
  const runs = productionRuns(batch);
  const open = runs.find((run) =>
    batch.rawMaterials.some(
      (line) => (!rawMaterialId || line.rawMaterialId === rawMaterialId) && runBalance(batch, line, run.no) > 0
    )
  );
  return open?.no ?? runs.length;
}
