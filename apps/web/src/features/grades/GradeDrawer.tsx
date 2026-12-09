import React, { useState, useEffect, useRef } from 'react';
import { Grade, GradeCategory, UnitOfMeasurement } from '../../types';
import { useErp } from '../../context/ErpContext';
import { Modal } from '../../components/ui/Modal';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { Lock, Upload, X, AlertCircle, Layers, FileText, Sliders } from 'lucide-react';

interface GradeDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  gradeToEdit: Grade | null;
  categories: GradeCategory[];
  units: UnitOfMeasurement[];
  hasLockedUnit?: boolean;
  onSubmit: (formData: any) => void;
}

export const GradeDrawer: React.FC<GradeDrawerProps> = ({
  isOpen,
  onClose,
  gradeToEdit,
  categories,
  units,
  hasLockedUnit = false,
  onSubmit
}) => {
  const isEditing = Boolean(gradeToEdit);
  const { grades } = useErp();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getNextGradeCode = () => {
    let maxNum = 0;
    grades.forEach((g) => {
      const match = g.code?.match(/^GR-(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    return `GR-${String(maxNum + 1).padStart(3, '0')}`;
  };

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [specifications, setSpecifications] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageError, setImageError] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [reorderLevel, setReorderLevel] = useState('1000');
  const [fillerPercent, setFillerPercent] = useState('');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (gradeToEdit) {
      setCode(gradeToEdit.code);
      setName(gradeToEdit.name);
      setCategoryId(gradeToEdit.categoryId);
      setUnitId(gradeToEdit.unitId);
      setSpecifications(gradeToEdit.specifications || '');
      setDescription(gradeToEdit.description || '');
      setImageUrl(gradeToEdit.imageUrl || '');
      setReorderLevel(gradeToEdit.reorderLevel ? String(gradeToEdit.reorderLevel) : '1000');
      setFillerPercent(gradeToEdit.fillerPercent !== undefined ? String(gradeToEdit.fillerPercent) : '');
      setStatus(gradeToEdit.status);
      setShowUrlInput(Boolean(gradeToEdit.imageUrl && !gradeToEdit.imageUrl.startsWith('data:')));
    } else {
      setCode(getNextGradeCode());
      setName('');
      setCategoryId(categories.find((c) => c.status === 'Active')?.id || '');
      setUnitId(units.find((u) => u.status === 'Active' && u.shortCode === 'KG')?.id || '');
      setSpecifications('');
      setDescription('');
      setImageUrl('');
      setReorderLevel('1000');
      setFillerPercent('');
      setStatus('Active');
      setShowUrlInput(false);
    }
    setImageError('');
    setErrors({});
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [gradeToEdit, categories, units, isOpen]);

  const activeCategories = categories.filter((c) => c.status === 'Active' || c.id === categoryId);
  const activeUnits = units.filter((u) => u.status === 'Active' || u.id === unitId);

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      setImageError('Only JPG, JPEG or PNG files are supported.');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setImageError('File size exceeds the 2 MB limit.');
      return;
    }

    setImageError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setImageUrl('');
    setImageError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (!name.trim()) newErrors.name = 'Grade Name is required';
    if (!categoryId) newErrors.categoryId = 'Grade Category is required';
    if (!unitId) newErrors.unitId = 'Unit of Measurement is required';

    if (reorderLevel && (isNaN(parseFloat(reorderLevel)) || parseFloat(reorderLevel) < 0)) {
      newErrors.reorderLevel = 'Reorder Level must be 0 or greater';
    }

    if (!fillerPercent.trim()) {
      newErrors.fillerPercent = 'Filler % (Glass) is required';
    } else {
      const f = parseFloat(fillerPercent);
      if (isNaN(f) || f < 0 || f > 100) {
        newErrors.fillerPercent = 'Filler % must be between 0 and 100';
      } else if (!/^\d+(\.\d{1,3})?$/.test(fillerPercent.trim())) {
        newErrors.fillerPercent = 'Use up to 3 decimals';
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    onSubmit({
      code: code.trim() || undefined,
      name: name.trim(),
      categoryId,
      unitId,
      specifications: specifications.trim() || undefined,
      description: description.trim() || undefined,
      imageUrl: imageUrl.trim() || undefined,
      reorderLevel: reorderLevel ? parseFloat(reorderLevel) : undefined,
      // undefined = untouched, null = cleared, number = set
      fillerPercent: fillerPercent.trim()
        ? parseFloat(fillerPercent)
        : gradeToEdit?.fillerPercent !== undefined
          ? null
          : undefined,
      status
    });

    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? `Edit Grade: ${gradeToEdit?.code}` : 'Add Grade'}
      subtitle={
        isEditing
          ? 'Update technical properties and specifications for this finished product grade.'
          : 'Define a new manufactured polymer grade catalog item.'
      }
      maxWidth="3xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* Section 1: Identification & Basic Info */}
        <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-200 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <Layers className="w-4 h-4 text-brand-700" />
            <span>Grade Profile</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. Grade Code * */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Grade Code <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  disabled
                  readOnly
                  value={code}
                  placeholder="Auto-generated (e.g. GR-001)"
                  className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-mono font-bold cursor-not-allowed pl-8"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
              {errors.code && <p className="text-xs text-rose-500 mt-1">{errors.code}</p>}
            </div>

            {/* 2. Grade Name * */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Grade Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="Example: Film Grade – White"
                className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                  errors.name ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
                required
              />
              {errors.name && <p className="text-xs text-rose-500 mt-1">{errors.name}</p>}
            </div>

            {/* 3. Grade Category * */}
            <div>
              <SearchableSelect
                label="Grade Category"
                required
                options={activeCategories.map((c) => ({
                  value: c.id,
                  label: c.name
                }))}
                value={categoryId}
                onChange={(val) => {
                  setCategoryId(val);
                  if (errors.categoryId) setErrors((prev) => ({ ...prev, categoryId: '' }));
                }}
                placeholder="Select Grade Category..."
                error={errors.categoryId}
              />
            </div>

            {/* 4. Unit of Measurement * */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Unit of Measurement <span className="text-rose-500">*</span>
                </label>
                {isEditing && hasLockedUnit && (
                  <span className="flex items-center gap-1 text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 font-medium">
                    <Lock className="w-3 h-3 text-amber-600" /> Locked (In Recipe)
                  </span>
                )}
              </div>
              <SearchableSelect
                options={activeUnits.map((u) => ({
                  value: u.id,
                  label: `${u.name} (${u.shortCode})`,
                  sublabel: `Family: ${u.family}`
                }))}
                value={unitId}
                disabled={isEditing && hasLockedUnit}
                onChange={(val) => {
                  setUnitId(val);
                  if (errors.unitId) setErrors((prev) => ({ ...prev, unitId: '' }));
                }}
                placeholder="Select Unit of Measurement..."
                error={errors.unitId}
              />
            </div>
          </div>
        </div>

        {/* Section 2: Technical Specifications & Details */}
        <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-200 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <FileText className="w-4 h-4 text-brand-700" />
            <span>Specifications & Details</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 5. Specifications */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Specifications
              </label>
              <textarea
                value={specifications}
                onChange={(e) => setSpecifications(e.target.value)}
                rows={3}
                placeholder="Technical details such as melt index, density, colour or packing..."
                className="w-full bg-white font-mono resize-none px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            {/* 6. Description */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Optional description, usage notes, or internal remarks..."
                className="w-full bg-white resize-none px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>
          </div>

          {/* 7. Grade Image */}
          <div className="pt-2">
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Grade Image
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
              onChange={handleImageFileChange}
              className="hidden"
            />

            {imageUrl ? (
              <div className="flex items-center gap-3 p-3 bg-white border border-slate-200 rounded-lg shadow-2xs">
                <img
                  src={imageUrl}
                  alt="Grade Preview"
                  className="w-14 h-14 object-cover rounded-md border border-slate-300 bg-white shadow-2xs shrink-0"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '';
                  }}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-800 truncate">
                    {imageUrl.startsWith('data:') ? 'Uploaded Image (Local Preview)' : imageUrl}
                  </p>
                  <p className="text-xs text-emerald-700 font-medium flex items-center gap-1 mt-0.5">
                    Image attached
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1 text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded transition cursor-pointer"
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition cursor-pointer"
                    title="Remove image"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center p-3.5 border border-dashed border-slate-200 hover:border-brand-500 rounded-lg bg-white hover:bg-brand-50/20 cursor-pointer transition text-center group"
              >
                <div className="w-8 h-8 rounded-full bg-slate-100 group-hover:bg-brand-100 flex items-center justify-center text-slate-500 group-hover:text-brand-700 transition mb-1">
                  <Upload className="w-4 h-4" />
                </div>
                <p className="text-xs font-semibold text-slate-700 group-hover:text-brand-900 transition">
                  Click to upload Grade Image
                </p>
                <p className="text-xs text-slate-400 mt-0.5">JPG, JPEG or PNG, up to 2 MB</p>
              </div>
            )}

            {imageError && (
              <p className="text-xs text-rose-500 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {imageError}
              </p>
            )}

            <div className="flex items-center justify-end mt-1">
              <button
                type="button"
                onClick={() => setShowUrlInput(!showUrlInput)}
                className="text-xs text-brand-700 hover:text-brand-900 underline cursor-pointer"
              >
                {showUrlInput ? 'Hide URL input' : 'Or enter image URL'}
              </button>
            </div>

            {showUrlInput && (
              <div className="mt-2">
                <input
                  type="url"
                  value={imageUrl.startsWith('data:') ? '' : imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://example.com/images/grade.jpg"
                  className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>
            )}
          </div>
        </div>

        {/* Section 3: Inventory Parameters & Status */}
        <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-200 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <Sliders className="w-4 h-4 text-brand-700" />
            <span>Inventory & Status</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            {/* 8. Reorder Level */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Reorder Level
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={reorderLevel}
                onChange={(e) => {
                  setReorderLevel(e.target.value);
                  if (errors.reorderLevel) setErrors((prev) => ({ ...prev, reorderLevel: '' }));
                }}
                placeholder="e.g. 1000"
                className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 font-mono px-3 py-2 text-sm rounded-lg ${
                  errors.reorderLevel ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
              />
              {errors.reorderLevel && (
                <p className="text-xs text-rose-500 mt-1">{errors.reorderLevel}</p>
              )}
            </div>

            {/* 8b. Filler % (glass). Default F1 % of a formulation = 100 - Filler % */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Filler % (Glass) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                max="100"
                aria-label="Filler %"
                value={fillerPercent}
                onChange={(e) => {
                  setFillerPercent(e.target.value);
                  if (errors.fillerPercent) setErrors((prev) => ({ ...prev, fillerPercent: '' }));
                }}
                placeholder="e.g. 30"
                className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 font-mono px-3 py-2 text-sm rounded-lg ${
                  errors.fillerPercent ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
              />
              {errors.fillerPercent && <p className="text-xs text-rose-500 mt-1">{errors.fillerPercent}</p>}
            </div>

            {/* 9. Status */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Status
              </label>
              <div className="flex items-center gap-4 text-xs font-semibold h-[42px] px-3 bg-white border border-slate-300 rounded-lg">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="grade-status"
                    value="Active"
                    checked={status === 'Active'}
                    onChange={() => setStatus('Active')}
                    className="w-4 h-4 text-brand-600 focus:ring-brand-500 border-slate-300 cursor-pointer"
                  />
                  <span className="text-emerald-700 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                    Active
                  </span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="grade-status"
                    value="Inactive"
                    checked={status === 'Inactive'}
                    onChange={() => setStatus('Inactive')}
                    className="w-4 h-4 text-brand-600 focus:ring-brand-500 border-slate-300 cursor-pointer"
                  />
                  <span className="text-slate-600 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-slate-400 inline-block" />
                    Inactive
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>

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
