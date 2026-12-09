import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User, UserRole, RoleRecord, PermissionMatrix } from '../types';
import { StorageService } from '../lib/storage';
import { usersApi } from '../services/api/usersApi';
import { rolesApi } from '../services/api/rolesApi';
import { PermissionRegistry } from '../lib/permissionRegistry';
import { auditApi } from '../services/api/auditApi';
import { clearToken, getToken, isApiMode, UNAUTHORIZED_EVENT } from '../lib/apiClient';

interface AuthContextType {
  currentUser: User;
  authUser: User | null;
  users: User[];
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, passwordAttempt: string) => Promise<{ success: boolean; message: string }>;
  logout: () => void;
  setRole: (role: UserRole) => void;
  /** Roles that can be assigned to users (active roles from Role Master; the 5 built-ins if it is not set up). */
  availableRoles: UserRole[];
  /** Role Master records (empty until the Role Master migration has been run). */
  roles: RoleRecord[];
  refreshRoles: () => Promise<void>;
  saveRole: (input: {
    id?: string;
    name?: string;
    description?: string;
    status?: 'Active' | 'Inactive';
    permissions?: PermissionMatrix | null;
  }) => Promise<{ success: boolean; message: string; role?: RoleRecord }>;
  deleteRole: (id: string) => Promise<{ success: boolean; message: string }>;
  refreshUsers: () => Promise<void>;
  saveUser: (user: Partial<User> & { password?: string }) => Promise<{ success: boolean; message: string; user?: User }>;
  toggleUserStatus: (id: string, newStatus: 'Active' | 'Inactive') => Promise<{ success: boolean; message: string; user?: User }>;
}

