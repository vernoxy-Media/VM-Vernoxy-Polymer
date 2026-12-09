import { supabase } from '../../lib/database';
import { Supplier } from '../../types';
import { mapSupplierFromDb, mapSupplierToDb } from './mappers';

export const suppliersApi = {
  async getSuppliers(): Promise<Supplier[]> {
    const { data, error } = await supabase
      .from('suppliers')
      .select('*')
      .order('code');
    if (error) throw error;
    return (data || []).map(mapSupplierFromDb);
  },

  async createSupplier(supplier: Partial<Supplier>): Promise<Supplier> {
    const dbPayload = mapSupplierToDb(supplier);
    const { data, error } = await supabase
      .from('suppliers')
      .insert(dbPayload)
      .select()
      .single();
    if (error) throw error;
    return mapSupplierFromDb(data);
  },

  async updateSupplier(id: string, supplier: Partial<Supplier>): Promise<Supplier> {
    const dbPayload = mapSupplierToDb(supplier);
    delete (dbPayload as any).id;
    const { data, error } = await supabase
      .from('suppliers')
      .update(dbPayload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return mapSupplierFromDb(data);
  }
};
