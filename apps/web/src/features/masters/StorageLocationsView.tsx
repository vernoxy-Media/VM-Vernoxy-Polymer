import React, { useState } from 'react';
import { StorageLocation } from '../../types';
import { useErp } from '../../context/ErpContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { useMasterFilters } from './useMasterFilters';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Plus, Pencil, Power, MapPin } from 'lucide-react';

export const StorageLocationsView: React.FC = () => {
  const { storageLocations, saveStorageLocation, toggleStorageLocationStatus } = useErp();
  const { filtered, isFiltered, barProps } = useMasterFilters(
    storageLocations,
    (l) => [l.name, l.description]
  );

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedLoc, setSelectedLoc] = useState<StorageLocation | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [error, setError] = useState('');
  const [deactivateTarget, setDeactivateTarget] = useState<StorageLocation | null>(null);

  const handleOpenCreate = () => {
    setSelectedLoc(null);
    setName('');
    setDescription('');
    setStatus('Active');
    setError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (loc: StorageLocation) => {
    setSelectedLoc(loc);
    setName(loc.name);
    setDescription(loc.description || '');
    setStatus(loc.status);
    setError('');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const clean = name.trim();
    if (!clean) {
      setError('Location Name is required');
      return;
    }
    if (clean.length < 2) {
      setError('Location Name must be at least 2 characters long.');
      return;
    }
    if (!/[a-zA-Z]/.test(clean)) {
      setError('Location Name must contain at least one letter.');
      return;
    }
    if (!/^[a-zA-Z0-9\s\-_()&/.,]+$/.test(clean)) {
      setError('Location Name cannot contain invalid special characters like @, #, $, %, ^, *.');
      return;
    }

    const cleanDesc = description.trim();
    if (cleanDesc && !/^[a-zA-Z0-9\s\-_()&/.,]+$/.test(cleanDesc)) {
      setError('Description contains invalid special characters like @, #, $, %, ^, *.');
      return;
    }

    const res = saveStorageLocation({
      id: selectedLoc?.id,
      name: clean,
      description: cleanDesc || undefined,
      status
    });

    if (res.success) {
      setIsModalOpen(false);
    } else {
      setError(res.message);
    }
  };

  const columns: Column<StorageLocation>[] = [
    {
      key: 'name',
      header: 'Location Name',
      sortable: true,
      render: (l) => (
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-brand-600 shrink-0" />
          <span className="text-sm font-semibold text-slate-900">{l.name}</span>
        </div>
      )
    },
    {
      key: 'description',
      header: 'Description',
      render: (l) => <span className="text-sm text-slate-700">{l.description || '—'}</span>
    },
    {
      key: 'status',
      header: 'Status',
      render: (l) => <StatusBadge status={l.status} />
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (l) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => handleOpenEdit(l)}
            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            title="Edit Location"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeactivateTarget(l)}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              l.status === 'Active'
                ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                : 'text-brand-600 hover:text-brand-800 hover:bg-brand-50'
            }`}
            title={l.status === 'Active' ? 'Deactivate Location' : 'Activate Location'}
          >
            <Power className="w-4 h-4" />
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Storage Locations"
        description="Configure storage locations and warehouses used in material receipts and inventory management."
        breadcrumbs={[{ label: 'Masters' }, { label: 'Storage Locations', active: true }]}
        actions={
          <button
            type="button"
            onClick={handleOpenCreate}
            className="bg-brand-700 hover:bg-brand-800 text-white transition flex items-center gap-1.5 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Add Location
          </button>
        }
      />

      <SearchFilterBar {...barProps} searchPlaceholder="Search location name or description..." />

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(l) => l.id}
        pageSize={8}
        emptyMessage={isFiltered ? 'No records match your filters' : "No storage locations configured"}
        emptySubtext="Add storage locations to select them on raw material receipt entries."
      />

      {/* Add / Edit Location Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={selectedLoc ? 'Edit Storage Location' : 'Add Storage Location'}
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Location Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Main Warehouse, Silo A-1"
              className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 transition px-3 py-2 text-sm rounded-lg ${
                error
                  ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                  : 'border-slate-300 focus:ring-brand-500/20'
              }`}
            />
            {error && (
              <p className="text-xs text-rose-500 mt-1 font-medium">{error}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Description (Optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Operational details or section notes..."
              rows={3}
              className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
              className="w-full bg-white cursor-pointer px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex bg-brand-700 hover:bg-brand-800 text-white transition cursor-pointer items-center h-9 px-4 text-sm font-medium rounded-lg"
            >
              {selectedLoc ? 'Save Changes' : 'Create Location'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirmation Dialog for Status Toggle */}
      <ConfirmDialog
        isOpen={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) {
            toggleStorageLocationStatus(deactivateTarget.id);
            setDeactivateTarget(null);
          }
        }}
        title={`${deactivateTarget?.status === 'Active' ? 'Deactivate' : 'Activate'} Storage Location`}
        message={`Are you sure you want to ${
          deactivateTarget?.status === 'Active' ? 'deactivate' : 'activate'
        } "${deactivateTarget?.name}"? Inactive locations cannot be selected on new receipts.`}
        confirmLabel={deactivateTarget?.status === 'Active' ? 'Deactivate' : 'Activate'}
        variant={deactivateTarget?.status === 'Active' ? 'danger' : 'primary'}
      />
    </div>
  );
};
