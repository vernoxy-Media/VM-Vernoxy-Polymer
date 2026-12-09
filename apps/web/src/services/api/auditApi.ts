import { supabase } from '../../lib/database';
import { AuditLog } from '../../types';
import { mapAuditLogFromDb } from './mappers';

export const auditApi = {
  async getAuditLogs(): Promise<AuditLog[]> {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(mapAuditLogFromDb);
  },

  async recordAuditLog(log: Omit<AuditLog, 'id' | 'createdAt'>): Promise<AuditLog> {
    const { data, error } = await supabase
      .from('audit_logs')
      .insert({
        id: 'aud-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        entity_type: log.entityType,
        entity_id: log.entityId,
        entity_name: log.entityName,
        action: log.action,
        details: log.details,
        actor: log.actor,
        actor_role: log.actorRole
      })
      .select()
      .single();
    if (error) throw error;
    return mapAuditLogFromDb(data);
  }
};
