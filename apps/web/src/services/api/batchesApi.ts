import { supabase } from '../../lib/database';
import { todayLocal } from '../../lib/domainServices';
import { fetchAllRows, fetchAllRowsByIds, TimeSort } from './fetchAllRows';
import {
  BatchWorkOrder,
  BatchRawMaterialItem,
  BatchMaterialIssueEntry,
  BatchProductionEntry,
  BatchHistoryEntry,
  WasteLot
} from '../../types';
import {
  mapBatchFromDb,
  mapBatchRawMaterialFromDb,
  mapBatchMaterialIssueFromDb,
  mapBatchProductionEntryFromDb,
  mapBatchHistoryFromDb
} from './mappers';

const CREATE_BATCH_FN = 'create_batch_with_details';

/**
 * The database (or the API server) does not know the function yet, i.e. migration 26 or the new API
 * server is not deployed. Any other error is a real failure and must not be retried another way.
 */
export const isMissingFunction = (err: { code?: string; message?: string } | null | undefined): boolean => {
  if (!err) return false;
  const message = err.message || '';
  return (
    err.code === 'PGRST202' ||
    err.code === '42883' ||
    /Could not find the function/i.test(message) ||
    (/^Function ".+" is not available$/.test(message) && message.includes(CREATE_BATCH_FN))
  );
};

