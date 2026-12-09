import React, { useState, useMemo } from 'react';
import { RawMaterial } from '../../types';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { lotStockOf, lotLabel } from '../../lib/lotStock';
import { formatQuantity, formatDateTimeParts, StockStatusService } from '../../lib/domainServices';
import { RawMaterialDrawer } from './RawMaterialDrawer';
import { StockLedgerModal } from './StockLedgerModal';
import { StockAdjustmentModal } from './StockAdjustmentModal';
import { ReceiptDrawer } from './receipts/ReceiptDrawer';
import { RawMaterialDetailModal } from './RawMaterialDetailModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { StockAnalytics } from './StockAnalytics';
import {
  Plus,
  History,
  PackagePlus,
  Pencil,
  Eye} from 'lucide-react';

/** One table row: a material and one of its lots that still has stock. */
type StockRow = RawMaterial & {
  rowKey: string;
  lotLabel: string; // '' = the material has no stock
  lotStock: number;
  isFirstLot: boolean; // figures of the whole material are shown once, on this row
  lotCount: number;
};

export const RawMaterialListView: React.FC = () => {
  const {
    rawMaterials,
    rmCategories,
    units,
    stockLedger,
    rawMaterialReceipts,
    batches,
    unitsMap,
    updateRawMaterial,
    toggleRawMaterialStatus,
    recordStockAdjustment
  } = useErp();

  const { currentUser } = useAuth();
  const permissions = PermissionService.getRawMaterialPermission(currentUser.role);
  const receiptPermissions = PermissionService.getRawMaterialReceiptPermission(currentUser.role);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [stockStatusFilter, setStockStatusFilter] = useState('ALL');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('ALL');

  // Modals & Drawers State
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedMaterialForEdit, setSelectedMaterialForEdit] = useState<RawMaterial | null>(null);
  const [viewingMaterial, setViewingMaterial] = useState<RawMaterial | null>(null);

  const [ledgerMaterial, setLedgerMaterial] = useState<RawMaterial | null>(null);
  const [adjustmentMaterial, setAdjustmentMaterial] = useState<RawMaterial | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptMaterial, setReceiptMaterial] = useState<RawMaterial | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<RawMaterial | null>(null);

  // Distinct suppliers and locations for filter dropdowns
  const suppliers = useMemo(() => {
    const list = Array.from(new Set(rawMaterials.map((m) => m.defaultSupplier).filter(Boolean))) as string[];
    return list.sort();
  }, [rawMaterials]);

  const locations = useMemo(() => {
    const list = Array.from(new Set(rawMaterials.map((m) => m.storageLocation).filter(Boolean))) as string[];
    return list.sort();
  }, [rawMaterials]);

  // Filtered dataset
  const filteredMaterials = useMemo(() => {
    return rawMaterials.filter((m) => {
      // 1. Text search
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const matchesCode = m.code.toLowerCase().includes(q);
        const matchesName = m.name.toLowerCase().includes(q);
        if (!matchesCode && !matchesName) return false;
      }

      // 2. Category filter
      if (categoryFilter !== 'ALL' && m.categoryId !== categoryFilter) {
        return false;
      }

      // 3. Stock Status filter
      if (stockStatusFilter !== 'ALL') {
        const currentStatus = StockStatusService.getStatus(m.availableStock, m.reorderLevel);
        if (currentStatus !== stockStatusFilter) return false;
      }

      // 4. Supplier filter
      if (supplierFilter !== 'ALL' && m.defaultSupplier !== supplierFilter) {
        return false;
      }

      // 5. Location filter
      if (locationFilter !== 'ALL' && m.storageLocation !== locationFilter) {
        return false;
      }

      return true;
    });
  }, [rawMaterials, searchQuery, categoryFilter, stockStatusFilter, supplierFilter, locationFilter]);

  // Lot-wise rows, from the same calculation the material issue screens use
  const stockRows = useMemo<StockRow[]>(
    () =>
      filteredMaterials.flatMap((m) => {
        const lots = lotStockOf(m, rawMaterialReceipts, batches);
        if (lots.length === 0) {
          return [{ ...m, rowKey: m.id, lotLabel: '', lotStock: m.availableStock, isFirstLot: true, lotCount: 0 }];
        }
        // newest lot on top, "Without Lot" (the oldest stock) last. Only this list: issuing still takes the oldest first
        return [...lots].reverse().map((lot, index) => ({
          ...m,
          rowKey: `${m.id}|${lotLabel(lot.lotNo)}`,
          lotLabel: lotLabel(lot.lotNo),
          lotStock: lot.available,
          isFirstLot: index === 0,
          lotCount: lots.length
        }));
      }),
    [filteredMaterials, rawMaterialReceipts, batches]
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('ALL');
    setStockStatusFilter('ALL');
    setSupplierFilter('ALL');
    setLocationFilter('ALL');
  };

  const handleExportCsv = () => {
    const headers = [
      'Material Code',
      'Material Name',
      'Category',
      'Unit',
      'Available Stock',
      'Reserved Qty',
      'Reorder Level',
      'Stock Status',
      'Default Supplier',
      'Storage Location',
      'Status',
      'Last Updated',
      'Lot No'
    ];
    // one line per lot: Available Stock is the stock of that lot

    const rows = stockRows.map((m) => {
      const cat = rmCategories.find((c) => c.id === m.categoryId)?.name || '';
      const unit = unitsMap.get(m.unitId)?.shortCode || '';
      const status = StockStatusService.getStatus(m.availableStock, m.reorderLevel);
      return [
        m.code,
        `"${m.name.replace(/"/g, '""')}"`,
        `"${cat}"`,
        unit,
        m.lotStock,
        m.isFirstLot ? m.reservedQty : '',
        m.isFirstLot ? m.reorderLevel : '',
        status,
        `"${m.defaultSupplier || ''}"`,
        `"${m.storageLocation || ''}"`,
        m.status,
        new Date(m.lastUpdated).toLocaleString(),
        `"${m.lotLabel}"`
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `raw_materials_inventory_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSaveMaterial = (data: any) => {
    // Adding picks a material that Master Data already holds, so both cases update a record
    return updateRawMaterial(selectedMaterialForEdit?.id || data.materialId, data);
  };

  const columns: Column<StockRow>[] = [
    {
      key: 'lotNo',
      header: 'Lot No',
      render: (m) =>
        m.lotLabel ? (
          <span className="font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">{m.lotLabel}</span>
        ) : (
          <span className="text-slate-400">—</span>
        )
    },
    {
      key: 'name',
      header: 'Material Name',
      sortable: true,
      render: (m) => (
        <span className="block leading-snug text-sm font-semibold text-slate-900">{m.name}</span>
      )
    },
    {
      key: 'code',
      header: 'Material Code',
      sortable: true,
      render: (m) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setViewingMaterial(m);
          }}
          className="font-mono hover:underline flex items-center gap-1.5 cursor-pointer text-left text-sm font-medium text-brand-700 hover:text-brand-900"
          title="Click to view full Material Details"
        >
          {m.code}
        </button>
      )
    },
    {
      key: 'categoryId',
      header: 'Category',
      sortable: true,
      render: (m) => {
        const cat = rmCategories.find((c) => c.id === m.categoryId);
        return <span className="text-sm font-semibold text-slate-900">{cat?.name || 'Unassigned'}</span>;
      }
    },
    {
      key: 'unitId',
      header: 'Unit',
      render: (m) => {
        const u = unitsMap.get(m.unitId);
        return <span className="font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md text-xs border border-slate-200 font-medium">{u?.shortCode || 'KG'}</span>;
      }
    },
    {
      key: 'availableStock',
      header: 'Available Stock',
      sortable: true,
      className: 'text-right',
      render: (m) => {
        const u = unitsMap.get(m.unitId);
        return (
          <div className="text-right tabular-nums whitespace-nowrap">
            <span className="text-sm font-semibold text-slate-900">
              {formatQuantity(m.lotStock)}
            </span>
            <span className="ml-1.5 text-xs text-slate-500">
              {u?.shortCode}
            </span>
            {m.lotCount > 1 && (
              <span className="block text-xs text-slate-500">
                Total {formatQuantity(m.availableStock)} {u?.shortCode}
              </span>
            )}
          </div>
        );
      }
    },
    {
      key: 'reservedQty',
      header: 'Reserved Qty',
      sortable: true,
      className: 'text-right',
      render: (m) => {
        if (!m.isFirstLot) return <span className="text-slate-300">–</span>;
        const u = unitsMap.get(m.unitId);
        return (
          <div className="text-right tabular-nums whitespace-nowrap">
            <span className="text-sm text-slate-700">
              {formatQuantity(m.reservedQty)}
            </span>
            <span className="ml-1.5 text-xs text-slate-500">
              {u?.shortCode}
            </span>
          </div>
        );
      }
    },
    {
      key: 'reorderLevel',
      header: 'Reorder Level',
      sortable: true,
      className: 'text-right',
      render: (m) => {
        if (!m.isFirstLot) return <span className="text-slate-300">–</span>;
        const u = unitsMap.get(m.unitId);
        return (
          <div className="text-right tabular-nums whitespace-nowrap">
            <span className="text-sm text-slate-700">
              {formatQuantity(m.reorderLevel)}
            </span>
            <span className="ml-1.5 text-xs text-slate-500">
              {u?.shortCode}
            </span>
          </div>
        );
      }
    },
    {
      key: 'stockStatus',
      header: 'Stock Status',
      render: (m) => {
        const status = StockStatusService.getStatus(m.availableStock, m.reorderLevel);
        return <StatusBadge status={status} />;
      }
    },
    {
      key: 'lastUpdated',
      header: 'Last Updated',
      sortable: true,
      render: (m) => {
        const { dateStr, timeStr } = formatDateTimeParts(m.lastUpdated);
        return (
          <div className="whitespace-nowrap tabular-nums">
            <span className="block leading-tight text-sm text-slate-700">{dateStr}</span>
            {timeStr && <span className="block mt-0.5 text-xs text-slate-500">{timeStr}</span>}
          </div>
        );
      }
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (m) => {
        return (
          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            {/* 1. View Material Details */}
            <button
              onClick={() => setViewingMaterial(m)}
              className="p-1.5 rounded-md text-slate-500 hover:text-brand-700 hover:bg-slate-100 transition cursor-pointer"
              title="View Material Details & Specifications"
            >
              <Eye className="w-4 h-4" />
            </button>

            {/* 2. Edit Material */}
            {permissions.canEdit && (
              <button
                onClick={() => {
                  setSelectedMaterialForEdit(m);
                  setIsDrawerOpen(true);
                }}
                className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                title="Edit Material"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            {/* 3. Stock Ledger */}
            <button
              onClick={() => setLedgerMaterial(m)}
              className="p-1.5 rounded-md text-slate-500 hover:text-brand-700 hover:bg-slate-100 transition cursor-pointer"
              title="Stock Ledger (History of stock coming in and going out)"
            >
              <History className="w-4 h-4" />
            </button>
          </div>
        );
      }
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Management"
        description="Comprehensive list of raw materials, stocking units, real-time inventory balances, and auditable movement history."
        breadcrumbs={[{ label: 'Inventory' }, { label: 'Raw Materials', active: true }]}
        actions={
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {receiptPermissions.canCreate && (
              <button
                onClick={() => {
                  setReceiptMaterial(null);
                  setReceiptOpen(true);
                }}
                className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition flex items-center gap-1.5 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
                title="Record Raw Material Receipt (stock increases only when the receipt is approved)"
              >
                <PackagePlus className="w-4 h-4 text-emerald-600" />
                <span>Record Receipt</span>
              </button>
            )}
            {permissions.canCreate && (
              <button
                onClick={() => {
                  setSelectedMaterialForEdit(null);
                  setIsDrawerOpen(true);
                }}
                className="bg-brand-700 hover:bg-brand-800 text-white transition flex items-center gap-2 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
              >
                <Plus className="w-4 h-4" />
                <span>Opening Stock</span>
              </button>
            )}
          </div>
        }
      />

      {/* KPI cards */}
      <StockAnalytics
        materials={rawMaterials}
        ledger={stockLedger}
        unitsMap={unitsMap}
        activeStatusFilter={stockStatusFilter}
        onStatusFilter={setStockStatusFilter}
      />

      {/* Filter and Search Bar */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search material name or RM code..."
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        totalCount={rawMaterials.length}
        filteredCount={filteredMaterials.length}
        filters={[
          {
            key: 'category',
            label: 'Category',
            value: categoryFilter,
            onChange: setCategoryFilter,
            options: [
              { label: 'All Categories', value: 'ALL' },
              ...rmCategories.map((c) => ({ label: c.name, value: c.id }))
            ]
          },
          {
            key: 'stockStatus',
            label: 'Stock Status',
            value: stockStatusFilter,
            onChange: setStockStatusFilter,
            options: [
              { label: 'All Statuses', value: 'ALL' },
              { label: 'In Stock', value: 'In Stock' },
              { label: 'Low Stock', value: 'Low Stock' },
              { label: 'Out of Stock', value: 'Out of Stock' }
            ]
          },
          ...(suppliers.length > 0
            ? [
                {
                  key: 'supplier',
                  label: 'Supplier',
                  value: supplierFilter,
                  onChange: setSupplierFilter,
                  options: [
                    { label: 'All Suppliers', value: 'ALL' },
                    ...suppliers.map((s) => ({ label: s, value: s }))
                  ]
                }
              ]
            : []),
          ...(locations.length > 0
            ? [
                {
                  key: 'location',
                  label: 'Location',
                  value: locationFilter,
                  onChange: setLocationFilter,
                  options: [
                    { label: 'All Locations', value: 'ALL' },
                    ...locations.map((l) => ({ label: l, value: l }))
                  ]
                }
              ]
            : [])
        ]}
      />

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={stockRows}
        keyExtractor={(m) => m.rowKey}
        pageSize={8}
        pageSizeKey="stock"
        emptyMessage="No raw materials match your criteria"
        emptySubtext="Try clearing the filters or click 'Opening Stock' above to create one."
        onRowClick={(m) => setViewingMaterial(m)}
      />

      {/* Slide-over Add/Edit Drawer */}
      <RawMaterialDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        materialToEdit={selectedMaterialForEdit}
        categories={rmCategories}
        units={units}
        hasLockedUnit={
          selectedMaterialForEdit
            ? stockLedger.some((l) => l.rawMaterialId === selectedMaterialForEdit.id)
            : false
        }
        onSubmit={handleSaveMaterial}
      />

      {/* Stock Ledger History Modal */}
      <StockLedgerModal
        isOpen={Boolean(ledgerMaterial)}
        onClose={() => setLedgerMaterial(null)}
        material={ledgerMaterial}
        ledgerEntries={stockLedger}
        unit={ledgerMaterial ? unitsMap.get(ledgerMaterial.unitId) : undefined}
      />

      {/* Stock Adjustment Modal */}
      <StockAdjustmentModal
        isOpen={Boolean(adjustmentMaterial)}
        onClose={() => setAdjustmentMaterial(null)}
        material={adjustmentMaterial}
        unit={adjustmentMaterial ? unitsMap.get(adjustmentMaterial.unitId) : undefined}
        onSubmit={recordStockAdjustment}
      />

      {/* Material Receipt Drawer */}
      <ReceiptDrawer
        isOpen={receiptOpen}
        onClose={() => {
          setReceiptOpen(false);
          setReceiptMaterial(null);
        }}
        preselectedMaterialId={receiptMaterial?.id}
      />

      {/* Deactivate/Activate Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) {
            toggleRawMaterialStatus(deactivateTarget.id);
          }
        }}
        title={deactivateTarget?.status === 'Active' ? 'Deactivate Raw Material?' : 'Reactivate Raw Material?'}
        message={
          deactivateTarget?.status === 'Active'
            ? `Are you sure you want to deactivate ${deactivateTarget.code} (${deactivateTarget.name})? Note: If this material is currently used in an active recipe, the system will block deactivation.`
            : `Reactivate ${deactivateTarget?.code} (${deactivateTarget?.name}) so it becomes available in new formulas and purchase entries.`
        }
        confirmLabel={deactivateTarget?.status === 'Active' ? 'Deactivate' : 'Reactivate'}
        variant={deactivateTarget?.status === 'Active' ? 'warning' : 'primary'}
      />

      {/* Raw Material Full Details Modal (View Action) */}
      <RawMaterialDetailModal
        isOpen={Boolean(viewingMaterial)}
        onClose={() => setViewingMaterial(null)}
        material={viewingMaterial}
        category={viewingMaterial ? rmCategories.find((c) => c.id === viewingMaterial.categoryId) : undefined}
        unit={viewingMaterial ? unitsMap.get(viewingMaterial.unitId) : undefined}
        onOpenLedger={(m) => setLedgerMaterial(m)}
        onOpenEdit={(m) => {
          setSelectedMaterialForEdit(m);
          setIsDrawerOpen(true);
        }}
        canEdit={Boolean(permissions.canEdit)}
      />
    </div>
  );
};
