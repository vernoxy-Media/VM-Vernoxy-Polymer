import React, { useState, useEffect } from 'react';
import { Sidebar, ActiveTab } from './Sidebar';
import { Topbar } from './Topbar';
import { useErp } from '../../context/ErpContext';
import { StockStatusService } from '../../lib/domainServices';
import {
  LayoutDashboard,
  ShoppingCart,
  Factory,
  Boxes,
  Menu
} from 'lucide-react';

interface AppShellProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  children
}) => {
  const { rawMaterials, recipes } = useErp();
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('jp_sidebar_open');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth < 768);

  // Monitor resize for mobile/desktop breakpoint
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Keyboard shortcut Ctrl+B / Cmd+B to toggle drawer, Escape to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        if (window.innerWidth < 768) {
          setIsMobileMenuOpen((prev) => !prev);
        } else {
          setIsDesktopSidebarOpen((prev) => {
            const next = !prev;
            try {
              localStorage.setItem('jp_sidebar_open', String(next));
            } catch {}
            return next;
          });
        }
      }
      if (e.key === 'Escape' && isMobileMenuOpen) {
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileMenuOpen]);

  const handleToggleSidebar = () => {
    if (window.innerWidth < 768) {
      setIsMobileMenuOpen((prev) => !prev);
    } else {
      setIsDesktopSidebarOpen((prev) => {
        const next = !prev;
        try {
          localStorage.setItem('jp_sidebar_open', String(next));
        } catch {}
        return next;
      });
    }
  };

  // Compute low stock alerts
  const lowStockCount = rawMaterials.filter((m) => {
    const status = StockStatusService.getStatus(m.availableStock, m.reorderLevel);
    return status === 'Low Stock' || status === 'Out of Stock';
  }).length;

  const draftRecipeCount = recipes.filter((r) => r.status === 'Draft').length;

  const isCurrentOpen = isMobile ? isMobileMenuOpen : isDesktopSidebarOpen;

  return (
    <div className="flex h-screen w-full bg-canvas overflow-hidden text-slate-900 font-sans">
      {/* Desktop sidebar: full width when open, icon-only rail when collapsed */}
      <div
        className={`hidden md:block h-full shrink-0 transition-all duration-300 ease-in-out overflow-hidden ${
          isDesktopSidebarOpen ? 'w-sidebar' : 'w-sidebar-rail'
        }`}
      >
        <div className={`${isDesktopSidebarOpen ? 'w-sidebar' : 'w-sidebar-rail'} h-full`}>
          <Sidebar
            activeTab={activeTab}
            onSelectTab={onSelectTab}
            lowStockCount={lowStockCount}
            draftRecipeCount={draftRecipeCount}
            collapsed={!isDesktopSidebarOpen}
            onExpand={() => {
              setIsDesktopSidebarOpen(true);
              try {
                localStorage.setItem('jp_sidebar_open', 'true');
              } catch {}
            }}
            onClose={() => {
              setIsDesktopSidebarOpen(false);
              try {
                localStorage.setItem('jp_sidebar_open', 'false');
              } catch {}
            }}
          />
        </div>
      </div>

      {/* Mobile Drawer Sidebar */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex animate-in fade-in duration-200">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <div className="relative w-80 max-w-[85vw] bg-white h-full z-10 shadow-2xl flex flex-col animate-in slide-in-from-left duration-250">
            <Sidebar
              activeTab={activeTab}
              onSelectTab={(tab) => {
                onSelectTab(tab);
                setIsMobileMenuOpen(false);
              }}
              lowStockCount={lowStockCount}
              draftRecipeCount={draftRecipeCount}
              onClose={() => setIsMobileMenuOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
        <Topbar
          onToggleSidebar={handleToggleSidebar}
          isSidebarOpen={isCurrentOpen}
          lowStockCount={lowStockCount}
        />

        <main className="relative flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-6 pb-24 md:pb-8 min-w-0 touch-scroll bg-canvas">
          {/* Clean white-to-canvas top wash + right-corner curved waves (wide screens) so the hero never shows a seam on any monitor width */}
          <div
            className="pointer-events-none absolute top-0 left-0 right-0 h-[280px] bg-gradient-to-b from-[#fafcff] via-[#f7f9fd]/80 to-transparent"
            aria-hidden="true"
          />
          <svg
            className="pointer-events-none absolute top-0 right-0 hidden min-[1100px]:block w-[42%] max-w-[660px] h-[360px] [mask-image:linear-gradient(to_right,transparent_0%,black_12%),linear-gradient(to_bottom,black_74%,transparent_100%)] [mask-composite:intersect] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_12%),linear-gradient(to_bottom,black_74%,transparent_100%)] [-webkit-mask-composite:source-in]"
            viewBox="0 0 800 360"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="shell-hero-wave1" x1="0.1" y1="0" x2="0.48" y2="0.72">
                <stop offset="0" stopColor="#d8e4fd" stopOpacity="0.92" />
                <stop offset="0.4" stopColor="#eaf1ff" stopOpacity="0.9" />
                <stop offset="0.82" stopColor="#f7faff" stopOpacity="0.98" />
                <stop offset="1" stopColor="#fafcff" stopOpacity="1" />
              </linearGradient>
              <linearGradient id="shell-hero-wave2" x1="0.12" y1="0.05" x2="0.68" y2="0.95">
                <stop offset="0" stopColor="#d8e4fd" stopOpacity="0.9" />
                <stop offset="0.45" stopColor="#e8f0fe" stopOpacity="0.72" />
                <stop offset="1" stopColor="#f5f7fb" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M 250 320 C 370 205, 540 70, 800 12 L 800 360 L 250 360 Z" fill="url(#shell-hero-wave1)" />
            <path d="M 190 360 C 340 275, 530 195, 800 168 L 800 360 L 190 360 Z" fill="url(#shell-hero-wave2)" />
          </svg>
          <svg
            className="pointer-events-none fixed bottom-0 right-0 hidden min-[1100px]:block w-[32%] max-w-[480px] h-[220px] [mask-image:linear-gradient(to_right,transparent_0%,black_25%),linear-gradient(to_top,black_65%,transparent_100%)] [mask-composite:intersect] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,black_25%),linear-gradient(to_top,black_65%,transparent_100%)] [-webkit-mask-composite:source-in]"
            viewBox="0 0 600 260"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="shell-bottom-wave" x1="0" y1="0.2" x2="1" y2="1">
                <stop offset="0" stopColor="#e6eefe" stopOpacity="0.55" />
                <stop offset="1" stopColor="#dce7fd" stopOpacity="0.85" />
              </linearGradient>
            </defs>
            <path d="M 80 260 C 240 215, 420 125, 600 20 L 600 260 Z" fill="url(#shell-bottom-wave)" />
          </svg>
          <div className="relative max-w-page mx-auto w-full min-w-0">{children}</div>
        </main>

        {/* Mobile Sticky Bottom Navigation Bar */}
        <nav 
          aria-label="Mobile quick navigation" 
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 px-2 py-1 flex items-center justify-around safe-area-bottom"
        >
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition min-w-[56px] cursor-pointer ${
              activeTab === 'dashboard'
                ? 'text-brand-700 font-semibold'
                : 'text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            <LayoutDashboard className="w-5 h-5 mb-0.5" />
            <span className="text-xs tracking-tight">Home</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('sales-orders')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition min-w-[56px] cursor-pointer ${
              ['sales-orders', 'customers', 'enquiries'].includes(activeTab)
                ? 'text-brand-700 font-semibold'
                : 'text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            <ShoppingCart className="w-5 h-5 mb-0.5" />
            <span className="text-xs tracking-tight">Sales</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('batches')}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition min-w-[56px] cursor-pointer ${
              activeTab === 'batches'
                ? 'text-brand-700 font-semibold'
                : 'text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            <Factory className="w-5 h-5 mb-0.5" />
            <span className="text-xs tracking-tight">Batches</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('master-data')}
            className={`relative flex flex-col items-center justify-center py-1 px-2 rounded-lg transition min-w-[56px] cursor-pointer ${
              ['master-data', 'raw-materials', 'grades', 'grade-recipes', 'recipe-calculator', 'suppliers'].includes(activeTab)
                ? 'text-brand-700 font-semibold'
                : 'text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            <Boxes className="w-5 h-5 mb-0.5" />
            <span className="text-xs tracking-tight">Masters</span>
            {lowStockCount > 0 && (
              <span className="absolute top-1 right-3 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white"></span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg transition min-w-[56px] cursor-pointer ${
              isMobileMenuOpen
                ? 'text-brand-700 font-semibold'
                : 'text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            <Menu className="w-5 h-5 mb-0.5" />
            <span className="text-xs tracking-tight">All Tabs</span>
          </button>
        </nav>
      </div>
    </div>
  );
};
