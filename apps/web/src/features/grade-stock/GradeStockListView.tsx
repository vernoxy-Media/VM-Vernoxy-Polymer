import React, { useState, useMemo } from 'react';
import { useErp } from '../../context/ErpContext';
import { summarizeGradeLedger, todayLocal } from '../../lib/domainServices';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { PageHeader } from '../../components/ui/PageHeader';
import { DataTable, Column } from '../../components/ui/DataTable';
import { SearchFilterBar, FilterConfig } from '../../components/ui/SearchFilterBar';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { MetricCard } from '../../components/ui/MetricCard';
import { RecordWasteModal } from './RecordWasteModal';
import { GradeStockAdjustmentModal } from './GradeStockAdjustmentModal';
import { GradeStockDetailModal } from './GradeStockDetailModal';
import {
  Boxes,
  Trash2,
  AlertTriangle,
  Eye
} from 'lucide-react';

interface GradeStockRow {
  id: string; // unique key for table
  gradeId: string;
  gradeCode: string;
  gradeName: string;
  categoryName: string;
  customerName?: string;
  unit: string;
  producedQty: number;
  dispatchedQty: number;
  wasteQty: number;
  availableStock: number;
  reorderLevel: number;
  stockStatus: 'In Stock' | 'Low Stock' | 'Out of Stock';
  lastUpdated: string;
}

