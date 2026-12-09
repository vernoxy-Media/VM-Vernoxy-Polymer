import { supabase } from '../../lib/database';
import { todayLocal } from '../../lib/domainServices';
import { Enquiry, EnquiryGradeItem, EnquiryStageHistoryItem } from '../../types';
import {
  mapEnquiryFromDb,
  mapEnquiryItemFromDb,
  mapEnquiryStageHistoryFromDb
} from './mappers';

export const enquiriesApi = {
  // Fetch all enquiries with their grade items and stage history
  async getEnquiries(): Promise<Enquiry[]> {
    const { data: enqData, error: enqErr } = await supabase
      .from('enquiries')
      .select('*')
      .order('created_at', { ascending: false });

    if (enqErr) throw enqErr;
    if (!enqData || enqData.length === 0) return [];

    const enquiryIds = enqData.map((e) => e.id);

    // Items and history do not depend on each other: fetch them at the same time
    const [{ data: itemsData, error: itemsErr }, { data: histData, error: histErr }] = await Promise.all([
      supabase.from('enquiry_grade_items').select('*').in('enquiry_id', enquiryIds),
      supabase.from('enquiry_stage_history').select('*').in('enquiry_id', enquiryIds).order('timestamp', { ascending: true })
    ]);
    if (itemsErr) throw itemsErr;
    if (histErr) throw histErr;

    const itemsMap = new Map<string, EnquiryGradeItem[]>();
    (itemsData || []).forEach((row) => {
      const list = itemsMap.get(row.enquiry_id) || [];
      list.push(mapEnquiryItemFromDb(row));
      itemsMap.set(row.enquiry_id, list);
    });

    const histMap = new Map<string, EnquiryStageHistoryItem[]>();
    (histData || []).forEach((row) => {
      const list = histMap.get(row.enquiry_id) || [];
      list.push(mapEnquiryStageHistoryFromDb(row));
      histMap.set(row.enquiry_id, list);
    });

    return enqData.map((e) => mapEnquiryFromDb(e, itemsMap.get(e.id) || [], histMap.get(e.id) || []));
  },

  // Create an enquiry with items and initial stage history
  async createEnquiry(
    enquiry: Partial<Enquiry>,
    items: EnquiryGradeItem[],
    stageHistory: EnquiryStageHistoryItem[]
  ): Promise<Enquiry> {
    const enqId = enquiry.id || 'enq-' + Date.now();
    const { data: enqRow, error: enqErr } = await supabase
      .from('enquiries')
      .insert({
        id: enqId,
        enquiry_no: enquiry.enquiryNo,
        enquiry_date: enquiry.enquiryDate || todayLocal(),
        customer_id: enquiry.customerId,
        customer_name: enquiry.customerName,
        contact_person: enquiry.contactPerson,
        enquiry_source: enquiry.enquirySource,
        expected_delivery_date: enquiry.expectedDeliveryDate,
        stage: enquiry.stage || 'New',
        follow_up_date: enquiry.followUpDate,
        lost_reason: enquiry.lostReason,
        remarks: enquiry.remarks,
        linked_sales_order_no: enquiry.linkedSalesOrderNo,
        created_by: enquiry.createdBy || 'Admin'
      })
      .select()
      .single();

    if (enqErr) throw enqErr;

    // Insert items
    const itemsPayload = items.map((item, idx) => ({
      id: item.id || 'enq-item-' + Date.now() + '-' + idx,
      enquiry_id: enqId,
      grade_id: item.gradeId,
      grade_code: item.gradeCode,
      grade_name: item.gradeName,
      required_quantity: item.requiredQuantity,
      unit: item.unit,
      active_recipe_version: item.activeRecipeVersion,
      special_requirement: item.specialRequirement
    }));

    if (itemsPayload.length > 0) {
      const { error: itemsErr } = await supabase.from('enquiry_grade_items').insert(itemsPayload);
      if (itemsErr) throw itemsErr;
    }

    // Insert stage history
    const histPayload = stageHistory.map((hist, idx) => ({
      id: hist.id || 'enq-hist-' + Date.now() + '-' + idx,
      enquiry_id: enqId,
      stage: hist.stage,
      changed_by: hist.changedBy,
      changed_by_role: hist.changedByRole,
      timestamp: hist.timestamp || new Date().toISOString(),
      remark: hist.remark,
      lost_reason: hist.lostReason
    }));

    if (histPayload.length > 0) {
      const { error: histErr } = await supabase.from('enquiry_stage_history').insert(histPayload);
      if (histErr) throw histErr;
    }

    return mapEnquiryFromDb(enqRow, items, stageHistory);
  },

  // Update enquiry
  async updateEnquiry(
    id: string,
    enquiry: Partial<Enquiry>,
    items?: EnquiryGradeItem[]
  ): Promise<void> {
    const { error: enqErr } = await supabase
      .from('enquiries')
      .update({
        contact_person: enquiry.contactPerson,
        enquiry_source: enquiry.enquirySource,
        expected_delivery_date: enquiry.expectedDeliveryDate,
        stage: enquiry.stage,
        follow_up_date: enquiry.followUpDate,
        lost_reason: enquiry.lostReason,
        remarks: enquiry.remarks,
        linked_sales_order_no: enquiry.linkedSalesOrderNo,
        last_updated: new Date().toISOString()
      })
      .eq('id', id);

    if (enqErr) throw enqErr;

    if (items && items.length > 0) {
      await supabase.from('enquiry_grade_items').delete().eq('enquiry_id', id);
      const itemsPayload = items.map((item, idx) => ({
        id: item.id || 'enq-item-' + Date.now() + '-' + idx,
        enquiry_id: id,
        grade_id: item.gradeId,
        grade_code: item.gradeCode,
        grade_name: item.gradeName,
        required_quantity: item.requiredQuantity,
        unit: item.unit,
        active_recipe_version: item.activeRecipeVersion,
        special_requirement: item.specialRequirement
      }));
      await supabase.from('enquiry_grade_items').insert(itemsPayload);
    }
  },

  // Add stage history transition
  async addStageHistory(
    enquiryId: string,
    historyItem: EnquiryStageHistoryItem
  ): Promise<void> {
    const { error } = await supabase.from('enquiry_stage_history').insert({
      id: historyItem.id || 'enq-hist-' + Date.now(),
      enquiry_id: enquiryId,
      stage: historyItem.stage,
      changed_by: historyItem.changedBy,
      changed_by_role: historyItem.changedByRole,
      timestamp: historyItem.timestamp || new Date().toISOString(),
      remark: historyItem.remark,
      lost_reason: historyItem.lostReason
    });
    if (error) throw error;
  }
};
