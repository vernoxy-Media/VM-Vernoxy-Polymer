import React, { useState, useMemo } from 'react';
import { Customer } from '../../types';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar, FilterConfig } from '../../components/ui/SearchFilterBar';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { CustomerDrawer } from './CustomerDrawer';
import { CustomerDetailModal } from './CustomerDetailModal';
import {
  Plus,
  Eye,
  Pencil,
  Power} from 'lucide-react';

export const CustomerListView: React.FC = () => {
  const { customers, enquiries, salesOrders, createCustomer, updateCustomer, toggleCustomerStatus } = useErp();
  const { currentUser } = useAuth();
  const customerPerm = PermissionService.getCustomerPermission(currentUser.role);

  // Live open counts computation per customer
  const openEnquiriesMap = useMemo(() => {
    const map = new Map<string, number>();
    enquiries.forEach((e) => {
      if (e.stage !== 'Won' && e.stage !== 'Lost') {
        map.set(e.customerId, (map.get(e.customerId) || 0) + 1);
      }
    });
    return map;
  }, [enquiries]);

  const openSalesOrdersMap = useMemo(() => {
    const map = new Map<string, number>();
    salesOrders.forEach((so) => {
      if (so.status !== 'Completed' && so.status !== 'Cancelled') {
        map.set(so.customerId, (map.get(so.customerId) || 0) + 1);
      }
    });
    return map;
  }, [salesOrders]);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [cityFilter, setCityFilter] = useState<string>('ALL');

  // Modals / Drawers State
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [customerToEdit, setCustomerToEdit] = useState<Customer | null>(null);

  const [selectedCustomerForDetail, setSelectedCustomerForDetail] = useState<Customer | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Deactivate/Activate Confirmation
  const [confirmCustomer, setConfirmCustomer] = useState<Customer | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  // Extract unique cities from customers list
  const uniqueCities = useMemo(() => {
    const set = new Set<string>();
    customers.forEach((c) => {
      if (c.city && c.city.trim()) {
        set.add(c.city.trim());
      }
    });
    return Array.from(set).sort();
  }, [customers]);

  // Filter Configuration
  const filterConfigs: FilterConfig[] = useMemo(
    () => [
      {
        key: 'status',
        label: 'Status',
        value: statusFilter,
        options: [
          { label: 'All Statuses', value: 'ALL' },
          { label: 'Active', value: 'Active' },
          { label: 'Inactive', value: 'Inactive' }
        ],
        onChange: setStatusFilter
      },
      {
        key: 'city',
        label: 'City',
        value: cityFilter,
        options: [
          { label: 'All Cities', value: 'ALL' },
          ...uniqueCities.map((city) => ({ label: city, value: city }))
        ],
        onChange: setCityFilter
      }
    ],
    [statusFilter, cityFilter, uniqueCities]
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setCityFilter('ALL');
  };

  // Filtered dataset
  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      // 1. Search Query (Customer name, code, mobile, GST)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = c.name.toLowerCase().includes(q);
        const matchesCode = c.code.toLowerCase().includes(q);
        const matchesMobile = c.mobile.includes(q);
        const matchesGst = c.gstNumber ? c.gstNumber.toLowerCase().includes(q) : false;
        const matchesContact = c.contactPerson.toLowerCase().includes(q);

        if (!matchesName && !matchesCode && !matchesMobile && !matchesGst && !matchesContact) {
          return false;
        }
      }

      // 2. Status Filter
      if (statusFilter !== 'ALL' && c.status !== statusFilter) {
        return false;
      }

      // 3. City Filter
      if (cityFilter !== 'ALL' && c.city?.toLowerCase() !== cityFilter.toLowerCase()) {
        return false;
      }

      return true;
    });
  }, [customers, searchQuery, statusFilter, cityFilter]);

  // Export to CSV
  const handleExportCsv = () => {
    const headers = [
      'Customer Code',
      'Customer Name',
      'Contact Person',
      'Mobile',
      'Email',
      'City',
      'State',
      'Pincode',
      'GST Number',
      'Status',
      'Billing Address',
      'Delivery Address',
      'Open Enquiries',
      'Open Sales Orders'
    ];

    const rows = filteredCustomers.map((c) => [
      `"${c.code}"`,
      `"${c.name.replace(/"/g, '""')}"`,
      `"${c.contactPerson.replace(/"/g, '""')}"`,
      `"${c.mobile}"`,
      `"${c.email || ''}"`,
      `"${c.city || ''}"`,
      `"${c.state || ''}"`,
      `"${c.pincode || ''}"`,
      `"${c.gstNumber || ''}"`,
      `"${c.status}"`,
      `"${c.billingAddress.replace(/"/g, '""')}"`,
      `"${(c.deliveryAddress || c.billingAddress).replace(/"/g, '""')}"`,
      openEnquiriesMap.get(c.id) || 0,
      openSalesOrdersMap.get(c.id) || 0
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `VernoxyPolymers_Customers_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Open Handlers
  const handleOpenAdd = () => {
    setCustomerToEdit(null);
    setIsDrawerOpen(true);
  };

  const handleOpenEdit = (customer: Customer) => {
    setCustomerToEdit(customer);
    setIsDrawerOpen(true);
  };

  const handleOpenDetail = (customer: Customer) => {
    setSelectedCustomerForDetail(customer);
    setIsDetailOpen(true);
  };

  const handlePromptToggleStatus = (customer: Customer) => {
    setConfirmCustomer(customer);
    setIsConfirmOpen(true);
  };

  const handleConfirmToggleStatus = () => {
    if (confirmCustomer) {
      toggleCustomerStatus(confirmCustomer.id);
      setIsConfirmOpen(false);
      setConfirmCustomer(null);
    }
  };

  const handleFormSubmit = (formData: any) => {
    if (customerToEdit) {
      return updateCustomer(customerToEdit.id, formData);
    } else {
      return createCustomer(formData);
    }
  };

  // Table Columns Definition (Styled matching other master tables)
  const columns: Column<Customer>[] = [
    {
      key: 'code',
      header: 'Customer Code',
      sortable: true,
      className: 'w-36',
      render: (c) => (
        <button
          type="button"
          onClick={() => handleOpenDetail(c)}
          className="font-mono hover:underline cursor-pointer text-sm font-medium text-brand-700 hover:text-brand-900"
          title="Click to view Customer 360° Profile"
        >
          {c.code}
        </button>
      )
    },
    {
      key: 'name',
      header: 'Customer Name',
      sortable: true,
      render: (c) => (
        <div className="space-y-0.5">
          <span className="block leading-snug text-sm font-semibold text-slate-900">
            {c.name}
          </span>
          {c.gstNumber && (
            <span className="font-mono block text-xs text-slate-500">
              GST: {c.gstNumber}
            </span>
          )}
        </div>
      )
    },
    {
      key: 'contactPerson',
      header: 'Contact Person',
      sortable: true,
      className: 'w-44',
      render: (c) => (
        <span className="block text-sm text-slate-700">
          {c.contactPerson}
        </span>
      )
    },
    {
      key: 'mobile',
      header: 'Mobile',
      className: 'w-32',
      render: (c) => (
        <span className="block tabular-nums text-sm text-slate-700">
          {c.mobile}
        </span>
      )
    },
    {
      key: 'city',
      header: 'City',
      sortable: true,
      className: 'w-28',
      render: (c) => (
        <span className="block text-sm text-slate-700">
          {c.city || '—'}
        </span>
      )
    },
    {
      key: 'openEnquiriesCount',
      header: 'Open Enquiries',
      sortable: true,
      className: 'w-28 text-center',
      render: (c) => {
        const count = openEnquiriesMap.get(c.id) || 0;
        return (
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums ${
              count > 0
                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {count}
          </span>
        );
      }
    },
    {
      key: 'openSalesOrdersCount',
      header: 'Open Sales Orders',
      sortable: true,
      className: 'w-36 text-center',
      render: (c) => {
        const count = openSalesOrdersMap.get(c.id) || 0;
        return (
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums ${
              count > 0
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {count}
          </span>
        );
      }
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      className: 'w-24 text-center',
      render: (c) => <StatusBadge status={c.status} size="sm" />
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'w-32 text-right',
      render: (c) => (
        <div className="flex items-center justify-end gap-1.5">
          {/* View Details */}
          <button
            type="button"
            onClick={() => handleOpenDetail(c)}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
            title="View Customer Profile (360°)"
          >
            <Eye className="w-4 h-4" />
          </button>

          {/* Edit Customer */}
          {customerPerm.canEdit && (
            <button
              type="button"
              onClick={() => handleOpenEdit(c)}
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
              title="Edit Customer"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}

          {/* Activate/Deactivate */}
          {customerPerm.canDeactivate && (
            <button
              type="button"
              onClick={() => handlePromptToggleStatus(c)}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                c.status === 'Active'
                  ? 'text-slate-400 hover:text-amber-700 hover:bg-amber-50'
                  : 'text-slate-400 hover:text-emerald-700 hover:bg-emerald-50'
              }`}
              title={c.status === 'Active' ? 'Deactivate Customer' : 'Activate Customer'}
            >
              <Power className="w-4 h-4" />
            </button>
          )}
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Customer Management"
        description="Directory of registered polymer buyers, contact details, open enquiries, sales orders, and allocated stock."
        breadcrumbs={[
          { label: 'Commercial', active: false },
          { label: 'Customers', active: true }
        ]}
        actions={
          customerPerm.canCreate && (
            <button
              type="button"
              onClick={handleOpenAdd}
              className="bg-brand-700 text-white hover:bg-brand-800 transition flex items-center gap-2 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Plus className="w-4 h-4" />
              <span>Add Customer</span>
            </button>
          )
        }
      />

      {/* Search & Filter Bar */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search customer by name, code, mobile, contact, GST..."
        filters={filterConfigs}
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        exportLabel="Export to CSV"
        totalCount={customers.length}
        filteredCount={filteredCustomers.length}
      />

      {/* Customer Data Table */}
      <DataTable
        columns={columns}
        data={filteredCustomers}
        keyExtractor={(item) => item.id}
        pageSize={10}
        pageSizeOptions={[5, 10, 20]}
        emptyMessage="No customers match your criteria"
        emptySubtext="Try clearing your search terms or filter selections."
      />

      {/* Slide-over Drawer for Add/Edit */}
      <CustomerDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setCustomerToEdit(null);
        }}
        customerToEdit={customerToEdit}
        onSubmit={handleFormSubmit}
      />

      {/* 5-Tab Detail Modal */}
      <CustomerDetailModal
        isOpen={isDetailOpen}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedCustomerForDetail(null);
        }}
        customer={selectedCustomerForDetail}
        onOpenEdit={(cust) => {
          setIsDetailOpen(false);
          handleOpenEdit(cust);
        }}
        onToggleStatus={(cust) => {
          setIsDetailOpen(false);
          handlePromptToggleStatus(cust);
        }}
        canEdit={customerPerm.canEdit}
      />

      {/* Deactivate/Activate Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={handleConfirmToggleStatus}
        title={
          confirmCustomer?.status === 'Active'
            ? `Deactivate Customer: ${confirmCustomer?.name}`
            : `Activate Customer: ${confirmCustomer?.name}`
        }
        message={
          confirmCustomer?.status === 'Active'
            ? (confirmCustomer.openSalesOrdersCount || 0) > 0 || (confirmCustomer.gradeStockCount || 0) > 0
              ? `Warning: Customer has ${(confirmCustomer.openSalesOrdersCount || 0)} open sales orders or allocated stock. Business rules will block deactivation if active orders exist.`
              : `Are you sure you want to deactivate ${confirmCustomer?.name} (${confirmCustomer?.code})? The customer will no longer be selectable for new enquiries or sales orders.`
            : `Are you sure you want to reactivate ${confirmCustomer?.name} (${confirmCustomer?.code})?`
        }
        confirmLabel={confirmCustomer?.status === 'Active' ? 'Deactivate' : 'Activate'}
        variant={confirmCustomer?.status === 'Active' ? 'warning' : 'primary'}
      />
    </div>
  );
};
