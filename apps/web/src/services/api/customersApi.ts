import { supabase } from '../../lib/database';
import { Customer } from '../../types';
import { mapCustomerFromDb, mapCustomerToDb } from './mappers';

export const customersApi = {
  async getCustomers(): Promise<Customer[]> {
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .order('code');
    if (error) throw error;
    return (data || []).map(mapCustomerFromDb);
  },

  async createCustomer(customer: Partial<Customer>): Promise<Customer> {
    const dbPayload = mapCustomerToDb(customer);
    const { data, error } = await supabase
      .from('customers')
      .insert(dbPayload)
      .select()
      .single();
    if (error) throw error;
    return mapCustomerFromDb(data);
  },

  async updateCustomer(id: string, customer: Partial<Customer>): Promise<Customer> {
    const dbPayload = mapCustomerToDb(customer);
    delete (dbPayload as any).id;
    const { data, error } = await supabase
      .from('customers')
      .update(dbPayload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return mapCustomerFromDb(data);
  },

  // Grade Stock, batches, dispatches, waste, orders and enquiries store the customer NAME,
  // so a rename has to be applied to those rows as well.
  async cascadeRename(oldName: string, newName: string): Promise<void> {
    const { error } = await supabase.rpc('cascade_customer_rename', {
      p_old_name: oldName,
      p_new_name: newName
    });
    if (error) throw error;
  }
};