export const batchesApi = {
  // Fetch all batches with their child records
  async getBatches(): Promise<BatchWorkOrder[]> {
    // All rows are read, however many there are (one request returns at most about 1,000)
    const { data: batchesData, error: batchesErr } = await fetchAllRows(
      () => supabase.from('batches').select('*', { count: 'exact' }),
      { column: 'created_at', ascending: false }
    );

    if (batchesErr) throw batchesErr;
    if (!batchesData || batchesData.length === 0) return [];

    const batchIds = batchesData.map((b) => b.id);
    const childRows = (table: string, sort?: TimeSort) =>
      fetchAllRowsByIds(batchIds, (ids) => supabase.from(table).select('*', { count: 'exact' }).in('batch_id', ids), sort);

    // The four child tables do not depend on each other: fetch them at the same time
    const [
      { data: brmData, error: brmErr },
      { data: issuesData, error: issuesErr },
      { data: prdData, error: prdErr },
      { data: histData, error: histErr }
    ] = await Promise.all([
      childRows('batch_raw_materials'),
      childRows('batch_material_issues', { column: 'issued_at', ascending: true }),
      childRows('batch_production_entries', { column: 'recorded_at', ascending: true }),
      childRows('batch_history', { column: 'timestamp', ascending: true })
    ]);
    if (brmErr) throw brmErr;
    if (issuesErr) throw issuesErr;
    if (prdErr) throw prdErr;
    if (histErr) throw histErr;

    const brmMap = new Map<string, BatchRawMaterialItem[]>();
    (brmData || []).forEach((row) => {
      const list = brmMap.get(row.batch_id) || [];
      list.push(mapBatchRawMaterialFromDb(row));
      brmMap.set(row.batch_id, list);
    });

    const issuesMap = new Map<string, BatchMaterialIssueEntry[]>();
    (issuesData || []).forEach((row) => {
      const list = issuesMap.get(row.batch_id) || [];
      list.push(mapBatchMaterialIssueFromDb(row));
      issuesMap.set(row.batch_id, list);
    });

    const prdMap = new Map<string, BatchProductionEntry[]>();
    (prdData || []).forEach((row) => {
      const list = prdMap.get(row.batch_id) || [];
      list.push(mapBatchProductionEntryFromDb(row));
      prdMap.set(row.batch_id, list);
    });

    const histMap = new Map<string, BatchHistoryEntry[]>();
    (histData || []).forEach((row) => {
      const list = histMap.get(row.batch_id) || [];
      list.push(mapBatchHistoryFromDb(row));
      histMap.set(row.batch_id, list);
    });

    return batchesData.map((b) =>
      mapBatchFromDb(
        b,
        brmMap.get(b.id) || [],
        issuesMap.get(b.id) || [],
        prdMap.get(b.id) || [],
        histMap.get(b.id) || []
      )
    );
  },

  // Create batch
  async createBatch(
    batch: Partial<BatchWorkOrder>,
    rawMaterials: BatchRawMaterialItem[],
    history: BatchHistoryEntry[]
  ): Promise<BatchWorkOrder> {
    const batchId = batch.id || 'batch-' + Date.now();
    const batchPayload = {
        id: batchId,
        batch_no: batch.batchNo,
        batch_date: batch.batchDate || todayLocal(),
        batch_type: batch.batchType,
        trial_version: batch.trialVersion,
        grade_id: batch.gradeId,
        grade_code: batch.gradeCode,
        grade_name: batch.gradeName,
        customer_id: batch.customerId,
        customer_name: batch.customerName || 'General Stock',
        sales_order_id: batch.salesOrderId,
        sales_order_no: batch.salesOrderNo,
        required_quantity: batch.requiredQuantity,
        ...(batch.batchSize != null ? { batch_size: batch.batchSize } : {}),
        unit: batch.unit,
        recipe_id: batch.recipeId,
        recipe_version: batch.recipeVersion,
        ...(batch.f1Pct != null ? { f1_pct: batch.f1Pct } : {}),
        ...(batch.stdOutputKgHr != null ? { std_output_kg_hr: batch.stdOutputKgHr } : {}),
        ...(batch.expectedYieldPct != null ? { expected_yield_pct: batch.expectedYieldPct } : {}),
        planned_start_date: batch.plannedStartDate,
        expected_completion_date: batch.expectedCompletionDate,
        remarks: batch.remarks,
        status: batch.status || 'Draft',
        produced_qty: batch.producedQty || 0,
        total_waste_qty: batch.totalWasteQty || 0,
        actual_waste_percent: batch.actualWastePercent,
        trial_result: batch.trialResult,
        test_remarks: batch.testRemarks,
        tested_by: batch.testedBy,
        result_date: batch.resultDate,
        created_recipe_id: batch.createdRecipeId,
        created_by: batch.createdBy || 'Admin'
    };

    // Batch raw materials
    const brmPayload = rawMaterials.map((rm, idx) => ({
      id: rm.id || 'brm-' + Date.now() + '-' + idx,
      batch_id: batchId,
      raw_material_id: rm.rawMaterialId,
      raw_material_code: rm.rawMaterialCode,
      raw_material_name: rm.rawMaterialName,
      recipe_qty: rm.recipeQty,
      required_qty: rm.requiredQty,
      final_required_qty: rm.finalRequiredQty,
      percentage_of_batch: rm.percentageOfBatch,
      available_stock: rm.availableStock,
      result: rm.result,
      issued_qty: rm.issuedQty || 0,
      balance_to_issue: rm.balanceToIssue,
      unit: rm.unit,
      change_remark: rm.changeRemark
    }));

    // Initial history
    const histPayload = history.map((h, idx) => ({
      id: h.id || 'bhist-' + Date.now() + '-' + idx,
      batch_id: batchId,
      timestamp: h.timestamp || new Date().toISOString(),
      action: h.action,
      user_name: h.user,
      details: h.details,
      formula_snapshot: h.formulaSnapshot
    }));

    // All three in one database transaction: either everything is saved or nothing (migration 26)
    const { data: savedRow, error: rpcErr } = await supabase.rpc(CREATE_BATCH_FN, {
      p_batch: batchPayload,
      p_raw_materials: brmPayload,
      p_history: histPayload
    });
    if (!rpcErr) return mapBatchFromDb(savedRow, rawMaterials, [], [], history);
    if (!isMissingFunction(rpcErr)) throw rpcErr;

    // Migration 26 not run yet: save step by step, as before
    const { data: batchRow, error: batchErr } = await supabase.from('batches').insert(batchPayload).select().single();
    if (batchErr) throw batchErr;

    if (brmPayload.length > 0) {
      const { error: brmErr } = await supabase.from('batch_raw_materials').insert(brmPayload);
      if (brmErr) throw brmErr;
    }

    if (histPayload.length > 0) {
      const { error: histErr } = await supabase.from('batch_history').insert(histPayload);
      if (histErr) throw histErr;
    }

    return mapBatchFromDb(batchRow, rawMaterials, [], [], history);
  },

  // Update batch details
  async updateBatch(
    id: string,
    data: Partial<BatchWorkOrder>,
    rawMaterials?: BatchRawMaterialItem[]
  ): Promise<void> {
    const { error: bErr } = await supabase
      .from('batches')
      .update({
        batch_date: data.batchDate,
        required_quantity: data.requiredQuantity,
        ...(data.batchSize !== undefined ? { batch_size: data.batchSize } : {}),
        ...(data.stdOutputKgHr !== undefined ? { std_output_kg_hr: data.stdOutputKgHr } : {}),
        ...(data.expectedYieldPct !== undefined ? { expected_yield_pct: data.expectedYieldPct } : {}),
        planned_start_date: data.plannedStartDate,
        expected_completion_date: data.expectedCompletionDate,
        remarks: data.remarks,
        status: data.status,
        trial_result: data.trialResult,
        test_remarks: data.testRemarks,
        tested_by: data.testedBy,
        result_date: data.resultDate,
        created_recipe_id: data.createdRecipeId,
        last_updated: new Date().toISOString()
      })
      .eq('id', id);

    if (bErr) throw bErr;

    // Batch formula rows can be added / rescaled while the batch is Draft or Planned (nothing issued yet),
    // so the rows are replaced as a set.
    if (rawMaterials) {
      await this.replaceBatchRawMaterials(id, rawMaterials);
    }
  },

  // Replace the formula rows of a batch (only used before any material is issued)
  async replaceBatchRawMaterials(batchId: string, rawMaterials: BatchRawMaterialItem[]): Promise<void> {
    const { error: delErr } = await supabase.from('batch_raw_materials').delete().eq('batch_id', batchId);
    if (delErr) throw delErr;
    if (rawMaterials.length === 0) return;
    const payload = rawMaterials.map((rm, idx) => ({
      id: rm.id || 'brm-' + Date.now() + '-' + idx,
      batch_id: batchId,
      raw_material_id: rm.rawMaterialId,
      raw_material_code: rm.rawMaterialCode,
      raw_material_name: rm.rawMaterialName,
      recipe_qty: rm.recipeQty,
      required_qty: rm.requiredQty,
      final_required_qty: rm.finalRequiredQty,
      percentage_of_batch: rm.percentageOfBatch,
      available_stock: rm.availableStock,
      result: rm.result,
      issued_qty: rm.issuedQty || 0,
      balance_to_issue: rm.balanceToIssue,
      unit: rm.unit,
      change_remark: rm.changeRemark
    }));
    const { error } = await supabase.from('batch_raw_materials').insert(payload);
    if (error) throw error;
  },

  // Atomic Material Issue Transaction via Database Stored Procedure
  async issueMaterialToBatch(params: {
    batchId: string;
    rawMaterialId: string;
    quantity: number;
    remarks?: string;
    userName: string;
    userRole: string;
    lotNo?: string;
    batchRunNo?: number;
  }): Promise<{ success: boolean; message: string; issuedQty?: number; balanceToIssue?: number }> {
    const { data, error } = await supabase.rpc('issue_material_to_batch', {
      p_batch_id: params.batchId,
      p_raw_material_id: params.rawMaterialId,
      p_quantity: params.quantity,
      p_remarks: params.remarks || null,
      p_user_name: params.userName,
      p_user_role: params.userRole,
      // only sent when set, so an issue without lot / production batch is the same call as before
      ...(params.lotNo ? { p_lot_no: params.lotNo } : {}),
      ...(params.batchRunNo ? { p_batch_run_no: params.batchRunNo } : {})
    });

    if (error) throw error;
    return {
      success: true,
      message: data.message || 'Material issued successfully',
      issuedQty: data.issued_qty,
      balanceToIssue: data.balance_to_issue
    };
  },

  // Atomic Record Production Transaction via Database Stored Procedure
  async recordProductionForBatch(params: {
    batchId: string;
    productionDate?: string;
    producedQty: number;
    wasteQty?: number;
    wasteReason?: string;
    remarks?: string;
    userName: string;
    userRole: string;
    wasteId?: string;
    wasteNo?: string;
    wasteLots?: WasteLot[];
  }): Promise<{ success: boolean; message: string; totalProducedQty?: number; totalWasteQty?: number }> {
    const { data, error } = await supabase.rpc('record_production_for_batch', {
      p_batch_id: params.batchId,
      p_production_date: params.productionDate || null,
      p_produced_qty: params.producedQty,
      p_waste_qty: params.wasteQty || 0,
      p_waste_reason: params.wasteReason || null,
      p_remarks: params.remarks || null,
      p_user_name: params.userName,
      p_user_role: params.userRole,
      p_waste_id: params.wasteId || null,
      p_waste_no: params.wasteNo || null,
      // only sent for lot-wise waste, so other production entries are the same call as before
      ...(params.wasteLots?.length ? { p_waste_lots: params.wasteLots } : {})
    });

    if (error) throw error;
    return {
      success: true,
      message: data.message || 'Production entry recorded successfully',
      totalProducedQty: data.total_produced_qty,
      totalWasteQty: data.total_waste_qty
    };
  },

  // Add batch history entry
  async addBatchHistory(batchId: string, historyItem: BatchHistoryEntry): Promise<void> {
    const { error } = await supabase.from('batch_history').insert({
      id: historyItem.id || 'bhist-' + Date.now(),
      batch_id: batchId,
      timestamp: historyItem.timestamp || new Date().toISOString(),
      action: historyItem.action,
      user_name: historyItem.user,
      details: historyItem.details,
      formula_snapshot: historyItem.formulaSnapshot
    });
    if (error) throw error;
  }
};
