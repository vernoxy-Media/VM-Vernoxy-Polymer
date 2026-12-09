import React, { useState } from 'react';
import { WasteReasonMasterItem } from '../../types';
import { useErp } from '../../context/ErpContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { useMasterFilters } from './useMasterFilters';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Plus, Pencil, Power, AlertTriangle } from 'lucide-react';

export const WasteReasonsView: React.FC = () => {
  const { wasteReasons, saveWasteReason, toggleWasteReasonStatus } = useErp();
  const { filtered, isFiltered, barProps } = useMasterFilters(
    wasteReasons,
    (r) => [r.reasonName, r.description]
  );

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedReason, setSelectedReason] = useState<WasteReasonMasterItem | null>(null);
  const [reasonName, setReasonName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [error, setError] = useState('');
  const [deactivateTarget, setDeactivateTarget] = useState<WasteReasonMasterItem | null>(null);

  const handleOpenCreate = () => {
    setSelectedReason(null);
    setReasonName('');
    setDescription('');
    setStatus('Active');
    setError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (reason: WasteReasonMasterItem) => {
    setSelectedReason(reason);
    setReasonName(reason.reasonName);
    setDescription(reason.description || '');
    setStatus(reason.status);
    setError('');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const clean = reasonName.trim();
    if (!clean) {
      setError('Reason Name is required.');
      return;
    }
    if (clean.length < 2) {
      setError('Reason Name must be at least 2 characters long.');
      return;
    }
    if (!/[a-zA-Z]/.test(clean)) {
      setError('Reason Name must contain at least one letter.');
      return;
    }
    if (!/^[a-zA-Z0-9\s\-_()&/.,]+$/.test(clean)) {
      setError('Reason Name cannot contain special characters like @, #, $, %, ^, *.');
      return;
    }

    const res = saveWasteReason({
      id: selectedReason?.id,
      reasonName: clean,
      description: description.trim() || undefined,
      status
    });

    if (res.success) {
      setIsModalOpen(false);
    } else {
      setError(res.message);
    }
  };

  const columns: Column<WasteReasonMasterItem>[] = [
    {
      key: 'reasonName',
      header: 'Reason Name',
      render: (r) => (
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
          <span className="text-sm font-semibold text-slate-900">{r.reasonName}</span>
        </div>
      )
    },
    {
      key: 'description',
      header: 'Description',
      render: (r) => <span className="text-sm text-slate-700">{r.description || '—'}</span>
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => handleOpenEdit(r)}
            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            title="Edit Reason"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeactivateTarget(r)}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              r.status === 'Active'
                ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                : 'text-brand-600 hover:text-brand-800 hover:bg-brand-50'
            }`}
            title={r.status === 'Active' ? 'Deactivate' : 'Activate'}
          >
            <Power className="w-4 h-4" />
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Waste Reasons Master"
        description="Standardized classification reasons for material waste during production and warehouse stock inspections."
        breadcrumbs={[{ label: 'Masters' }, { label: 'Waste Reasons', active: true }]}
        actions={
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Add Waste Reason
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Reasons</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{wasteReasons.length}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Active Reasons</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            {wasteReasons.filter((r) => r.status === 'Active').length}
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Inactive Reasons</p>
          <p className="text-2xl font-bold text-slate-500 mt-1">
            {wasteReasons.filter((r) => r.status === 'Inactive').length}
          </p>
        </div>
      </div>

      <SearchFilterBar {...barProps} searchPlaceholder="Search waste reason or description..." />

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(r) => r.id}
        emptyMessage={isFiltered ? 'No records match your filters' : "No waste reasons found. Click 'Add Waste Reason' to create one."}
      />

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={selectedReason ? 'Edit Waste Reason' : 'Add Waste Reason'}
        subtitle="Waste reasons are used when recording stock waste and batch production entries."
        maxWidth="md"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Reason Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={reasonName}
              onChange={(e) => {
                setReasonName(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Off-Specification, Spillage / Loss in Process"
              className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 transition px-3 py-2 text-sm rounded-lg ${
                error
                  ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                  : 'border-slate-300 focus:ring-brand-500/20'
              }`}
              autoFocus
            />
            {error && (
              <p className="text-xs text-rose-500 mt-1 font-medium">{error}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detailed guidelines on when to select this reason..."
              className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Status
            </label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="reasonStatus"
                  value="Active"
                  checked={status === 'Active'}
                  onChange={() => setStatus('Active')}
                  className="text-brand-600 focus:ring-brand-500"
                />
                <span className="text-sm font-medium text-slate-700">Active</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="reasonStatus"
                  value="Inactive"
                  checked={status === 'Inactive'}
                  onChange={() => setStatus('Inactive')}
                  className="text-brand-600 focus:ring-brand-500"
                />
                <span className="text-sm font-medium text-slate-700">Inactive</span>
              </label>
            </div>
          </div>

          {error && <p className="text-xs text-rose-500">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer items-center h-9 px-4 text-sm font-medium rounded-lg"
            >
              {selectedReason ? 'Save Changes' : 'Create Reason'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Status Toggle Confirmation */}
      {deactivateTarget && (
        <ConfirmDialog
          isOpen={true}
          title={deactivateTarget.status === 'Active' ? 'Deactivate Reason' : 'Activate Reason'}
          message={`Are you sure you want to ${
            deactivateTarget.status === 'Active' ? 'deactivate' : 'activate'
          } "${deactivateTarget.reasonName}"? Deactivated reasons will not appear in new waste or production entry forms.`}
          confirmLabel={deactivateTarget.status === 'Active' ? 'Deactivate' : 'Activate'}
          variant={deactivateTarget.status === 'Active' ? 'warning' : 'primary'}
          onConfirm={() => {
            toggleWasteReasonStatus(deactivateTarget.id);
            setDeactivateTarget(null);
          }}
          onClose={() => setDeactivateTarget(null)}
        />
      )}
    </div>
  );
};
