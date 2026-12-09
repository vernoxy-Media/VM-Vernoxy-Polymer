import { supabase, isDatabaseConfigured } from '../../lib/database';
import { User } from '../../types';
import { mapUserFromDb, mapUserToDb } from './mappers';
import { INITIAL_USERS } from '../../lib/storage';
import { apiRequest, isApiMode, setToken } from '../../lib/apiClient';

export const generateAvatarInitials = (name: string): string => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return String(name || '').trim().slice(0, 2).toUpperCase() || 'U';
};

const DB_NOT_CONNECTED =
  'Database is not connected. Users are stored only in the database - set VITE_DATABASE_URL and VITE_DATABASE_KEY (or VITE_API_URL) in the deployment environment variables and redeploy.';

export const usersApi = {
  /**
   * Fetch all registered users from database, falling back to local defaults if table not present
   */
  async getUsers(): Promise<User[]> {
    if (isApiMode()) {
      const { status, json } = await apiRequest('/users', { method: 'GET' });
      if (status !== 200) return [];
      return ((json?.users as any[]) || []).map(mapUserFromDb);
    }

    // No database configured: only the built-in demo logins exist; nothing is read from or written to browser storage
    if (!isDatabaseConfigured()) {
      return INITIAL_USERS;
    }

    const { data, error } = await supabase
      .from('app_users')
      .select('*')
      .order('created_at', { ascending: false }); // newest user first

    if (error) {
      console.warn('Could not fetch app_users from the database:', error.message);
      return [];
    }
    return (data || []).map(mapUserFromDb);
  },

  /**
   * Verify login strictly against the database (falls back to local users if database/server is offline)
   */
  async authenticate(
    email: string,
    passwordAttempt: string
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = passwordAttempt.trim();
    const initialSeed = INITIAL_USERS.find((u) => u.email.toLowerCase() === cleanEmail);

    if (isApiMode()) {
      try {
        const { json } = await apiRequest('/auth/login', {
          auth: false,
          body: { email: cleanEmail, password: cleanPass }
        });
        if (json?.success && json.token && json.user) {
          setToken(json.token);
          return { success: true, user: mapUserFromDb(json.user) };
        }
        const errMsg = typeof json?.error === 'string' ? json.error : json?.error?.message;
        if (errMsg && !errMsg.includes('fetch') && !errMsg.includes('reach the server')) {
          return { success: false, error: errMsg };
        }
      } catch {
        /* Fallback if API server is unreachable */
      }
    }

    if (!isDatabaseConfigured()) {
      const demoUser = initialSeed;
      if (!demoUser) return { success: false, error: 'Invalid email or password.' };
      if (demoUser.password !== cleanPass) return { success: false, error: 'Incorrect password entered.' };
      return { success: true, user: demoUser };
    }

    const { data, error } = await supabase
      .from('app_users')
      .select('*')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (error) {
      return { success: false, error: `Could not reach the user database: ${error.message}` };
    }
    if (!data) {
      return { success: false, error: 'Invalid email or password.' };
    }
    if (data.status === 'Inactive') {
      return { success: false, error: 'User account is deactivated in database.' };
    }

    const validPasswords = [
      data.password_hash,
      data.password,
      initialSeed?.password
    ].filter(Boolean);

    const isMatch = validPasswords.some((p) => p === cleanPass);
    if (!isMatch) {
      return { success: false, error: 'Incorrect password entered.' };
    }
    return { success: true, user: mapUserFromDb(data) };
  },

  /**
   * Create new user in database with full error detail
   */
  async createUserDetailed(user: Partial<User>): Promise<{ success: boolean; user?: User; error?: string }> {
    const cleanEmail = (user.email || '').trim().toLowerCase();
    const cleanName = (user.name || '').trim();

    if (!cleanName) return { success: false, error: 'Full name is required' };
    if (!cleanEmail || !cleanEmail.includes('@')) return { success: false, error: 'Valid email is required' };
    if (!user.role) return { success: false, error: 'Role is required' };
    if (!user.password || user.password.length < 8) return { success: false, error: 'Password must be at least 8 characters' };

    if (isApiMode()) {
      const { status, json } = await apiRequest('/users', {
        method: 'POST',
        body: {
          name: cleanName,
          email: cleanEmail,
          password: user.password,
          role: user.role,
          avatar: user.avatar || generateAvatarInitials(cleanName)
        }
      });
      if (status === 201 && json?.user) {
        return { success: true, user: mapUserFromDb(json.user) };
      }
      return { success: false, error: json?.error?.message || 'Failed to create user on server' };
    }

    if (!isDatabaseConfigured()) {
      return { success: false, error: DB_NOT_CONNECTED };
    }

    const dbPayload = mapUserToDb({
      ...user,
      name: cleanName,
      email: cleanEmail,
      avatar: user.avatar || generateAvatarInitials(cleanName),
      status: user.status || 'Active'
    });
    const { data, error } = await supabase
      .from('app_users')
      .insert(dbPayload)
      .select()
      .single();

    if (error) {
      if (error.code === '23505' || /duplicate|unique/i.test(error.message)) {
        return { success: false, error: 'A user with this email address already exists' };
      }
      return { success: false, error: error.message };
    }
    return { success: true, user: mapUserFromDb(data) };
  },

  /**
   * Create new user in database (compatible with existing callers)
   */
  async createUser(user: Partial<User>): Promise<User | null> {
    const res = await this.createUserDetailed(user);
    return res.user || null;
  },

  /**
   * Update existing user in database
   */
  async updateUser(
    id: string,
    updates: Partial<User> & { password?: string }
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    if (isApiMode()) {
      const { status, json } = await apiRequest(`/users/${id}`, {
        method: 'PATCH',
        body: updates
      });
      if (status >= 200 && status < 300 && json?.user) {
        return { success: true, user: mapUserFromDb(json.user) };
      }
      return { success: false, error: json?.error?.message || 'Failed to update user on server' };
    }

    if (!isDatabaseConfigured()) {
      return { success: false, error: DB_NOT_CONNECTED };
    }

    const cleanUpdates: Record<string, any> = {};
    if (updates.name) cleanUpdates.name = updates.name.trim();
    if (updates.email) cleanUpdates.email = updates.email.trim().toLowerCase();
    if (updates.role) cleanUpdates.role = updates.role;
    if (updates.avatar) cleanUpdates.avatar = updates.avatar;
    if (updates.status) cleanUpdates.status = updates.status;
    if (updates.password) cleanUpdates.password_hash = updates.password;
    cleanUpdates.updated_at = new Date().toISOString();

    const { data, error } = await supabase
      .from('app_users')
      .update(cleanUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      if (error.code === '23505' || /duplicate|unique/i.test(error.message)) {
        return { success: false, error: 'A user with this email address already exists' };
      }
      return { success: false, error: error.message };
    }
    return { success: true, user: mapUserFromDb(data) };
  },

  /**
   * Toggle or set user active/inactive status
   */
  async toggleUserStatus(
    id: string,
    newStatus: 'Active' | 'Inactive'
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    return this.updateUser(id, { status: newStatus });
  },

  /**
   * Seed initial users into database if empty
   */
  async seedUsersIfEmpty(): Promise<void> {
    if (isApiMode() || !isDatabaseConfigured()) return; // users already exist on the server database or local mode
    try {
      const { count, error: countErr } = await supabase
        .from('app_users')
        .select('*', { count: 'exact', head: true });

      if (!countErr && (count === 0 || count === null)) {
        const payload = INITIAL_USERS.map((u) => mapUserToDb(u));
        await supabase.from('app_users').insert(payload);
      }
    } catch {
      // Table may not exist yet or offline
    }
  }
};
