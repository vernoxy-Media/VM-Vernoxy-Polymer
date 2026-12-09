import { supabase } from '../../lib/database';
import { GradeStockLedgerEntry, WasteRecord } from '../../types';
import { mapGradeStockLedgerFromDb, mapWasteRecordFromDb } from './mappers';
import { fetchAllRows } from './fetchAllRows';

export const gradeStockApi = {
  // Fetch grade stock ledger
  async getGradeStockLedger(): Promise<GradeStockLedgerEntry[]> {
    const { data, error } = await fetchAllRows(
      () => supabase.from('grade_stock_ledger').select('*', { count: 'exact' }),
      { column: 'timestamp', ascending: false }
    );
    if (error) throw error;
    return (data || []).map(mapGradeStockLedgerFromDb);
  },

  // Fetch waste records
  async getWasteRecords(): Promise<WasteRecord[]> {
    const { data, error } = await fetchAllRows(
      () => supabase.from('waste_records').select('*', { count: 'exact' }),
      { column: 'created_at', ascending: false }
    );
    if (error) throw error;
    return (data || []).map(mapWasteRecordFromDb);
  },

  // Atomic Grade Stock Adjustment Transaction via RPC
  async recordGradeStockAdjustment(params: {
    gradeId: string;
    customerName: string;
    adjustmentDelta: number;
    reason: string;
    referenceNo?: string;
    userName: string;
    userRole: string;
  }): Promise<{ success: boolean; message: string; newBalance?: number }> {
    const { data, error } = await supabase.rpc('record_grade_stock_adjustment', {
      p_grade_id: params.gradeId,
      p_customer_name: params.customerName,
      p_adjustment_delta: params.adjustmentDelta,
      p_reason: params.reason,
      p_reference_no: params.referenceNo || null,
      p_user_name: params.userName,
      p_user_role: params.userRole
    });

    if (error) throw error;
    return {
      success: true,
      message: data.message || 'Grade stock adjusted successfully',
      newBalance: data.new_balance
    };
  },

  // Atomic Record Grade Waste Transaction via RPC
  async recordGradeWaste(params: {
    wasteDate?: string;
    wasteType: 'Stock Waste' | 'Production Waste';
    gradeId: string;
    customerName: string;
    batchNo?: string;
    wasteQuantity: number;
    wasteReason: string;
    remarks?: string;
    userName: string;
    userRole: string;
    wasteId?: string;
    wasteNo?: string;
  }): Promise<{ success: boolean; message: string; wasteId?: string; wasteNo?: string }> {
    const { data, error } = await supabase.rpc('record_grade_waste', {
      p_waste_date: params.wasteDate || null,
      p_waste_type: params.wasteType,
      p_grade_id: params.gradeId,
      p_customer_name: params.customerName,
      p_batch_no: params.batchNo || null,
      p_waste_quantity: params.wasteQuantity,
      p_waste_reason: params.wasteReason,
      p_remarks: params.remarks || null,
      p_user_name: params.userName,
      p_user_role: params.userRole,
      p_waste_id: params.wasteId || null,
      p_waste_no: params.wasteNo || null
    });

    if (error) throw error;
    return {
      success: true,
      message: data.message || 'Waste record created successfully',
      wasteId: data.waste_id,
      wasteNo: data.waste_no
    };
  },

  // Atomic Cancel Grade Waste Transaction via RPC
  async cancelGradeWaste(params: {
    wasteId: string;
    cancelReason: string;
    userName: string;
    userRole: string;
  }): Promise<{ success: boolean; message: string }> {
    const { data, error } = await supabase.rpc('cancel_grade_waste', {
      p_waste_id: params.wasteId,
      p_cancel_reason: params.cancelReason,
      p_user_name: params.userName,
      p_user_role: params.userRole
    });

    if (error) throw error;
    return {
      success: true,
      message: data.message || 'Waste record cancelled successfully'
    };
  }
};
