import React, { useState } from 'react';
import { UnitOfMeasurement, UnitFamily } from '../../types';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { useMasterFilters } from './useMasterFilters';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Plus, Pencil, Power, AlertCircle } from 'lucide-react';

export const UnitsMasterView: React.FC = () => {
  const { units, saveUnit, toggleUnitStatus } = useErp();
  const { filtered, barProps } = useMasterFilters(
    units,
    (u) => [u.name, u.shortCode],
    [
      {
        key: 'family',
        label: 'Unit Family',
        allLabel: 'All Unit Families',
        options: Array.from(new Set(units.map((u) => u.family))).map((f) => ({ label: f, value: f })),
        getValue: (u) => u.family
      }
    ]
  );
  const { currentUser } = useAuth();
  const isAdmin = currentUser.role === 'Admin';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<UnitOfMeasurement | null>(null);
  const [name, setName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [family, setFamily] = useState<UnitFamily>('Weight');
  const [factorToBase, setFactorToBase] = useState('1');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [errors, setErrors] = useState<{ name?: string; shortCode?: string; factor?: string; form?: string }>({});
  const [deactivateTarget, setDeactivateTarget] = useState<UnitOfMeasurement | null>(null);

  const handleOpenCreate = () => {
    setSelectedUnit(null);
    setName('');
    setShortCode('');
    setFamily('Weight');
    setFactorToBase('1');
    setStatus('Active');
    setErrors({});
    setIsModalOpen(true);
  };

  const handleOpenEdit = (unit: UnitOfMeasurement) => {
    setSelectedUnit(unit);
    setName(unit.name);
    setShortCode(unit.shortCode);
    setFamily(unit.family);
    setFactorToBase(String(unit.factorToBase));
    setStatus(unit.status);
    setErrors({});
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const newErrors: { name?: string; shortCode?: string; factor?: string; form?: string } = {};
    const cleanName = name.trim();
    const cleanShortCode = shortCode.trim().toUpperCase();
    const factor = parseFloat(factorToBase);

    if (!cleanName) {
      newErrors.name = 'Unit Name is required.';
    } else if (cleanName.length < 2) {
      newErrors.name = 'Unit Name must be at least 2 characters long.';
    } else if (!/[a-zA-Z]/.test(cleanName)) {
      newErrors.name = 'Unit Name must contain at least one letter.';
    } else if (!/^[a-zA-Z0-9\s\-_()&/.,]+$/.test(cleanName)) {
      newErrors.name = 'Unit Name cannot contain special characters like @, #, $, %, ^, *.';
    }

    if (!cleanShortCode) {
      newErrors.shortCode = 'Short Code is required.';
    } else if (!/^[a-zA-Z0-9]+$/.test(cleanShortCode)) {
      newErrors.shortCode = 'Short Code must contain only letters or numbers (e.g. KG, MT, G).';
    }

    if (isNaN(factor) || factor <= 0) {
      newErrors.factor = 'Conversion factor must be greater than zero.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    const res = saveUnit({
      id: selectedUnit?.id,
      name: cleanName,
      shortCode: cleanShortCode,
      family,
      factorToBase: factor,
      status
    });

    if (res.success) {
      setIsModalOpen(false);
    } else {
      setErrors({ form: res.message });
    }
  };

  const columns: Column<UnitOfMeasurement>[] = [
    {
      key: 'name',
      header: 'Unit Name',
      sortable: true,
      render: (u) => <span className="text-sm font-semibold text-slate-900">{u.name}</span>
    },
    {
      key: 'shortCode',
      header: 'Short Code',
      sortable: true,
      render: (u) => (
        <span className="font-mono text-xs bg-slate-100 text-slate-900 px-2.5 py-1 rounded-md border border-slate-300 shadow-2xs font-medium">
          {u.shortCode}
        </span>
      )
    },
    {
      key: 'family',
      header: 'Unit Family',
      sortable: true,
      render: (u) => (
        <span className="text-brand-800 bg-brand-50 border border-brand-200 px-2.5 py-1 rounded-md text-xs shadow-2xs font-medium">
          {u.family}
        </span>
      )
    },
    {
      key: 'factorToBase',
      header: 'Conversion to Base Unit',
      sortable: true,
      className: 'text-right font-mono',
      render: (u) => (
        <span className="font-mono text-sm font-semibold text-slate-900">
          1 {u.shortCode} = {u.factorToBase} {u.family === 'Weight' ? 'KG' : u.family === 'Volume' ? 'L' : 'Base'}
        </span>
      )
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => <StatusBadge status={u.status} size="sm" />
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (u) => (
        <div className="flex items-center justify-end gap-1">
          {isAdmin ? (
            <>
              <button
                onClick={() => handleOpenEdit(u)}
                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                title="Edit Unit"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                onClick={() => setDeactivateTarget(u)}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  u.status === 'Active'
                    ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                    : 'text-brand-600 hover:text-brand-800 hover:bg-brand-50'
                }`}
                title={u.status === 'Active' ? 'Deactivate Unit' : 'Activate Unit'}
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
        title="Unit of Measurement"
        description="Configure standard weight, volume, and count units and exact mathematical conversion factors to base units."
        breadcrumbs={[{ label: 'Supporting Masters' }, { label: 'Unit of Measurement', active: true }]}
        actions={
          isAdmin ? (
            <button
              onClick={handleOpenCreate}
              className="bg-brand-700 hover:bg-brand-800 text-white transition flex items-center gap-1.5 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Add Unit
            </button>
          ) : undefined
        }
      />

      <SearchFilterBar {...barProps} searchPlaceholder="Search unit name or short code..." />

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(u) => u.id}
        pageSize={10}
      />

      {/* Add / Edit Unit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={selectedUnit ? `Edit Unit: ${selectedUnit.shortCode}` : 'Create Unit of Measurement'}
        subtitle="Ensure conversion factor corresponds accurately to base unit."
        maxWidth="md"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Unit Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g. Metric Tonne, Kilogram, Gram"
              className={`w-full bg-white text-slate-900 border focus:outline-none focus:ring-2 transition px-3 py-2 text-sm rounded-lg ${
                errors.name
                  ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                  : 'border-slate-200 focus:ring-brand-500/20 focus:border-brand-600'
              }`}
            />
            {errors.name && (
              <p className="text-xs text-rose-500 mt-1 font-medium">{errors.name}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Short Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={shortCode}
                onChange={(e) => {
                  setShortCode(e.target.value);
                  if (errors.shortCode) setErrors((prev) => ({ ...prev, shortCode: undefined }));
                }}
                placeholder="e.g. MT, KG, g"
                className={`w-full bg-white text-slate-900 border focus:outline-none focus:ring-2 font-mono transition px-3 py-2 text-sm rounded-lg ${
                  errors.shortCode
                    ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 focus:ring-brand-500/20 focus:border-brand-600'
                }`}
              />
              {errors.shortCode && (
                <p className="text-xs text-rose-500 mt-1 font-medium">{errors.shortCode}</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Unit Family <span className="text-rose-500">*</span>
              </label>
              <select
                value={family}
                onChange={(e) => setFamily(e.target.value as UnitFamily)}
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              >
                <option value="Weight">Weight (Base: KG)</option>
                <option value="Volume">Volume (Base: L)</option>
                <option value="Count">Count (Base: Nos)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Conversion to Base Unit <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-mono">1 {shortCode || 'Unit'} =</span>
              <input
                type="number"
                step="any"
                min="0.000001"
                value={factorToBase}
                onChange={(e) => {
                  setFactorToBase(e.target.value);
                  if (errors.factor) setErrors((prev) => ({ ...prev, factor: undefined }));
                }}
                placeholder="1"
                className={`flex-1 px-3 py-2 text-xs bg-white text-slate-900 border rounded-lg focus:outline-none focus:ring-2 font-mono font-bold transition ${
                  errors.factor
                    ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 focus:ring-brand-500/20 focus:border-brand-600'
                }`}
              />
              <span className="text-xs text-slate-500 font-medium">
                {family === 'Weight' ? 'KG' : family === 'Volume' ? 'L' : 'Units'}
              </span>
            </div>
            {errors.factor && (
              <p className="text-xs text-rose-500 mt-1 font-medium">{errors.factor}</p>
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
                  name="unit-status"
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
                  name="unit-status"
                  value="Inactive"
                  checked={status === 'Inactive'}
                  onChange={() => setStatus('Inactive')}
                  className="text-brand-600 focus:ring-brand-500"
                />
                <span className="text-slate-600">Inactive</span>
              </label>
            </div>
          </div>

          {errors.form && (
            <p className="text-xs text-rose-600 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {errors.form}
            </p>
          )}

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
              Save Unit
            </button>
          </div>
        </form>
      </Modal>

      {/* Deactivate Confirm */}
      <ConfirmDialog
        isOpen={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) toggleUnitStatus(deactivateTarget.id);
        }}
        title="Toggle Unit Status"
        message={`Are you sure you want to change status for ${deactivateTarget?.name} (${deactivateTarget?.shortCode})?`}
        confirmLabel="Confirm"
      />
    </div>
  );
};
