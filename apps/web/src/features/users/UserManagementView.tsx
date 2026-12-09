import React, { useState } from 'react';
import { Grid3x3, Shield, Users } from 'lucide-react';
import { UserListView } from './UserListView';
import { RoleMasterView } from './RoleMasterView';
import { PermissionMatrixView } from './PermissionMatrixView';

type Tab = 'users' | 'roles' | 'matrix';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
  { id: 'roles', label: 'Roles', icon: <Shield className="w-4 h-4" /> },
  { id: 'matrix', label: 'Permission Matrix', icon: <Grid3x3 className="w-4 h-4" /> }
];

const TAB_KEY = 'user-management-tab';

/** The tab that was open before a page refresh (Users when there is none, or storage is blocked). */
const savedTab = (): Tab => {
  try {
    const v = localStorage.getItem(TAB_KEY);
    return v === 'roles' || v === 'matrix' ? v : 'users';
  } catch {
    return 'users';
  }
};

/** User Management: the existing Users screen plus the new Role Master and Permission Matrix. */
export const UserManagementView: React.FC = () => {
  const [tab, setTabState] = useState<Tab>(savedTab);
  const setTab = (t: Tab) => {
    setTabState(t);
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {
      /* the tab just will not be remembered */
    }
  };
  const [matrixRoleId, setMatrixRoleId] = useState<string | undefined>(undefined);

  const openMatrix = (roleId: string) => {
    setMatrixRoleId(roleId);
    setTab('matrix');
  };

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="User management sections" className="inline-flex flex-wrap gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-xs">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-3 h-9 text-sm font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                active ? 'bg-brand-50 text-brand-800 ring-1 ring-inset ring-brand-200' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'users' && <UserListView />}
      {tab === 'roles' && <RoleMasterView onOpenMatrix={openMatrix} />}
      {tab === 'matrix' && <PermissionMatrixView initialRoleId={matrixRoleId} />}
    </div>
  );
};
