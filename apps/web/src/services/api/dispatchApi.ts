import { supabase } from '../../lib/database';
import { todayLocal } from '../../lib/domainServices';
import { DispatchRecord, DispatchGradeItem } from '../../types';
import { mapDispatchFromDb, mapDispatchItemFromDb } from './mappers';
import { fetchAllRows, fetchAllRowsByIds } from './fetchAllRows';

export const dispatchApi = {
  // Fetch all dispatches with items
  async getDispatches(): Promise<DispatchRecord[]> {
    const { data: dspData, error: dspErr } = await fetchAllRows(
      () => supabase.from('dispatches').select('*', { count: 'exact' }),
      { column: 'created_at', ascending: false }
    );

    if (dspErr) throw dspErr;
    if (!dspData || dspData.length === 0) return [];

    const dspIds = dspData.map((d) => d.id);
    const { data: itemsData, error: itemsErr } = await fetchAllRowsByIds(dspIds, (ids) =>
      supabase.from('dispatch_grade_items').select('*', { count: 'exact' }).in('dispatch_id', ids)
    );

    if (itemsErr) throw itemsErr;

    const itemsMap = new Map<string, DispatchGradeItem[]>();
    (itemsData || []).forEach((row) => {
      const list = itemsMap.get(row.dispatch_id) || [];
      list.push(mapDispatchItemFromDb(row));
      itemsMap.set(row.dispatch_id, list);
    });

    return dspData.map((d) => mapDispatchFromDb(d, itemsMap.get(d.id) || []));
  },

  // Create dispatch
  async createDispatch(
    dispatch: Partial<DispatchRecord>,
    items: DispatchGradeItem[]
  ): Promise<DispatchRecord> {
    const dspId = dispatch.id || 'dsp-' + Date.now();
    const { data: dspRow, error: dspErr } = await supabase
      .from('dispatches')
      .insert({
        id: dspId,
        dispatch_no: dispatch.dispatchNo,
        dispatch_date: dispatch.dispatchDate || todayLocal(),
        customer_id: dispatch.customerId,
        customer_name: dispatch.customerName,
        sales_order_id: dispatch.salesOrderId,
        sales_order_no: dispatch.salesOrderNo,
        dispatch_type: dispatch.dispatchType,
        delivery_address: dispatch.deliveryAddress,
        vehicle_no: dispatch.vehicleNo,
        driver_name: dispatch.driverName,
        driver_mobile: dispatch.driverMobile,
        lr_challan_no: dispatch.lrChallanNo,
        remarks: dispatch.remarks,
        status: dispatch.status || 'Draft',
        created_by: dispatch.createdBy || 'Dispatch Team'
      })
      .select()
      .single();

    if (dspErr) throw dspErr;

    // Insert items
    const itemsPayload = items.map((item, idx) => ({
      id: item.id || 'dspi-' + Date.now() + '-' + idx,
      dispatch_id: dspId,
      grade_id: item.gradeId,
      grade_code: item.gradeCode,
      grade_name: item.gradeName,
      unit: item.unit,
      ordered_qty: item.orderedQty,
      already_dispatched_qty: item.alreadyDispatchedQty,
      pending_qty: item.pendingQty,
      customer_stock_available: item.customerStockAvailable,
      general_stock_available: item.generalStockAvailable,
      dispatch_qty: item.dispatchQty,
      taken_from_customer_stock: item.takenFromCustomerStock || 0,
      taken_from_general_stock: item.takenFromGeneralStock || 0
    }));

    if (itemsPayload.length > 0) {
      const { error: itemsErr } = await supabase.from('dispatch_grade_items').insert(itemsPayload);
      if (itemsErr) throw itemsErr;
    }

    return mapDispatchFromDb(dspRow, items);
  },

  // Atomic Execute Dispatch Transaction via Database Stored Procedure
  async executeDispatch(params: {
    dispatchId: string;
    userName: string;
    userRole: string;
  }): Promise<{ success: boolean; message: string; salesOrderStatus?: string }> {
    const { data, error } = await supabase.rpc('execute_dispatch', {
      p_dispatch_id: params.dispatchId,
      p_user_name: params.userName,
      p_user_role: params.userRole
    });

    if (error) throw error;
    return {
      success: true,
      message: data.message || 'Dispatch executed successfully',
      salesOrderStatus: data.sales_order_status
    };
  },

  // Atomic cancel: a Dispatched record restores Grade Stock and Sales Order quantities (BRD 10.7)
  async cancelDispatch(
    dispatchId: string,
    reason: string,
    userName: string,
    userRole: string
  ): Promise<void> {
    const { error } = await supabase.rpc('cancel_dispatch', {
      p_dispatch_id: dispatchId,
      p_reason: reason,
      p_user_name: userName,
      p_user_role: userRole
    });
    if (error) throw error;
  }
};
