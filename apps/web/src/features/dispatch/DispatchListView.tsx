import React, { useState, useMemo } from 'react';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { DispatchRecord } from '../../types';
import { PageHeader } from '../../components/ui/PageHeader';
import { DataTable, Column } from '../../components/ui/DataTable';
import { SearchFilterBar, FilterConfig } from '../../components/ui/SearchFilterBar';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { MetricCard } from '../../components/ui/MetricCard';
import { Modal } from '../../components/ui/Modal';
import { DispatchDrawer } from './DispatchDrawer';
import { DispatchDetailModal } from './DispatchDetailModal';
import {
  Truck,
  Plus,
  CheckCircle2,
  Clock,
  PackageCheck,
  Eye,
  Pencil,
  XCircle} from 'lucide-react';
import { todayLocal } from '../../lib/domainServices';

export const DispatchListView: React.FC = () => {
  const { currentUser } = useAuth();
  const { dispatches, customers, executeDispatch, cancelDispatch } = useErp();
  const dispatchPerm = PermissionService.getDispatchPermission(currentUser.role);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCustomer, setFilterCustomer] = useState('ALL');
  const [filterType, setFilterType] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterDate, setFilterDate] = useState('');

  // Modals state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingDispatch, setEditingDispatch] = useState<DispatchRecord | null>(null);
  const [detailDispatch, setDetailDispatch] = useState<DispatchRecord | null>(null);
  const [cancellingDispatch, setCancellingDispatch] = useState<DispatchRecord | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');

  // Synchronize detailDispatch
  const activeDetailDispatch = useMemo(() => {
    if (!detailDispatch) return null;
    return dispatches.find((d) => d.id === detailDispatch.id) || detailDispatch;
  }, [dispatches, detailDispatch]);

  // Overall metrics
  const totalDispatches = dispatches.length;
  const finalizedDispatches = dispatches.filter((d) => d.status === 'Dispatched').length;
  const draftDispatches = dispatches.filter((d) => d.status === 'Draft').length;
  const totalQtyDispatched = dispatches
    .filter((d) => d.status === 'Dispatched')
    .reduce((acc, d) => acc + d.items.reduce((iAcc, item) => iAcc + item.dispatchQty, 0), 0);

  // Filter dispatches
  const filteredDispatches = useMemo(() => {
    return dispatches.filter((d) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchNo = d.dispatchNo.toLowerCase().includes(q);
        const matchCust = d.customerName.toLowerCase().includes(q);
        const matchSO = d.salesOrderNo.toLowerCase().includes(q);
        const matchVeh = d.vehicleNo ? d.vehicleNo.toLowerCase().includes(q) : false;
        if (!matchNo && !matchCust && !matchSO && !matchVeh) return false;
      }

      if (filterCustomer !== 'ALL' && d.customerId !== filterCustomer) return false;
      if (filterType !== 'ALL' && d.dispatchType !== filterType) return false;
      if (filterStatus !== 'ALL' && d.status !== filterStatus) return false;
      if (filterDate && d.dispatchDate !== filterDate) return false;

      return true;
    });
  }, [dispatches, searchQuery, filterCustomer, filterType, filterStatus, filterDate]);

  // Columns definition
  const columns: Column<DispatchRecord>[] = [
    {
      key: 'dispatchNo',
      header: 'Dispatch No',
      sortable: true,
      render: (item) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setDetailDispatch(item);
          }}
          className="font-extrabold text-brand-700 hover:text-brand-900 transition underline underline-offset-2 text-left"
        >
          {item.dispatchNo}
        </button>
      )
    },
    {
      key: 'dispatchDate',
      header: 'Dispatch Date',
      sortable: true,
      render: (item) => (
        <span className="text-sm text-slate-700">
          {item.dispatchDate}
        </span>
      )
    },
    {
      key: 'customerName',
      header: 'Customer',
      sortable: true,
      render: (item) => <span className="text-sm font-semibold text-slate-900">{item.customerName}</span>
    },
    {
      key: 'salesOrderNo',
      header: 'Sales Order No',
      sortable: true,
      render: (item) => (
        <span className="font-mono text-xs text-brand-800 bg-brand-50 px-2 py-0.5 rounded border border-brand-200 font-medium">
          {item.salesOrderNo}
        </span>
      )
    },
    {
      key: 'dispatchType',
      header: 'Dispatch Type',
      sortable: true,
      render: (item) => (
        <span
          className={`text-xs font-medium px-2 py-0.5 rounded-full ${
            item.dispatchType === 'Full Dispatch'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
          }`}
        >
          {item.dispatchType}
        </span>
      )
    },
    {
      key: 'itemsCount',
      header: 'No. of Grades',
      className: 'text-center',
      render: (item) => (
        <span className="text-xs text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-full font-medium">
          {item.items.length}
        </span>
      )
    },
    {
      key: 'vehicleNo',
      header: 'Vehicle No',
      render: (item) => (
        <span className="font-mono text-sm text-slate-700">
          {item.vehicleNo || '–'}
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
      render: (item) => {
        const isDraft = item.status === 'Draft';
        const isDispatched = item.status === 'Dispatched';
        const isCancelled = item.status === 'Cancelled';
        const canCancel = !isCancelled && (isDraft || (isDispatched && currentUser.role === 'Admin'));

        return (
          <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
            {/* 1. View */}
            <button
              type="button"
              onClick={() => setDetailDispatch(item)}
              className="p-1.5 text-slate-500 hover:text-brand-700 hover:bg-brand-50 rounded-lg transition cursor-pointer"
              title="View Details"
            >
              <Eye className="w-4 h-4" />
            </button>

            {/* 2. Edit (Draft only) */}
            {isDraft && dispatchPerm.canEdit && (
              <button
                type="button"
                onClick={() => {
                  setEditingDispatch(item);
                  setDrawerOpen(true);
                }}
                className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition cursor-pointer"
                title="Edit Draft Consignment"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            {/* 3. Dispatch (Draft only) */}
            {isDraft && dispatchPerm.canDispatch && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Execute and finalize Dispatch ${item.dispatchNo} now?`)) {
                    executeDispatch(item.id);
                  }
                }}
                className="p-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                title="Execute & Mark Dispatched"
              >
                <Truck className="w-4 h-4" />
              </button>
            )}

            {/* 4. Cancel */}
            {canCancel && (
              <button
                type="button"
                onClick={() => {
                  setCancellingDispatch(item);
                  setCancelReason('');
                }}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                title={isDispatched ? 'Cancel Dispatched Consignment (Admin only)' : 'Cancel Draft Consignment'}
              >
                <XCircle className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      }
    }
  ];

  // Filters config
  const filterConfigs: FilterConfig[] = [
    {
      key: 'customer',
      label: 'Customer',
      value: filterCustomer,
      onChange: setFilterCustomer,
      options: [
        { label: 'All Customers', value: 'ALL' },
        ...customers.map((c) => ({ label: c.name, value: c.id }))
      ]
    },
    {
      key: 'type',
      label: 'Dispatch Type',
      value: filterType,
      onChange: setFilterType,
      options: [
        { label: 'All Types (Full & Partial)', value: 'ALL' },
        { label: 'Full Dispatch', value: 'Full Dispatch' },
        { label: 'Partial Dispatch', value: 'Partial Dispatch' }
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
        { label: 'Dispatched', value: 'Dispatched' },
        { label: 'Cancelled', value: 'Cancelled' }
      ]
    },
    {
      key: 'date',
      label: 'Dispatch Date',
      type: 'date',
      value: filterDate,
      onChange: setFilterDate
    }
  ];

  const handleResetFilters = () => {
    setSearchQuery('');
    setFilterCustomer('ALL');
    setFilterType('ALL');
    setFilterStatus('ALL');
    setFilterDate('');
  };

  const handleExportCsv = () => {
    const headers = [
      'Dispatch No',
      'Date',
      'Customer',
      'Sales Order',
      'Type',
      'Total Qty',
      'Vehicle No',
      'Driver Name',
      'Driver Mobile',
      'LR Challan No',
      'Status'
    ];
    const rows = filteredDispatches.map((d) => [
      d.dispatchNo,
      d.dispatchDate,
      `"${d.customerName.replace(/"/g, '""')}"`,
      d.salesOrderNo,
      d.dispatchType,
      d.items.reduce((acc, curr) => acc + curr.dispatchQty, 0),
      d.vehicleNo || '',
      `"${(d.driverName || '').replace(/"/g, '""')}"`,
      d.driverMobile || '',
      d.lrChallanNo || '',
      d.status
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `jay_polymers_dispatches_${todayLocal()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dispatch Management"
        description="Outward delivery of finished grades against Sales Orders. Customer Stock priority deduction, delivery challans, and real-time order completion."
        actions={
          dispatchPerm.canCreate && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Plus className="w-4 h-4" />
              <span>Create Dispatch</span>
            </button>
          )
        }
      />

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Dispatches"
          value={totalDispatches}
          subtext="Full & Partial outward shipments"
          icon={Truck}
          variant="default"
        />
        <MetricCard
          label="Completed Dispatches"
          value={finalizedDispatches}
          subtext="Stock deducted & orders updated"
          icon={PackageCheck}
          variant="success"
        />
        <MetricCard
          label="Draft Consignments"
          value={draftDispatches}
          subtext="Prepared awaiting vehicle loading"
          icon={Clock}
          variant="warning"
        />
        <MetricCard
          label="Total Quantity Dispatched"
          value={`${totalQtyDispatched.toLocaleString()} KG`}
          subtext="Cumulative volume delivered"
          icon={CheckCircle2}
          variant="primary"
        />
      </div>

      {/* Search & Filter Bar */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by Dispatch No, Customer, Sales Order or Vehicle..."
        filters={filterConfigs}
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        exportLabel="Export to Excel"
        totalCount={totalDispatches}
        filteredCount={filteredDispatches.length}
      />

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={filteredDispatches}
        keyExtractor={(item) => item.id}
        onRowClick={(item) => setDetailDispatch(item)}
        emptyMessage="No dispatch records found"
        emptySubtext="Create an outward shipment or change filter parameters."
      />

      {/* Create / Edit Dispatch Drawer */}
      <DispatchDrawer
        isOpen={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setEditingDispatch(null);
        }}
        dispatchToEdit={editingDispatch}
      />

      {/* Dispatch Detail Modal */}
      <DispatchDetailModal
        isOpen={Boolean(activeDetailDispatch)}
        onClose={() => setDetailDispatch(null)}
        dispatch={activeDetailDispatch}
      />

      {/* Quick Cancel Modal */}
      {cancellingDispatch && (
        <Modal
          isOpen={Boolean(cancellingDispatch)}
          onClose={() => {
            setCancellingDispatch(null);
            setCancelReason('');
          }}
          title={`Cancel Dispatch: ${cancellingDispatch.dispatchNo}`}
          subtitle="Provide a cancellation reason to reverse stock and update sales orders"
          maxWidth="md"
        >
          <div className="space-y-4">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-medium">
              {cancellingDispatch.status === 'Dispatched' ? (
                <span>
                  <strong>Warning:</strong> Consignment <strong>{cancellingDispatch.dispatchNo}</strong> was already dispatched. Cancelling it will restore the grade stock and reverse the sales order dispatched quantities.
                </span>
              ) : (
                <span>
                  Cancelling draft consignment <strong>{cancellingDispatch.dispatchNo}</strong> will mark it as cancelled without impacting inventory.
                </span>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Cancellation Reason <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Vehicle breakdown, customer order cancelled, wrong consignment..."
                className="w-full resize-none bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                autoFocus
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setCancellingDispatch(null);
                  setCancelReason('');
                }}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!cancelReason.trim()) {
                    alert('Please enter a cancellation reason.');
                    return;
                  }
                  cancelDispatch(cancellingDispatch.id, cancelReason.trim());
                  setCancellingDispatch(null);
                  setCancelReason('');
                }}
                className="inline-flex text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer items-center h-9 px-4 text-sm font-medium rounded-lg"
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
