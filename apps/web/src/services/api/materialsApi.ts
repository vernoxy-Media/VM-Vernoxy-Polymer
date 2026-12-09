import { supabase } from '../../lib/database';
import { RawMaterial, StockLedgerEntry } from '../../types';
import {
  mapRawMaterialFromDb,
  mapRawMaterialToDb,
  mapStockLedgerFromDb
} from './mappers';
import { fetchAllRows } from './fetchAllRows';

export const materialsApi = {
  // Fetch all raw materials
  async getRawMaterials(): Promise<RawMaterial[]> {
    const { data, error } = await supabase
      .from('raw_materials')
      .select('*')
      .order('code');
    if (error) throw error;
    return (data || []).map(mapRawMaterialFromDb);
  },

  // Create raw material
  async createRawMaterial(rm: Partial<RawMaterial>): Promise<RawMaterial> {
    const dbPayload = mapRawMaterialToDb(rm);
    const { data, error } = await supabase
      .from('raw_materials')
      .insert(dbPayload)
      .select()
      .single();
    if (error) throw error;
    return mapRawMaterialFromDb(data);
  },

  // Update raw material
  async updateRawMaterial(id: string, rm: Partial<RawMaterial>): Promise<RawMaterial> {
    const dbPayload = mapRawMaterialToDb(rm);
    delete (dbPayload as any).id; // don't update primary key
    // Stock is never written from here: this screen's figures may be old. Only the database stock functions change it.
    delete (dbPayload as any).available_stock;
    delete (dbPayload as any).reserved_qty;
    const { data, error } = await supabase
      .from('raw_materials')
      .update(dbPayload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return mapRawMaterialFromDb(data);
  },

  // Saves the details and the opening stock in one database transaction (all or nothing)
  async setOpeningStock(rm: RawMaterial, quantity: number, userName: string): Promise<void> {
    const { error } = await supabase.rpc('set_opening_stock', {
      p_raw_material_id: rm.id,
      p_quantity: quantity,
      p_name: rm.name,
      p_category_id: rm.categoryId,
      p_unit_id: rm.unitId,
      p_reorder_level: rm.reorderLevel,
      p_description: rm.description || null,
      p_default_supplier: rm.defaultSupplier || null,
      p_storage_location: rm.storageLocation || null,
      p_remarks: rm.remarks || null,
      p_item_type: rm.itemType || null,
      p_user_name: userName
    });
    if (error) throw error;
  },

  // Fetch stock ledger entries
  async getStockLedger(): Promise<StockLedgerEntry[]> {
    const { data, error } = await fetchAllRows(
      () => supabase.from('stock_ledger').select('*', { count: 'exact' }),
      { column: 'created_at', ascending: false }
    );
    if (error) throw error;
    return (data || []).map(mapStockLedgerFromDb);
  },

  // Atomic Stock Adjustment Transaction via Database Stored Procedure
  async recordStockAdjustment(params: {
    rawMaterialId: string;
    adjustmentDelta: number;
    reason: string;
    referenceId?: string;
    userName: string;
    userRole: string;
  }): Promise<{ success: boolean; message: string; newBalance?: number }> {
    const { data, error } = await supabase.rpc('record_stock_adjustment', {
      p_raw_material_id: params.rawMaterialId,
      p_adjustment_delta: params.adjustmentDelta,
      p_reason: params.reason,
      p_reference_id: params.referenceId || null,
      p_user_name: params.userName,
      p_user_role: params.userRole
    });

    if (error) throw error;
    return {
      success: true,
      message: data.message || 'Stock adjusted successfully',
      newBalance: data.new_balance
    };
  },

  // Write a single stock ledger row (used for the Opening Stock entry of a new material)
  async insertStockLedgerEntry(entry: StockLedgerEntry): Promise<void> {
    const { error } = await supabase.from('stock_ledger').insert({
      id: entry.id,
      raw_material_id: entry.rawMaterialId,
      movement_type: entry.movementType,
      quantity_delta: entry.quantityDelta,
      balance_after: entry.balanceAfter,
      unit_id: entry.unitId,
      reference_type: entry.referenceType,
      reference_id: entry.referenceId,
      reason: entry.reason,
      created_by: entry.createdBy,
      created_at: entry.createdAt
    });
    if (error) throw error;
  },

  // Atomic stock change with an explicit movement type (receipt approval / cancellation)
  async recordStockMovement(params: {
    rawMaterialId: string;
    delta: number;
    movementType: 'Opening Stock' | 'Material Receipt' | 'Issue to Batch' | 'Stock Adjustment';
    referenceType?: string;
    referenceId?: string;
    reason?: string;
    userName: string;
    userRole: string;
  }): Promise<{ success: boolean; newBalance?: number }> {
    const { data, error } = await supabase.rpc('record_stock_movement', {
      p_raw_material_id: params.rawMaterialId,
      p_delta: params.delta,
      p_movement_type: params.movementType,
      p_reference_type: params.referenceType || null,
      p_reference_id: params.referenceId || null,
      p_reason: params.reason || null,
      p_user_name: params.userName,
      p_user_role: params.userRole
    });
    if (error) throw error;
    return { success: true, newBalance: data?.new_balance };
  },

  // Atomic, clamped change of a material's Reserved Qty (batch planned / edited / cancelled / completed)
  async adjustReservedQty(rawMaterialId: string, delta: number): Promise<void> {
    const { error } = await supabase.rpc('adjust_reserved_qty', {
      p_raw_material_id: rawMaterialId,
      p_delta: delta
    });
    if (error) throw error;
  }
};
