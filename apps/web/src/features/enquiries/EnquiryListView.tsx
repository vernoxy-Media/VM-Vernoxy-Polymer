import React, { useState, useMemo } from 'react';
import { Enquiry, EnquiryStage } from '../../types';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SearchFilterBar, FilterConfig } from '../../components/ui/SearchFilterBar';
import { DataTable, Column } from '../../components/ui/DataTable';
import { EnquiryDrawer } from './EnquiryDrawer';
import { StageModal } from './StageModal';
import { EnquiryDetailModal } from './EnquiryDetailModal';
import {
  Plus,
  Eye,
  Pencil,
  ShoppingCart,
  RotateCcw
} from 'lucide-react';
import { todayLocal } from '../../lib/domainServices';

const STAGE_OPTIONS = [
  { label: 'All Stages', value: 'ALL' },
  { label: 'New', value: 'New' },
  { label: 'In Discussion', value: 'In Discussion' },
  { label: 'Quotation Sent', value: 'Quotation Sent' },
  { label: 'On Hold', value: 'On Hold' },
  { label: 'Won', value: 'Won' },
  { label: 'Lost', value: 'Lost' }
];

export const EnquiryListView: React.FC = () => {
  const { enquiries, customers, convertEnquiryToSalesOrder } = useErp();
  const { currentUser } = useAuth();
  const enquiryPerm = PermissionService.getEnquiryPermission(currentUser.role);
  const isAdmin = currentUser.role === 'Admin';

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [customerFilter, setCustomerFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');

  // Modals
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [enquiryToEdit, setEnquiryToEdit] = useState<Enquiry | null>(null);

  const [selectedEnquiryForDetail, setSelectedEnquiryForDetail] = useState<Enquiry | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const [selectedEnquiryForStage, setSelectedEnquiryForStage] = useState<Enquiry | null>(null);
  const [isStageModalOpen, setIsStageModalOpen] = useState(false);

  // Customer options for filter
  const customerOptions = useMemo(() => {
    return [
      { label: 'All Customers', value: 'ALL' },
      ...customers.map((c) => ({ label: c.name, value: c.id }))
    ];
  }, [customers]);

  // Filter Configs
  const filterConfigs: FilterConfig[] = useMemo(
    () => [
      {
        key: 'stage',
        label: 'Stage',
        value: stageFilter,
        options: STAGE_OPTIONS,
        onChange: setStageFilter
      },
      {
        key: 'customer',
        label: 'Customer',
        value: customerFilter,
        options: customerOptions,
        onChange: setCustomerFilter
      },
      {
        key: 'date',
        label: 'Enquiry Date',
        value: dateFilter,
        type: 'date',
        onChange: setDateFilter
      }
    ],
    [stageFilter, customerFilter, customerOptions, dateFilter]
  );

  // Filtered Enquiries
  const filteredEnquiries = useMemo(() => {
    return enquiries.filter((enq) => {
      // Search by Enquiry No, Customer or Grade name/code
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchNo = enq.enquiryNo.toLowerCase().includes(q);
        const matchCust = enq.customerName.toLowerCase().includes(q);
        const matchGrade = enq.items.some(
          (it) =>
            it.gradeName.toLowerCase().includes(q) ||
            it.gradeCode.toLowerCase().includes(q)
        );
        if (!matchNo && !matchCust && !matchGrade) return false;
      }

      // Filter by Stage
      if (stageFilter !== 'ALL' && enq.stage !== stageFilter) {
        return false;
      }

      // Filter by Customer
      if (customerFilter !== 'ALL' && enq.customerId !== customerFilter) {
        return false;
      }

      // Filter by Date
      if (dateFilter && enq.enquiryDate !== dateFilter) {
        return false;
      }

      return true;
    });
  }, [enquiries, searchQuery, stageFilter, customerFilter, dateFilter]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStageFilter('ALL');
    setCustomerFilter('ALL');
    setDateFilter('');
  };

  const handleOpenCreate = () => {
    setEnquiryToEdit(null);
    setIsDrawerOpen(true);
  };

  const handleOpenEdit = (enq: Enquiry) => {
    setEnquiryToEdit(enq);
    setIsDrawerOpen(true);
  };

  const handleOpenDetail = (enq: Enquiry) => {
    setSelectedEnquiryForDetail(enq);
    setIsDetailOpen(true);
  };

  const handleOpenStage = (enq: Enquiry) => {
    setSelectedEnquiryForStage(enq);
    setIsStageModalOpen(true);
  };

  const handleExportCsv = () => {
    if (filteredEnquiries.length === 0) return;
    const headers = [
      'Enquiry No',
      'Enquiry Date',
      'Customer',
      'Grades',
      'Total Quantity (KG)',
      'Expected Delivery Date',
      'Stage',
      'Follow-up Date',
      'Remarks',
      'Linked Sales Order'
    ];

    const rows = filteredEnquiries.map((e) => [
      `"${e.enquiryNo}"`,
      `"${e.enquiryDate}"`,
      `"${e.customerName.replace(/"/g, '""')}"`,
      `"${e.items.map((i) => `${i.gradeName} (${i.requiredQuantity} ${i.unit})`).join('; ')}"`,
      `"${e.items.reduce((sum, i) => sum + i.requiredQuantity, 0)}"`,
      `"${e.expectedDeliveryDate || ''}"`,
      `"${e.stage}"`,
      `"${e.followUpDate || ''}"`,
      `"${(e.remarks || '').replace(/"/g, '""')}"`,
      `"${e.linkedSalesOrderNo || ''}"`
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `jay_polymers_enquiries_${todayLocal()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getStageBadge = (stage: EnquiryStage) => <StatusBadge status={stage} size="sm" />;

  // Section 5.3: Columns specification
  const columns: Column<Enquiry>[] = [
    {
      key: 'enquiryNo',
      header: 'Enquiry No',
      sortable: true,
      className: 'w-28',
      render: (enq) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleOpenDetail(enq);
          }}
          className="font-mono hover:underline cursor-pointer flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-900"
        >
          {enq.enquiryNo}
        </button>
      )
    },
    {
      key: 'enquiryDate',
      header: 'Enquiry Date',
      sortable: true,
      className: 'w-28',
      render: (enq) => (
        <span className="text-sm text-slate-700">{enq.enquiryDate}</span>
      )
    },
    {
      key: 'customerName',
      header: 'Customer',
      sortable: true,
      className: 'min-w-[180px]',
      render: (enq) => (
        <div>
          <span className="block truncate text-sm font-semibold text-slate-900">{enq.customerName}</span>
          {enq.contactPerson && (
            <span className="block text-xs text-slate-500">
              Contact: {enq.contactPerson}
            </span>
          )}
        </div>
      )
    },
    {
      key: 'grades',
      header: 'Grade(s)',
      className: 'min-w-[200px]',
      render: (enq) => {
        const first = enq.items[0];
        if (!first) return <span className="text-slate-400 italic">No grades</span>;
        const extraCount = enq.items.length - 1;

        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-sm font-semibold text-slate-900">{first.gradeName}</span>
            {extraCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-xs bg-brand-50 text-brand-800 border border-brand-200 font-medium">
                +{extraCount}
              </span>
            )}
          </div>
        );
      }
    },
    {
      key: 'expectedDeliveryDate',
      header: 'Expected Delivery Date',
      sortable: true,
      className: 'w-36',
      render: (enq) => (
        <span className="text-sm text-slate-700">
          {enq.expectedDeliveryDate || '—'}
        </span>
      )
    },
    {
      key: 'stage',
      header: 'Stage',
      sortable: true,
      className: 'w-32 text-center',
      render: (enq) => getStageBadge(enq.stage)
    },
    {
      key: 'followUpDate',
      header: 'Follow-up Date',
      sortable: true,
      className: 'w-28',
      render: (enq) => (
        <span className="font-mono text-sm text-slate-700">
          {enq.followUpDate || '—'}
        </span>
      )
    },
    {
      key: 'lastUpdated',
      header: 'Last Updated',
      sortable: true,
      className: 'w-36',
      render: (enq) => (
        <span className="text-xs text-slate-500">
          {new Date(enq.lastUpdated).toLocaleDateString()}{' '}
          {new Date(enq.lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      )
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'w-36 text-right',
      render: (enq) => {
        const isClosed = enq.stage === 'Won' || enq.stage === 'Lost';
        const isWon = enq.stage === 'Won';

        return (
          <div
            className="flex items-center justify-end gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            {/* View */}
            <button
              type="button"
              onClick={() => handleOpenDetail(enq)}
              className="p-1.5 text-slate-500 hover:text-brand-800 hover:bg-slate-100 rounded-lg transition cursor-pointer"
              title="View Enquiry Detail"
            >
              <Eye className="w-4 h-4" />
            </button>

            {/* Edit (Section 5.3) */}
            {enquiryPerm.canEdit && (!isClosed || isAdmin) && (
              <button
                type="button"
                onClick={() => handleOpenEdit(enq)}
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                title={isClosed ? 'Edit Remarks' : 'Edit Enquiry'}
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            {/* Re-open Action for Closed (Lost / Won) Enquiries - Admin Only */}
            {isClosed && isAdmin && (
              <button
                type="button"
                onClick={() => handleOpenStage(enq)}
                className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition cursor-pointer"
                title={`Re-open Enquiry (${enq.stage})`}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}

            {/* Create Sales Order (shown only when Stage = Won) (Section 5.3) */}
            {isWon && (
              <button
                type="button"
                onClick={() => convertEnquiryToSalesOrder(enq.id)}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  enq.linkedSalesOrderNo
                    ? 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100'
                    : 'text-emerald-700 hover:text-white hover:bg-emerald-700 bg-emerald-50 border border-emerald-300'
                }`}
                title={
                  enq.linkedSalesOrderNo
                    ? `Linked to SO ${enq.linkedSalesOrderNo}`
                    : 'Create Sales Order'
                }
              >
                <ShoppingCart className="w-4 h-4" />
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
        title="Enquiry Management"
        description="Record commercial inquiries from customers for polymer grades, update stages, and initiate sales orders."
        breadcrumbs={[{ label: 'Customer Management' }, { label: 'Enquiries', active: true }]}
        actions={
          enquiryPerm.canCreate ? (
            <button
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 bg-brand-700 hover:bg-brand-800 text-white transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Add Enquiry
            </button>
          ) : undefined
        }
      />

      {/* Stage Flow Pipeline Banner (Section 5.5) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-2.5">
        <span className="text-xs font-medium text-slate-500 block">
          Enquiry Stage Pipeline Lifecycle
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          {[
            { name: 'New', count: enquiries.filter((e) => e.stage === 'New').length, color: 'bg-brand-500' },
            { name: 'In Discussion', count: enquiries.filter((e) => e.stage === 'In Discussion').length, color: 'bg-amber-500' },
            { name: 'Quotation Sent', count: enquiries.filter((e) => e.stage === 'Quotation Sent').length, color: 'bg-brand-300' },
            { name: 'On Hold', count: enquiries.filter((e) => e.stage === 'On Hold').length, color: 'bg-slate-400' },
            { name: 'Won', count: enquiries.filter((e) => e.stage === 'Won').length, color: 'bg-emerald-500' },
            { name: 'Lost', count: enquiries.filter((e) => e.stage === 'Lost').length, color: 'bg-rose-500' }
          ].map((stg) => (
            <button
              key={stg.name}
              type="button"
              onClick={() => setStageFilter(stageFilter === stg.name ? 'ALL' : stg.name)}
              aria-pressed={stageFilter === stg.name}
              className={`p-3 rounded-lg border text-left transition-colors cursor-pointer flex flex-col justify-between ${
                stageFilter === stg.name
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

      {/* Search and Filters Bar (Section 5.3) */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by Enquiry No, Customer or Grade..."
        filters={filterConfigs}
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        exportLabel="Export to Excel"
        totalCount={enquiries.length}
        filteredCount={filteredEnquiries.length}
      />

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={filteredEnquiries}
        keyExtractor={(item) => item.id}
        emptyMessage="No Enquiries Found"
        emptySubtext="Try adjusting your search criteria, stage filter or click 'Add Enquiry' to log a new request."
        onRowClick={handleOpenDetail}
        pageSize={10}
      />

      {/* Add / Edit Drawer */}
      <EnquiryDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setEnquiryToEdit(null);
        }}
        enquiryToEdit={enquiryToEdit}
      />

      {/* Stage Transition Modal */}
      <StageModal
        isOpen={isStageModalOpen}
        onClose={() => {
          setIsStageModalOpen(false);
          setSelectedEnquiryForStage(null);
        }}
        enquiry={selectedEnquiryForStage}
      />

      {/* Detail Modal */}
      <EnquiryDetailModal
        isOpen={isDetailOpen}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedEnquiryForDetail(null);
        }}
        enquiry={selectedEnquiryForDetail}
        onOpenEdit={handleOpenEdit}
        onOpenStageModal={handleOpenStage}
        canEdit={enquiryPerm.canEdit}
      />
    </div>
  );
};
