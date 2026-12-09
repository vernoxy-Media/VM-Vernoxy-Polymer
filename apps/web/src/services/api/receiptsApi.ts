import { supabase } from '../../lib/database';
import { RawMaterialReceipt, RawMaterialReceiptItem } from '../../types';
import { fetchAllRows, fetchAllRowsByIds } from './fetchAllRows';

const mapReceiptItemFromDb = (row: any): RawMaterialReceiptItem => ({
  id: row.id,
  rawMaterialId: row.raw_material_id,
  rawMaterialCode: row.raw_material_code,
  rawMaterialName: row.raw_material_name,
  unitId: row.unit_id,
  unit: row.unit,
  receivedQty: Number(row.received_qty || 0),
  rejectedQty: Number(row.rejected_qty || 0),
  approvedQty: Number(row.approved_qty || 0),
  lotNo: row.lot_no || undefined,
  supplierLotNo: row.supplier_lot_no || undefined,
  remarks: row.remarks || undefined
});

const mapReceiptFromDb = (row: any, items: RawMaterialReceiptItem[]): RawMaterialReceipt => ({
  id: row.id,
  receiptNo: row.receipt_no,
  receiptDate: row.receipt_date,
  supplierName: row.supplier_name,
  supplierInvoiceNo: row.supplier_invoice_no,
  vehicleNo: row.vehicle_no || undefined,
  storageLocation: row.storage_location || undefined,
  materialCategoryId: row.material_category_id || undefined,
  remarks: row.remarks || undefined,
  status: row.status,
  items,
  approvedBy: row.approved_by || undefined,
  approvedAt: row.approved_at || undefined,
  cancelledReason: row.cancelled_reason || undefined,
  cancelledBy: row.cancelled_by || undefined,
  cancelledAt: row.cancelled_at || undefined,
  createdBy: row.created_by,
  createdAt: row.created_at,
  lastUpdated: row.last_updated
});

// Optional Material Category: only sent when set ('' clears it), so receipts saved without one are unchanged
const categoryField = (r: RawMaterialReceipt) =>
  r.materialCategoryId === undefined ? {} : { material_category_id: r.materialCategoryId || null };

const itemsPayload = (receiptId: string, items: RawMaterialReceiptItem[]) =>
  items.map((item, idx) => ({
    id: item.id || `rcpti-${Date.now()}-${idx}`,
    receipt_id: receiptId,
    raw_material_id: item.rawMaterialId,
    raw_material_code: item.rawMaterialCode,
    raw_material_name: item.rawMaterialName,
    unit_id: item.unitId,
    unit: item.unit,
    received_qty: item.receivedQty,
    rejected_qty: item.rejectedQty,
    approved_qty: item.approvedQty,
    lot_no: item.lotNo,
    supplier_lot_no: item.supplierLotNo,
    remarks: item.remarks
  }));

export const receiptsApi = {
  async getReceipts(): Promise<RawMaterialReceipt[]> {
    const { data: rows, error } = await fetchAllRows(
      () => supabase.from('raw_material_receipts').select('*', { count: 'exact' }),
      { column: 'created_at', ascending: false }
    );
    if (error) throw error;
    if (!rows || rows.length === 0) return [];

    const { data: itemRows, error: itemsErr } = await fetchAllRowsByIds(
      rows.map((r) => r.id),
      (ids) => supabase.from('raw_material_receipt_items').select('*', { count: 'exact' }).in('receipt_id', ids)
    );
    if (itemsErr) throw itemsErr;

    const byReceipt = new Map<string, RawMaterialReceiptItem[]>();
    (itemRows || []).forEach((row) => {
      const list = byReceipt.get(row.receipt_id) || [];
      list.push(mapReceiptItemFromDb(row));
      byReceipt.set(row.receipt_id, list);
    });
    return rows.map((r) => mapReceiptFromDb(r, byReceipt.get(r.id) || []));
  },

  async createReceipt(receipt: RawMaterialReceipt): Promise<void> {
    const { error } = await supabase.from('raw_material_receipts').insert({
      id: receipt.id,
      receipt_no: receipt.receiptNo,
      receipt_date: receipt.receiptDate,
      supplier_name: receipt.supplierName,
      supplier_invoice_no: receipt.supplierInvoiceNo,
      vehicle_no: receipt.vehicleNo,
      storage_location: receipt.storageLocation,
      ...categoryField(receipt),
      remarks: receipt.remarks,
      status: receipt.status,
      approved_by: receipt.approvedBy,
      approved_at: receipt.approvedAt,
      created_by: receipt.createdBy
    });
    if (error) throw error;

    if (receipt.items.length > 0) {
      const { error: itemsErr } = await supabase
        .from('raw_material_receipt_items')
        .insert(itemsPayload(receipt.id, receipt.items));
      if (itemsErr) throw itemsErr;
    }
  },

  // Edit a Draft receipt (header + replace its item rows)
  async updateDraftReceipt(receipt: RawMaterialReceipt): Promise<void> {
    const { error } = await supabase
      .from('raw_material_receipts')
      .update({
        receipt_date: receipt.receiptDate,
        supplier_name: receipt.supplierName,
        supplier_invoice_no: receipt.supplierInvoiceNo,
        vehicle_no: receipt.vehicleNo,
        storage_location: receipt.storageLocation,
        ...categoryField(receipt),
        remarks: receipt.remarks,
        last_updated: new Date().toISOString()
      })
      .eq('id', receipt.id);
    if (error) throw error;

    const { error: delErr } = await supabase
      .from('raw_material_receipt_items')
      .delete()
      .eq('receipt_id', receipt.id);
    if (delErr) throw delErr;

    if (receipt.items.length > 0) {
      const { error: itemsErr } = await supabase
        .from('raw_material_receipt_items')
        .insert(itemsPayload(receipt.id, receipt.items));
      if (itemsErr) throw itemsErr;
    }
  },

  async setReceiptStatus(
    id: string,
    patch: {
      status: 'Draft' | 'Approved' | 'Cancelled';
      approvedBy?: string;
      approvedAt?: string;
      cancelledReason?: string;
      cancelledBy?: string;
      cancelledAt?: string;
    }
  ): Promise<void> {
    const { error } = await supabase
      .from('raw_material_receipts')
      .update({
        status: patch.status,
        approved_by: patch.approvedBy,
        approved_at: patch.approvedAt,
        cancelled_reason: patch.cancelledReason,
        cancelled_by: patch.cancelledBy,
        cancelled_at: patch.cancelledAt,
        last_updated: new Date().toISOString()
      })
      .eq('id', id);
    if (error) throw error;
  }
};
