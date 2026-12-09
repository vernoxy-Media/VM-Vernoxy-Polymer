import { supabase } from '../../lib/database';

/** Every table the flush clears, children before parents. app_users is cleared only by the server RPC (all except admin@jaypolymers.com). */
export const FLUSH_TABLES = [
  'dispatch_grade_items',
  'dispatches',
  'waste_records',
  'grade_stock_ledger',
  'batch_history',
  'batch_production_entries',
  'batch_material_issues',
  'batch_raw_materials',
  'batches',
  'sales_order_history',
  'sales_order_grade_items',
  'sales_orders',
  'enquiry_stage_history',
  'enquiry_grade_items',
  'enquiries',
  'audit_logs',
  'raw_material_receipt_items',
  'raw_material_receipts',
  'stock_ledger',
  'customers',
  'suppliers',
  'grade_recipe_items',
  'grade_recipes',
  'grades',
  'raw_materials',
  'waste_reasons',
  'grade_categories',
  'raw_material_categories',
  'units_of_measurement',
  'storage_locations'
] as const;

export const systemApi = {
  /**
   * Cleans/flushes all tables in the database. Never throws: check `success`.
   */
  async flushDatabase(): Promise<{ success: boolean; message: string }> {
    try {
      // 1. Try stored RPC function if present
      const { data: rpcData, error: rpcError } = await supabase.rpc('flush_all_database_data');
      if (!rpcError && rpcData?.success) {
        return { success: true, message: 'Database flushed via RPC' };
      }
      const rpcReason = rpcError?.message || rpcData?.error || 'no response';
      console.warn('Flush RPC failed, using direct deletes:', rpcReason);

      // 2. Fallback: direct table deletes in dependency order, reporting any that fail
      const failures: string[] = [];
      for (const table of FLUSH_TABLES) {
        const { error } = await supabase.from(table).delete().neq('id', '___non_existent___');
        if (error) failures.push(`${table}: ${error.message}`);
      }
      if (failures.length > 0) {
        return { success: false, message: `Flush function failed (${rpcReason}). Could not clear ${failures.join('; ')}` };
      }
      // The direct deletes cannot remove users, so never report this as a full success
      return {
        success: false,
        message: `Data was cleared but users were NOT deleted: the flush function failed (${rpcReason})`
      };
    } catch (err: any) {
      console.warn('Direct database flush notice:', err?.message || err);
      return { success: false, message: err?.message || 'Database flush error' };
    }
  }
};
