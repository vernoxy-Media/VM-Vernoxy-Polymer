import { RawMaterialReceipt, RawMaterialReceiptItem } from '../types';

// System Lot No: LOT-001, LOT-002, ... one per receipt row, running across all receipts.
// The supplier's own lot / batch number is a separate, optional field (supplierLotNo).
const SYSTEM_LOT = /^LOT-(\d+)$/i;

/**
 * The system Lot No of every row of a receipt being saved, in row order.
 * A row keeps the number it already has in this receipt (matched by raw material, which is unique in a
 * receipt). Any other row gets the next free number. Numbers of Cancelled receipts are never reused.
 */
export function assignLotNos(
  receipts: RawMaterialReceipt[],
  rawMaterialIds: string[],
  currentItems: RawMaterialReceiptItem[] = []
): string[] {
  let max = 0;
  for (const r of receipts) {
    for (const it of r.items) {
      const m = it.lotNo?.match(SYSTEM_LOT);
      if (m) max = Math.max(max, parseInt(m[1], 10));
    }
  }
  return rawMaterialIds.map((id) => {
    const kept = id ? currentItems.find((i) => i.rawMaterialId === id)?.lotNo : undefined;
    return kept || `LOT-${String(++max).padStart(3, '0')}`;
  });
}

/**
 * Latest lot number per raw material, taken from the Approved Material Receipts.
 * The system Lot No is used; receipts saved before it existed fall back to the supplier's lot number.
 * A Draft or Cancelled receipt never counts. A receipt row without a lot number is skipped,
 * so the previous lot stays the "latest" one. Derived on the fly, nothing extra is stored.
 */
export function latestLotByMaterial(receipts: RawMaterialReceipt[]): Map<string, string> {
  const approved = receipts
    .filter((r) => r.status === 'Approved')
    .sort((a, b) => {
      const ak = a.approvedAt || a.createdAt || '';
      const bk = b.approvedAt || b.createdAt || '';
      if (ak !== bk) return ak < bk ? -1 : 1;
      return (a.receiptNo || '').localeCompare(b.receiptNo || '');
    });

  const result = new Map<string, string>();
  // Oldest first, so a later receipt overwrites an earlier one
  for (const r of approved) {
    for (const it of r.items) {
      const lot = it.lotNo || it.supplierLotNo?.trim();
      if (lot) result.set(it.rawMaterialId, lot);
    }
  }
  return result;
}
