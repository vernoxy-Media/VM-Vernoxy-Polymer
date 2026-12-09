import React, { useState, useMemo } from 'react';
import { SalesOrder, SalesOrderStatus } from '../../types';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SearchFilterBar, FilterConfig } from '../../components/ui/SearchFilterBar';
import { DataTable, Column } from '../../components/ui/DataTable';
import { SalesOrderDrawer } from './SalesOrderDrawer';
import { SalesOrderDetailModal } from './SalesOrderDetailModal';
import { CancelOrderModal } from './CancelOrderModal';
import { CloseOrderModal } from './CloseOrderModal';
import { CreateBatchModal } from './CreateBatchModal';
import { CreateDispatchModal } from './CreateDispatchModal';
import {
  Plus,
  Eye,
  Pencil,
  XCircle,
  Factory,
  Truck} from 'lucide-react';
import { todayLocal } from '../../lib/domainServices';

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: 'ALL' },
  { label: 'Open', value: 'Open' },
  { label: 'In Production', value: 'In Production' },
  { label: 'Partially Dispatched', value: 'Partially Dispatched' },
  { label: 'Completed', value: 'Completed' },
  { label: 'Cancelled', value: 'Cancelled' }
];

const PO_OPTIONS = [
  { label: 'All Customer POs', value: 'ALL' },
  { label: 'PO Received', value: 'Received' },
  { label: 'PO Not Received', value: 'Not Received' }
];

