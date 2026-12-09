// Lot-wise production waste: the waste of a Production Entry is split over the raw material lots that were
// issued to the batch. Only the record is lot-wise: waste moves no stock, exactly as before.
// All quantities here are in the batch unit.

import { BatchWorkOrder, UnitOfMeasurement, WasteLot, WasteRecord } from '../types';
import { UnitConversionService } from './domainServices';
import { lotLabel } from './lotStock';

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export interface WasteLotSource {
  rawMaterialId: string;
  rawMaterialCode: string;
  rawMaterialName: string;
  lotNo: string | null; // null = Without Lot
  issued: number; // issued to this batch from the lot
  remaining: number; // issued minus the waste already recorded against it
}

export const wasteLotKey = (l: { rawMaterialId: string; lotNo: string | null }) => `${l.rawMaterialId}|${lotLabel(l.lotNo)}`;

/** One line per raw material and lot issued to the batch, in the order of the batch's materials. */
export function wasteLotSources(batch: BatchWorkOrder, wasteRecords: WasteRecord[], units: UnitOfMeasurement[]): WasteLotSource[] {
  const batchUnit = units.find((u) => u.shortCode === batch.unit);
  const toBatchUnit = (qty: number, unit: string) => {
    const from = units.find((u) => u.shortCode === unit);
    if (!from || !batchUnit || from.family !== batchUnit.family) return qty;
    return UnitConversionService.convert(qty, from, batchUnit);
  };

  const found = new Map<string, WasteLotSource>();
  for (const issue of batch.materialIssues) {
    const source = { rawMaterialId: issue.rawMaterialId, lotNo: issue.lotNo || null };
    const key = wasteLotKey(source);
    const entry = found.get(key) || {
      ...source,
      rawMaterialCode: issue.rawMaterialCode,
      rawMaterialName: issue.rawMaterialName,
      issued: 0,
      remaining: 0
    };
    entry.issued += toBatchUnit(issue.issueQty, issue.unit);
    found.set(key, entry);
  }

  // waste of a cancelled record is free again
  const wasted = new Map<string, number>();
  for (const record of wasteRecords) {
    if (record.isCancelled || record.batchNo !== batch.batchNo) continue;
    for (const lot of record.lotDetails || []) {
      wasted.set(wasteLotKey(lot), (wasted.get(wasteLotKey(lot)) || 0) + lot.quantity);
    }
  }

  const order = batch.rawMaterials.map((m) => m.rawMaterialId);
  return [...found.entries()]
    .map(([key, s]) => ({ ...s, issued: r3(s.issued), remaining: Math.max(0, r3(s.issued - (wasted.get(key) || 0))) }))
    .sort(
      (a, b) =>
        order.indexOf(a.rawMaterialId) - order.indexOf(b.rawMaterialId) ||
        (a.lotNo || '').localeCompare(b.lotNo || '') // "Without Lot" first
    );
}

/** '' when the lots add up to the waste quantity and none takes more than it can. */
export function wasteLotError(sources: WasteLotSource[], lots: WasteLot[], wasteQty: number, unit: string): string {
  const seen = new Set<string>();
  for (const lot of lots) {
    const name = `${lot.rawMaterialName} ${lotLabel(lot.lotNo)}`;
    const key = wasteLotKey(lot);
    if (seen.has(key)) return `${name} is listed twice.`;
    seen.add(key);
    if (!(lot.quantity > 0)) return `Waste of ${name} must be greater than zero.`;
    if (Math.abs(lot.quantity - r3(lot.quantity)) > 1e-9) return `Waste of ${name} can have at most 3 decimal places.`;
    const source = sources.find((s) => wasteLotKey(s) === key);
    if (!source) return `${name} was not issued to this batch.`;
    if (lot.quantity > source.remaining + 1e-9) {
      return `${name}: waste ${lot.quantity} ${unit} is more than the ${source.remaining} ${unit} issued and not yet wasted.`;
    }
  }
  const total = r3(lots.reduce((sum, l) => sum + l.quantity, 0));
  if (Math.abs(total - wasteQty) > 0.0005) {
    return `Lot-wise waste adds up to ${total} ${unit}, but the Waste Qty is ${wasteQty} ${unit}.`;
  }
  return '';
}
