import React, { useMemo } from 'react';
import { RawMaterial, StockLedgerEntry, UnitOfMeasurement } from '../../types';
import { formatQuantity, StockStatusService } from '../../lib/domainServices';
import { MetricCard } from '../../components/ui/MetricCard';
import { Boxes, Warehouse, AlertTriangle, XCircle, ArrowDownLeft, ArrowUpRight } from 'lucide-react';

interface StockAnalyticsProps {
  materials: RawMaterial[];
  ledger: StockLedgerEntry[];
  unitsMap: Map<string, UnitOfMeasurement>;
  activeStatusFilter: string;
  onStatusFilter: (status: string) => void;
}

/** KPI cards shown above the Stock table. */
export const StockAnalytics: React.FC<StockAnalyticsProps> = ({
  materials,
  ledger,
  unitsMap,
  activeStatusFilter,
  onStatusFilter
}) => {
  const active = useMemo(() => materials.filter((m) => m.status === 'Active'), [materials]);

  // Quantities can only be added up within one unit. Use the unit most materials are stocked in.
  const primaryUnit = useMemo(() => {
    const counts = new Map<string, number>();
    active.forEach((m) => counts.set(m.unitId, (counts.get(m.unitId) || 0) + 1));
    let best = '';
    let bestCount = 0;
    counts.forEach((c, id) => {
      if (c > bestCount) {
        best = id;
        bestCount = c;
      }
    });
    return { id: best, code: unitsMap.get(best)?.shortCode || 'KG', otherUnits: counts.size > 1 };
  }, [active, unitsMap]);

  const stats = useMemo(() => {
    let low = 0;
    let out = 0;
    let onHand = 0;
    let reserved = 0;
    active.forEach((m) => {
      const s = StockStatusService.getStatus(m.availableStock, m.reorderLevel);
      if (s === 'Out of Stock') out++;
      else if (s === 'Low Stock') low++;
      if (m.unitId === primaryUnit.id) {
        onHand += m.availableStock;
        reserved += m.reservedQty;
      }
    });
    const usedCategories = new Set(active.map((m) => m.categoryId)).size;
    return { low, out, onHand, reserved, free: Math.max(onHand - reserved, 0), usedCategories };
  }, [active, primaryUnit.id]);

  // Received vs issued over the last 30 days (opening stock is a one-off setup entry, so it is left out)
  const movement = useMemo(() => {
    const materialUnit = new Map(materials.map((m) => [m.id, m.unitId]));
    const today = new Date();
    const since = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29).getTime();
    let inQty = 0;
    let outQty = 0;
    ledger.forEach((e) => {
      if (e.movementType === 'Opening Stock') return;
      if (materialUnit.get(e.rawMaterialId) !== primaryUnit.id) return;
      const at = new Date(e.createdAt).getTime();
      if (Number.isNaN(at) || at < since) return;
      if (e.quantityDelta > 0) inQty += e.quantityDelta;
      else outQty += -e.quantityDelta;
    });
    return { inQty, outQty, net: inQty - outQty };
  }, [ledger, materials, primaryUnit.id]);

  const selected = (status: string, ring: string) =>
    activeStatusFilter === status ? `ring-2 ${ring} border-transparent` : '';
  const toggleStatus = (status: string) => onStatusFilter(activeStatusFilter === status ? 'ALL' : status);
  const netPrefix = movement.net > 0 ? '+' : movement.net < 0 ? '−' : '';

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
      <MetricCard
        label="Active Materials"
        value={active.length}
        subtext={`${stats.usedCategories} categories${
          materials.length > active.length ? ` · ${materials.length - active.length} inactive` : ''
        }`}
        icon={Boxes}
        variant="primary"
      />

      <MetricCard
        label="Total On Hand"
        value={`${formatQuantity(stats.onHand)} ${primaryUnit.code}`}
        subtext={`Free ${formatQuantity(stats.free)} · Reserved ${formatQuantity(stats.reserved)}`}
        icon={Warehouse}
        variant="primary"
      />

      <MetricCard
        label="Low Stock"
        value={stats.low}
        subtext="At or below reorder level"
        icon={AlertTriangle}
        variant="warning"
        onClick={() => toggleStatus('Low Stock')}
        className={selected('Low Stock', 'ring-amber-400')}
      />

      <MetricCard
        label="Out of Stock"
        value={stats.out}
        subtext="Production at risk"
        icon={XCircle}
        variant="danger"
        onClick={() => toggleStatus('Out of Stock')}
        className={selected('Out of Stock', 'ring-rose-400')}
      />

      <MetricCard
        label="Net Movement · 30d"
        value={`${netPrefix}${formatQuantity(Math.abs(movement.net))} ${primaryUnit.code}`}
        subtext={`In ${formatQuantity(movement.inQty)} · Out ${formatQuantity(movement.outQty)}`}
        icon={movement.net >= 0 ? ArrowDownLeft : ArrowUpRight}
        variant={movement.net >= 0 ? 'primary' : 'default'}
        className="col-span-2 md:col-span-1"
      />
    </div>
  );
};
