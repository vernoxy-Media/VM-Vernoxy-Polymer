import React, { useState, useEffect } from 'react';
import { RawMaterial, RawMaterialCategory, UnitOfMeasurement } from '../../types';
import { useErp } from '../../context/ErpContext';
import { Modal } from '../../components/ui/Modal';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { Lock } from 'lucide-react';

interface RawMaterialDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  materialToEdit: RawMaterial | null;
  categories: RawMaterialCategory[];
  units: UnitOfMeasurement[];
  hasLockedUnit?: boolean;
  onSubmit: (formData: any) => { success: boolean; message?: string } | void;
}

export const RawMaterialDrawer: React.FC<RawMaterialDrawerProps> = ({
  isOpen,
  onClose,
  materialToEdit,
  categories,
  units,
  hasLockedUnit = false,
  onSubmit
}) => {
  const isEditing = Boolean(materialToEdit);
  const { rawMaterials, stockLedger, recipes } = useErp();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [reorderLevel, setReorderLevel] = useState<string>('0');
  const [openingStock, setOpeningStock] = useState<string>('0');
  const [remarks, setRemarks] = useState('');
  const [isGlassFibre, setIsGlassFibre] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Create mode: the material picked from Master Data
  const [pickedId, setPickedId] = useState('');

  const pickedMaterial = rawMaterials.find((m) => m.id === pickedId);
  const pickedHasHistory = stockLedger.some((l) => l.rawMaterialId === pickedId);
  const pickedHasStock = pickedHasHistory || (pickedMaterial?.availableStock || 0) > 0;
  const isUnitLocked = isEditing
    ? hasLockedUnit
    : pickedHasHistory || recipes.some((r) => r.items.some((item) => item.rawMaterialId === pickedId));

  // Fills the form with a picked material's saved details, or clears it when nothing is picked
  const fillFromMaterial = (m?: RawMaterial) => {
    setPickedId(m?.id || '');
    setCode(m?.code || '');
    setName(m?.name || '');
    setUnitId(m?.unitId || units.find((u) => u.status === 'Active' && u.shortCode === 'KG')?.id || '');
    setReorderLevel(m ? String(m.reorderLevel) : '100');
    setOpeningStock('0');
    setRemarks(m?.remarks || '');
    setIsGlassFibre(m?.itemType === 'GLASS_FIBRE');
    setErrors({});
  };

  useEffect(() => {
    if (materialToEdit) {
      setCode(materialToEdit.code);
      setName(materialToEdit.name);
      setCategoryId(materialToEdit.categoryId);
      setUnitId(materialToEdit.unitId);
      setReorderLevel(String(materialToEdit.reorderLevel));
      setRemarks(materialToEdit.remarks || '');
      setIsGlassFibre(materialToEdit.itemType === 'GLASS_FIBRE');
      setOpeningStock('0');
    } else {
      setCategoryId('');
      fillFromMaterial();
    }
    setErrors({});
  }, [materialToEdit, categories, units, isOpen]);

  const activeCategories = categories.filter((c) => c.status === 'Active' || c.id === categoryId);
  const activeUnits = units.filter((u) => u.status === 'Active' || u.id === unitId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    const trimmedName = name.trim();
    if (!isEditing && !pickedId) {
      newErrors.name = 'Select a Material Name';
    } else if (!trimmedName) {
      newErrors.name = 'Material Name is required';
    } else if (trimmedName.length < 2) {
      newErrors.name = 'Material Name must be at least 2 characters';
    } else if (!/[a-zA-Z]/.test(trimmedName)) {
      newErrors.name = 'Material Name must contain at least one letter';
    } else if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedName)) {
      newErrors.name = 'Material Name cannot contain invalid special characters (@, #, $, %, etc.)';
    }

    const trimmedCode = code.trim();
    if (trimmedCode) {
      if (/[@#$%^&*()_+={}\[\]|\\<>\s]/.test(trimmedCode)) {
        newErrors.code = 'Material Code cannot contain special characters or spaces';
      }
    }

    if (!categoryId) newErrors.categoryId = 'Category is required';
    if (!unitId) newErrors.unitId = 'Unit of Measurement is required';

    const numReorder = parseFloat(reorderLevel);
    if (isNaN(numReorder) || numReorder < 0) {
      newErrors.reorderLevel = 'Reorder level must be 0 or greater';
    }

    const numOpening = parseFloat(openingStock);
    if (!isEditing && (isNaN(numOpening) || numOpening < 0)) {
      newErrors.openingStock = 'Opening stock must be 0 or greater';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    // Description, Default Supplier and Storage Location are not on this form: the material keeps its saved values
    const saved = materialToEdit || pickedMaterial;

    const res = onSubmit({
      materialId: isEditing ? undefined : pickedId,
      code: trimmedCode || undefined,
      name: trimmedName,
      categoryId,
      description: saved?.description || undefined,
      unitId,
      reorderLevel: numReorder,
      openingStock: isEditing || pickedHasStock ? undefined : numOpening,
      defaultSupplier: saved?.defaultSupplier || undefined,
      storageLocation: saved?.storageLocation || undefined,
      remarks: remarks.trim() || undefined,
      // Glass Fibre marker (used for feeder F2 of a formulation): true -> set, unchecked on a marked item -> clear
      itemType: isGlassFibre ? ('GLASS_FIBRE' as const) : (materialToEdit || pickedMaterial)?.itemType ? null : undefined
    });

    if (res && res.success === false) {
      return;
    }

    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? `Edit Raw Material: ${materialToEdit?.code}` : 'Opening Stock'}
      subtitle={
        isEditing
          ? 'Modify material specifications and storage parameters.'
          : 'Pick a material from Master Data and set its stock details.'
      }
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Material Code */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Material Code <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <input
              type="text"
              disabled
              readOnly
              value={code}
              placeholder="Filled when you select a material name"
              className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-mono font-bold cursor-not-allowed pl-8"
            />
            <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
          </div>
          {errors.code && <p className="text-xs text-rose-500 mt-1">{errors.code}</p>}
        </div>

        {/* 3. Category Searchable Select */}
        <SearchableSelect
          label="Material Category"
          required
          options={activeCategories.map((c) => ({
            value: c.id,
            label: c.name,
            sublabel: c.description
          }))}
          value={categoryId}
          onChange={(val) => {
            setCategoryId(val);
            // the name list depends on the category, so a picked name no longer applies
            if (!isEditing && val !== categoryId) fillFromMaterial();
            if (errors.categoryId) setErrors((prev) => ({ ...prev, categoryId: '' }));
          }}
          placeholder="Select raw material category..."
          error={errors.categoryId}
        />

        {/* Material Name: typed when editing, picked from Master Data when adding */}
        {isEditing ? (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Material Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
              }}
              placeholder="e.g. LLDPE Granules, Masterbatch White"
              className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              required
            />
            {errors.name && <p className="text-xs text-rose-500 mt-1">{errors.name}</p>}
          </div>
        ) : (
          <div>
            <SearchableSelect
              label="Material Name"
              required
              disabled={!categoryId}
              options={rawMaterials
                .filter((m) => m.categoryId === categoryId && m.status === 'Active')
                .map((m) => ({ value: m.id, label: m.name }))}
              value={pickedId}
              onChange={(val) => fillFromMaterial(rawMaterials.find((m) => m.id === val))}
              placeholder={categoryId ? 'Select material name...' : 'Select a material category first'}
              error={errors.name}
            />
            {categoryId && !rawMaterials.some((m) => m.categoryId === categoryId && m.status === 'Active') && (
              <p className="text-xs text-slate-500 mt-1">
                No materials in this category yet. Add them in Master Data → Raw Material.
              </p>
            )}
          </div>
        )}

        {/* 5. Unit of Measurement */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Unit of Measurement <span className="text-rose-500">*</span>
            </label>
            {isUnitLocked && (
              <span className="flex items-center gap-1 text-xs text-amber-600 font-medium">
                <Lock className="w-3 h-3" /> Locked (Stock/Recipe Dependent)
              </span>
            )}
          </div>
          <SearchableSelect
            options={activeUnits.map((u) => ({
              value: u.id,
              label: `${u.name} (${u.shortCode})`,
              sublabel: `Family: ${u.family} • Factor: ${u.factorToBase}`
            }))}
            value={unitId}
            disabled={isUnitLocked}
            onChange={(val) => {
              setUnitId(val);
              if (errors.unitId) setErrors((prev) => ({ ...prev, unitId: '' }));
            }}
            placeholder="Select unit of measurement..."
            error={errors.unitId}
          />
        </div>

        {/* 6. Reorder Level */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Reorder Level <span className="text-rose-500">* (Low Stock Alert Threshold)</span>
          </label>
          <input
            type="number"
            step="any"
            min="0"
            value={reorderLevel}
            onChange={(e) => setReorderLevel(e.target.value)}
            placeholder="e.g. 500"
            className="w-full bg-white font-mono px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            required
          />
          {errors.reorderLevel && <p className="text-xs text-rose-500 mt-1">{errors.reorderLevel}</p>}
        </div>

        {/* 9. Opening Stock (Create mode only per VM-036 Section 2.3) */}
        {!isEditing && (
          <div className="bg-amber-50/60 p-3 rounded-lg border border-amber-200">
            <label className="block text-xs font-bold text-amber-900 uppercase tracking-wider mb-1">
              Opening Stock (Initial Setup Only)
            </label>
            <p className="text-xs text-amber-700 mb-2">
              {pickedHasStock
                ? 'This material already has stock or stock history. Add more through Material Receipt.'
                : 'Used only during initial setup. Later stock increases must be done through Material Receipt.'}
            </p>
            <input
              type="number"
              step="any"
              min="0"
              value={openingStock}
              disabled={pickedHasStock}
              aria-label="Opening Stock"
              onChange={(e) => setOpeningStock(e.target.value)}
              placeholder="0"
              className="w-full bg-white border-amber-300 font-mono px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>
        )}

        {/* 10. Remarks */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Remarks
          </label>
          <textarea
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            rows={2}
            placeholder="Optional. Internal notes or remarks..."
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>

        {/* 10b. Glass Fibre item marker */}
        <label className="flex items-start gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
          <input
            type="checkbox"
            className="mt-0.5 accent-brand-700"
            aria-label="Glass Fibre item"
            checked={isGlassFibre}
            onChange={(e) => setIsGlassFibre(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-medium text-slate-700">Glass Fibre item</span>
            <span className="block text-xs text-slate-500">
              Tick for the glass fibre material. A formulation feeds it through F2, never as a raw material line.
            </span>
          </span>
        </label>

        {/* Form Actions */}
        <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer items-center h-9 px-4 text-sm font-medium rounded-lg"
          >
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
};
