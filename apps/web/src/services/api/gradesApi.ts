import { supabase } from '../../lib/database';
import { Grade } from '../../types';
import { mapGradeFromDb, mapGradeToDb } from './mappers';

export const gradesApi = {
  async getGrades(): Promise<Grade[]> {
    const { data, error } = await supabase
      .from('grades')
      .select('*')
      .order('code');
    if (error) throw error;
    return (data || []).map(mapGradeFromDb);
  },

  async createGrade(grade: Partial<Grade>): Promise<Grade> {
    const dbPayload = mapGradeToDb(grade);
    const { data, error } = await supabase
      .from('grades')
      .insert(dbPayload)
      .select()
      .single();
    if (error) throw error;
    return mapGradeFromDb(data);
  },

  async updateGrade(id: string, grade: Partial<Grade>): Promise<Grade> {
    const dbPayload = mapGradeToDb(grade);
    delete (dbPayload as any).id;
    const { data, error } = await supabase
      .from('grades')
      .update(dbPayload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return mapGradeFromDb(data);
  }
};
