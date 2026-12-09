import React from 'react';
import { Menu, AlertTriangle, LogOut, Trash2, ChevronDown } from 'lucide-react';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { useErp } from '../../context/ErpContext';

interface TopbarProps {
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
  lowStockCount?: number;
}

export const Topbar: React.FC<TopbarProps> = ({
  onToggleSidebar,
  isSidebarOpen = true,
  lowStockCount = 0
}) => {
  const { currentUser, logout } = useAuth();
  const { flushAllTestData } = useErp();
  const [isFlushConfirmOpen, setIsFlushConfirmOpen] = React.useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = React.useState(false);
  const userMenuRef = React.useRef<HTMLDivElement>(null);

  // Close the user menu on outside click or Escape
  React.useEffect(() => {
    if (!isUserMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsUserMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isUserMenuOpen]);

  const initials = currentUser ? currentUser.avatar || currentUser.name.slice(0, 2).toUpperCase() : '';

  return (
    <>
      <header className="h-16 bg-white/80 backdrop-blur-md border-b border-slate-200/70 px-4 sm:px-6 lg:px-8 flex items-center justify-between shrink-0 sticky top-0 z-30 gap-3 min-w-0">
        <div className="flex items-center gap-3 shrink-0 min-w-0">
          {/* Navigation toggle: always on mobile, and on desktop when the sidebar is collapsed */}
          {onToggleSidebar && (
            <button
              onClick={onToggleSidebar}
              className={`p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer shrink-0 flex items-center justify-center min-w-[36px] min-h-[36px] ${
                'md:hidden' /* desktop uses the sidebar rail's own expand button */
              }`}
              title="Toggle navigation (Ctrl+B)"
              aria-label="Toggle navigation drawer"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          <img
            src="/logo.png"
            alt="Vernoxy Polymers"
            className={`h-7 w-auto object-contain ${isSidebarOpen ? 'block md:hidden' : 'block'}`}
          />

          <span className="hidden lg:inline text-lg font-normal text-slate-700 tracking-tight whitespace-nowrap">
            Vernoxy Polymers <span className="font-semibold text-slate-900">Operations Hub</span>
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Low stock alert */}
          {lowStockCount > 0 && (
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-full text-xs font-semibold shrink-0 whitespace-nowrap shadow-2xs"
              title={`${lowStockCount} materials need reordering`}
              role="status"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span className="tabular-nums">{lowStockCount}</span>
              <span className="hidden sm:inline">low stock</span>
            </div>
          )}

          {/* User menu */}
          {currentUser && (
            <div className="relative sm:pl-3 sm:border-l sm:border-slate-200" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setIsUserMenuOpen((open) => !open)}
                className="flex items-center gap-2 pl-1 pr-1.5 sm:pr-2 py-1 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                aria-haspopup="menu"
                aria-expanded={isUserMenuOpen}
                aria-label="Account menu"
              >
                <span className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-50 to-brand-100 text-brand-800 ring-1 ring-brand-200/70 flex items-center justify-center font-semibold text-xs shrink-0">
                  {initials}
                </span>
                <span className="hidden sm:flex flex-col text-left leading-tight max-w-[150px]">
                  <span className="text-sm font-semibold text-slate-800 truncate" title={currentUser.name}>
                    {currentUser.name}
                  </span>
                  <span className="text-xs text-slate-500 truncate">{currentUser.role}</span>
                </span>
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isUserMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40"
                >
                  <div className="px-3.5 py-2 border-b border-slate-100 mb-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">{currentUser.name}</p>
                    {currentUser.email && <p className="text-xs text-slate-500 truncate">{currentUser.email}</p>}
                  </div>

                  {/* Admin-only testing tool: erase all data */}
                  {currentUser.role === 'Admin' && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        setIsFlushConfirmOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
                      title="Admin only: erase ALL data (masters, materials, grades, orders, batches, stock) from this app and the database"
                    >
                      <Trash2 className="w-4 h-4 text-slate-400" />
                      Flush Test Data
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-rose-700 hover:bg-rose-50 cursor-pointer"
                    title="Sign out of Vernoxy Polymers ERP"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <ConfirmDialog
        isOpen={isFlushConfirmOpen}
        onClose={() => setIsFlushConfirmOpen(false)}
        onConfirm={() => {
          flushAllTestData();
          setIsFlushConfirmOpen(false);
        }}
        title="Flush All Test Data?"
        message="This ERASES EVERYTHING: all Batches, Sales Orders, Enquiries, Dispatches, Receipts, Waste Records, stock ledgers AND the master data (Raw Materials, Grades, Recipes, Customers, Units, Categories) AND all users except admin@jaypolymers.com, in this app and in the connected database. It cannot be undone. Only use it on a test system."
        confirmLabel="Yes, Flush Data"
        cancelLabel="Cancel"
        variant="danger"
      />
    </>
  );
};