const ALL_ROLES: UserRole[] = [
  'Admin',
  'Purchase / Store User',
  'Production Manager',
  'Sales User',
  'Dispatch Team'
];

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    // API server mode: a saved user without a valid login token is stale, so start signed out
    if (isApiMode() && !getToken()) return null;
    return StorageService.getSessionUser();
  });
  // Users live only in the database; nothing here is read from or cached in browser storage
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [roles, setRoles] = useState<RoleRecord[]>([]);

  // Load the Role Master and hand its matrices to the permission service. The registry is filled BEFORE state
  // changes so every screen that re-renders afterwards already sees the new permissions.
  const loadRoles = useCallback(async () => {
    try {
      const dbRoles = await rolesApi.getRoles();
      PermissionRegistry.setRoles(dbRoles);
      setRoles(dbRoles);
    } catch (e) {
      console.warn('Could not load roles:', e);
    }
  }, []);

  // Sync users from database on startup
  useEffect(() => {
    let isMounted = true;
    async function loadDbUsers() {
      try {
        if (isApiMode() && !getToken()) {
          // Not signed in to the API server: drop any stale local session and show the login page
          StorageService.clearSessionUser();
          if (isMounted) setCurrentUser(null);
          return;
        }
        await usersApi.seedUsersIfEmpty();
        await loadRoles();
        const dbUsers = await usersApi.getUsers();
        if (isMounted && dbUsers.length > 0) {
          setUsers(dbUsers);

          // If current session user exists, keep it updated with latest DB record
          const sessionUser = StorageService.getSessionUser();
          if (sessionUser) {
            const matched = dbUsers.find((u) => u.id === sessionUser.id || u.email.toLowerCase() === sessionUser.email.toLowerCase());
            if (matched) {
              setCurrentUser(matched);
              StorageService.saveSessionUser(matched);
            }
          }
        }
      } catch (err) {
        console.warn('Failed to sync users with database:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadDbUsers();
    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async (email: string, passwordAttempt: string): Promise<{ success: boolean; message: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = passwordAttempt.trim();

    // Strictly authenticate against Supabase database table
    const result = await usersApi.authenticate(cleanEmail, cleanPass);
    if (result.success && result.user) {
      await loadRoles(); // permissions must be ready before the first screen renders
      setCurrentUser(result.user);
      StorageService.saveSessionUser(result.user);
      StorageService.saveActiveRole(result.user.role);
      return { success: true, message: `Welcome back, ${result.user.name}!` };
    }

    return {
      success: false,
      message: result.error || 'Authentication failed. Please check your credentials.'
    };
  }, [loadRoles]);

  const logout = useCallback(() => {
    clearToken();
    StorageService.clearSessionUser();
    setCurrentUser(null);
  }, []);

  // The server rejected our token (expired or invalid): sign out
  useEffect(() => {
    const onUnauthorized = () => {
      StorageService.clearSessionUser();
      setCurrentUser(null);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const setRole = useCallback((role: UserRole) => {
    StorageService.saveActiveRole(role);
    setCurrentUser((prev) => {
      if (!prev) return null;
      const updated = { ...prev, role };
      StorageService.saveSessionUser(updated);
      return updated;
    });
  }, []);

  const refreshRoles = useCallback(async () => {
    await loadRoles();
  }, [loadRoles]);

  const logRoleAudit = useCallback(
    async (role: RoleRecord, action: 'CREATE' | 'UPDATE' | 'ACTIVATE' | 'DEACTIVATE' | 'DELETE', details: string) => {
      try {
        await auditApi.recordAuditLog({
          entityType: 'Role',
          entityId: role.id,
          entityName: role.name,
          action,
          details,
          actor: currentUser?.name || 'Admin',
          actorRole: currentUser?.role || 'Admin'
        });
      } catch {
        /* non-blocking audit */
      }
    },
    [currentUser]
  );

  const saveRole = useCallback(
    async (input: {
      id?: string;
      name?: string;
      description?: string;
      status?: 'Active' | 'Inactive';
      permissions?: PermissionMatrix | null;
    }): Promise<{ success: boolean; message: string; role?: RoleRecord }> => {
      if (currentUser?.role !== 'Admin') {
        return { success: false, message: 'Only an Admin can manage roles.' };
      }

      if (input.id) {
        const existing = roles.find((r) => r.id === input.id);
        if (!existing) return { success: false, message: 'Role not found.' };
        if (existing.name === 'Admin') {
          return { success: false, message: 'The Admin role always has full access and cannot be changed.' };
        }
        if (input.status === 'Inactive') {
          const inUse = users.filter((u) => u.role === existing.name && (u.status || 'Active') === 'Active').length;
          if (inUse > 0) {
            return {
              success: false,
              message: `${inUse} active user${inUse === 1 ? ' is' : 's are'} still using "${existing.name}". Reassign them before deactivating the role.`
            };
          }
        }
        const res = await rolesApi.updateRole(input.id, {
          description: input.description,
          status: input.status,
          permissions: input.permissions
        });
        if (!res.success || !res.role) return { success: false, message: res.error || 'Failed to update the role.' };
        await loadRoles();
        const what =
          input.permissions !== undefined
            ? input.permissions === null
              ? 'permissions reset to the built-in defaults'
              : 'permissions updated'
            : input.status !== undefined
              ? `status set to ${input.status}`
              : 'details updated';
        const action =
          input.status && input.permissions === undefined ? (input.status === 'Active' ? 'ACTIVATE' : 'DEACTIVATE') : 'UPDATE';
        await logRoleAudit(res.role, action, `Role "${res.role.name}": ${what}`);
        return { success: true, message: 'Role saved successfully.', role: res.role };
      }

      const name = (input.name || '').trim();
      if (name.length < 2) return { success: false, message: 'Role name must be at least 2 characters.' };
      if (roles.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
        return { success: false, message: 'A role with this name already exists.' };
      }
      const res = await rolesApi.createRole({
        name,
        description: input.description,
        permissions: input.permissions || {}
      });
      if (!res.success || !res.role) return { success: false, message: res.error || 'Failed to create the role.' };
      await loadRoles();
      await logRoleAudit(res.role, 'CREATE', `New role created: ${res.role.name}`);
      return { success: true, message: 'Role created successfully.', role: res.role };
    },
    [currentUser, roles, users, loadRoles, logRoleAudit]
  );

  const deleteRole = useCallback(
    async (id: string): Promise<{ success: boolean; message: string }> => {
      if (currentUser?.role !== 'Admin') return { success: false, message: 'Only an Admin can manage roles.' };
      const existing = roles.find((r) => r.id === id);
      if (!existing) return { success: false, message: 'Role not found.' };
      if (existing.isSystem) return { success: false, message: 'Built-in roles cannot be deleted.' };
      const inUse = users.filter((u) => u.role === existing.name).length;
      if (inUse > 0) {
        return {
          success: false,
          message: `${inUse} user${inUse === 1 ? ' is' : 's are'} assigned to "${existing.name}". Reassign them first, or deactivate the role instead.`
        };
      }
      const res = await rolesApi.deleteRole(id);
      if (!res.success) return { success: false, message: res.error || 'Failed to delete the role.' };
      await loadRoles();
      await logRoleAudit(existing, 'DELETE', `Role deleted: ${existing.name}`);
      return { success: true, message: 'Role deleted.' };
    },
    [currentUser, roles, users, loadRoles, logRoleAudit]
  );

  const refreshUsers = useCallback(async () => {
    try {
      const dbUsers = await usersApi.getUsers();
      if (dbUsers.length > 0) {
        setUsers(dbUsers);
      }
    } catch (e) {
      console.warn('Could not refresh users:', e);
    }
  }, []);

  const saveUser = useCallback(async (userPayload: Partial<User> & { password?: string }): Promise<{ success: boolean; message: string; user?: User }> => {
    const isUpdate = !!userPayload.id;

    if (isUpdate) {
      const res = await usersApi.updateUser(userPayload.id!, userPayload);
      if (!res.success || !res.user) {
        return { success: false, message: res.error || 'Failed to update user' };
      }
      setUsers((prev) => prev.map((u) => (u.id === userPayload.id ? { ...u, ...res.user } : u)));
      if (currentUser?.id === userPayload.id) {
        const updatedSelf = { ...currentUser, ...res.user };
        setCurrentUser(updatedSelf);
        StorageService.saveSessionUser(updatedSelf);
      }
      try {
        await auditApi.recordAuditLog({
          entityType: 'User',
          entityId: res.user.id,
          entityName: res.user.name,
          action: 'UPDATE',
          details: `User profile updated: ${res.user.name} (${res.user.role}) - Status: ${res.user.status}`,
          actor: currentUser?.name || 'Admin',
          actorRole: currentUser?.role || 'Admin'
        });
      } catch {
        /* non-blocking audit */
      }
      return { success: true, message: 'User updated successfully', user: res.user };
    } else {
      const res = await usersApi.createUserDetailed(userPayload);
      if (!res.success || !res.user) {
        return { success: false, message: res.error || 'Failed to create user' };
      }
      setUsers((prev) => [res.user!, ...prev]); // newest first
      try {
        await auditApi.recordAuditLog({
          entityType: 'User',
          entityId: res.user.id,
          entityName: res.user.name,
          action: 'CREATE',
          details: `New user account created: ${res.user.name} (${res.user.role})`,
          actor: currentUser?.name || 'Admin',
          actorRole: currentUser?.role || 'Admin'
        });
      } catch {
        /* non-blocking audit */
      }
      return { success: true, message: 'User created successfully', user: res.user };
    }
  }, [currentUser]);

  const toggleUserStatus = useCallback(async (id: string, newStatus: 'Active' | 'Inactive'): Promise<{ success: boolean; message: string; user?: User }> => {
    const target = users.find((u) => u.id === id);
    if (!target) return { success: false, message: 'User not found' };

    // Front-end safeguards before API
    if (newStatus === 'Inactive' && target.id === currentUser?.id) {
      return { success: false, message: 'You cannot deactivate your own logged-in account.' };
    }
    if (newStatus === 'Inactive' && target.role === 'Admin') {
      const activeAdmins = users.filter((u) => u.role === 'Admin' && u.status === 'Active');
      if (activeAdmins.length <= 1) {
        return { success: false, message: 'Cannot deactivate the last active Admin account.' };
      }
    }

    const res = await usersApi.toggleUserStatus(id, newStatus);
    if (!res.success || !res.user) {
      return { success: false, message: res.error || 'Failed to change user status' };
    }

    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, status: newStatus } : u)));

    try {
      await auditApi.recordAuditLog({
        entityType: 'User',
        entityId: target.id,
        entityName: target.name,
        action: newStatus === 'Active' ? 'ACTIVATE' : 'DEACTIVATE',
        details: `User status changed to ${newStatus} for ${target.name}`,
        actor: currentUser?.name || 'Admin',
        actorRole: currentUser?.role || 'Admin'
      });
    } catch {
      /* non-blocking audit */
    }

    return { success: true, message: `User marked as ${newStatus}`, user: res.user };
  }, [users, currentUser]);

  // Assignable roles: active roles from Role Master, or the five built-ins when it is not set up yet
  const availableRoles: UserRole[] = roles.length > 0 ? roles.filter((r) => r.status === 'Active').map((r) => r.name) : ALL_ROLES;

  const safeCurrentUser: User = currentUser || {
    id: 'usr-guest',
    name: 'Guest User',
    email: '',
    role: 'Admin',
    avatar: 'GU'
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser: safeCurrentUser,
        authUser: currentUser,
        users,
        isAuthenticated: !!currentUser,
        isLoading,
        login,
        logout,
        setRole,
        availableRoles,
        roles,
        refreshRoles,
        saveRole,
        deleteRole,
        refreshUsers,
        saveUser,
        toggleUserStatus
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
