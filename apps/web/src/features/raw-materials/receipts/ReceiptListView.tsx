import React, { useState, useMemo } from 'react';
import { RawMaterialReceipt } from '../../../types';
import { useErp } from '../../../context/ErpContext';
import { useAuth } from '../../../context/AuthContext';
import { PermissionService } from '../../../lib/permissions';
import { PageHeader } from '../../../components/ui/PageHeader';
import { MetricCard } from '../../../components/ui/MetricCard';
import { SearchFilterBar } from '../../../components/ui/SearchFilterBar';
import { DataTable, Column } from '../../../components/ui/DataTable';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { Modal } from '../../../components/ui/Modal';
import { formatDate, formatDateTimeParts, todayLocal } from '../../../lib/domainServices';
import { ReceiptDrawer } from './ReceiptDrawer';
import { ReceiptDetailModal } from './ReceiptDetailModal';
import {
  Plus,
  PackageCheck,
  Eye,
  Pencil,
  CheckCircle2,
  XCircle,
  Building2,
  Clock,
  ShieldCheck,
  Ban,
  AlertTriangle
} from 'lucide-react';

export const ReceiptListView: React.FC = () => {
  const {
    rawMaterialReceipts,
    materialsMap,
    approveRawMaterialReceipt,
    cancelRawMaterialReceipt
  } = useErp();

  const { currentUser } = useAuth();
  const permissions = PermissionService.getRawMaterialReceiptPermission(currentUser.role);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [supplierFilter, setSupplierFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');

  // Modals / Drawer State
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedReceiptForEdit, setSelectedReceiptForEdit] = useState<RawMaterialReceipt | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<RawMaterialReceipt | null>(null);

  // Quick Cancel Modal State
  const [receiptToCancel, setReceiptToCancel] = useState<RawMaterialReceipt | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');

  // Extract unique suppliers for filter
  const uniqueSuppliers = useMemo(() => {
    const set = new Set<string>();
    rawMaterialReceipts.forEach((r) => {
      if (r.supplierName) set.add(r.supplierName);
    });
    return Array.from(set).sort();
  }, [rawMaterialReceipts]);

  // Filtered Receipts
  const filteredReceipts = useMemo(() => {
    return rawMaterialReceipts.filter((receipt) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        receipt.receiptNo.toLowerCase().includes(q) ||
        receipt.supplierName.toLowerCase().includes(q) ||
        receipt.supplierInvoiceNo.toLowerCase().includes(q) ||
        (receipt.vehicleNo && receipt.vehicleNo.toLowerCase().includes(q)) ||
        receipt.items.some((item) => {
          const mat = materialsMap.get(item.rawMaterialId);
          return (
            (mat && mat.name.toLowerCase().includes(q)) ||
            (mat && mat.code.toLowerCase().includes(q)) ||
            (item.lotNo && item.lotNo.toLowerCase().includes(q)) ||
            (item.supplierLotNo && item.supplierLotNo.toLowerCase().includes(q))
          );
        });

      const matchesStatus = statusFilter === 'ALL' || receipt.status === statusFilter;
      const matchesSupplier = supplierFilter === 'ALL' || receipt.supplierName === supplierFilter;
      const matchesDate = !dateFilter || receipt.receiptDate === dateFilter;

      return matchesSearch && matchesStatus && matchesSupplier && matchesDate;
    });
  }, [rawMaterialReceipts, searchQuery, statusFilter, supplierFilter, dateFilter, materialsMap]);

  // KPI Calculations
  const totalCount = rawMaterialReceipts.length;
  const draftCount = rawMaterialReceipts.filter((r) => r.status === 'Draft').length;
  const approvedCount = rawMaterialReceipts.filter((r) => r.status === 'Approved').length;
  const cancelledCount = rawMaterialReceipts.filter((r) => r.status === 'Cancelled').length;

  const handleExportCSV = () => {
    const headers = [
      'Receipt No',
      'Date',
      'Supplier',
      'Invoice / Challan No',
      'Vehicle No',
      'Status',
      'Items Count',
      'Total Received',
      'Total Rejected',
      'Total Approved',
      'Created By'
    ];

    const rows = filteredReceipts.map((r) => [
      r.receiptNo,
      r.receiptDate,
      `"${r.supplierName}"`,
      `"${r.supplierInvoiceNo}"`,
      `"${r.vehicleNo || ''}"`,
      r.status,
      r.items.length,
      r.items.reduce((s, i) => s + i.receivedQty, 0),
      r.items.reduce((s, i) => s + (i.rejectedQty || 0), 0),
      r.items.reduce((s, i) => s + i.approvedQty, 0),
      `"${r.createdBy}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `jay_polymers_receipts_${todayLocal()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const columns: Column<RawMaterialReceipt>[] = [
    {
      key: 'receiptNo',
      header: 'Receipt No',
      render: (r) => (
        <button
          type="button"
          onClick={() => setViewingReceipt(r)}
          className="font-mono hover:underline flex items-center gap-1.5 cursor-pointer text-sm font-medium text-brand-700 hover:text-brand-900"
        >
          <PackageCheck className="w-3.5 h-3.5 text-brand-600" />
          {r.receiptNo}
        </button>
      )
    },
    {
      key: 'receiptDate',
      header: 'Receipt Date',
      render: (r) => <span className="text-sm text-slate-700">{formatDate(r.receiptDate)}</span>
    },
    {
      key: 'supplierName',
      header: 'Supplier',
      render: (r) => (
        <div className="flex items-center gap-1.5 max-w-[180px] truncate" title={r.supplierName}>
          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate text-sm font-semibold text-slate-900">{r.supplierName}</span>
        </div>
      )
    },
    {
      key: 'supplierInvoiceNo',
      header: 'Supplier Invoice / Challan No',
      render: (r) => <span className="font-mono text-sm text-slate-700">{r.supplierInvoiceNo}</span>
    },
    {
      key: 'items',
      header: 'No. of Materials',
      render: (r) => {
        const firstMat = materialsMap.get(r.items[0]?.rawMaterialId);
        return (
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs bg-slate-100 text-slate-800 font-medium">
              {r.items.length} {r.items.length === 1 ? 'material' : 'materials'}
            </span>
            {firstMat && (
              <p className="truncate max-w-[140px] mt-0.5 text-xs text-slate-500" title={firstMat.name}>
                {firstMat.code}
                {r.items.length > 1 ? ` +${r.items.length - 1} more` : ''}
              </p>
            )}
          </div>
        );
      }
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />
    },
    {
      key: 'lastUpdated',
      header: 'Last Updated',
      render: (r) => {
        const parts = formatDateTimeParts(r.lastUpdated);
        return (
          <span className="font-mono text-xs text-slate-500">
            {parts.dateStr} {parts.timeStr}
          </span>
        );
      }
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'w-[130px] text-right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => setViewingReceipt(r)}
            className="p-1.5 text-slate-500 hover:text-brand-700 hover:bg-slate-100 rounded-md transition cursor-pointer"
            title="View Details"
          >
            <Eye className="w-4 h-4" />
          </button>

          {r.status === 'Draft' && permissions.canEdit && (
            <button
              type="button"
              onClick={() => {
                setSelectedReceiptForEdit(r);
                setIsDrawerOpen(true);
              }}
              className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-md transition cursor-pointer"
              title="Edit Draft"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}

          {r.status === 'Draft' && permissions.canApprove && (
            <button
              type="button"
              onClick={() => approveRawMaterialReceipt(r.id)}
              className="p-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition cursor-pointer"
              title="Approve & Credit Stock"
            >
              <CheckCircle2 className="w-4 h-4" />
            </button>
          )}

          {r.status !== 'Cancelled' && (
            (r.status === 'Draft' && permissions.canCreate) ||
            (r.status === 'Approved' && permissions.canCancel)
          ) && (
            <button
              type="button"
              onClick={() => {
                setReceiptToCancel(r);
                setCancelReason('');
                setCancelError('');
              }}
              className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-md transition cursor-pointer"
              title={r.status === 'Approved' ? 'Cancel Approved Receipt (Reverse Stock)' : 'Cancel Draft Receipt'}
            >
              <XCircle className="w-4 h-4" />
            </button>
          )}
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Raw Material Receipts (Inward)"
        description="Record, verify, and approve incoming raw materials against supplier invoices"
        breadcrumbs={[{ label: 'Inventory' }, { label: 'Material Receipts', active: true }]}
        actions={
          permissions.canCreate ? (
            <button
              type="button"
              onClick={() => {
                setSelectedReceiptForEdit(null);
                setIsDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Plus className="w-4 h-4" />
              <span>Record Receipt</span>
            </button>
          ) : undefined
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricCard
          label="Total Receipts"
          value={totalCount}
          icon={PackageCheck}
          variant="primary"
        />
        <MetricCard
          label="Draft Receipts"
          value={draftCount}
          icon={Clock}
          variant="default"
        />
        <MetricCard
          label="Approved (Live Stock)"
          value={approvedCount}
          icon={ShieldCheck}
          variant="success"
        />
        <MetricCard
          label="Cancelled Receipts"
          value={cancelledCount}
          icon={Ban}
          variant="danger"
        />
      </div>

      {/* Search and Filters */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by receipt no, supplier, invoice, material..."
        onResetFilters={() => {
          setSearchQuery('');
          setStatusFilter('ALL');
          setSupplierFilter('ALL');
          setDateFilter('');
        }}
        onExportCsv={handleExportCSV}
        totalCount={rawMaterialReceipts.length}
        filteredCount={filteredReceipts.length}
        filters={[
          {
            key: 'date',
            label: 'Receipt Date',
            type: 'date',
            value: dateFilter,
            onChange: setDateFilter
          },
          {
            key: 'status',
            label: 'Status',
            value: statusFilter,
            options: [
              { label: 'All Statuses', value: 'ALL' },
              { label: 'Draft', value: 'Draft' },
              { label: 'Approved', value: 'Approved' },
              { label: 'Cancelled', value: 'Cancelled' }
            ],
            onChange: setStatusFilter
          },
          {
            key: 'supplier',
            label: 'Supplier',
            value: supplierFilter,
            options: [
              { label: 'All Suppliers', value: 'ALL' },
              ...uniqueSuppliers.map((s) => ({ label: s, value: s }))
            ],
            onChange: setSupplierFilter
          }
        ]}
      />

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={filteredReceipts}
        keyExtractor={(r) => r.id}
        emptyMessage="No material receipts match the current search or filters."
      />

      {/* Drawer */}
      <ReceiptDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setSelectedReceiptForEdit(null);
        }}
        receiptToEdit={selectedReceiptForEdit}
      />

      {/* Detail Modal */}
      <ReceiptDetailModal
        isOpen={!!viewingReceipt}
        onClose={() => setViewingReceipt(null)}
        receipt={viewingReceipt}
        onEdit={(r) => {
          setSelectedReceiptForEdit(r);
          setIsDrawerOpen(true);
        }}
      />

      {/* Quick Cancel Modal from Table Action */}
      {receiptToCancel && (
        <Modal
          isOpen={true}
          onClose={() => {
            setReceiptToCancel(null);
            setCancelReason('');
            setCancelError('');
          }}
          title={`Cancel Receipt: ${receiptToCancel.receiptNo}`}
          subtitle={
            receiptToCancel.status === 'Approved'
              ? 'Stock reversal will occur and deduct credited quantities from raw material inventory.'
              : 'Cancel this draft receipt before approval.'
          }
          maxWidth="md"
        >
          <div className="space-y-4">
            {receiptToCancel.status === 'Approved' && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  Warning: Irreversible Stock Reversal
                </p>
                <p className="mt-1">
                  Cancelling will deduct received stock from inventory. Cancellation will be blocked if any material has already been consumed in production resulting in negative stock.
                </p>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Reason for Cancellation <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  setCancelError('');
                }}
                placeholder="e.g. Invoiced to wrong entity, shipment returned to vendor..."
                className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                  cancelError ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
                autoFocus
              />
              {cancelError && <p className="text-xs text-rose-500 mt-1">{cancelError}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setReceiptToCancel(null);
                  setCancelReason('');
                  setCancelError('');
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 rounded-lg cursor-pointer"
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!cancelReason.trim()) {
                    setCancelError('Cancellation reason is mandatory.');
                    return;
                  }
                  const res = cancelRawMaterialReceipt(receiptToCancel.id, cancelReason.trim());
                  if (res.success) {
                    setReceiptToCancel(null);
                    setCancelReason('');
                    setCancelError('');
                  } else {
                    setCancelError(res.message);
                  }
                }}
                className="inline-flex text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer items-center h-8 px-3 text-xs font-medium rounded-lg"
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
