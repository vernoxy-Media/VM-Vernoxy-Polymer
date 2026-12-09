import React, { useRef, createContext, useContext } from 'react';
import {
  PanelLeftOpen,
  PackageOpen,
  LayoutDashboard,
  Boxes,
  Layers,
  FlaskConical,
  History,
  ShieldCheck,
  ChevronLeft,
  Users,
  FileQuestion,
  ShoppingCart,
  Factory,
  Package,
  Truck,
  LogOut,
  PackageCheck,
  Building2,
  Database,
  UserCog
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';

export type ActiveTab =
  | 'dashboard'
  | 'suppliers'
  | 'customers'
  | 'enquiries'
  | 'sales-orders'
  | 'batches'
  | 'material-issue'
  | 'grade-stock'
  | 'dispatches'
  | 'raw-materials'
  | 'rm-receipts'
  | 'grades'
  | 'grade-recipes'
  | 'recipe-calculator'
  | 'units'
  | 'rm-categories'
  | 'grade-categories'
  | 'waste-reasons'
  | 'audit-trail'
  | 'master-data'
  | 'users';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  lowStockCount?: number;
  draftRecipeCount?: number;
  onClose?: () => void;
  /** Desktop icon-only rail: labels hidden, names shown as tooltips */
  collapsed?: boolean;
  onExpand?: () => void;
}

// What every menu entry needs from the Sidebar
const NavContext = createContext<Pick<SidebarProps, 'activeTab' | 'onSelectTab' | 'collapsed'>>({
  activeTab: 'dashboard',
  onSelectTab: () => {}
});

