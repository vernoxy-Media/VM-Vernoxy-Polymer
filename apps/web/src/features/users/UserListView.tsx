import React, { useState, useMemo } from 'react';
import { User, UserRole } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar, FilterConfig } from '../../components/ui/SearchFilterBar';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { UserModal } from './UserModal';
import {
  Plus,
  Pencil,
  Power,
  ShieldCheck,
  Users,
  UserCheck,
  UserX,
  Mail,
  Shield
} from 'lucide-react';

const ROLE_BADGES: Record<UserRole, { label: string; className: string }> = {
  Admin: {
    label: 'Admin',
    className: 'bg-purple-50 text-purple-700 border-purple-200'
  },
  'Purchase / Store User': {
    label: 'Purchase / Store',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  'Production Manager': {
    label: 'Production Manager',
    className: 'bg-amber-50 text-amber-700 border-amber-200'
  },
  'Sales User': {
    label: 'Sales User',
    className: 'bg-sky-50 text-sky-700 border-sky-200'
  },
  'Dispatch Team': {
    label: 'Dispatch Team',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200'
  }
};

export const UserListView: React.FC = () => {
  const { users, currentUser, availableRoles, toggleUserStatus, refreshUsers } = useAuth();
  const { showSuccess, showError } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  // 'ALL' is the default order, newest first: the filter bar treats 'ALL' as "nothing applied"
  const [sortBy, setSortBy] = useState<string>('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState<User | null>(null);

  const [confirmUser, setConfirmUser] = useState<User | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  // Statistics
  const metrics = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => (u.status || 'Active') === 'Active').length;
    const inactive = users.filter((u) => u.status === 'Inactive').length;
    const admins = users.filter((u) => u.role === 'Admin' && (u.status || 'Active') === 'Active').length;
    return { total, active, inactive, admins };
  }, [users]);

  // Filter Configuration
  const filterConfigs: FilterConfig[] = useMemo(
    () => [
      {
        key: 'role',
        label: 'Role',
        value: roleFilter,
        options: [
          { label: 'All Roles', value: 'ALL' },
          ...availableRoles.map((r) => ({ label: r, value: r }))
        ],
        onChange: setRoleFilter
      },
      {
        key: 'status',
        label: 'Status',
        value: statusFilter,
        options: [
          { label: 'All Statuses', value: 'ALL' },
          { label: 'Active', value: 'Active' },
          { label: 'Inactive', value: 'Inactive' }
        ],
        onChange: setStatusFilter
      },
      {
        key: 'sort',
        label: 'Sort by',
        value: sortBy,
        options: [
          { label: 'Newest', value: 'ALL' },
          { label: 'Oldest', value: 'oldest' },
          { label: 'Name A–Z', value: 'name-asc' },
          { label: 'Name Z–A', value: 'name-desc' }
        ],
        onChange: setSortBy
      }
    ],
    [roleFilter, statusFilter, sortBy, availableRoles]
  );

  // Filtered and sorted users. `users` already comes newest first.
  const filteredUsers = useMemo(() => {
    const matches = users.filter((u) => {
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q);

      const matchRole = roleFilter === 'ALL' || u.role === roleFilter;
      const uStatus = u.status || 'Active';
      const matchStatus = statusFilter === 'ALL' || uStatus === statusFilter;

      return matchQuery && matchRole && matchStatus;
    });

    // `matches` is a copy, so the stored list is never reordered
    if (sortBy === 'oldest') return matches.reverse();
    if (sortBy === 'name-asc') return matches.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === 'name-desc') return matches.sort((a, b) => b.name.localeCompare(a.name));
    return matches;
  }, [users, searchQuery, roleFilter, statusFilter, sortBy]);

  const handleOpenCreate = () => {
    setUserToEdit(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (user: User) => {
    setUserToEdit(user);
    setIsModalOpen(true);
  };

  const handleToggleClick = (user: User) => {
    const isTargetActive = (user.status || 'Active') === 'Active';

    // Business checks before opening confirmation
    if (isTargetActive) {
      if (user.id === currentUser.id) {
        showError('Action Prohibited', 'You cannot deactivate your own logged-in Admin account.');
        return;
      }
      if (user.role === 'Admin') {
        const activeAdmins = users.filter((u) => u.role === 'Admin' && (u.status || 'Active') === 'Active');
        if (activeAdmins.length <= 1) {
          showError('Action Prohibited', 'Cannot deactivate the last active Admin user on the system.');
          return;
        }
      }
    }

    setConfirmUser(user);
    setIsConfirmOpen(true);
  };

  const handleConfirmToggle = async () => {
    if (!confirmUser) return;
    const isTargetActive = (confirmUser.status || 'Active') === 'Active';
    const nextStatus = isTargetActive ? 'Inactive' : 'Active';

    const res = await toggleUserStatus(confirmUser.id, nextStatus);
    if (res.success) {
      showSuccess(
        'Status Updated',
        `User "${confirmUser.name}" has been marked as ${nextStatus}.`
      );
    } else {
      showError('Action Failed', res.message);
    }

    setIsConfirmOpen(false);
    setConfirmUser(null);
  };

  const columns: Column<User>[] = [
    {
      key: 'name',
      header: 'Employee / User',
      sortable: true,
      render: (u) => {
        const isSelf = u.id === currentUser.id;
        return (
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-50 border border-brand-200 text-brand-800 font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
              {u.avatar || u.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-slate-900">{u.name}</span>
                {isSelf && (
                  <span className="text-xs uppercase px-1.5 py-0.5 rounded bg-brand-100 text-brand-800 border border-brand-300 font-medium">
                    You
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-0.5 text-xs text-slate-500">
                <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="truncate">{u.email}</span>
              </div>
            </div>
          </div>
        );
      }
    },
    {
      key: 'role',
      header: 'Assigned Role',
      sortable: true,
      render: (u) => {
        const badge = ROLE_BADGES[u.role] || {
          label: u.role,
          className: 'bg-slate-100 text-slate-700 border-slate-200'
        };
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border shadow-2xs ${badge.className} font-medium`}
          >
            <Shield className="w-3 h-3 shrink-0" />
            {badge.label}
          </span>
        );
      }
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (u) => (
        <StatusBadge status={u.status || 'Active'} />
      )
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (u) => {
        const isSelf = u.id === currentUser.id;
        const isActive = (u.status || 'Active') === 'Active';
        return (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => handleOpenEdit(u)}
              className="p-1.5 text-slate-600 hover:text-brand-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
              title="Edit User"
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleToggleClick(u)}
              disabled={isSelf}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                isSelf
                  ? 'text-slate-300 cursor-not-allowed'
                  : isActive
                  ? 'text-rose-600 hover:text-rose-800 hover:bg-rose-50'
                  : 'text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50'
              }`}
              title={
                isSelf
                  ? 'Cannot deactivate yourself'
                  : isActive
                  ? 'Deactivate User'
                  : 'Activate User'
              }
            >
              <Power className="w-4 h-4" />
            </button>
          </div>
        );
      }
    }
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <PageHeader
        title="User Management"
        description="Manage ERP employees, assign operational roles, and configure system permissions."
        actions={
          <button
            type="button"
            onClick={handleOpenCreate}
            className="flex items-center gap-2 bg-brand-700 hover:bg-brand-800 text-white hover:shadow-sm transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>Add User</span>
          </button>
        }
      />

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Users</p>
            <p className="text-lg sm:text-xl font-extrabold text-slate-900">{metrics.total}</p>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Active Users</p>
            <p className="text-lg sm:text-xl font-extrabold text-emerald-700">{metrics.active}</p>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
            <UserX className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Inactive</p>
            <p className="text-lg sm:text-xl font-extrabold text-slate-700">{metrics.inactive}</p>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Active Admins</p>
            <p className="text-lg sm:text-xl font-extrabold text-purple-700">{metrics.admins}</p>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search users by name, email, or role..."
        filters={filterConfigs}
        onResetFilters={() => {
          setSearchQuery('');
          setRoleFilter('ALL');
          setStatusFilter('ALL');
          setSortBy('ALL');
        }}
      />

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={filteredUsers}
        keyExtractor={(u) => u.id}
        emptyMessage="No users found matching the selected filters."
      />

      {/* Add / Edit User Modal */}
      <UserModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setUserToEdit(null);
        }}
        userToEdit={userToEdit}
        onSuccess={() => {
          refreshUsers();
        }}
      />

      {/* Deactivate / Activate Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => {
          setIsConfirmOpen(false);
          setConfirmUser(null);
        }}
        title={
          confirmUser?.status === 'Active'
            ? `Deactivate User: ${confirmUser?.name}`
            : `Activate User: ${confirmUser?.name}`
        }
        message={
          confirmUser?.status === 'Active'
            ? `Are you sure you want to deactivate ${confirmUser?.name}? Inactive users are immediately blocked from signing into the ERP.`
            : `Are you sure you want to reactivate ${confirmUser?.name}? The user will regain access to log in and perform assigned role tasks.`
        }
        confirmLabel={confirmUser?.status === 'Active' ? 'Deactivate' : 'Activate'}
        variant={confirmUser?.status === 'Active' ? 'warning' : 'primary'}
        onConfirm={handleConfirmToggle}
      />
    </div>
  );
};
