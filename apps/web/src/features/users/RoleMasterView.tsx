import React, { useMemo, useState } from 'react';
import { Database, Grid3x3, Lock, Pencil, Plus, Power, Shield, Trash2 } from 'lucide-react';
import { RoleRecord } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar, FilterConfig } from '../../components/ui/SearchFilterBar';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { RoleModal } from './RoleModal';
import { getBuiltInMatrix } from '../../lib/permissions';
import { PERMISSION_MODULES, normalizeMatrix } from '../../lib/permissionCatalog';

interface RoleMasterViewProps {
  /** Jump to the Permission Matrix tab with this role selected. */
  onOpenMatrix: (roleId: string) => void;
}

/** The matrix a role effectively has (explicit one, or the built-in rules for untouched built-in roles). */
export const effectiveMatrix = (role: RoleRecord) =>
  role.name === 'Admin'
    ? getBuiltInMatrix('Admin')
    : role.permissions
      ? normalizeMatrix(role.permissions)
      : role.isSystem
        ? getBuiltInMatrix(role.name)
        : normalizeMatrix({});

export const RoleMasterView: React.FC<RoleMasterViewProps> = ({ onOpenMatrix }) => {
  const { roles, users, saveRole, deleteRole } = useAuth();
  const { showSuccess, showError } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [roleToEdit, setRoleToEdit] = useState<RoleRecord | null>(null);
  const [toggleTarget, setToggleTarget] = useState<RoleRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoleRecord | null>(null);

  const rows = useMemo(
    () =>
      roles.map((r) => ({
        ...r,
        userCount: users.filter((u) => u.role === r.name).length,
        moduleCount: PERMISSION_MODULES.filter((m) => effectiveMatrix(r)[m.key]?.includes('canView')).length
      })),
    [roles, users]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return rows.filter((r) => {
      const matchQ = !q || r.name.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q);
      const matchType = typeFilter === 'ALL' || (typeFilter === 'BUILTIN' ? r.isSystem : !r.isSystem);
      const matchStatus = statusFilter === 'ALL' || r.status === statusFilter;
      return matchQ && matchType && matchStatus;
    });
  }, [rows, searchQuery, typeFilter, statusFilter]);

  const filters: FilterConfig[] = [
    {
      key: 'type',
      label: 'Type',
      value: typeFilter,
      onChange: setTypeFilter,
      options: [
        { label: 'All Types', value: 'ALL' },
        { label: 'Built-in', value: 'BUILTIN' },
        { label: 'Custom', value: 'CUSTOM' }
      ]
    },
    {
      key: 'status',
      label: 'Status',
      value: statusFilter,
      onChange: setStatusFilter,
      options: [
        { label: 'All Statuses', value: 'ALL' },
        { label: 'Active', value: 'Active' },
        { label: 'Inactive', value: 'Inactive' }
      ]
    }
  ];

  const confirmToggle = async () => {
    if (!toggleTarget) return;
    const next = toggleTarget.status === 'Active' ? 'Inactive' : 'Active';
    const res = await saveRole({ id: toggleTarget.id, status: next });
    if (res.success) showSuccess('Role Updated', `${toggleTarget.name} is now ${next}.`);
    else showError('Could not update role', res.message);
    setToggleTarget(null);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await deleteRole(deleteTarget.id);
    if (res.success) showSuccess('Role Deleted', `${deleteTarget.name} was deleted.`);
    else showError('Could not delete role', res.message);
    setDeleteTarget(null);
  };

  const columns: Column<(typeof rows)[number]>[] = [
    {
      key: 'name',
      header: 'Role Name',
      render: (r) => (
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="truncate text-sm font-semibold text-slate-900">{r.name}</span>
          {r.isSystem && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs shrink-0 font-medium">
              <Lock className="w-3 h-3" /> Built-in
            </span>
          )}
        </div>
      )
    },
    {
      key: 'description',
      header: 'Description',
      render: (r) => <span className="text-sm text-slate-700">{r.description || '—'}</span>
    },
    {
      key: 'userCount',
      header: 'Users',
      className: 'text-right',
      render: (r) => <span className="tabular-nums text-sm text-slate-700">{r.userCount}</span>
    },
    {
      key: 'moduleCount',
      header: 'Module Access',
      render: (r) => (
        <span className="tabular-nums whitespace-nowrap text-sm text-slate-700">
          {r.name === 'Admin' ? 'All modules' : `${r.moduleCount} of ${PERMISSION_MODULES.length}`}
        </span>
      )
    },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} size="sm" /> },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => {
        const isAdmin = r.name === 'Admin';
        return (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => onOpenMatrix(r.id)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-brand-700 hover:bg-slate-100 transition cursor-pointer"
              title={isAdmin ? 'View permissions' : 'Manage permissions'}
              aria-label={`Permissions for ${r.name}`}
            >
              <Grid3x3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleToEdit(r);
                setIsModalOpen(true);
              }}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
              title="Edit role"
              aria-label={`Edit ${r.name}`}
            >
              <Pencil className="w-4 h-4" />
            </button>
            {!isAdmin && (
              <button
                type="button"
                onClick={() => setToggleTarget(r)}
                className={`p-1.5 rounded-lg transition cursor-pointer hover:bg-slate-100 ${
                  r.status === 'Active' ? 'text-slate-500 hover:text-amber-700' : 'text-slate-400 hover:text-emerald-700'
                }`}
                title={r.status === 'Active' ? 'Deactivate role' : 'Activate role'}
                aria-label={`${r.status === 'Active' ? 'Deactivate' : 'Activate'} ${r.name}`}
              >
                <Power className="w-4 h-4" />
              </button>
            )}
            {!r.isSystem && (
              <button
                type="button"
                onClick={() => setDeleteTarget(r)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                title="Delete role"
                aria-label={`Delete ${r.name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      }
    }
  ];

  if (roles.length === 0) {
    return (
      <div className="space-y-4">
        <PageHeader title="Role Master" description="Create and manage the roles users can be assigned to." />
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-8 text-center max-w-2xl mx-auto">
          <div className="w-11 h-11 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-3">
            <Database className="w-5 h-5" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">Role Master is not set up yet</h3>
          <p className="text-sm text-slate-600 mt-1.5">
            Run <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">database/migrations/20261030000012_role_master.sql</span> in
            your database, then reload this page. Until then the five built-in roles work exactly as before.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Role Master"
        description="Create and manage the roles users can be assigned to. Set what each role can do in the Permission Matrix."
        actions={
          <button
            type="button"
            onClick={() => {
              setRoleToEdit(null);
              setIsModalOpen(true);
            }}
            className="flex items-center gap-2 bg-brand-700 hover:bg-brand-800 text-white transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>Add Role</span>
          </button>
        }
      />

      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search roles by name or description..."
        filters={filters}
        totalCount={rows.length}
        filteredCount={filtered.length}
        onResetFilters={() => {
          setSearchQuery('');
          setTypeFilter('ALL');
          setStatusFilter('ALL');
        }}
      />

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(r) => r.id}
        emptyMessage="No roles match the selected filters."
      />

      <RoleModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setRoleToEdit(null);
        }}
        roleToEdit={roleToEdit}
        onCreated={(role) => onOpenMatrix(role.id)}
      />

      <ConfirmDialog
        isOpen={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        title={toggleTarget?.status === 'Active' ? `Deactivate role: ${toggleTarget?.name}` : `Activate role: ${toggleTarget?.name}`}
        message={
          toggleTarget?.status === 'Active'
            ? 'An inactive role cannot be assigned to users. Users must be moved to another role first.'
            : 'The role becomes available for assigning to users again.'
        }
        confirmLabel={toggleTarget?.status === 'Active' ? 'Deactivate' : 'Activate'}
        variant={toggleTarget?.status === 'Active' ? 'warning' : 'primary'}
        onConfirm={confirmToggle}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete role: ${deleteTarget?.name}`}
        message="This permanently deletes the role and its permissions. Roles that still have users cannot be deleted."
        confirmLabel="Delete Role"
        variant="danger"
        onConfirm={confirmDelete}
      />
    </div>
  );
};
