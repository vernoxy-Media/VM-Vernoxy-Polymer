import React, { useState } from 'react';
import { RawMaterial } from '../../types';
import { useErp } from '../../context/ErpContext';
import { Modal } from '../../components/ui/Modal';
import { SearchableSelect } from '../../components/ui/SearchableSelect';

interface RawMaterialEditModalProps {
  material: RawMaterial;
  onClose: () => void;
}

/** Edits the category, unit and name of one material. Its other details stay as they are. */
export const RawMaterialEditModal: React.FC<RawMaterialEditModalProps> = ({ material, onClose }) => {
  const { rmCategories, units, stockLedger, recipes, updateRawMaterial } = useErp();

  const [categoryId, setCategoryId] = useState(material.categoryId);
  const [unitId, setUnitId] = useState(material.unitId);
  const [name, setName] = useState(material.name);
  const [error, setError] = useState('');

  // The unit cannot change once stock entries or recipes depend on it
  const isUnitLocked =
    stockLedger.some((l) => l.rawMaterialId === material.id) ||
    recipes.some((r) => r.items.some((item) => item.rawMaterialId === material.id));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId) {
      setError('Material Category is required.');
      return;
    }
    if (!unitId) {
      setError('Unit of Measurement is required.');
      return;
    }

    const res = updateRawMaterial(material.id, {
      name,
      categoryId,
      unitId,
      description: material.description,
      reorderLevel: material.reorderLevel,
      defaultSupplier: material.defaultSupplier,
      storageLocation: material.storageLocation,
      remarks: material.remarks
    });

    if (res.success) {
      onClose();
    } else {
      setError(res.message);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={`Edit Raw Material: ${material.code}`} maxWidth="lg">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <SearchableSelect
          label="Material Category"
          required
          options={rmCategories
            .filter((c) => c.status === 'Active' || c.id === material.categoryId)
            .map((c) => ({ value: c.id, label: c.name, sublabel: c.description }))}
          value={categoryId}
          onChange={(val) => {
            setCategoryId(val);
            setError('');
          }}
          placeholder="Select raw material category..."
        />

        <div>
          <SearchableSelect
            label="Unit of Measurement"
            required
            disabled={isUnitLocked}
            options={units
              .filter((u) => u.status === 'Active' || u.id === material.unitId)
              .map((u) => ({ value: u.id, label: `${u.name} (${u.shortCode})` }))}
            value={unitId}
            onChange={(val) => {
              setUnitId(val);
              setError('');
            }}
            placeholder="Select unit of measurement..."
          />
          {isUnitLocked && (
            <p className="text-xs text-slate-500 mt-1">
              The unit is locked because stock entries or recipes use this material.
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Material Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={name}
            aria-label="Material Name"
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>

        {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-bold text-white bg-brand-700 hover:bg-brand-800 rounded-lg shadow-sm transition cursor-pointer"
          >
            Save Changes
          </button>
        </div>
      </form>
    </Modal>
  );
};
