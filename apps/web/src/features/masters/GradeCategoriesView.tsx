import React, { useState } from 'react';
import { GradeCategory } from '../../types';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { useMasterFilters } from './useMasterFilters';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Plus, Pencil, Power } from 'lucide-react';

export const GradeCategoriesView: React.FC = () => {
  const { gradeCategories, saveGradeCategory, toggleGradeCategoryStatus } = useErp();
  const { filtered, barProps } = useMasterFilters(
    gradeCategories,
    (c) => [c.name]
  );
  const { currentUser } = useAuth();
  const isAdmin = currentUser.role === 'Admin';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCat, setSelectedCat] = useState<GradeCategory | null>(null);
  const [name, setName] = useState('');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [error, setError] = useState('');
  const [deactivateTarget, setDeactivateTarget] = useState<GradeCategory | null>(null);

  const handleOpenCreate = () => {
    setSelectedCat(null);
    setName('');
    setStatus('Active');
    setError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (cat: GradeCategory) => {
    setSelectedCat(cat);
    setName(cat.name);
    setStatus(cat.status);
    setError('');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const clean = name.trim();
    if (!clean) {
      setError('Grade Category Name is required.');
      return;
    }
    if (clean.length < 2) {
      setError('Grade Category Name must be at least 2 characters long.');
      return;
    }
    if (!/[a-zA-Z]/.test(clean)) {
      setError('Grade Category Name must contain at least one letter.');
      return;
    }
    if (!/^[a-zA-Z0-9\s\-_()&/.,]+$/.test(clean)) {
      setError('Grade Category Name cannot contain special characters like @, #, $, %, ^, *.');
      return;
    }

    const res = saveGradeCategory({
      id: selectedCat?.id,
      name: clean,
      status
    });

    if (res.success) {
      setIsModalOpen(false);
    } else {
      setError(res.message);
    }
  };

  const columns: Column<GradeCategory>[] = [
    {
      key: 'name',
      header: 'Grade Category Name',
      sortable: true,
      render: (c) => <span className="text-sm font-semibold text-slate-900">{c.name}</span>
    },
    {
      key: 'status',
      header: 'Status',
      render: (c) => <StatusBadge status={c.status} size="sm" />
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (c) => (
        <div className="flex items-center justify-end gap-1">
          {isAdmin ? (
            <>
              <button
                onClick={() => handleOpenEdit(c)}
                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                title="Edit Grade Category"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                onClick={() => setDeactivateTarget(c)}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  c.status === 'Active'
                    ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                    : 'text-brand-600 hover:text-brand-800 hover:bg-brand-50'
                }`}
                title={c.status === 'Active' ? 'Deactivate' : 'Activate'}
              >
                <Power className="w-4 h-4" />
              </button>
            </>
          ) : (
            <span className="text-xs text-slate-400 italic font-medium px-2 py-0.5">Admin Only</span>
          )}
        </div>
      )
    }
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Grade Category"
        description="Master groupings for finished product grades (e.g. Polymer Film, Injection Moulding, Blow Moulding)."
        breadcrumbs={[{ label: 'Supporting Masters' }, { label: 'Grade Category', active: true }]}
        actions={
          isAdmin ? (
            <button
              onClick={handleOpenCreate}
              className="bg-brand-700 hover:bg-brand-800 text-white transition flex items-center gap-1.5 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Add Grade Category
            </button>
          ) : undefined
        }
      />

      <SearchFilterBar {...barProps} searchPlaceholder="Search grade category name..." />

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(c) => c.id}
        pageSize={10}
      />

      {/* Add/Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={selectedCat ? `Edit Grade Category: ${selectedCat.name}` : 'Create Grade Category'}
        maxWidth="md"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Grade Category Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Polymer Film Grade, Blow Moulding Grade"
              className={`w-full bg-white text-slate-900 border focus:outline-none focus:ring-2 transition px-3 py-2 text-sm rounded-lg ${
                error
                  ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                  : 'border-slate-200 focus:ring-brand-500/20 focus:border-brand-600'
              }`}
            />
            {error && (
              <p className="text-xs text-rose-500 mt-1 font-medium">{error}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Status <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="gr-cat-status"
                  value="Active"
                  checked={status === 'Active'}
                  onChange={() => setStatus('Active')}
                  className="text-brand-600 focus:ring-brand-500"
                />
                <span className="text-emerald-700">Active</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="gr-cat-status"
                  value="Inactive"
                  checked={status === 'Inactive'}
                  onChange={() => setStatus('Inactive')}
                  className="text-brand-600 focus:ring-brand-500"
                />
                <span className="text-slate-600">Inactive</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold text-white bg-brand-700 hover:bg-brand-800 rounded-lg shadow-sm transition"
            >
              Save Category
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) toggleGradeCategoryStatus(deactivateTarget.id);
        }}
        title="Toggle Grade Category Status"
        message={`Toggle active/inactive status for "${deactivateTarget?.name}"?`}
        confirmLabel="Confirm"
      />
    </div>
  );
};