// Reusable Nav Link Item. It is declared outside the Sidebar on purpose: a component declared inside would be
// a new one on every render, so React would replace all menu buttons and the menu's scroll position would jump.
const NavItem = ({
  tab,
  icon,
  label,
  badge,
  indent = false
}: {
  tab: ActiveTab;
  icon: React.ReactNode;
  label: string;
  badge?: React.ReactNode;
  indent?: boolean;
}) => {
  const { activeTab, onSelectTab, collapsed } = useContext(NavContext);
  const isActive = activeTab === tab;
  return (
    <button
      type="button"
      data-active={isActive ? 'true' : 'false'}
      onClick={() => onSelectTab(tab)}
      aria-current={isActive ? 'page' : undefined}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      className={`group relative w-full flex items-center ${collapsed ? 'justify-center px-0' : 'justify-between px-3'} py-2.5 text-sm rounded-xl transition-colors duration-150 cursor-pointer ${
        indent ? 'pl-9' : ''
      } ${
        isActive
          ? 'bg-gradient-to-r from-brand-700 to-brand-600 text-white font-semibold shadow-brand-lg'
          : 'text-slate-600 font-medium hover:text-brand-800 hover:bg-brand-50/70'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className={`shrink-0 transition-colors ${isActive ? 'text-white' : 'text-slate-500 group-hover:text-brand-700'}`}>{icon}</span>
        {!collapsed && <span className="truncate">{label}</span>}
      </div>
      {!collapsed && badge}
    </button>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  lowStockCount = 0,
  draftRecipeCount = 0,
  onClose,
  collapsed = false,
  onExpand
}) => {
  const { currentUser: authUser, logout } = useAuth();

  const currentUser = authUser || {
    id: 'usr-guest',
    name: 'Guest',
    email: '',
    role: 'Admin' as const,
    avatar: 'GU'
  };

  const supPerm = PermissionService.getSupplierPermission(currentUser.role);
  const custPerm = PermissionService.getCustomerPermission(currentUser.role);
  const enqPerm = PermissionService.getEnquiryPermission(currentUser.role);
  const soPerm = PermissionService.getSalesOrderPermission(currentUser.role);
  const rmPerm = PermissionService.getRawMaterialPermission(currentUser.role);
  const receiptPerm = PermissionService.getRawMaterialReceiptPermission(currentUser.role);
  const grPerm = PermissionService.getGradePermission(currentUser.role);
  const rcPerm = PermissionService.getRecipePermission(currentUser.role);
  const batchPerm = PermissionService.getBatchPermission(currentUser.role);
  const stockPerm = PermissionService.getStockPermission(currentUser.role);
  const dispatchPerm = PermissionService.getDispatchPermission(currentUser.role);
  const canMasters = PermissionService.canAccessMasters(currentUser.role);

  const sidebarContainerRef = useRef<HTMLDivElement>(null);

  return (
    <NavContext.Provider value={{ activeTab, onSelectTab, collapsed }}>
    <aside className={`relative w-full ${collapsed ? 'md:w-sidebar-rail' : 'md:w-sidebar'} bg-white border-r border-slate-200/80 flex flex-col h-full select-none shrink-0 overflow-hidden`}>
      {/* soft blue wave behind the user card (decorative) */}
      <svg
        className="pointer-events-none absolute bottom-0 left-0 w-full h-40 text-brand-100/60"
        viewBox="0 0 264 160"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0 160 L0 90 C 70 70, 170 40, 264 0 L264 160 Z" fill="currentColor" />
      </svg>
      {/* Brand Header */}
      {collapsed ? (
        <div className="relative h-20 flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={onExpand}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
            title="Expand sidebar (Ctrl+B)"
            aria-label="Expand navigation"
          >
            <PanelLeftOpen className="w-5 h-5" />
          </button>
        </div>
      ) : (
      <div className="relative h-20 px-4 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/logo.png"
            alt="Jay Polymer & Machinery"
            className="h-11 w-auto max-w-[170px] object-contain block"
          />
          <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-[11px] font-medium text-slate-500">v1.0</span>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
            title="Collapse sidebar (Ctrl+B)"
            aria-label="Close navigation"
          >
            <ChevronLeft className="w-[18px] h-[18px]" />
          </button>
        )}
      </div>
      )}

      {/* Nav List */}
      <div
        ref={sidebarContainerRef}
        className={`relative flex-1 overflow-y-auto ${collapsed ? 'px-3' : 'px-3'} py-3 space-y-1 scrollbar-thin`}
      >
        {/* Pinned Dashboard */}
        <div>
          <NavItem
            tab="dashboard"
            icon={<LayoutDashboard className="w-[18px] h-[18px]" />}
            label="Dashboard"
          />
        </div>

        {/* Section: MATERIALS & RECIPES (Moved outside of Master Data for 1-click access) */}
        {(supPerm.canView || rmPerm.canView || receiptPerm.canView || grPerm.canView || rcPerm.canView) && (
          <div className="pt-3">
            {collapsed ? (
              <div className="mx-2 mb-2 border-t border-slate-200" aria-hidden="true" />
            ) : (
              <div className="px-3 pb-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Materials &amp; Recipes
              </div>
            )}
            <div className="space-y-0.5">
              {supPerm.canView && (
                <NavItem
                  tab="suppliers"
                  icon={<Building2 className="w-[18px] h-[18px]" />}
                  label="Supplier Management"
                />
              )}
              {rmPerm.canView && (
                <NavItem
                  tab="raw-materials"
                  icon={<Boxes className="w-[18px] h-[18px]" />}
                  label="Stock"
                />
              )}
              {receiptPerm.canView && (
                <NavItem
                  tab="rm-receipts"
                  icon={<PackageCheck className="w-[18px] h-[18px]" />}
                  label="Material Receipts"
                />
              )}
              {grPerm.canView && (
                <NavItem
                  tab="grades"
                  icon={<Layers className="w-[18px] h-[18px]" />}
                  label="Grades Catalog"
                />
              )}
              {rcPerm.canView && (
                <NavItem
                  tab="grade-recipes"
                  icon={<FlaskConical className="w-[18px] h-[18px]" />}
                  label="Grade Recipes"
                />
              )}
            </div>
          </div>
        )}

        {/* Section: CUSTOMER & SALES */}
        {(custPerm.canView || enqPerm.canView || soPerm.canView) && (
          <div className="pt-3">
            {collapsed ? (
              <div className="mx-2 mb-2 border-t border-slate-200" aria-hidden="true" />
            ) : (
              <div className="px-3 pb-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Customer &amp; Sales
              </div>
            )}
            <div className="space-y-0.5">
              {custPerm.canView && (
                <NavItem tab="customers" icon={<Users className="w-[18px] h-[18px]" />} label="Customers" />
              )}
              {enqPerm.canView && (
                <NavItem
                  tab="enquiries"
                  icon={<FileQuestion className="w-[18px] h-[18px]" />}
                  label="Enquiries"
                />
              )}
              {soPerm.canView && (
                <NavItem
                  tab="sales-orders"
                  icon={<ShoppingCart className="w-[18px] h-[18px]" />}
                  label="Sales Orders"
                />
              )}
            </div>
          </div>
        )}

        {/* Section: PRODUCTION & LOGISTICS */}
        {(batchPerm.canView || stockPerm.canView || dispatchPerm.canView) && (
          <div className="pt-3">
            {collapsed ? (
              <div className="mx-2 mb-2 border-t border-slate-200" aria-hidden="true" />
            ) : (
              <div className="px-3 pb-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Production &amp; Logistics
              </div>
            )}
            <div className="space-y-0.5">
              {batchPerm.canView && (
                <NavItem
                  tab="batches"
                  icon={<Factory className="w-[18px] h-[18px]" />}
                  label="Production (Batches)"
                />
              )}
              {batchPerm.canView && batchPerm.canIssueMaterial && (
                <NavItem tab="material-issue" icon={<PackageOpen className="w-[18px] h-[18px]" />} label="Material Issue" />
              )}
              {stockPerm.canView && (
                <NavItem tab="grade-stock" icon={<Package className="w-[18px] h-[18px]" />} label="FG Stock &amp; Waste" />
              )}
              {dispatchPerm.canView && (
                <NavItem tab="dispatches" icon={<Truck className="w-[18px] h-[18px]" />} label="Dispatch Management" />
              )}
            </div>
          </div>
        )}

        {/* Section: ADMIN (Supporting Reference Masters, Users & Audit) */}
        {canMasters && (
          <div className="pt-3">
            {collapsed ? (
              <div className="mx-2 mb-2 border-t border-slate-200" aria-hidden="true" />
            ) : (
              <div className="px-3 pb-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Admin &amp; Configuration
              </div>
            )}
            <div className="space-y-0.5">
              <NavItem
                tab="users"
                icon={<UserCog className="w-[18px] h-[18px]" />}
                label="User Management"
              />
              <NavItem
                tab="master-data"
                icon={<Database className="w-[18px] h-[18px]" />}
                label="Master Data"
              />
              <NavItem tab="audit-trail" icon={<History className="w-[18px] h-[18px]" />} label="Audit Trail" />
            </div>
          </div>
        )}
      </div>

      {/* User Footer */}
      {collapsed ? (
        <div className="relative p-3 flex flex-col items-center gap-2">
          <div
            className="w-9 h-9 rounded-full bg-brand-100 text-brand-800 flex items-center justify-center font-semibold text-xs"
            title={`${currentUser.name} (${currentUser.role})`}
          >
            {currentUser.avatar || currentUser.name.slice(0, 2).toUpperCase()}
          </div>
          {authUser && (
            <button
              type="button"
              onClick={logout}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="w-[18px] h-[18px]" />
            </button>
          )}
        </div>
      ) : (
      <div className="relative p-3">
        <div className="flex items-center gap-3 px-3 py-3 rounded-2xl border border-slate-200/80 bg-white/95 backdrop-blur shadow-md">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand-50 to-brand-100 text-brand-800 ring-1 ring-brand-200/70 flex items-center justify-center font-semibold text-sm shrink-0">
            {currentUser.avatar || currentUser.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-sm font-semibold text-slate-800 truncate" title={currentUser.name}>
              {currentUser.name}
            </p>
            <div className="flex items-center gap-1 mt-0.5">
              <ShieldCheck className="w-3 h-3 text-slate-400 shrink-0" />
              <p className="text-xs text-slate-500 truncate">{currentUser.role}</p>
            </div>
          </div>
          {authUser && (
            <button
              type="button"
              onClick={logout}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition shrink-0 cursor-pointer"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="w-[18px] h-[18px]" />
            </button>
          )}
        </div>
      </div>
      )}
    </aside>
    </NavContext.Provider>
  );
};
