// How much of each lot is still in stock. Derived, nothing is stored:
//   lot balance = Approved receipt quantity of the lot - quantity issued from that lot to batches
//
// Stock that has no system Lot No (opening stock, stock adjustments, receipts saved before lot numbers) is
// offered as "Without Lot". Lots are reconciled with the material's real Available Stock:
//   - stock above the lot balances is "Without Lot"
//   - if the lot balances add up to more than the stock (a downward adjustment, or an issue without a lot),
//     the difference is taken from the oldest lots first, after "Without Lot" is used up

import { BatchWorkOrder, LotAllocation, RawMaterial, RawMaterialReceipt } from '../types';

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export interface LotOption {
  lotNo: string | null; // null = Without Lot
  available: number; // in the material's unit
  receiptNo?: string;
  receiptDate?: string;
  supplierName?: string;
  supplierLotNo?: string;
}

export const lotLabel = (lotNo: string | null | undefined) => lotNo || 'Without Lot';

/** The lots of one material that can be issued now, oldest first ("Without Lot" is the oldest stock). */
export function lotStockOf(material: RawMaterial, receipts: RawMaterialReceipt[], batches: BatchWorkOrder[]): LotOption[] {
  const used = new Map<string, number>();
  for (const b of batches) {
    for (const i of b.materialIssues) {
      if (i.lotNo && i.rawMaterialId === material.id) used.set(i.lotNo, (used.get(i.lotNo) || 0) + i.issueQty);
    }
  }

  const when = (r: RawMaterialReceipt) => r.approvedAt || r.createdAt || '';
  const lots: LotOption[] = [];
  receipts
    .filter((r) => r.status === 'Approved')
    .sort((a, b) => when(a).localeCompare(when(b)) || a.receiptNo.localeCompare(b.receiptNo))
    .forEach((r) => {
      for (const it of r.items) {
        if (it.rawMaterialId !== material.id || !it.lotNo) continue;
        const available = r3(it.approvedQty - (used.get(it.lotNo) || 0));
        if (available > 0) {
          lots.push({
            lotNo: it.lotNo,
            available,
            receiptNo: r.receiptNo,
            receiptDate: r.receiptDate,
            supplierName: r.supplierName,
            supplierLotNo: it.supplierLotNo
          });
        }
      }
    });

  const inLots = r3(lots.reduce((s, l) => s + l.available, 0));
  const withoutLot = Math.max(0, r3(material.availableStock - inLots));
  let excess = Math.max(0, r3(inLots - material.availableStock));
  for (const lot of lots) {
    const take = Math.min(excess, lot.available);
    lot.available = r3(lot.available - take);
    excess = r3(excess - take);
  }

  const result = lots.filter((l) => l.available > 0);
  return withoutLot > 0 ? [{ lotNo: null, available: withoutLot }, ...result] : result;
}

/** Fills a quantity from the oldest lot first. A quantity above the stock is only filled as far as the stock goes. */
export function fifoAllocate(options: LotOption[], quantity: number): LotAllocation[] {
  const result: LotAllocation[] = [];
  let left = r3(quantity);
  for (const o of options) {
    if (left <= 0) break;
    const take = r3(Math.min(left, o.available));
    if (take > 0) {
      result.push({ lotNo: o.lotNo, quantity: take });
      left = r3(left - take);
    }
  }
  return result;
}

/** '' when the chosen lots are usable for this quantity, otherwise what is wrong. */
export function lotAllocationError(options: LotOption[], lots: LotAllocation[], quantity: number, unit: string): string {
  const seen = new Set<string>();
  for (const a of lots) {
    const name = lotLabel(a.lotNo);
    if (seen.has(name)) return `${name} is selected twice.`;
    seen.add(name);
    if (!(a.quantity > 0)) return `Quantity of ${name} must be greater than zero.`;
    const available = options.find((o) => o.lotNo === a.lotNo)?.available || 0;
    if (a.quantity > available + 1e-9) return `${name} has only ${available} ${unit} available (selected ${a.quantity} ${unit}).`;
  }
  const total = r3(lots.reduce((s, a) => s + a.quantity, 0));
  if (Math.abs(total - quantity) > 0.0005) return `Selected lots add up to ${total} ${unit}, but the issue quantity is ${quantity} ${unit}.`;
  return '';
}
