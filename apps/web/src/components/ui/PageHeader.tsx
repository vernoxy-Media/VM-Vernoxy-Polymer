import React from 'react';
import {
  ChevronRight,
  Home,
  Building2,
  Boxes,
  PackageCheck,
  PackageOpen,
  Layers,
  FlaskConical,
  Users,
  FileQuestion,
  ShoppingCart,
  Factory,
  Package,
  Truck,
  History,
  Tags,
  Warehouse,
  Ruler,
  Recycle,
  Calculator,
  ShieldCheck,
  KeyRound,
  UserCog,
  type LucideIcon
} from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
  active?: boolean;
}

interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  badge?: React.ReactNode;
  /** Icon in the tile beside the title. Left out: picked from the title (same icons as the sidebar). */
  icon?: LucideIcon;
  /** Pellet illustration on wide screens. Defaults to on. */
  illustration?: boolean;
}

// Same icons the sidebar uses for each screen, so the header and the menu match
const TITLE_ICONS: Record<string, LucideIcon> = {
  'Supplier Management': Building2,
  'Stock Management': Boxes,
  'Raw Material': Boxes,
  'Raw Material Receipts (Inward)': PackageCheck,
  'Grade Management': Layers,
  'Grade Recipe Management': FlaskConical,
  'Recipe Formulation Calculator': Calculator,
  'Customer Management': Users,
  'Enquiry Management': FileQuestion,
  'Sales Order Management': ShoppingCart,
  'Batch / Work Order Management': Factory,
  'Material Issue': PackageOpen,
  'Grade Stock & Waste Management': Package,
  'Dispatch Management': Truck,
  'Security & System Audit Trail': History,
  'Grade Category': Tags,
  'Raw Material Category': Tags,
  'Storage Locations': Warehouse,
  'Unit of Measurement': Ruler,
  'Waste Reasons Master': Recycle,
  'Permission Matrix': ShieldCheck,
  'Role Master': KeyRound,
  'User Management': UserCog
};

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  breadcrumbs = [],
  actions,
  badge,
  icon,
  illustration = true
}) => {
  const Icon = icon ?? TITLE_ICONS[title];

  return (
    <div className="relative mb-6">
      <div className="relative">
      {/* Breadcrumbs */}
      {breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm font-medium text-slate-500 mb-2 overflow-x-auto no-scrollbar whitespace-nowrap py-0.5">
          <span className="flex items-center gap-1.5 hover:text-slate-800 transition shrink-0">
            <Home className="w-4 h-4 text-slate-400" />
            <span>ERP</span>
          </span>
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={idx}>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              {crumb.onClick ? (
                <button
                  onClick={crumb.onClick}
                  className={`hover:text-brand-700 transition shrink-0 cursor-pointer ${
                    crumb.active ? 'font-semibold text-slate-800' : 'text-slate-500'
                  }`}
                >
                  {crumb.label}
                </button>
              ) : (
                <span className={`shrink-0 ${crumb.active ? 'font-semibold text-slate-800' : 'text-slate-500'}`}>
                  {crumb.label}
                </span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 sm:gap-4">
        <div className="flex items-start gap-4 min-w-0">
          {Icon && (
            <div
              className="hidden sm:flex w-14 h-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-brand-100/70 text-brand-700 ring-1 ring-brand-100 shadow-2xs"
              aria-hidden="true"
            >
              <Icon className="w-7 h-7" strokeWidth={1.75} />
            </div>
          )}

          <div className="min-w-0">
            {/* Title & Badge */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <h1 className="text-2xl md:text-[28px] md:leading-9 font-semibold text-slate-900 tracking-tight">
                {title}
              </h1>
              {badge}
            </div>

            {/* Description */}
            {description && (
              <p className="text-sm text-slate-500 mt-1 max-w-3xl leading-relaxed">
                {description}
              </p>
            )}
          </div>
        </div>

        {(actions || illustration) && (
          <div className="flex items-center justify-end gap-4 self-start md:self-auto w-full sm:w-auto md:shrink-0">
            {illustration && (
              // Pellet photo (public/pellets-hero.png: transparent background, sitting on glass: a reflection under each
              // pellet and a soft shadow, baked into the file; 1300px wide so it stays sharp on high-DPI screens). The
              // negative bottom margin takes back the height of that reflection, so the header is no taller. Sizes step
              // up with the screen. The group never shrinks, so a long description wraps instead of running under it.
              <img
                src="/pellets-hero.png"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="hidden min-[1100px]:block shrink-0 w-[12rem] min-[1280px]:w-[16rem] min-[1400px]:w-[20.5rem] min-[1536px]:w-[22rem] -mb-1 min-[1280px]:-mb-2 min-[1400px]:-mb-2.5 h-auto pointer-events-none select-none"
              />
            )}
            {/* Action Buttons. With the picture on (wide screens) this is a fixed-width slot, so the picture
                sits at the same place on every screen whatever buttons the screen has (or none). */}
            {(actions || illustration) && (
              <div
                className={`flex flex-wrap items-center sm:justify-end gap-2 w-full sm:w-auto shrink-0 [&_button.h-9]:h-11 [&_button.h-9]:px-5 [&_button.h-9]:rounded-xl [&_button.h-9]:font-semibold [&_button.bg-brand-700]:bg-gradient-to-b [&_button.bg-brand-700]:from-brand-600 [&_button.bg-brand-700]:to-brand-800 [&_button.bg-brand-700]:shadow-[0_6px_14px_-5px_rgb(37_99_235/0.4)] [&_button.bg-brand-700]:hover:brightness-110 ${
                  illustration ? 'xl:min-w-[15rem] min-[1400px]:min-w-[16rem]' : ''
                } ${actions ? '' : 'hidden min-[1100px]:flex'}`}
              >
                {actions}
              </div>
            )}
          </div>
        )}
      </div>
      </div>
    </div>
  );
};