export const SalesOrderListView: React.FC = () => {
  const { salesOrders, customers, cancelSalesOrder, closeSalesOrder } = useErp();
  const { currentUser } = useAuth();
  const permissions = PermissionService.getSalesOrderPermission(currentUser.role);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [customerFilter, setCustomerFilter] = useState('ALL');
  const [poFilter, setPoFilter] = useState('ALL');
  const [deliveryDateFilter, setDeliveryDateFilter] = useState('');

  // Modals
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [orderToEdit, setOrderToEdit] = useState<SalesOrder | null>(null);

  const [selectedOrderForDetail, setSelectedOrderForDetail] = useState<SalesOrder | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const [selectedOrderForCancel, setSelectedOrderForCancel] = useState<SalesOrder | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);

  const [selectedOrderForClose, setSelectedOrderForClose] = useState<SalesOrder | null>(null);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);

  const [selectedOrderForBatch, setSelectedOrderForBatch] = useState<SalesOrder | null>(null);
  const [batchGradeId, setBatchGradeId] = useState<string | undefined>();
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);

  const [selectedOrderForDispatch, setSelectedOrderForDispatch] = useState<SalesOrder | null>(null);
  const [dispatchGradeId, setDispatchGradeId] = useState<string | undefined>();
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);

  // Customer options for filter
  const customerOptions = useMemo(() => {
    return [
      { label: 'All Customers', value: 'ALL' },
      ...customers.map((c) => ({ label: c.name, value: c.id }))
    ];
  }, [customers]);

  // Section 6.3: Filters (Customer, Status, Delivery Date, Customer PO Received/Not Received)
  const filterConfigs: FilterConfig[] = useMemo(
    () => [
      {
        key: 'status',
        label: 'Status',
        value: statusFilter,
        options: STATUS_OPTIONS,
        onChange: setStatusFilter
      },
      {
        key: 'customer',
        label: 'Customer',
        value: customerFilter,
        options: customerOptions,
        onChange: setCustomerFilter
      },
      {
        key: 'poStatus',
        label: 'Customer PO',
        value: poFilter,
        options: PO_OPTIONS,
        onChange: setPoFilter
      },
      {
        key: 'deliveryDate',
        label: 'Delivery Date',
        value: deliveryDateFilter,
        type: 'date',
        onChange: setDeliveryDateFilter
      }
    ],
    [statusFilter, customerFilter, customerOptions, poFilter, deliveryDateFilter]
  );

  // Filtered Sales Orders
  const filteredSalesOrders = useMemo(() => {
    return salesOrders.filter((order) => {
      // Search: Sales Order No, Customer PO No, Customer or Grade
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchSO = order.salesOrderNo.toLowerCase().includes(q);
        const matchPO = order.customerPoNo ? order.customerPoNo.toLowerCase().includes(q) : false;
        const matchCustomer = order.customerName.toLowerCase().includes(q);
        const matchGrade = order.items.some(
          (it) => it.gradeName.toLowerCase().includes(q) || it.gradeCode.toLowerCase().includes(q)
        );
        if (!matchSO && !matchPO && !matchCustomer && !matchGrade) return false;
      }

      // Filter by Status
      if (statusFilter !== 'ALL' && order.status !== statusFilter) return false;

      // Filter by Customer
      if (customerFilter !== 'ALL' && order.customerId !== customerFilter) return false;

      // Filter by Customer PO (Received / Not Received)
      if (poFilter === 'Received' && (!order.customerPoNo || !order.customerPoNo.trim())) return false;
      if (poFilter === 'Not Received' && order.customerPoNo && order.customerPoNo.trim()) return false;

      // Filter by Delivery Date
      if (deliveryDateFilter && order.deliveryDate !== deliveryDateFilter) return false;

      return true;
    });
  }, [salesOrders, searchQuery, statusFilter, customerFilter, poFilter, deliveryDateFilter]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setCustomerFilter('ALL');
    setPoFilter('ALL');
    setDeliveryDateFilter('');
  };

  // Export to Excel / CSV (Section 6.3)
  const handleExportCsv = () => {
    const headers = [
      'Sales Order No',
      'Sales Order Date',
      'Customer',
      'Customer PO No',
      'Customer PO Date',
      'Grade(s)',
      'Total Ordered Qty',
      'Total Dispatched Qty',
      'Total Pending Qty',
      'Delivery Date',
      'Status',
      'Remarks'
    ];

    const rows = filteredSalesOrders.map((so) => [
      `"${so.salesOrderNo}"`,
      `"${so.salesOrderDate}"`,
      `"${so.customerName.replace(/"/g, '""')}"`,
      `"${so.customerPoNo || '-'}"`,
      `"${so.customerPoDate || '-'}"`,
      `"${so.items.map((i) => `${i.gradeName} (${i.orderedQty} ${i.unit})`).join('; ')}"`,
      `"${so.items.reduce((sum, i) => sum + i.orderedQty, 0)}"`,
      `"${so.items.reduce((sum, i) => sum + (i.dispatchedQty || 0), 0)}"`,
      `"${so.items.reduce((sum, i) => sum + (i.pendingQty || 0), 0)}"`,
      `"${so.deliveryDate}"`,
      `"${so.status}"`,
      `"${(so.remarks || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `sales_orders_${todayLocal()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const getStatusBadge = (status: SalesOrderStatus) => <StatusBadge status={status} size="sm" />;

  // Section 6.3: List Columns Specification
  const columns: Column<SalesOrder>[] = [
    {
      key: 'salesOrderNo',
      header: 'Sales Order No',
      sortable: true,
      className: 'w-32',
      render: (so) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setSelectedOrderForDetail(so);
            setIsDetailOpen(true);
          }}
          className="font-mono hover:underline transition text-left cursor-pointer flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-900"
          title="Click to view details"
        >
          <span>{so.salesOrderNo}</span>
        </button>
      )
    },
    {
      key: 'salesOrderDate',
      header: 'Sales Order Date',
      sortable: true,
      className: 'w-28',
      render: (so) => (
        <span className="text-sm text-slate-700">{so.salesOrderDate}</span>
      )
    },
    {
      key: 'customerName',
      header: 'Customer',
      sortable: true,
      render: (so) => (
        <div className="flex flex-col">
          <span className="leading-snug text-sm font-semibold text-slate-900">{so.customerName}</span>
          {so.enquiryNo && (
            <span className="text-xs text-brand-800 font-medium">From {so.enquiryNo}</span>
          )}
        </div>
      )
    },
    {
      key: 'customerPoNo',
      header: 'Customer PO No',
      className: 'w-32',
      render: (so) => (
        <span className="font-mono text-sm text-slate-700">
          {so.customerPoNo || '—'}
        </span>
      )
    },
    {
      key: 'items',
      header: 'Grade(s)',
      render: (so) => {
        if (!so.items || so.items.length === 0) return <span className="text-slate-400">—</span>;
        const first = so.items[0];
        const remaining = so.items.length - 1;
        return (
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-slate-900">
              {first.gradeName} {remaining > 0 && <span className="text-brand-700 font-extrabold text-xs">+{remaining}</span>}
            </span>
            <span className="font-mono text-xs text-slate-500">
              {first.gradeCode} • {first.orderedQty} {first.unit}
            </span>
          </div>
        );
      }
    },
    {
      key: 'deliveryDate',
      header: 'Delivery Date',
      sortable: true,
      className: 'w-28',
      render: (so) => (
        <span className="text-sm text-slate-700">{so.deliveryDate}</span>
      )
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      className: 'w-36 text-center',
      render: (so) => getStatusBadge(so.status)
    },
    {
      key: 'lastUpdated',
      header: 'Last Updated',
      sortable: true,
      className: 'w-28',
      render: (so) => (
        <span className="text-xs text-slate-500">
          {new Date(so.lastUpdated).toLocaleDateString()}
        </span>
      )
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'w-36 text-right',
      render: (so) => {
        const isCancelled = so.status === 'Cancelled';
        const isCompleted = so.status === 'Completed';
        const hasDispatches = (so.linkedDispatches && so.linkedDispatches.length > 0) ||
          so.items.some((i) => (i.dispatchedQty || 0) > 0);
        const totalPending = so.items.reduce((sum, it) => sum + (it.pendingQty || 0), 0);
        const canCancel = !isCancelled && !hasDispatches && permissions.canCancel;

        return (
          <div
            className="flex items-center justify-end gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* View */}
            <button
              type="button"
              onClick={() => {
                setSelectedOrderForDetail(so);
                setIsDetailOpen(true);
              }}
              className="p-1.5 md:p-2 text-slate-500 hover:text-brand-800 hover:bg-slate-100 rounded-lg transition cursor-pointer"
              title="View Sales Order Detail"
            >
              <Eye className="w-4 h-4 md:w-4.5 md:h-4.5" />
            </button>

            {/* Edit */}
            {permissions.canEdit && !isCancelled && !isCompleted && (
              <button
                type="button"
                onClick={() => {
                  setOrderToEdit(so);
                  setIsDrawerOpen(true);
                }}
                className="p-1.5 md:p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                title="Edit Sales Order"
              >
                <Pencil className="w-4 h-4 md:w-4.5 md:h-4.5" />
              </button>
            )}

            {/* Create Batch */}
            {PermissionService.canCreateBatchFromSalesOrder(currentUser.role) && !isCancelled && !isCompleted && (
              <button
                type="button"
                onClick={() => {
                  setSelectedOrderForBatch(so);
                  setBatchGradeId(so.items[0]?.gradeId);
                  setIsBatchModalOpen(true);
                }}
                className="p-1.5 md:p-2 text-amber-700 hover:text-amber-900 hover:bg-amber-50 rounded-lg transition cursor-pointer"
                title="Create Batch"
              >
                <Factory className="w-4 h-4 md:w-4.5 md:h-4.5" />
              </button>
            )}

            {/* Create Dispatch */}
            {permissions.canCreateDispatch && !isCancelled && totalPending > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedOrderForDispatch(so);
                  setDispatchGradeId(so.items[0]?.gradeId);
                  setIsDispatchModalOpen(true);
                }}
                className="p-1.5 md:p-2 text-purple-700 hover:text-purple-900 hover:bg-purple-50 rounded-lg transition cursor-pointer"
                title="Create Dispatch"
              >
                <Truck className="w-4 h-4 md:w-4.5 md:h-4.5" />
              </button>
            )}

            {/* Cancel (Rule 6.7: Disabled if dispatch exists) */}
            {canCancel && (
              <button
                type="button"
                onClick={() => {
                  setSelectedOrderForCancel(so);
                  setIsCancelModalOpen(true);
                }}
                className="p-1.5 md:p-2 text-rose-500 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                title="Cancel Sales Order"
              >
                <XCircle className="w-4 h-4 md:w-4.5 md:h-4.5" />
              </button>
            )}
          </div>
        );
      }
    }
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Sales Order Management"
        description="Confirmed customer orders for polymer grades, production batch planning, dispatches, and delivery status tracking."
        breadcrumbs={[{ label: 'Customer Management' }, { label: 'Sales Orders', active: true }]}
        actions={
          permissions.canCreate ? (
            <button
              onClick={() => {
                setOrderToEdit(null);
                setIsDrawerOpen(true);
              }}
              className="inline-flex items-center gap-2 bg-brand-700 hover:bg-brand-800 text-white transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Add Sales Order
            </button>
          ) : undefined
        }
      />

      {/* Status Lifecycle Pipeline Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-2.5">
        <span className="text-xs font-medium text-slate-500 block">
          Sales Order Status Pipeline
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
          {[
            { name: 'Open', count: salesOrders.filter((s) => s.status === 'Open').length, color: 'bg-brand-500' },
            { name: 'In Production', count: salesOrders.filter((s) => s.status === 'In Production').length, color: 'bg-amber-500' },
            { name: 'Partially Dispatched', count: salesOrders.filter((s) => s.status === 'Partially Dispatched').length, color: 'bg-brand-300' },
            { name: 'Completed', count: salesOrders.filter((s) => s.status === 'Completed').length, color: 'bg-emerald-500' },
            { name: 'Cancelled', count: salesOrders.filter((s) => s.status === 'Cancelled').length, color: 'bg-rose-500' }
          ].map((stg) => (
            <button
              key={stg.name}
              type="button"
              onClick={() => setStatusFilter(statusFilter === stg.name ? 'ALL' : stg.name)}
              aria-pressed={statusFilter === stg.name}
              className={`p-3 rounded-lg border text-left transition-colors cursor-pointer flex flex-col justify-between ${
                statusFilter === stg.name
                  ? 'border-brand-300 bg-brand-50 ring-1 ring-inset ring-brand-300'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 truncate"><span className={`w-1.5 h-1.5 rounded-full shrink-0 ${stg.color}`} aria-hidden="true" />{stg.name}</span>
              <span className="text-xl font-semibold text-slate-900 tabular-nums mt-1">{stg.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Search and Filters Bar (Section 6.3) */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by Sales Order No, Customer PO No, Customer or Grade..."
        filters={filterConfigs}
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        exportLabel="Export to Excel"
        totalCount={salesOrders.length}
        filteredCount={filteredSalesOrders.length}
      />

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={filteredSalesOrders}
        keyExtractor={(item) => item.id}
        emptyMessage="No Sales Orders Found"
        emptySubtext="Try adjusting your filters, search term, or click 'Add Sales Order' to register a new order."
        onRowClick={(so) => {
          setSelectedOrderForDetail(so);
          setIsDetailOpen(true);
        }}
        pageSize={10}
      />

      {/* Add / Edit Drawer */}
      <SalesOrderDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setOrderToEdit(null);
        }}
        orderToEdit={orderToEdit}
      />

      {/* Detail Modal */}
      <SalesOrderDetailModal
        isOpen={isDetailOpen}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedOrderForDetail(null);
        }}
        order={selectedOrderForDetail}
        onOpenEdit={(so) => {
          setOrderToEdit(so);
          setIsDrawerOpen(true);
        }}
        onOpenCancelModal={(so) => {
          setSelectedOrderForCancel(so);
          setIsCancelModalOpen(true);
        }}
        onOpenCloseModal={(so) => {
          setSelectedOrderForClose(so);
          setIsCloseModalOpen(true);
        }}
        onOpenCreateBatchModal={(so, gid) => {
          setSelectedOrderForBatch(so);
          setBatchGradeId(gid);
          setIsBatchModalOpen(true);
        }}
        onOpenCreateDispatchModal={(so, gid) => {
          setSelectedOrderForDispatch(so);
          setDispatchGradeId(gid);
          setIsDispatchModalOpen(true);
        }}
      />

      {/* Cancel Order Modal */}
      <CancelOrderModal
        isOpen={isCancelModalOpen}
        onClose={() => {
          setIsCancelModalOpen(false);
          setSelectedOrderForCancel(null);
        }}
        order={selectedOrderForCancel}
        onConfirm={(reason) => {
          if (selectedOrderForCancel) cancelSalesOrder(selectedOrderForCancel.id, reason);
        }}
      />

      {/* Close Order Modal */}
      <CloseOrderModal
        isOpen={isCloseModalOpen}
        onClose={() => {
          setIsCloseModalOpen(false);
          setSelectedOrderForClose(null);
        }}
        order={selectedOrderForClose}
        onConfirm={(remark) => {
          if (selectedOrderForClose) closeSalesOrder(selectedOrderForClose.id, remark);
        }}
      />

      {/* Create Batch Modal */}
      <CreateBatchModal
        isOpen={isBatchModalOpen}
        onClose={() => {
          setIsBatchModalOpen(false);
          setSelectedOrderForBatch(null);
          setBatchGradeId(undefined);
        }}
        order={selectedOrderForBatch}
        preselectedGradeId={batchGradeId}
      />

      {/* Create Dispatch Modal */}
      <CreateDispatchModal
        isOpen={isDispatchModalOpen}
        onClose={() => {
          setIsDispatchModalOpen(false);
          setSelectedOrderForDispatch(null);
          setDispatchGradeId(undefined);
        }}
        order={selectedOrderForDispatch}
        preselectedGradeId={dispatchGradeId}
      />
    </div>
  );
};
