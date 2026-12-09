import { supabase } from '../../lib/database';
import { UnitOfMeasurement, RawMaterialCategory, GradeCategory, WasteReasonMasterItem, StorageLocation } from '../../types';
import {
  mapUnitFromDb,
  mapUnitToDb,
  mapRmCategoryFromDb,
  mapRmCategoryToDb,
  mapGradeCategoryFromDb,
  mapGradeCategoryToDb,
  mapWasteReasonFromDb
} from './mappers';

export const mastersApi = {
  // Units of measurement
  async getUnits(): Promise<UnitOfMeasurement[]> {
    const { data, error } = await supabase
      .from('units_of_measurement')
      .select('*')
      .order('name');
    if (error) throw error;
    return (data || []).map(mapUnitFromDb);
  },

  async saveUnit(unit: Partial<UnitOfMeasurement>): Promise<UnitOfMeasurement> {
    const dbPayload = mapUnitToDb(unit);
    const { data, error } = await supabase
      .from('units_of_measurement')
      .upsert(dbPayload)
      .select()
      .single();
    if (error) throw error;
    return mapUnitFromDb(data);
  },

  // Raw Material Categories
  async getRmCategories(): Promise<RawMaterialCategory[]> {
    const { data, error } = await supabase
      .from('raw_material_categories')
      .select('*')
      .order('name');
    if (error) throw error;
    return (data || []).map(mapRmCategoryFromDb);
  },

  async saveRmCategory(category: Partial<RawMaterialCategory>): Promise<RawMaterialCategory> {
    const dbPayload = mapRmCategoryToDb(category);
    const { data, error } = await supabase
      .from('raw_material_categories')
      .upsert(dbPayload)
      .select()
      .single();
    if (error) throw error;
    return mapRmCategoryFromDb(data);
  },

  // Grade Categories
  async getGradeCategories(): Promise<GradeCategory[]> {
    const { data, error } = await supabase
      .from('grade_categories')
      .select('*')
      .order('name');
    if (error) throw error;
    return (data || []).map(mapGradeCategoryFromDb);
  },

  async saveGradeCategory(category: Partial<GradeCategory>): Promise<GradeCategory> {
    const dbPayload = mapGradeCategoryToDb(category);
    const { data, error } = await supabase
      .from('grade_categories')
      .upsert(dbPayload)
      .select()
      .single();
    if (error) throw error;
    return mapGradeCategoryFromDb(data);
  },

  // Waste Reasons
  async getWasteReasons(): Promise<WasteReasonMasterItem[]> {
    const { data, error } = await supabase
      .from('waste_reasons')
      .select('*')
      .order('reason_name');
    if (error) throw error;
    return (data || []).map(mapWasteReasonFromDb);
  },

  async saveWasteReason(item: Partial<WasteReasonMasterItem>): Promise<WasteReasonMasterItem> {
    const { data, error } = await supabase
      .from('waste_reasons')
      .upsert({
        id: item.id,
        reason_name: item.reasonName,
        description: item.description,
        status: item.status
      })
      .select()
      .single();
    if (error) throw error;
    return mapWasteReasonFromDb(data);
  },

  // Storage Locations
  async getStorageLocations(): Promise<StorageLocation[]> {
    const { data, error } = await supabase
      .from('storage_locations')
      .select('*')
      .order('name');
    if (error) throw error;
    return (data || []).map((row: any) => ({
      id: row.id,
      name: row.name,
      description: row.description || '',
      status: (row.status === 'Inactive' ? 'Inactive' : 'Active') as 'Active' | 'Inactive'
    }));
  },

  async saveStorageLocation(item: Partial<StorageLocation>): Promise<StorageLocation> {
    const payload = {
      id: item.id,
      name: item.name,
      description: item.description,
      status: item.status
    };
    const { data, error } = await supabase
      .from('storage_locations')
      .upsert(payload)
      .select()
      .single();
    if (error) throw error;
    return {
      id: data.id,
      name: data.name,
      description: data.description || '',
      status: data.status || 'Active'
    };
  }
};
