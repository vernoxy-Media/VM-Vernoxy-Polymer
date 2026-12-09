import React, { useState, useMemo } from 'react';
import { Supplier } from '../../types';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar, FilterConfig } from '../../components/ui/SearchFilterBar';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { SupplierDrawer } from './SupplierDrawer';
import { SupplierDetailModal } from './SupplierDetailModal';
import { formatDate } from '../../lib/domainServices';
import {
  Plus,
  Eye,
  Pencil,
  Power,
  Boxes} from 'lucide-react';

export const SupplierListView: React.FC = () => {
  const {
    suppliers,
    rawMaterials,
    rawMaterialReceipts,
    createSupplier,
    updateSupplier,
    toggleSupplierStatus,
    getSupplierMaterialsSupplied
  } = useErp();
  const { currentUser } = useAuth();
  const supplierPerm = PermissionService.getSupplierPermission(currentUser.role);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [cityFilter, setCityFilter] = useState<string>('ALL');

  // Modals / Drawers State
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [supplierToEdit, setSupplierToEdit] = useState<Supplier | null>(null);

  const [selectedSupplierForDetail, setSelectedSupplierForDetail] = useState<Supplier | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Deactivate/Activate Confirmation
  const [confirmSupplier, setConfirmSupplier] = useState<Supplier | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  // Compute Last Receipt Date per supplier (VM-036 Doc 2, Section 2.2)
  const lastReceiptDateMap = useMemo(() => {
    const map = new Map<string, string>();
    rawMaterialReceipts.forEach((r) => {
      if (r.status === 'Approved' && r.supplierName && r.receiptDate) {
        const key = r.supplierName.trim().toLowerCase();
        const existing = map.get(key);
        if (!existing || new Date(r.receiptDate).getTime() > new Date(existing).getTime()) {
          map.set(key, r.receiptDate);
        }
      }
    });
    return map;
  }, [rawMaterialReceipts]);

  // Extract unique cities for filter
  const uniqueCities = useMemo(() => {
    const set = new Set<string>();
    suppliers.forEach((s) => {
      if (s.city && s.city.trim()) {
        set.add(s.city.trim());
      }
    });
    return Array.from(set).sort();
  }, [suppliers]);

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

  // Search & Filter Execution
  const filteredSuppliers = useMemo(() => {
    return suppliers.filter((supplier) => {
      // 1. Search Query (name, code, mobile, gst)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = supplier.name.toLowerCase().includes(q);
        const matchCode = supplier.code.toLowerCase().includes(q);
        const matchMobile = supplier.mobile.toLowerCase().includes(q);
        const matchGst = supplier.gstNumber?.toLowerCase().includes(q) || false;
        const matchContact = supplier.contactPerson.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchMobile && !matchGst && !matchContact) {
          return false;
        }
      }

      // 2. Status Filter
      if (statusFilter !== 'ALL' && supplier.status !== statusFilter) {
        return false;
      }

      // 3. City Filter
      if (cityFilter !== 'ALL' && (supplier.city || '').toLowerCase() !== cityFilter.toLowerCase()) {
        return false;
      }

      return true;
    });
  }, [suppliers, searchQuery, statusFilter, cityFilter]);

  // Export to Excel / CSV
  const handleExportCSV = () => {
    const headers = [
      'Supplier Code',
      'Supplier Name',
      'Contact Person',
      'Mobile',
      'Email',
      'Address',
      'City',
      'State',
      'Pincode',
      'GST Number',
      'Payment Terms',
      'Materials Supplied',
      'Last Receipt Date',
      'Status'
    ];

    const rows = filteredSuppliers.map((s) => {
      const matCount = getSupplierMaterialsSupplied(s.name).length;
      const lastReceipt = lastReceiptDateMap.get(s.name.trim().toLowerCase()) || '—';
      return [
        s.code,
        `"${s.name.replace(/"/g, '""')}"`,
        `"${s.contactPerson.replace(/"/g, '""')}"`,
        s.mobile,
        s.email || '',
        `"${(s.address || '').replace(/"/g, '""')}"`,
        s.city || '',
        s.state || '',
        s.pincode || '',
        s.gstNumber || '',
        s.paymentTerms || '',
        matCount,
        lastReceipt,
        s.status
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `jay_polymers_suppliers_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenDetail = (supplier: Supplier) => {
    setSelectedSupplierForDetail(supplier);
    setIsDetailOpen(true);
  };

  const handleOpenEdit = (supplier: Supplier) => {
    setSupplierToEdit(supplier);
    setIsDrawerOpen(true);
  };

  const handleToggleClick = (supplier: Supplier) => {
    setConfirmSupplier(supplier);
    setIsConfirmOpen(true);
  };

  const handleConfirmToggle = () => {
    if (confirmSupplier) {
      toggleSupplierStatus(confirmSupplier.id);
      setIsConfirmOpen(false);
      setConfirmSupplier(null);
    }
  };

  // Check if supplier is default supplier of active materials (for warning message in deactivation)
  const activeMaterialsUsingConfirmSupplier = useMemo(() => {
    if (!confirmSupplier || confirmSupplier.status !== 'Active') return [];
    return rawMaterials.filter(
      (m) =>
        m.status === 'Active' &&
        m.defaultSupplier &&
        m.defaultSupplier.trim().toLowerCase() === confirmSupplier.name.trim().toLowerCase()
    );
  }, [confirmSupplier, rawMaterials]);

  // Active materials picked on the supplier form. They are a warning only: deactivation stays allowed.
  const suppliedActiveMaterials = useMemo(() => {
    if (!confirmSupplier || confirmSupplier.status !== 'Active') return [];
    const picked = new Set(confirmSupplier.materialIds || []);
    return rawMaterials.filter((m) => m.status === 'Active' && picked.has(m.id));
  }, [confirmSupplier, rawMaterials]);

  // a long list is cut short so the dialog stays readable
  const suppliedNames =
    suppliedActiveMaterials.slice(0, 5).map((m) => `${m.code} (${m.name})`).join(', ') +
    (suppliedActiveMaterials.length > 5 ? ` and ${suppliedActiveMaterials.length - 5} more` : '');

  // Table Columns Definition (VM-036 Doc 2, Section 2.2)
  const columns: Column<Supplier>[] = [
    {
      key: 'code',
      header: 'Supplier Code',
      className: 'w-[140px]',
      render: (supplier) => (
        <button
          type="button"
          onClick={() => handleOpenDetail(supplier)}
          className="font-mono hover:underline flex items-center gap-1.5 cursor-pointer text-left text-sm font-medium text-brand-700 hover:text-brand-900"
          title="Click to view supplier details"
        >
          <span>{supplier.code}</span>
        </button>
      )
    },
    {
      key: 'name',
      header: 'Supplier Name',
      render: (supplier) => (
        <span
          onClick={() => handleOpenDetail(supplier)}
          className="font-bold text-sm text-slate-900 hover:text-brand-800 cursor-pointer block leading-snug"
        >
          {supplier.name}
        </span>
      )
    },
    {
      key: 'contactPerson',
      header: 'Contact Person',
      render: (supplier) => (
        <span className="block text-sm text-slate-700">{supplier.contactPerson}</span>
      )
    },
    {
      key: 'mobile',
      header: 'Mobile',
      className: 'w-[130px]',
      render: (supplier) => (
        <span className="block tabular-nums text-sm text-slate-700">{supplier.mobile}</span>
      )
    },
    {
      key: 'city',
      header: 'City',
      className: 'w-[130px]',
      render: (supplier) => (
        <span className="block text-sm text-slate-700">
          {supplier.city || '—'}
        </span>
      )
    },
    {
      key: 'materialsSupplied',
      header: 'Materials Supplied',
      className: 'w-[140px] text-center',
      render: (supplier) => {
        // the materials picked on the supplier form (the same list as the details tab)
        const count = getSupplierMaterialsSupplied(supplier.name).length;
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
              count > 0 ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-500'
            }`}
            title={`${count} raw material(s) selected under Materials Supplied of this vendor`}
          >
            <Boxes className="w-3.5 h-3.5" />
            <span>{count}</span>
          </span>
        );
      }
    },
    {
      key: 'lastReceiptDate',
      header: 'Last Receipt Date',
      className: 'w-[140px] text-center',
      render: (supplier) => {
        const dateStr = lastReceiptDateMap.get(supplier.name.trim().toLowerCase());
        return (
          <span className="tabular-nums text-sm text-slate-700">
            {dateStr ? formatDate(dateStr) : '—'}
          </span>
        );
      }
    },
    {
      key: 'status',
      header: 'Status',
      className: 'w-[110px] text-center',
      render: (supplier) => <StatusBadge status={supplier.status} />
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'w-[130px] text-right',
      render: (supplier) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => handleOpenDetail(supplier)}
            className="p-1.5 text-slate-500 hover:text-brand-700 hover:bg-slate-100 rounded-md transition cursor-pointer"
            title="View Details"
          >
            <Eye className="w-4 h-4" />
          </button>
          {supplierPerm.canEdit && (
            <button
              type="button"
              onClick={() => handleOpenEdit(supplier)}
              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition cursor-pointer"
              title="Edit Supplier"
            >
              <Pencil className="w-4 h-4" />
            </button>
          )}
          {supplierPerm.canDeactivate && (
            <button
              type="button"
              onClick={() => handleToggleClick(supplier)}
              className={`p-1.5 rounded-md transition cursor-pointer ${
                supplier.status === 'Active'
                  ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                  : 'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50'
              }`}
              title={supplier.status === 'Active' ? 'Deactivate Supplier' : 'Activate Supplier'}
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
      <PageHeader
        title="Supplier Management"
        description="Maintain approved raw material vendors, procurement profiles, and delivery histories"
        breadcrumbs={[{ label: 'Masters' }, { label: 'Supplier Management', active: true }]}
        actions={
          supplierPerm.canCreate && (
            <button
              type="button"
              onClick={() => {
                setSupplierToEdit(null);
                setIsDrawerOpen(true);
              }}
              className="text-white bg-brand-700 hover:bg-brand-800 transition flex items-center gap-1.5 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Plus className="w-4 h-4" />
              <span>Add Supplier</span>
            </button>
          )
        }
      />

      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by supplier name, code, contact, mobile, or GST number..."
        filters={filterConfigs}
        onResetFilters={() => {
          setSearchQuery('');
          setStatusFilter('ALL');
          setCityFilter('ALL');
        }}
        onExportCsv={handleExportCSV}
        totalCount={suppliers.length}
        filteredCount={filteredSuppliers.length}
      />

      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <DataTable
          columns={columns}
          data={filteredSuppliers}
          keyExtractor={(s) => s.id}
          emptyMessage="No suppliers found matching the criteria."
        />
      </div>

      {/* Supplier Create / Edit Drawer */}
      <SupplierDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          setIsDrawerOpen(false);
          setSupplierToEdit(null);
        }}
        supplierToEdit={supplierToEdit}
        onSubmit={(data) => {
          if (supplierToEdit) {
            return updateSupplier(supplierToEdit.id, data);
          } else {
            return createSupplier(data);
          }
        }}
      />

      {/* Supplier Detail Modal */}
      <SupplierDetailModal
        isOpen={isDetailOpen}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedSupplierForDetail(null);
        }}
        supplier={selectedSupplierForDetail}
        onOpenEdit={(sup) => {
          setIsDetailOpen(false);
          handleOpenEdit(sup);
        }}
        onToggleStatus={(sup) => {
          handleToggleClick(sup);
        }}
        canEdit={supplierPerm.canEdit}
      />

      {/* Confirm Deactivation / Activation Dialog */}
      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => {
          setIsConfirmOpen(false);
          setConfirmSupplier(null);
        }}
        title={
          confirmSupplier?.status === 'Active'
            ? `Deactivate Supplier: ${confirmSupplier?.name}`
            : `Activate Supplier: ${confirmSupplier?.name}`
        }
        message={
          confirmSupplier?.status === 'Active'
            ? activeMaterialsUsingConfirmSupplier.length > 0
              ? `WARNING: "${confirmSupplier?.name}" is currently set as Default Supplier for ${activeMaterialsUsingConfirmSupplier.length} active raw material(s): ${activeMaterialsUsingConfirmSupplier.map((m) => `${m.code} (${m.name})`).join(', ')}. Per business rules, deactivation will be blocked until the Default Supplier is changed.`
              : suppliedActiveMaterials.length > 0
                ? `WARNING: ${suppliedActiveMaterials.length} active raw material(s) are selected under Materials Supplied of "${confirmSupplier?.name}": ${suppliedNames}. If you deactivate this supplier, it cannot be selected in new Material Receipts. Do you want to deactivate it?`
                : `Are you sure you want to deactivate ${confirmSupplier?.name}? Inactive suppliers cannot be selected in new Material Receipts or as Default Supplier.`
            : `Are you sure you want to reactivate ${confirmSupplier?.name}? It will become available for receipts and raw material assignments.`
        }
        confirmLabel={confirmSupplier?.status === 'Active' ? 'Deactivate' : 'Activate'}
        variant={confirmSupplier?.status === 'Active' ? 'warning' : 'primary'}
        onConfirm={handleConfirmToggle}
      />
    </div>
  );
};