export const GradeStockListView: React.FC = () => {
  const { currentUser } = useAuth();
  const { grades, gradeCategories, customers, gradeStockLedger, units } = useErp();
  const stockPerm = PermissionService.getStockPermission(currentUser.role);

  // View switch: 'grade-wise' (one row per grade) vs 'customer-wise' (one row per grade & customer)
  const [viewMode, setViewMode] = useState<'grade-wise' | 'customer-wise'>('customer-wise');

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterCustomer, setFilterCustomer] = useState('ALL');
  const [filterStockStatus, setFilterStockStatus] = useState('ALL');

  // Modal states
  const [recordWasteOpen, setRecordWasteOpen] = useState(false);
  const [selectedGradeIdForWaste, setSelectedGradeIdForWaste] = useState<string | undefined>();
  const [selectedCustomerForWaste, setSelectedCustomerForWaste] = useState<string | undefined>();

  const [adjustmentOpen, setAdjustmentOpen] = useState(false);
  const [adjustmentTarget, setAdjustmentTarget] = useState<{
    gradeId: string;
    gradeName: string;
    customerName: string;
    currentAvailable: number;
    unit: string;
  } | null>(null);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedGradeForDetail, setSelectedGradeForDetail] = useState<{
    id: string;
    code: string;
    name: string;
    unit: string;
  } | null>(null);

  // Build row datasets
  const rawRows: GradeStockRow[] = useMemo(() => {
    if (viewMode === 'customer-wise') {
      // Find all unique (gradeId, customerName) combinations
      const combos = new Map<string, { gradeId: string; customerName: string }>();
      gradeStockLedger.forEach((l) => {
        const key = `${l.gradeId}__${l.customerName}`;
        if (!combos.has(key)) {
          combos.set(key, { gradeId: l.gradeId, customerName: l.customerName });
        }
      });

      return Array.from(combos.values()).map(({ gradeId, customerName }) => {
        const grade = grades.find((g) => g.id === gradeId);
        const cat = gradeCategories.find((c) => c.id === grade?.categoryId);
        const gUnit = units.find((u) => u.id === grade?.unitId)?.shortCode || 'KG';

        const matchingLedgers = gradeStockLedger.filter(
          (l) => l.gradeId === gradeId && l.customerName === customerName
        );

        const { produced, dispatched, waste } = summarizeGradeLedger(matchingLedgers);

        const latest = matchingLedgers[0];
        const available = latest ? latest.balanceAfter : 0;
        const reorderLevel = grade?.reorderLevel || 0;

        let stockStatus: 'In Stock' | 'Low Stock' | 'Out of Stock' = 'In Stock';
        if (available <= 0) stockStatus = 'Out of Stock';
        else if (reorderLevel > 0 && available <= reorderLevel) stockStatus = 'Low Stock';

        return {
          id: `${gradeId}__${customerName}`,
          gradeId,
          gradeCode: grade?.code || 'GR',
          gradeName: grade?.name || 'Grade',
          categoryName: cat?.name || 'Polymer',
          customerName,
          unit: gUnit,
          producedQty: produced,
          dispatchedQty: dispatched,
          wasteQty: waste,
          availableStock: available,
          reorderLevel,
          stockStatus,
          lastUpdated: latest ? latest.date : '-'
        };
      });
    } else {
      // Grade-wise view: aggregate across all customers
      return grades.map((g) => {
        const cat = gradeCategories.find((c) => c.id === g.categoryId);
        const gUnit = units.find((u) => u.id === g.unitId)?.shortCode || 'KG';

        // Get latest balance per customer for this grade, then sum
        const custNames = Array.from(
          new Set(gradeStockLedger.filter((l) => l.gradeId === g.id).map((l) => l.customerName))
        );

        let totalAvail = 0;
        let totalProd = 0;
        let totalDisp = 0;
        let totalWaste = 0;
        let lastDate = '-';

        custNames.forEach((cName) => {
          const matching = gradeStockLedger.filter(
            (l) => l.gradeId === g.id && l.customerName === cName
          );
          if (matching.length > 0) {
            totalAvail += matching[0].balanceAfter;
            if (lastDate === '-' || matching[0].date > lastDate) lastDate = matching[0].date;
          }
          const sum = summarizeGradeLedger(matching);
          totalProd += sum.produced;
          totalDisp += sum.dispatched;
          totalWaste += sum.waste;
        });

        const reorderLevel = g.reorderLevel || 0;
        let stockStatus: 'In Stock' | 'Low Stock' | 'Out of Stock' = 'In Stock';
        if (totalAvail <= 0) stockStatus = 'Out of Stock';
        else if (reorderLevel > 0 && totalAvail <= reorderLevel) stockStatus = 'Low Stock';

        return {
          id: g.id,
          gradeId: g.id,
          gradeCode: g.code,
          gradeName: g.name,
          categoryName: cat?.name || 'Polymer',
          unit: gUnit,
          producedQty: totalProd,
          dispatchedQty: totalDisp,
          wasteQty: totalWaste,
          availableStock: totalAvail,
          reorderLevel,
          stockStatus,
          lastUpdated: lastDate
        };
      });
    }
  }, [viewMode, grades, gradeCategories, units, gradeStockLedger]);

  // Filter rows
  const filteredRows = useMemo(() => {
    return rawRows.filter((row) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCode = row.gradeCode.toLowerCase().includes(q);
        const matchName = row.gradeName.toLowerCase().includes(q);
        const matchCustomer = row.customerName ? row.customerName.toLowerCase().includes(q) : false;
        if (!matchCode && !matchName && !matchCustomer) return false;
      }

      if (filterCategory !== 'ALL' && row.categoryName !== filterCategory) return false;

      if (filterCustomer !== 'ALL' && viewMode === 'customer-wise') {
        if (row.customerName !== filterCustomer) return false;
      }

      if (filterStockStatus !== 'ALL' && row.stockStatus !== filterStockStatus) return false;

      return true;
    });
  }, [rawRows, searchQuery, filterCategory, filterCustomer, filterStockStatus, viewMode]);

  // Overall metrics
  const totalAvailableKg = rawRows.reduce((acc, r) => acc + r.availableStock, 0);
  const lowStockCount = rawRows.filter((r) => r.stockStatus === 'Low Stock').length;
  const outOfStockCount = rawRows.filter((r) => r.stockStatus === 'Out of Stock').length;
  const totalWasteKg = rawRows.reduce((acc, r) => acc + r.wasteQty, 0);

  // Table columns definition
  const columns: Column<GradeStockRow>[] = [
    {
      key: 'gradeName',
      header: 'Grade Code / Name',
      sortable: true,
      render: (item) => (
        <div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setSelectedGradeForDetail({
                id: item.gradeId,
                code: item.gradeCode,
                name: item.gradeName,
                unit: item.unit
              });
              setDetailModalOpen(true);
            }}
            className="font-extrabold text-brand-700 hover:text-brand-900 transition underline underline-offset-2 text-left"
          >
            {item.gradeName}
          </button>
          <p className="font-mono text-xs text-slate-500">{item.gradeCode}</p>
        </div>
      )
    },
    {
      key: 'categoryName',
      header: 'Category',
      sortable: true,
      render: (item) => (
        <span className="text-xs text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg font-medium">
          {item.categoryName}
        </span>
      )
    },
    {
      key: 'customerName',
      header: 'Customer',
      sortable: true,
      render: (item: GradeStockRow) => (
        <span
          className={`text-sm font-semibold ${
            item.customerName === 'General Stock' ? 'text-brand-900 italic' : 'text-slate-900'
          }`}
        >
          {item.customerName || (viewMode === 'grade-wise' ? 'All Customers (Consolidated)' : 'General Stock')}
        </span>
      )
    },
    {
      key: 'unit',
      header: 'Unit',
      sortable: true,
      className: 'text-center',
      render: (item) => (
        <span className="font-mono text-xs text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 font-medium">
          {item.unit}
        </span>
      )
    },
    {
      key: 'producedQty',
      header: 'Produced Qty',
      sortable: true,
      className: 'text-right',
      render: (item) => (
        <span className="font-mono text-sm text-slate-700">
          {item.producedQty}
        </span>
      )
    },
    {
      key: 'dispatchedQty',
      header: 'Dispatched Qty',
      sortable: true,
      className: 'text-right',
      render: (item) => (
        <span className="font-mono text-sm text-slate-700">
          {item.dispatchedQty}
        </span>
      )
    },
    {
      key: 'wasteQty',
      header: 'Waste Qty',
      sortable: true,
      className: 'text-right',
      render: (item) => (
        <span className="font-mono text-xs font-medium text-amber-800">
          {item.wasteQty}
        </span>
      )
    },
    {
      key: 'availableStock',
      header: 'Available Stock',
      sortable: true,
      className: 'text-right',
      render: (item) => (
        <span className="font-mono text-sm font-semibold text-slate-900">
          {item.availableStock}
        </span>
      )
    },
    ...(viewMode === 'grade-wise'
      ? [
          {
            key: 'reorderLevel',
            header: 'Reorder Level',
            sortable: true,
            className: 'text-right',
            render: (item: GradeStockRow) => (
              <span className="font-mono text-sm text-slate-700">
                {item.reorderLevel || '-'}
              </span>
            )
          }
        ]
      : []),
    {
      key: 'stockStatus',
      header: 'Stock Status',
      sortable: true,
      render: (item) => <StatusBadge status={item.stockStatus} size="sm" />
    },
    {
      key: 'lastUpdated',
      header: 'Last Updated',
      sortable: true,
      className: 'text-center',
      render: (item) => (
        <span className="font-mono text-xs text-slate-500">
          {item.lastUpdated || '-'}
        </span>
      )
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-center',
      render: (item) => (
        <div className="flex items-center justify-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => {
              setSelectedGradeForDetail({
                id: item.gradeId,
                code: item.gradeCode,
                name: item.gradeName,
                unit: item.unit
              });
              setDetailModalOpen(true);
            }}
            className="p-1.5 md:p-2 text-slate-500 hover:text-brand-800 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            title="View Details"
          >
            <Eye className="w-4 h-4" />
          </button>

          {stockPerm.canRecordWaste && (
            <button
              type="button"
              onClick={() => {
                setSelectedGradeIdForWaste(item.gradeId);
                setSelectedCustomerForWaste(item.customerName || 'General Stock');
                setRecordWasteOpen(true);
              }}
              className="p-1.5 md:p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
              title="Record Waste"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      )
    }
  ];

  // Filters config
  const filterConfigs: FilterConfig[] = [
    {
      key: 'category',
      label: 'Category',
      value: filterCategory,
      onChange: setFilterCategory,
      options: [
        { label: 'All Categories', value: 'ALL' },
        ...gradeCategories.map((c) => ({ label: c.name, value: c.name }))
      ]
    },
    ...(viewMode === 'customer-wise'
      ? [
          {
            key: 'customer',
            label: 'Customer',
            value: filterCustomer,
            onChange: setFilterCustomer,
            options: [
              { label: 'All Customers', value: 'ALL' },
              { label: 'General Stock', value: 'General Stock' },
              ...customers.map((c) => ({ label: c.name, value: c.name }))
            ]
          }
        ]
      : []),
    {
      key: 'stockStatus',
      label: 'Stock Status',
      value: filterStockStatus,
      onChange: setFilterStockStatus,
      options: [
        { label: 'All Statuses', value: 'ALL' },
        { label: 'In Stock', value: 'In Stock' },
        { label: 'Low Stock', value: 'Low Stock' },
        { label: 'Out of Stock', value: 'Out of Stock' }
      ]
    }
  ];

  const handleResetFilters = () => {
    setSearchQuery('');
    setFilterCategory('ALL');
    setFilterCustomer('ALL');
    setFilterStockStatus('ALL');
  };

  const handleExportCsv = () => {
    const headers = [
      'Grade Code',
      'Grade Name',
      'Category',
      ...(viewMode === 'customer-wise' ? ['Customer'] : []),
      'Produced Qty',
      'Dispatched Qty',
      'Waste Qty',
      'Available Stock',
      'Unit',
      'Status'
    ];
    const rows = filteredRows.map((r) => [
      r.gradeCode,
      `"${r.gradeName.replace(/"/g, '""')}"`,
      r.categoryName,
      ...(viewMode === 'customer-wise' ? [`"${(r.customerName || '').replace(/"/g, '""')}"`] : []),
      r.producedQty,
      r.dispatchedQty,
      r.wasteQty,
      r.availableStock,
      r.unit,
      r.stockStatus
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `jay_polymers_grade_stock_${todayLocal()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Grade Stock & Waste Management"
        description="Finished goods inventory maintained Customer-wise and General Stock. Full Stock Ledger audit trail and stock waste tracking."
        actions={
          <div className="flex items-center gap-2">
            {/* View Switcher Toggle */}
            <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('customer-wise')}
                className={`px-3 py-1.5 text-xs font-black rounded-lg transition cursor-pointer ${
                  viewMode === 'customer-wise'
                    ? 'bg-white text-brand-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Customer-wise View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grade-wise')}
                className={`px-3 py-1.5 text-xs font-black rounded-lg transition cursor-pointer ${
                  viewMode === 'grade-wise'
                    ? 'bg-white text-brand-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Grade-wise View
              </button>
            </div>

            {stockPerm.canRecordWaste && (
              <button
                type="button"
                onClick={() => {
                  setSelectedGradeIdForWaste(undefined);
                  setSelectedCustomerForWaste('General Stock');
                  setRecordWasteOpen(true);
                }}
                className="inline-flex items-center gap-1.5 text-white bg-rose-700 hover:bg-rose-800 transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
              >
                <Trash2 className="w-4 h-4" />
                <span>Record Waste</span>
              </button>
            )}
          </div>
        }
      />

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Available Finished Stock"
          value={`${totalAvailableKg.toLocaleString()} KG`}
          subtext="Ready for dispatch in warehouse"
          icon={Boxes}
          variant="primary"
        />
        <MetricCard
          label="Low Stock Alerts"
          value={lowStockCount}
          subtext="Below defined grade reorder level"
          icon={AlertTriangle}
          variant={lowStockCount > 0 ? 'warning' : 'default'}
        />
        <MetricCard
          label="Out of Stock Items"
          value={outOfStockCount}
          subtext="Available stock reached zero"
          icon={AlertTriangle}
          variant={outOfStockCount > 0 ? 'danger' : 'default'}
        />
        <MetricCard
          label="Cumulative Stock Waste"
          value={`${totalWasteKg} KG`}
          subtext="Off-spec, damaged & rejected"
          icon={Trash2}
          variant="default"
        />
      </div>

      {/* Search & Filter Bar */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={
          viewMode === 'customer-wise'
            ? 'Search by Grade code, Grade name or Customer...'
            : 'Search by Grade code or Grade name...'
        }
        filters={filterConfigs}
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        exportLabel="Export to Excel"
        totalCount={rawRows.length}
        filteredCount={filteredRows.length}
      />

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={filteredRows}
        keyExtractor={(item) => item.id}
        onRowClick={(item) => {
          setSelectedGradeForDetail({
            id: item.gradeId,
            code: item.gradeCode,
            name: item.gradeName,
            unit: item.unit
          });
          setDetailModalOpen(true);
        }}
        emptyMessage="No stock records found"
        emptySubtext="Adjust search or record a new production batch entry."
      />

      {/* Record Waste Modal */}
      <RecordWasteModal
        isOpen={recordWasteOpen}
        onClose={() => setRecordWasteOpen(false)}
        preselectedGradeId={selectedGradeIdForWaste}
        preselectedCustomerName={selectedCustomerForWaste}
      />

      {/* Stock Adjustment Modal */}
      {adjustmentTarget && (
        <GradeStockAdjustmentModal
          isOpen={adjustmentOpen}
          onClose={() => {
            setAdjustmentOpen(false);
            setAdjustmentTarget(null);
          }}
          gradeId={adjustmentTarget.gradeId}
          gradeName={adjustmentTarget.gradeName}
          customerName={adjustmentTarget.customerName}
          currentAvailable={adjustmentTarget.currentAvailable}
          unit={adjustmentTarget.unit}
        />
      )}

      {/* Grade Stock Detail & Movement Ledger Modal */}
      {selectedGradeForDetail && (
        <GradeStockDetailModal
          isOpen={detailModalOpen}
          onClose={() => {
            setDetailModalOpen(false);
            setSelectedGradeForDetail(null);
          }}
          gradeId={selectedGradeForDetail.id}
          gradeCode={selectedGradeForDetail.code}
          gradeName={selectedGradeForDetail.name}
          unit={selectedGradeForDetail.unit}
          onOpenRecordWaste={(gid, cName) => {
            setSelectedGradeIdForWaste(gid);
            setSelectedCustomerForWaste(cName || 'General Stock');
            setRecordWasteOpen(true);
          }}
          onOpenAdjustment={(gid, gName, cName, avail, unit) => {
            setAdjustmentTarget({
              gradeId: gid,
              gradeName: gName,
              customerName: cName,
              currentAvailable: avail,
              unit
            });
            setAdjustmentOpen(true);
          }}
        />
      )}
    </div>
  );
};
