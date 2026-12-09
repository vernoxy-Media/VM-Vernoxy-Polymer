import React, { useState, useMemo } from 'react';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { BatchWorkOrder } from '../../types';
import { PageHeader } from '../../components/ui/PageHeader';
import { DataTable, Column } from '../../components/ui/DataTable';
import { SearchFilterBar, FilterConfig } from '../../components/ui/SearchFilterBar';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { MetricCard } from '../../components/ui/MetricCard';
import { Modal } from '../../components/ui/Modal';
import { BatchDrawer } from './BatchDrawer';
import { BatchDetailModal } from './BatchDetailModal';
import { IssueMaterialModal } from './IssueMaterialModal';
import { openMaterialIssueScreen } from './materialIssueRoute';
import { ProductionEntryModal } from './ProductionEntryModal';
import { TrialResultModal } from './TrialResultModal';
import { TrialComparisonModal } from './TrialComparisonModal';
import {
  Factory,
  Plus,
  GitCompare,
  Layers,
  FlaskConical,
  TrendingUp,
  Eye,
  Pencil,
  PackageMinus,
  CheckCircle2,
  XCircle
} from 'lucide-react';
import { todayLocal } from '../../lib/domainServices';

export const BatchListView: React.FC = () => {
  const { currentUser } = useAuth();
  const { batches, grades, customers, cancelBatch } = useErp();
  const batchPerm = PermissionService.getBatchPermission(currentUser.role);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterGrade, setFilterGrade] = useState('ALL');
  const [filterCustomer, setFilterCustomer] = useState('ALL');
  const [filterDate, setFilterDate] = useState('');

  // Modals state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<BatchWorkOrder | null>(null);
  const [detailBatch, setDetailBatch] = useState<BatchWorkOrder | null>(null);
  const [issueModalBatch, setIssueModalBatch] = useState<BatchWorkOrder | null>(null);
  const [issueRmId, setIssueRmId] = useState<string | undefined>();
  const [productionModalBatch, setProductionModalBatch] = useState<BatchWorkOrder | null>(null);
  const [trialResultModalBatch, setTrialResultModalBatch] = useState<BatchWorkOrder | null>(null);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [cancelBatchModalItem, setCancelBatchModalItem] = useState<BatchWorkOrder | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [compareTrialBatch, setCompareTrialBatch] = useState<BatchWorkOrder | null>(null);

  // Keep detailBatch synchronized if batch list updates
  const activeDetailBatch = useMemo(() => {
    if (!detailBatch) return null;
    return batches.find((b) => b.id === detailBatch.id) || detailBatch;
  }, [batches, detailBatch]);

  // Summary Metrics
  const totalBatches = batches.length;
  const inProgressBatches = batches.filter((b) => b.status === 'In Progress').length;
  const plannedBatches = batches.filter((b) => b.status === 'Planned').length;
  const trialBatches = batches.filter((b) => b.batchType === 'Trial').length;

  // Filter batches
  const filteredBatches = useMemo(() => {
    return batches.filter((batch) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchNo = batch.batchNo.toLowerCase().includes(q);
        const matchGrade =
          batch.gradeName.toLowerCase().includes(q) || batch.gradeCode.toLowerCase().includes(q);
        const matchCustomer = batch.customerName.toLowerCase().includes(q);
        const matchSO = batch.salesOrderNo ? batch.salesOrderNo.toLowerCase().includes(q) : false;
        if (!matchNo && !matchGrade && !matchCustomer && !matchSO) return false;
      }

      // Filter Batch Type
      if (filterType !== 'ALL' && batch.batchType !== filterType) return false;

      // Filter Status
      if (filterStatus !== 'ALL' && batch.status !== filterStatus) return false;

      // Filter Grade
      if (filterGrade !== 'ALL' && batch.gradeId !== filterGrade) return false;

      // Filter Customer
      if (filterCustomer !== 'ALL') {
        if (filterCustomer === 'GENERAL' && batch.customerName !== 'General Stock') return false;
        if (filterCustomer !== 'GENERAL' && batch.customerId !== filterCustomer) return false;
      }

      // Filter Date
      if (filterDate && batch.batchDate !== filterDate) return false;

      return true;
    });
  }, [batches, searchQuery, filterType, filterStatus, filterGrade, filterCustomer, filterDate]);

  // Table Columns
  const columns: Column<BatchWorkOrder>[] = [
    {
      key: 'batchNo',
      header: 'Batch No',
      sortable: true,
      render: (item) => (
        <div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setDetailBatch(item);
            }}
            className="font-extrabold text-brand-700 hover:text-brand-900 transition underline underline-offset-2 text-left"
          >
            {item.batchNo}
          </button>
          <p className="text-xs text-slate-500">{item.batchDate}</p>
        </div>
      )
    },
    {
      key: 'batchType',
      header: 'Batch Type',
      sortable: true,
      render: (item) => (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
            item.batchType === 'Main'
              ? 'bg-purple-50 text-purple-800 border border-purple-200'
              : 'bg-amber-50 text-amber-900 border border-amber-300'
          }`}
        >
          {item.batchType}
        </span>
      )
    },
    {
      key: 'trialVersion',
      header: 'Trial Version',
      render: (item) => (
        <span className="font-mono text-sm font-semibold text-slate-900">
          {item.trialVersion || '–'}
        </span>
      )
    },
    {
      key: 'gradeName',
      header: 'Grade Code / Grade Name',
      sortable: true,
      render: (item) => (
        <div>
          <p className="text-sm font-semibold text-slate-900">{item.gradeName}</p>
          <p className="font-mono text-xs text-slate-500">{item.gradeCode}</p>
        </div>
      )
    },
    {
      key: 'customerName',
      header: 'Customer',
      sortable: true,
      render: (item) => (
        <span
          className={`text-sm ${
            item.customerName === 'General Stock' ? 'text-slate-500 italic' : 'text-slate-900 font-semibold'
          }`}
        >
          {item.customerName}
        </span>
      )
    },
    {
      key: 'salesOrderNo',
      header: 'Sales Order No',
      render: (item) => (
        <span className="font-mono text-sm font-medium text-brand-700">
          {item.salesOrderNo || '–'}
        </span>
      )
    },
    {
      key: 'requiredQuantity',
      header: 'Required Quantity',
      sortable: true,
      className: 'text-right',
      render: (item) => (
        <span className="font-mono text-sm font-semibold text-slate-900">
          {item.requiredQuantity} {item.unit}
        </span>
      )
    },
    {
      key: 'producedQty',
      header: 'Produced Qty',
      sortable: true,
      className: 'text-right',
      render: (item) => (
        <span className="font-mono font-bold text-emerald-700">
          {item.batchType === 'Main' ? `${item.producedQty} ${item.unit}` : '– (Sample)'}
        </span>
      )
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (item) => <StatusBadge status={item.status} size="sm" />
    },
    {
      key: 'lastUpdated',
      header: 'Last Updated',
      sortable: true,
      render: (item) => {
        if (!item.lastUpdated) return <span className="text-xs text-slate-500">–</span>;
        const d = new Date(item.lastUpdated);
        const dateStr = d.toLocaleDateString('en-GB', {
          year: 'numeric',
          month: 'short',
          day: '2-digit'
        });
        const timeStr = d.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit'
        });
        return (
          <div className="whitespace-nowrap text-sm text-slate-700">
            <span className="block text-sm text-slate-700">{dateStr}</span>
            <span className="text-xs text-slate-500">{timeStr}</span>
          </div>
        );
      }
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-center',
      render: (item) => (
        <div className="flex items-center justify-center gap-1.5 flex-nowrap" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setDetailBatch(item)}
            className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
            title="View"
            aria-label="View"
          >
            <Eye className="w-4 h-4" />
          </button>

          {(item.status === 'Draft' || (item.status === 'Planned' && (!item.materialIssues || item.materialIssues.length === 0))) && batchPerm.canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditingBatch(item);
                setDrawerOpen(true);
              }}
              className="p-1.5 text-brand-700 hover:text-brand-900 bg-brand-50 hover:bg-brand-100 rounded-lg border border-brand-200 transition cursor-pointer"
              title="Edit"
              aria-label="Edit"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}

          {batchPerm.canIssueMaterial && (item.status === 'Planned' || item.status === 'In Progress') && (
            <button
              type="button"
              onClick={() => {
                openMaterialIssueScreen(item.id);
              }}
              className="p-1.5 text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-lg border border-indigo-200 transition cursor-pointer"
              title="Issue Material"
              aria-label="Issue Material"
            >
              <PackageMinus className="w-4 h-4" />
            </button>
          )}

          {batchPerm.canRecordProduction && item.batchType === 'Main' && (item.status === 'In Progress' || item.status === 'Planned') && (
            <button
              type="button"
              onClick={() => setProductionModalBatch(item)}
              className="p-1.5 text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200 transition cursor-pointer"
              title="Record Production"
              aria-label="Record Production"
            >
              <CheckCircle2 className="w-4 h-4" />
            </button>
          )}

          {batchPerm.canEnterTrialResult && item.batchType === 'Trial' && (item.status === 'In Progress' || item.status === 'Planned' || !item.trialResult) && (
            <button
              type="button"
              onClick={() => setTrialResultModalBatch(item)}
              className="p-1.5 text-amber-700 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 rounded-lg border border-amber-300 transition cursor-pointer"
              title="Record Result"
              aria-label="Record Result"
            >
              <FlaskConical className="w-4 h-4" />
            </button>
          )}

          {(item.status === 'Draft' || item.status === 'Planned') && batchPerm.canCancel && (
            <button
              type="button"
              onClick={() => {
                setCancelBatchModalItem(item);
                setCancelReason('');
              }}
              className="p-1.5 text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition cursor-pointer"
              title="Cancel"
              aria-label="Cancel"
            >
              <XCircle className="w-4 h-4" />
            </button>
          )}
        </div>
      )
    }
  ];

  // Filters Configuration
  const filterConfigs: FilterConfig[] = [
    {
      key: 'type',
      label: 'Batch Type',
      value: filterType,
      onChange: setFilterType,
      options: [
        { label: 'All Types (Main & Trial)', value: 'ALL' },
        { label: 'Main Batch (Production)', value: 'Main' },
        { label: 'Trial Batch (R&D)', value: 'Trial' }
      ]
    },
    {
      key: 'status',
      label: 'Status',
      value: filterStatus,
      onChange: setFilterStatus,
      options: [
        { label: 'All Statuses', value: 'ALL' },
        { label: 'Draft', value: 'Draft' },
        { label: 'Planned', value: 'Planned' },
        { label: 'In Progress', value: 'In Progress' },
        { label: 'Completed', value: 'Completed' },
        { label: 'Cancelled', value: 'Cancelled' }
      ]
    },
    {
      key: 'grade',
      label: 'Grade',
      value: filterGrade,
      onChange: setFilterGrade,
      options: [
        { label: 'All Grades', value: 'ALL' },
        ...grades.map((g) => ({ label: `${g.name} (${g.code})`, value: g.id }))
      ]
    },
    {
      key: 'customer',
      label: 'Customer',
      value: filterCustomer,
      onChange: setFilterCustomer,
      options: [
        { label: 'All Customers & Stock', value: 'ALL' },
        { label: 'General Stock Only', value: 'GENERAL' },
        ...customers.map((c) => ({ label: c.name, value: c.id }))
      ]
    },
    {
      key: 'date',
      label: 'Batch Date',
      type: 'date',
      value: filterDate,
      onChange: setFilterDate
    }
  ];

  const handleResetFilters = () => {
    setSearchQuery('');
    setFilterType('ALL');
    setFilterStatus('ALL');
    setFilterGrade('ALL');
    setFilterCustomer('ALL');
    setFilterDate('');
  };

  const handleExportCsv = () => {
    const headers = [
      'Batch No',
      'Date',
      'Type',
      'Trial Ver',
      'Grade Code',
      'Grade Name',
      'Customer',
      'Sales Order',
      'Required Qty',
      'Unit',
      'Produced Qty',
      'Status'
    ];
    const rows = filteredBatches.map((b) => [
      `"${b.batchNo}"`,
      `"${b.batchDate}"`,
      `"${b.batchType}"`,
      `"${b.trialVersion && b.trialVersion !== '–' && b.trialVersion !== '—' ? b.trialVersion : '-'}"`,
      `"${b.gradeCode}"`,
      `"${b.gradeName.replace(/"/g, '""')}"`,
      `"${b.customerName.replace(/"/g, '""')}"`,
      `"${b.salesOrderNo && b.salesOrderNo !== '–' && b.salesOrderNo !== '—' ? b.salesOrderNo : '-'}"`,
      b.requiredQuantity,
      `"${b.unit}"`,
      b.producedQty,
      `"${b.status}"`
    ]);
    const csvContent = [headers.join(','), ...rows.map((e) => e.join(','))].join('\r\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `jay_polymers_batches_${todayLocal()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Batch / Work Order Management"
        description="Production work orders and R&D trial versions. Automated BOM scaling, material reservation, stock issue, and quality history."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const trials = batches.filter((b) => b.batchType === 'Trial');
                if (trials.length >= 2) {
                  setCompareTrialBatch(trials[0]);
                  setCompareModalOpen(true);
                } else {
                  alert('At least two trial batches are required for side-by-side comparison.');
                }
              }}
              className="inline-flex items-center gap-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
            >
              <GitCompare className="w-4 h-4 text-slate-500" />
              <span>Compare Trials</span>
            </button>

            {batchPerm.canCreate && (
              <button
                type="button"
                onClick={() => {
                  setEditingBatch(null);
                  setDrawerOpen(true);
                }}
                className="inline-flex items-center gap-1.5 text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
              >
                <Plus className="w-4 h-4" />
                <span>Create Batch</span>
              </button>
            )}
          </div>
        }
      />

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Batches"
          value={totalBatches}
          subtext="Main and Trial work orders"
          icon={Layers}
          variant="default"
        />
        <MetricCard
          label="Batches In Progress"
          value={inProgressBatches}
          subtext="Active material dispensing & run"
          icon={Factory}
          variant="primary"
          badge="Live"
        />
        <MetricCard
          label="Planned Batches"
          value={plannedBatches}
          subtext="Raw materials reserved in store"
          icon={TrendingUp}
          variant="info"
        />
        <MetricCard
          label="Trial Iterations"
          value={trialBatches}
          subtext="R&D formulations evaluated"
          icon={FlaskConical}
          variant="warning"
        />
      </div>

      {/* Search & Filter Bar */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by Batch No, Grade, Customer or Sales Order..."
        filters={filterConfigs}
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        exportLabel="Export to Excel"
        totalCount={totalBatches}
        filteredCount={filteredBatches.length}
      />

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={filteredBatches}
        keyExtractor={(item) => item.id}
        onRowClick={(item) => setDetailBatch(item)}
        emptyMessage="No batches found"
        emptySubtext="Create a new Batch / Work Order or clear filter parameters."
      />

      {/* Create / Edit Drawer */}
      <BatchDrawer
        isOpen={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setEditingBatch(null);
        }}
        batch={editingBatch}
      />

      {/* Detail Modal */}
      <BatchDetailModal
        isOpen={Boolean(activeDetailBatch)}
        onClose={() => setDetailBatch(null)}
        batch={activeDetailBatch}
        onOpenIssueModal={(b, rmId) => {
          if (!rmId) {
            setDetailBatch(null);
            openMaterialIssueScreen(b.id);
            return;
          }
          setIssueModalBatch(b);
          setIssueRmId(rmId);
        }}
        onOpenProductionModal={(b) => setProductionModalBatch(b)}
        onOpenTrialResultModal={(b) => setTrialResultModalBatch(b)}
        onOpenCompareModal={(b) => {
          setCompareTrialBatch(b);
          setCompareModalOpen(true);
        }}
        onEditBatch={(b) => {
          setDetailBatch(null);
          setEditingBatch(b);
          setDrawerOpen(true);
        }}
      />

      {/* Issue Material Modal */}
      <IssueMaterialModal
        isOpen={Boolean(issueModalBatch)}
        onClose={() => {
          setIssueModalBatch(null);
          setIssueRmId(undefined);
        }}
        batch={issueModalBatch}
        rawMaterialId={issueRmId}
      />

      {/* Production Entry Modal */}
      <ProductionEntryModal
        isOpen={Boolean(productionModalBatch)}
        onClose={() => setProductionModalBatch(null)}
        batch={productionModalBatch}
      />

      {/* Trial Result Modal */}
      <TrialResultModal
        isOpen={Boolean(trialResultModalBatch)}
        onClose={() => setTrialResultModalBatch(null)}
        batch={trialResultModalBatch}
      />

      {/* Trial Comparison Modal */}
      <TrialComparisonModal
        isOpen={compareModalOpen}
        onClose={() => {
          setCompareModalOpen(false);
          setCompareTrialBatch(null);
        }}
        trials={batches.filter((b) => b.batchType === 'Trial')}
        initialTrial1Id={compareTrialBatch?.id}
      />

      {/* Cancel Batch Modal */}
      {cancelBatchModalItem && (
        <Modal
          isOpen={Boolean(cancelBatchModalItem)}
          onClose={() => setCancelBatchModalItem(null)}
          title={`Cancel Batch – ${cancelBatchModalItem.batchNo}`}
          subtitle={`Grade: ${cancelBatchModalItem.gradeName}`}
          maxWidth="md"
        >
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to cancel Batch <strong className="text-slate-900">{cancelBatchModalItem.batchNo}</strong>? Any reserved raw materials will be unreserved back to warehouse stock.
            </p>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Cancellation Reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Enter justification for cancelling this batch..."
                rows={3}
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setCancelBatchModalItem(null)}
                className="px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!cancelReason.trim()) return;
                  cancelBatch(cancelBatchModalItem.id, cancelReason.trim());
                  setCancelBatchModalItem(null);
                }}
                disabled={!cancelReason.trim()}
                className="inline-flex text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 transition cursor-pointer items-center h-8 px-3 text-xs font-medium rounded-lg"
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
