import React, { useMemo } from 'react';
import {
  Boxes,
  Layers,
  FlaskConical,
  Calculator,
  AlertTriangle,
  ArrowUpRight,
  ShieldAlert,
  Clock,
  ShoppingCart,
  Factory,
  Package,
  Sparkles,
  Calendar,
  FileQuestion,
  Truck,
  CheckCircle2,
  PackageCheck} from 'lucide-react';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatQuantity, formatDate, StockStatusService, localDateString, todayLocal } from '../../lib/domainServices';
import { ActiveTab } from '../../components/layout/Sidebar';

interface DashboardViewProps {
  onNavigate: (tab: ActiveTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const {
    rawMaterials,
    grades,
    unitsMap,
    enquiries,
    salesOrders,
    batches,
    gradeStockLedger
  } = useErp();

  const { currentUser } = useAuth();
  const today = useMemo(() => todayLocal(), []);
  const in3Days = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return localDateString(d);
  }, []);

  // 1. Raw Material Stock Status
  const lowStockMaterials = useMemo(() => {
    return rawMaterials.filter((m) => {
      const status = StockStatusService.getStatus(m.availableStock, m.reorderLevel);
      return status === 'Low Stock' || status === 'Out of Stock';
    });
  }, [rawMaterials]);

  const zeroStockMaterials = useMemo(
    () => rawMaterials.filter((m) => m.availableStock <= 0),
    [rawMaterials]
  );

  // 2. Grade Finished Goods Stock
  const gradeStockMap = useMemo(() => {
    const map = new Map<string, { total: number; customerStock: number; generalStock: number }>();
    grades.forEach((g) => {
      map.set(g.id, { total: 0, customerStock: 0, generalStock: 0 });
    });

    const segments = new Map<string, number>();
    gradeStockLedger.forEach((entry) => {
      const key = `${entry.gradeId}__${entry.customerName}`;
      if (!segments.has(key)) {
        segments.set(key, entry.balanceAfter);
      }
    });

    segments.forEach((balance, key) => {
      const [gradeId, customerName] = key.split('__');
      const cur = map.get(gradeId);
      if (cur) {
        cur.total += balance;
        if (customerName === 'General Stock') {
          cur.generalStock += balance;
        } else {
          cur.customerStock += balance;
        }
      }
    });

    return map;
  }, [grades, gradeStockLedger]);

  const lowStockGrades = useMemo(() => {
    return grades.filter((g) => {
      const stock = gradeStockMap.get(g.id)?.total || 0;
      return stock <= 0;
    });
  }, [grades, gradeStockMap]);

  // 3. Enquiries by Stage & Follow-ups due today
  const openEnquiries = useMemo(
    () => enquiries.filter((e) => e.stage !== 'Won' && e.stage !== 'Lost'),
    [enquiries]
  );

  const followupsToday = useMemo(() => {
    return enquiries.filter(
      (e) => e.followUpDate && e.followUpDate <= today && e.stage !== 'Won' && e.stage !== 'Lost'
    );
  }, [enquiries, today]);

  // 4. Sales Orders & Deliveries
  const openSalesOrders = useMemo(
    () => salesOrders.filter((s) => s.status !== 'Completed' && s.status !== 'Cancelled'),
    [salesOrders]
  );

  const ordersDueSoon = useMemo(() => {
    return openSalesOrders.filter(
      (s) => s.deliveryDate && s.deliveryDate <= in3Days
    );
  }, [openSalesOrders, in3Days]);

  const ordersWithPendingQty = useMemo(() => {
    return openSalesOrders.filter((s) => s.items.some((i) => i.pendingQty > 0));
  }, [openSalesOrders]);

  // 5. Batches in Production
  const batchesInProgress = useMemo(
    () => batches.filter((b) => b.status === 'In Progress'),
    [batches]
  );
  const batchesPlanned = useMemo(
    () => batches.filter((b) => b.status === 'Planned'),
    [batches]
  );
  // Short = by today's stock, not the result saved on the batch. Same rule as the batch form:
  // free stock = available - reserved, and a Planned batch may use what it has reserved itself.
  const batchesWithShortage = useMemo(() => {
    const materials = new Map(rawMaterials.map((m) => [m.id, m]));
    return batches.filter(
      (b) =>
        (b.status === 'Draft' || b.status === 'Planned') &&
        b.rawMaterials.some((line) => {
          const m = materials.get(line.rawMaterialId);
          const free = m ? m.availableStock - m.reservedQty : 0;
          const ownReservation = b.status === 'Planned' ? line.finalRequiredQty : 0;
          return line.finalRequiredQty > free + ownReservation + 1e-9;
        })
    );
  }, [batches, rawMaterials]);

  // ---- Presentation-only summaries (all derived from the live ERP data above) ----
  const firstName = (currentUser?.name || '').split(' ')[0] || 'there';
  const greeting = (() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  })();
  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const stockHealth = useMemo(() => {
    const counts = { 'In Stock': 0, 'Low Stock': 0, 'Out of Stock': 0 } as Record<string, number>;
    rawMaterials.forEach((m) => {
      const s = StockStatusService.getStatus(m.availableStock, m.reorderLevel);
      counts[s] = (counts[s] || 0) + 1;
    });
    return [
      { label: 'In Stock', value: counts['In Stock'], color: '#10b981', dot: 'bg-emerald-500' },
      { label: 'Low Stock', value: counts['Low Stock'], color: '#f59e0b', dot: 'bg-amber-500' },
      { label: 'Out of Stock', value: counts['Out of Stock'], color: '#f43f5e', dot: 'bg-rose-500' }
    ];
  }, [rawMaterials]);

  const orderPipeline = useMemo(
    () =>
      [
        { label: 'Open', bar: 'bg-brand-500' },
        { label: 'In Production', bar: 'bg-amber-500' },
        { label: 'Partially Dispatched', bar: 'bg-violet-500' },
        { label: 'Completed', bar: 'bg-emerald-500' },
        { label: 'Cancelled', bar: 'bg-rose-400' }
      ].map((row) => ({ ...row, value: salesOrders.filter((s) => s.status === row.label).length })),
    [salesOrders]
  );

  const productionStatus = useMemo(
    () =>
      [
        { label: 'Draft', bar: 'bg-slate-400' },
        { label: 'Planned', bar: 'bg-brand-500' },
        { label: 'In Progress', bar: 'bg-amber-500' },
        { label: 'Completed', bar: 'bg-emerald-500' },
        { label: 'Cancelled', bar: 'bg-rose-400' }
      ].map((row) => ({ ...row, value: batches.filter((b) => b.status === row.label).length })),
    [batches]
  );

  const quickLinks = (
    [
      { tab: 'raw-materials', label: 'Stock', icon: Boxes, tint: 'bg-brand-50 text-brand-700' },
      { tab: 'rm-receipts', label: 'Receipts', icon: PackageCheck, tint: 'bg-emerald-50 text-emerald-600' },
      { tab: 'grade-recipes', label: 'Recipes', icon: FlaskConical, tint: 'bg-violet-50 text-violet-600' },
      { tab: 'recipe-calculator', label: 'Calculator', icon: Calculator, tint: 'bg-amber-50 text-amber-600' },
      { tab: 'enquiries', label: 'Enquiries', icon: FileQuestion, tint: 'bg-cyan-50 text-cyan-600' },
      { tab: 'sales-orders', label: 'Sales Orders', icon: ShoppingCart, tint: 'bg-brand-50 text-brand-700' },
      { tab: 'batches', label: 'Batches', icon: Factory, tint: 'bg-rose-50 text-rose-600' },
      { tab: 'grade-stock', label: 'FG Stock', icon: Package, tint: 'bg-emerald-50 text-emerald-600' },
      { tab: 'dispatches', label: 'Dispatch', icon: Truck, tint: 'bg-violet-50 text-violet-600' }
    ] as { tab: ActiveTab; label: string; icon: typeof Boxes; tint: string }[]
  ).filter((l) => !currentUser || PermissionService.canAccessTab(currentUser.role, l.tab));

  const kpis: {
    label: string;
    value: number;
    sub: React.ReactNode;
    icon: typeof Boxes;
    tint: string;
    tab: ActiveTab;
    alert?: boolean;
  }[] = [
    {
      label: 'RM Low Stock',
      value: lowStockMaterials.length,
      sub: `${zeroStockMaterials.length} zero stock`,
      icon: AlertTriangle,
      tint: 'bg-amber-50 text-amber-600',
      tab: 'raw-materials',
      alert: lowStockMaterials.length > 0
    },
    {
      label: 'FG Out of Stock',
      value: lowStockGrades.length,
      sub: `of ${grades.length} total grades`,
      icon: Layers,
      tint: 'bg-rose-50 text-rose-600',
      tab: 'grade-stock',
      alert: lowStockGrades.length > 0
    },
    {
      label: 'Open Enquiries',
      value: openEnquiries.length,
      sub: (
        <span className={followupsToday.length > 0 ? 'text-rose-600 font-medium' : ''}>
          {followupsToday.length} follow-up{followupsToday.length === 1 ? '' : 's'} due
        </span>
      ),
      icon: FileQuestion,
      tint: 'bg-cyan-50 text-cyan-600',
      tab: 'enquiries'
    },
    {
      label: 'Open Orders',
      value: openSalesOrders.length,
      sub: (
        <span className={ordersDueSoon.length > 0 ? 'text-amber-600 font-medium' : ''}>
          {ordersDueSoon.length} due within 3 days
        </span>
      ),
      icon: ShoppingCart,
      tint: 'bg-brand-50 text-brand-700',
      tab: 'sales-orders'
    },
    {
      label: 'Active Batches',
      value: batchesInProgress.length,
      sub: `${batchesPlanned.length} planned, ${batchesWithShortage.length} short`,
      icon: Factory,
      tint: 'bg-violet-50 text-violet-600',
      tab: 'batches'
    },
    {
      label: 'Pending Dispatch',
      value: ordersWithPendingQty.length,
      sub: 'orders awaiting goods',
      icon: Truck,
      tint: 'bg-emerald-50 text-emerald-600',
      tab: 'dispatches'
    }
  ];

  const glance = [
    { label: 'Enquiry follow-ups due', value: followupsToday.length, icon: Calendar, tab: 'enquiries' as ActiveTab, warn: followupsToday.length > 0 },
    { label: 'Deliveries due in 3 days', value: ordersDueSoon.length, icon: Clock, tab: 'sales-orders' as ActiveTab, warn: ordersDueSoon.length > 0 },
    { label: 'Materials to reorder', value: lowStockMaterials.length, icon: ShieldAlert, tab: 'raw-materials' as ActiveTab, warn: lowStockMaterials.length > 0 }
  ];

  const stockTotal = stockHealth.reduce((sum, s) => sum + s.value, 0);
  const healthyPct = stockTotal ? Math.round((stockHealth[0].value / stockTotal) * 100) : 0;

  const cardTitle = (icon: React.ReactNode, title: React.ReactNode, action?: { label: string; tab: ActiveTab }) => (
    <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        {icon}
        <h3 className="text-sm font-semibold text-slate-900 truncate">{title}</h3>
      </div>
      {action && (
        <button
          type="button"
          onClick={() => onNavigate(action.tab)}
          className="text-xs font-medium text-brand-700 hover:text-brand-900 flex items-center gap-1 cursor-pointer shrink-0"
        >
          {action.label} <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  const barList = (rows: { label: string; value: number; bar: string }[]) => {
    const max = Math.max(1, ...rows.map((r) => r.value));
    return (
      <div className="px-5 pb-5 space-y-3">
        {rows.map((r) => (
          <div key={r.label}>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-slate-600">{r.label}</span>
              <span className="font-semibold text-slate-900 tabular-nums">{r.value}</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className={`h-full rounded-full ${r.bar}`} style={{ width: `${(r.value / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Greeting hero + today at a glance */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 relative overflow-hidden rounded-xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-white p-6 shadow-xs">
          <Factory className="absolute -right-6 -bottom-8 w-48 h-48 text-brand-100" aria-hidden="true" />
          <div className="relative">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {greeting}, {firstName}!
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Here's what's happening across sales, production and inventory today.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium">
                <Calendar className="w-3.5 h-3.5 text-brand-600" />
                {todayLabel}
              </span>
              {currentUser && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  Signed in as {currentUser.role}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white shadow-xs p-5">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Today at a glance</h3>
          </div>
          <div className="space-y-1">
            {glance.map((g) => (
              <button
                key={g.label}
                type="button"
                onClick={() => onNavigate(g.tab)}
                className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer text-left"
              >
                <span className="flex items-center gap-2.5 text-sm text-slate-600">
                  <g.icon className={`w-4 h-4 ${g.warn ? 'text-amber-500' : 'text-slate-400'}`} />
                  {g.label}
                </span>
                <span
                  className={`min-w-[28px] text-center text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                    g.warn ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {g.value}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpis.map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => onNavigate(k.tab)}
            className={`p-4 rounded-xl border bg-white shadow-xs text-left transition-colors cursor-pointer hover:border-slate-300 ${
              k.alert ? 'border-amber-200' : 'border-slate-200'
            }`}
          >
            <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${k.tint}`}>
              <k.icon className="w-5 h-5" />
            </span>
            <p className="text-xs font-medium text-slate-500 mt-3">{k.label}</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">{k.value}</p>
            <p className="text-xs text-slate-500 mt-1 truncate">{k.sub}</p>
          </button>
        ))}
      </div>

      {/* Analytics: stock health donut, order pipeline, production status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs">
          {cardTitle(<Boxes className="w-4 h-4 text-slate-400" />, 'Raw Material Stock Health', { label: 'Inventory', tab: 'raw-materials' })}
          <div className="px-5 pb-5 flex items-center gap-6">
            <div className="relative w-32 h-32 shrink-0">
              <svg viewBox="0 0 36 36" className="w-32 h-32 -rotate-90" role="img" aria-label={`${healthyPct}% of raw materials in stock`}>
                <circle cx="18" cy="18" r="15.9155" fill="none" stroke="#f1f5f9" strokeWidth="3.2" />
                {(() => {
                  let offset = 0;
                  return stockHealth.map((s) => {
                    const pct = stockTotal ? (s.value / stockTotal) * 100 : 0;
                    const el = (
                      <circle
                        key={s.label}
                        cx="18"
                        cy="18"
                        r="15.9155"
                        fill="none"
                        stroke={s.color}
                        strokeWidth="3.2"
                        strokeDasharray={`${pct} ${100 - pct}`}
                        strokeDashoffset={-offset}
                      />
                    );
                    offset += pct;
                    return el;
                  });
                })()}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold text-slate-900 tabular-nums">{healthyPct}%</span>
                <span className="text-xs text-slate-500">in stock</span>
              </div>
            </div>
            <ul className="space-y-2.5 text-sm flex-1 min-w-0">
              {stockHealth.map((s) => (
                <li key={s.label} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-slate-600">
                    <span className={`w-2.5 h-2.5 rounded-full ${s.dot}`} aria-hidden="true" />
                    {s.label}
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">{s.value}</span>
                </li>
              ))}
              <li className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                <span>Total materials</span>
                <span className="font-semibold text-slate-700 tabular-nums">{stockTotal}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-xs">
          {cardTitle(<ShoppingCart className="w-4 h-4 text-slate-400" />, 'Sales Order Pipeline', { label: 'View Orders', tab: 'sales-orders' })}
          {barList(orderPipeline)}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-xs">
          {cardTitle(<Factory className="w-4 h-4 text-slate-400" />, 'Production Batches', { label: 'View Batches', tab: 'batches' })}
          {barList(productionStatus)}
        </div>
      </div>

      {/* Quick links (only screens this user can open) */}
      {quickLinks.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Quick Links</h3>
          <div className="flex flex-wrap gap-2.5">
            {quickLinks.map((l) => (
              <button
                key={l.tab}
                type="button"
                onClick={() => onNavigate(l.tab)}
                className="inline-flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 transition-colors cursor-pointer text-sm font-medium text-slate-700"
              >
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${l.tint}`}>
                  <l.icon className="w-4 h-4" />
                </span>
                {l.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Operational Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Section A: Today's Follow-ups & Open Enquiries */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-400" />
              <h3 className="text-sm font-semibold text-slate-900">
                Enquiries Requiring Follow-Up ({followupsToday.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('enquiries')}
              className="text-xs font-medium text-brand-700 hover:text-brand-900 flex items-center gap-1 cursor-pointer"
            >
              View All <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {followupsToday.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No customer enquiry follow-ups scheduled for today or overdue.
              </div>
            ) : (
              followupsToday.slice(0, 5).map((e) => {
                const isOverdue = e.followUpDate! < today;
                return (
                  <div key={e.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-brand-800 bg-brand-50 border border-brand-200/60 px-2 py-0.5 rounded">
                          {e.enquiryNo}
                        </span>
                        <span className="font-bold text-sm text-slate-900">{e.customerName}</span>
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                          {e.stage}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Grade: <strong className="text-slate-800">{e.items[0]?.gradeName || 'General'}</strong> • Required Qty:{' '}
                        <strong className="text-slate-800">{formatQuantity(e.items[0]?.requiredQuantity || 0)} {e.items[0]?.unit || 'KG'}</strong>
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded ${
                          isOverdue ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isOverdue ? 'Overdue' : 'Due Today'}
                      </span>
                      <p className="text-xs text-slate-500 mt-1 font-mono">{formatDate(e.followUpDate!)}</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Section B: Orders Due for Delivery Soon */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-400" />
              <h3 className="text-sm font-semibold text-slate-900">
                Sales Orders Due for Delivery ({ordersDueSoon.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('sales-orders')}
              className="text-xs font-medium text-brand-700 hover:text-brand-900 flex items-center gap-1 cursor-pointer"
            >
              View Orders <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {ordersDueSoon.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No open sales orders due within the next 3 days.
              </div>
            ) : (
              ordersDueSoon.slice(0, 5).map((so) => {
                const totalPending = so.items.reduce((sum, i) => sum + i.pendingQty, 0);
                return (
                  <div key={so.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-brand-800 bg-brand-50 border border-brand-200/60 px-2 py-0.5 rounded">
                          {so.salesOrderNo}
                        </span>
                        <span className="font-bold text-sm text-slate-900">{so.customerName}</span>
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                          {so.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Items: {so.items.map((i) => `${i.gradeCode} (${formatQuantity(i.pendingQty)} pending)`).join(', ')}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold font-mono text-emerald-800">
                        Pending: {formatQuantity(totalPending)} {so.items[0]?.unit || 'KG'}
                      </span>
                      <p className="text-xs text-slate-500 mt-1">
                        Due: <strong className="text-slate-800">{formatDate(so.deliveryDate)}</strong>
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Section C: Inventory Shortage Watchlist */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Raw Material Reorder Alerts ({lowStockMaterials.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('raw-materials')}
              className="text-xs font-medium text-brand-700 hover:text-brand-900 flex items-center gap-1 cursor-pointer"
            >
              Inventory <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {lowStockMaterials.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                All raw materials are currently above their minimum reorder levels.
              </div>
            ) : (
              lowStockMaterials.slice(0, 5).map((m) => {
                const status = StockStatusService.getStatus(m.availableStock, m.reorderLevel);
                const unit = unitsMap.get(m.unitId);
                return (
                  <div key={m.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-brand-800 bg-brand-50 border border-brand-200/60 px-2 py-0.5 rounded">
                          {m.code}
                        </span>
                        <span className="font-bold text-sm text-slate-900">{m.name}</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Reorder Level: <strong className="text-slate-800">{formatQuantity(m.reorderLevel)} {unit?.shortCode}</strong> • Location: {m.storageLocation || 'Warehouse'}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-mono font-bold text-slate-900">
                        {formatQuantity(m.availableStock)} {unit?.shortCode}
                      </div>
                      <div className="mt-1">
                        <StatusBadge status={status} size="sm" />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Section D: Batches in Production */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Factory className="w-4 h-4 text-slate-400" />
              <h3 className="text-sm font-semibold text-slate-900">
                Batches in Production ({batchesInProgress.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('batches')}
              className="text-xs font-medium text-brand-700 hover:text-brand-900 flex items-center gap-1 cursor-pointer"
            >
              View Batches <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {batchesInProgress.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No batch work orders currently In Progress.
              </div>
            ) : (
              batchesInProgress.slice(0, 5).map((b) => (
                <div key={b.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs text-brand-800 bg-brand-50 border border-brand-200/60 px-2 py-0.5 rounded">
                        {b.batchNo}
                      </span>
                      <span className="font-bold text-sm text-slate-900">{b.gradeName}</span>
                      <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">
                        {b.batchType}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Target: <strong className="text-slate-800">{b.customerName}</strong> • Start: {formatDate(b.batchDate)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-mono font-bold text-indigo-700">
                      {formatQuantity(b.producedQty)} / {formatQuantity(b.requiredQuantity)} {b.unit}
                    </span>
                    <p className="text-xs text-slate-500 mt-1">
                      Waste: {formatQuantity(b.totalWasteQty)} {b.unit}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
