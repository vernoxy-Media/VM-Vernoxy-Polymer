import { supabase } from '../../lib/database';
import { todayLocal } from '../../lib/domainServices';
import { SalesOrder, SalesOrderGradeItem, SalesOrderHistoryItem } from '../../types';
import {
  mapSalesOrderFromDb,
  mapSalesOrderItemFromDb,
  mapSalesOrderHistoryFromDb
} from './mappers';
import { fetchAllRows, fetchAllRowsByIds } from './fetchAllRows';

export const salesOrdersApi = {
  // Fetch all sales orders with items, history, linked batches, and linked dispatches
  async getSalesOrders(): Promise<SalesOrder[]> {
    const { data: soData, error: soErr } = await fetchAllRows(
      () => supabase.from('sales_orders').select('*', { count: 'exact' }),
      { column: 'created_at', ascending: false }
    );

    if (soErr) throw soErr;
    if (!soData || soData.length === 0) return [];

    const soIds = soData.map((s) => s.id);

    // Items, history, linked batches and linked dispatches do not depend on each other: fetch them at the same time.
    // (As before, a failure of the linked batches / dispatches is not fatal: those lists just stay empty.)
    const [
      { data: itemsData, error: itemsErr },
      { data: histData, error: histErr },
      { data: batchData },
      { data: dspData }
    ] = await Promise.all([
      fetchAllRowsByIds(soIds, (ids) =>
        supabase.from('sales_order_grade_items').select('*', { count: 'exact' }).in('sales_order_id', ids)
      ),
      fetchAllRowsByIds(
        soIds,
        (ids) => supabase.from('sales_order_history').select('*', { count: 'exact' }).in('sales_order_id', ids),
        { column: 'timestamp', ascending: true }
      ),
      fetchAllRowsByIds(soIds, (ids) =>
        supabase
          .from('batches')
          .select('id, batch_no, grade_code, grade_name, batch_type, status, produced_qty, unit, sales_order_id', { count: 'exact' })
          .in('sales_order_id', ids)
      ),
      fetchAllRowsByIds(soIds, (ids) =>
        supabase
          .from('dispatches')
          .select('id, dispatch_no, sales_order_id, dispatch_type, dispatch_date', { count: 'exact' })
          .in('sales_order_id', ids)
      )
    ]);
    if (itemsErr) throw itemsErr;
    if (histErr) throw histErr;

    const itemsMap = new Map<string, SalesOrderGradeItem[]>();
    (itemsData || []).forEach((row) => {
      const list = itemsMap.get(row.sales_order_id) || [];
      list.push(mapSalesOrderItemFromDb(row));
      itemsMap.set(row.sales_order_id, list);
    });

    const histMap = new Map<string, SalesOrderHistoryItem[]>();
    (histData || []).forEach((row) => {
      const list = histMap.get(row.sales_order_id) || [];
      list.push(mapSalesOrderHistoryFromDb(row));
      histMap.set(row.sales_order_id, list);
    });

    const batchesMap = new Map<string, any[]>();
    (batchData || []).forEach((b) => {
      const list = batchesMap.get(b.sales_order_id) || [];
      list.push({
        id: b.id,
        batchNo: b.batch_no,
        gradeCode: b.grade_code,
        gradeName: b.grade_name,
        type: b.batch_type === 'Main' ? 'Main Batch' : 'Trial Batch',
        status: b.status,
        producedQty: Number(b.produced_qty || 0),
        unit: b.unit
      });
      batchesMap.set(b.sales_order_id, list);
    });

    const dispatchesMap = new Map<string, any[]>();
    (dspData || []).forEach((d) => {
      const list = dispatchesMap.get(d.sales_order_id) || [];
      list.push({
        id: d.id,
        dispatchNo: d.dispatch_no,
        gradeName: 'Multi-grade Consignment',
        type: d.dispatch_type,
        quantity: 0,
        unit: 'KG',
        dispatchDate: d.dispatch_date
      });
      dispatchesMap.set(d.sales_order_id, list);
    });

    return soData.map((s) =>
      mapSalesOrderFromDb(
        s,
        itemsMap.get(s.id) || [],
        histMap.get(s.id) || [],
        batchesMap.get(s.id) || [],
        dispatchesMap.get(s.id) || []
      )
    );
  },

  // Create sales order
  async createSalesOrder(
    so: Partial<SalesOrder>,
    items: SalesOrderGradeItem[],
    history: SalesOrderHistoryItem[]
  ): Promise<SalesOrder> {
    const soId = so.id || 'so-' + Date.now();
    const { data: soRow, error: soErr } = await supabase
      .from('sales_orders')
      .insert({
        id: soId,
        sales_order_no: so.salesOrderNo,
        sales_order_date: so.salesOrderDate || todayLocal(),
        customer_id: so.customerId,
        customer_name: so.customerName,
        enquiry_id: so.enquiryId,
        enquiry_no: so.enquiryNo,
        customer_po_no: so.customerPoNo,
        customer_po_date: so.customerPoDate,
        customer_po_copy: so.customerPoCopy,
        delivery_date: so.deliveryDate,
        delivery_address: so.deliveryAddress,
        remarks: so.remarks,
        status: so.status || 'Open',
        created_by: so.createdBy || 'Admin'
      })
      .select()
      .single();

    if (soErr) throw soErr;

    // Insert items
    const itemsPayload = items.map((item, idx) => ({
      id: item.id || 'so-item-' + Date.now() + '-' + idx,
      sales_order_id: soId,
      grade_id: item.gradeId,
      grade_code: item.gradeCode,
      grade_name: item.gradeName,
      unit: item.unit,
      active_recipe_version: item.activeRecipeVersion,
      ordered_qty: item.orderedQty,
      batch_qty: item.batchQty || 0,
      dispatched_qty: item.dispatchedQty || 0,
      pending_qty: item.pendingQty,
      line_delivery_date: item.lineDeliveryDate,
      remarks: item.remarks
    }));

    if (itemsPayload.length > 0) {
      const { error: itemsErr } = await supabase.from('sales_order_grade_items').insert(itemsPayload);
      if (itemsErr) throw itemsErr;
    }

    // Insert history
    const histPayload = history.map((hist, idx) => ({
      id: hist.id || 'so-hist-' + Date.now() + '-' + idx,
      sales_order_id: soId,
      action: hist.action,
      changed_by: hist.changedBy,
      changed_by_role: hist.changedByRole,
      timestamp: hist.timestamp || new Date().toISOString(),
      details: hist.details
    }));

    if (histPayload.length > 0) {
      const { error: histErr } = await supabase.from('sales_order_history').insert(histPayload);
      if (histErr) throw histErr;
    }

    return mapSalesOrderFromDb(soRow, items, history, [], []);
  },

  // Update sales order
  async updateSalesOrder(
    id: string,
    data: Partial<SalesOrder>,
    items?: SalesOrderGradeItem[]
  ): Promise<void> {
    const { error: soErr } = await supabase
      .from('sales_orders')
      .update({
        customer_po_no: data.customerPoNo,
        customer_po_date: data.customerPoDate,
        customer_po_copy: data.customerPoCopy,
        delivery_date: data.deliveryDate,
        delivery_address: data.deliveryAddress,
        remarks: data.remarks,
        status: data.status,
        cancellation_reason: data.cancellationReason,
        close_remark: data.closeRemark,
        last_updated: new Date().toISOString()
      })
      .eq('id', id);

    if (soErr) throw soErr;

    if (items && items.length > 0) {
      await supabase.from('sales_order_grade_items').delete().eq('sales_order_id', id);
      const itemsPayload = items.map((item, idx) => ({
        id: item.id || 'so-item-' + Date.now() + '-' + idx,
        sales_order_id: id,
        grade_id: item.gradeId,
        grade_code: item.gradeCode,
        grade_name: item.gradeName,
        unit: item.unit,
        active_recipe_version: item.activeRecipeVersion,
        ordered_qty: item.orderedQty,
        batch_qty: item.batchQty || 0,
        dispatched_qty: item.dispatchedQty || 0,
        pending_qty: item.pendingQty,
        line_delivery_date: item.lineDeliveryDate,
        remarks: item.remarks
      }));
      await supabase.from('sales_order_grade_items').insert(itemsPayload);
    }
  },

  // Add history event
  async addHistory(soId: string, historyItem: SalesOrderHistoryItem): Promise<void> {
    const { error } = await supabase.from('sales_order_history').insert({
      id: historyItem.id || 'so-hist-' + Date.now(),
      sales_order_id: soId,
      action: historyItem.action,
      changed_by: historyItem.changedBy,
      changed_by_role: historyItem.changedByRole,
      timestamp: historyItem.timestamp || new Date().toISOString(),
      details: historyItem.details
    });
    if (error) throw error;
  }
};
