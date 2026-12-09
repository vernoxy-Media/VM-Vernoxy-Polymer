import React, { useState, useEffect, useMemo } from 'react';
import { useScrollToNewRow } from '../../lib/useScrollToNewRow';
import { Grade, RawMaterial, GradeRecipe, UnitOfMeasurement } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { UnitConversionService, formatQuantity } from '../../lib/domainServices';
import { Plus, Trash2, AlertTriangle, CheckCircle2, ShieldCheck, Lock } from 'lucide-react';

interface RecipeEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipeToEdit: GradeRecipe | null;
  preselectedGradeId?: string;
  grades: Grade[];
  rawMaterials: RawMaterial[];
  units: UnitOfMeasurement[];
  unitsMap: Map<string, UnitOfMeasurement>;
  materialsMap: Map<string, RawMaterial>;
  recipes?: GradeRecipe[];
  onSave: (data: any, status: 'Draft' | 'Active') => void;
  /** Only the Admin activates a recipe (the Production Manager saves it as a Draft). */
  canActivate?: boolean;
}

interface FormRecipeRow {
  id: string;
  rawMaterialId: string;
  /** Entered by the user: share of the base batch, in % */
  percent: string;
  unitId: string;
  remarks: string;
}

export const RecipeEditorModal: React.FC<RecipeEditorModalProps> = ({
  canActivate = true,
  isOpen,
  onClose,
  recipeToEdit,
  preselectedGradeId,
  grades,
  rawMaterials,
  units,
  unitsMap,
  materialsMap,
  recipes = [],
  onSave
}) => {
  const isEditing = Boolean(recipeToEdit);

  // Recipe quantities are derived from % of batch; keep them free of float noise
  const roundQty = (n: number) => Math.round(n * 1e6) / 1e6;

  const previewRecipeId = useMemo(() => {
    if (recipeToEdit?.id) return recipeToEdit.id;
    let maxNum = 0;
    recipes.forEach((r) => {
      const match = r.id?.match(/^REC-(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    return `REC-${String(maxNum + 1).padStart(3, '0')}`;
  }, [recipeToEdit, recipes]);

  const [gradeId, setGradeId] = useState<string>('');
  const [baseBatchQuantity, setBaseBatchQuantity] = useState<string>('100');
  const [baseBatchUnitId, setBaseBatchUnitId] = useState<string>('');
  const [wastagePercent, setWastagePercent] = useState<string>('0');
  const [remarks, setRemarks] = useState<string>('');
  const [rows, setRows] = useState<FormRecipeRow[]>([]);
  const [varianceReason, setVarianceReason] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Active Grades and active Raw Materials for selection
  const activeGrades = grades.filter((g) => g.status === 'Active' || g.id === gradeId);
  const activeMaterials = rawMaterials.filter((m) => m.status === 'Active');

  useEffect(() => {
    if (recipeToEdit) {
      setGradeId(recipeToEdit.gradeId);
      setBaseBatchQuantity(String(recipeToEdit.baseBatchQuantity));
      setBaseBatchUnitId(recipeToEdit.baseBatchUnitId);
      setWastagePercent(String(recipeToEdit.wastagePercent || 0));
      setRemarks(recipeToEdit.remarks || '');
      setVarianceReason(recipeToEdit.varianceReason || '');
      setRows(
        recipeToEdit.items.map((it) => {
          const baseUnit = unitsMap.get(recipeToEdit.baseBatchUnitId);
          const itemUnit = unitsMap.get(it.unitId);
          let qtyInBase = it.quantity;
          if (baseUnit && itemUnit && baseUnit.family === itemUnit.family) {
            qtyInBase = UnitConversionService.convert(it.quantity, itemUnit, baseUnit);
          }
          const pct =
            recipeToEdit.baseBatchQuantity > 0 ? (qtyInBase / recipeToEdit.baseBatchQuantity) * 100 : 0;
          return {
          id: it.id,
          rawMaterialId: it.rawMaterialId,
          percent: String(roundQty(pct)),
          unitId: it.unitId,
          remarks: it.remarks || ''
          };
        })
      );
    } else {
      const defaultGrade = preselectedGradeId
        ? grades.find((g) => g.id === preselectedGradeId)
        : activeGrades[0];

      const initialGradeId = defaultGrade?.id || '';
      setGradeId(initialGradeId);
      setBaseBatchQuantity('100');

      const defaultUnit = defaultGrade?.unitId
        ? units.find((u) => u.id === defaultGrade.unitId)
        : units.find((u) => u.shortCode === 'KG') || units[0];

      const initialUnitId = defaultUnit?.id || '';
      setBaseBatchUnitId(initialUnitId);
      setWastagePercent('0');
      setRemarks('');
      setVarianceReason('');

      setRows([
        {
          id: 'row-1',
          rawMaterialId: activeMaterials[0]?.id || '',
          percent: '90',
          unitId: initialUnitId,
          remarks: 'Base polymer matrix'
        }
      ]);
    }
    setErrorMsg('');
  }, [recipeToEdit, preselectedGradeId, isOpen, grades, units]);

  // Ensure Base Batch Unit is never blank
  useEffect(() => {
    if (!baseBatchUnitId && units.length > 0) {
      const defaultUnit = units.find((u) => u.shortCode === 'KG') || units[0];
      if (defaultUnit) setBaseBatchUnitId(defaultUnit.id);
    }
  }, [units, baseBatchUnitId]);

  // When Grade changes in create mode, sync the base batch unit to Grade's unit
  const handleGradeChange = (selectedGid: string) => {
    setGradeId(selectedGid);
    const gr = grades.find((g) => g.id === selectedGid);
    if (gr && gr.unitId) {
      setBaseBatchUnitId(gr.unitId);
    }
  };

  const selectedBaseUnit = unitsMap.get(baseBatchUnitId) || units.find((u) => u.shortCode === 'KG') || units[0];

  // Auto-calculated quantities & totals: each row's quantity = % of batch x base batch (in the row's unit)
  const calculation = useMemo(() => {
    const baseBatch = parseFloat(baseBatchQuantity) || 0;

    let totalInBaseUnit = 0;
    let totalPct = 0;
    const rowPcts: number[] = [];
    const rowQtys: number[] = [];

    rows.forEach((row) => {
      const pct = parseFloat(row.percent) || 0;
      const qtyInBaseUnit = baseBatch > 0 ? (pct / 100) * baseBatch : 0;
      const rowUnit = unitsMap.get(row.unitId) || selectedBaseUnit;

      let qtyInRowUnit = qtyInBaseUnit;
      if (rowUnit && selectedBaseUnit && rowUnit.family === selectedBaseUnit.family) {
        qtyInRowUnit = UnitConversionService.convert(qtyInBaseUnit, selectedBaseUnit, rowUnit);
      }

      totalInBaseUnit += qtyInBaseUnit;
      totalPct += pct;
      rowPcts.push(pct);
      rowQtys.push(roundQty(qtyInRowUnit));
    });

    return {
      totalQty: roundQty(totalInBaseUnit),
      totalPct,
      diff: roundQty(baseBatch - totalInBaseUnit),
      rowPcts,
      rowQtys
    };
  }, [baseBatchQuantity, selectedBaseUnit, rows, unitsMap]);

  // Balanced when the percentages add up to 100%
  const hasVariance = Math.abs(100 - calculation.totalPct) > 0.0001;

  const rowList = useScrollToNewRow(rows.length);
  const handleAddRow = () => {
    rowList.markAdded();
    // Pick first available material not already in rows
    const usedIds = new Set(rows.map((r) => r.rawMaterialId));
    const available = activeMaterials.find((m) => !usedIds.has(m.id));

    const defaultUnitId = available?.unitId || baseBatchUnitId;

    setRows((prev) => [
      ...prev,
      {
        id: 'row-' + Date.now(),
        rawMaterialId: available?.id || activeMaterials[0]?.id || '',
        percent: '5',
        unitId: defaultUnitId,
        remarks: ''
      }
    ]);
  };

  const handleRemoveRow = (index: number) => {
    if (rows.length <= 1) {
      setErrorMsg('A recipe must have at least one raw material.');
      return;
    }
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRowMaterialChange = (index: number, matId: string) => {
    const mat = materialsMap.get(matId);
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== index) return r;
        return {
          ...r,
          rawMaterialId: matId,
          unitId: mat?.unitId || r.unitId
        };
      })
    );
  };

  const handleRowFieldChange = (index: number, field: keyof FormRecipeRow, val: string) => {
    setRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, [field]: val } : r))
    );
  };

  const validateAndSubmit = (targetStatus: 'Draft' | 'Active') => {
    setErrorMsg('');

    if (!gradeId) {
      setErrorMsg('Please select a finished Grade.');
      return;
    }

    const baseBatch = parseFloat(baseBatchQuantity);
    if (isNaN(baseBatch) || baseBatch <= 0) {
      setErrorMsg('Base Batch Quantity must be greater than zero.');
      return;
    }

    if (!baseBatchUnitId) {
      setErrorMsg('Please select a Base Batch Unit.');
      return;
    }

    if (rows.length === 0) {
      setErrorMsg('A recipe must include at least one raw material.');
      return;
    }

    // Uniqueness of raw materials
    const seenMaterials = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r.rawMaterialId) {
        setErrorMsg(`Row #${i + 1}: Please select a raw material.`);
        return;
      }
      if (seenMaterials.has(r.rawMaterialId)) {
        const mat = materialsMap.get(r.rawMaterialId);
        setErrorMsg(`Duplicate material detected: "${mat?.name || r.rawMaterialId}" is added multiple times.`);
        return;
      }
      seenMaterials.add(r.rawMaterialId);

      const pct = parseFloat(r.percent);
      if (isNaN(pct) || pct <= 0) {
        setErrorMsg(`Row #${i + 1}: Percentage of Batch must be greater than zero.`);
        return;
      }
      if (!(calculation.rowQtys[i] > 0)) {
        setErrorMsg(`Row #${i + 1}: Recipe Quantity works out to zero. Increase the percentage or the Base Batch Quantity.`);
        return;
      }
    }

    // Recipe Total Check: If total differs from base batch and no variance reason provided
    if (hasVariance && !varianceReason.trim()) {
      setErrorMsg(
        `Recipe total (${formatQuantity(calculation.totalQty)} ${selectedBaseUnit?.shortCode}) differs from Base Batch (${baseBatch} ${selectedBaseUnit?.shortCode}). Please provide a confirmation remark explaining this variance.`
      );
      return;
    }

    const payload = {
      gradeId,
      baseBatchQuantity: baseBatch,
      baseBatchUnitId,
      wastagePercent: parseFloat(wastagePercent) || 0,
      remarks: remarks.trim() || undefined,
      varianceReason: hasVariance ? varianceReason.trim() : undefined,
      items: rows.map((r, i) => ({
        rawMaterialId: r.rawMaterialId,
        quantity: calculation.rowQtys[i],
        unitId: r.unitId,
        remarks: r.remarks.trim() || undefined
      }))
    };

    onSave(payload, targetStatus);
    onClose();
  };


  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isEditing
          ? recipeToEdit?.status === 'Active'
            ? `Update Recipe: ${recipeToEdit?.id}`
            : `Edit Recipe: ${recipeToEdit?.id}`
          : 'Create Recipe'
      }
      subtitle={
        isEditing && recipeToEdit?.status === 'Active'
          ? `Modifying Active ${recipeToEdit.version} creates a new version, preserving historical batch records.`
          : 'The form has two parts: the recipe header and the list of raw materials.'
      }
      maxWidth="4xl"
    >
      <div className="space-y-5">
        {/* Header Part A */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              A. Recipe Header
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {/* 1. Recipe ID */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Recipe ID
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={previewRecipeId}
                  disabled
                  readOnly
                  className="w-full px-3 py-2 pl-8 text-sm rounded-lg border font-mono font-bold bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed"
                  title="System-generated unique identifier"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
            </div>

            {/* 2. Version */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Version
              </label>
              <input
                type="text"
                value={isEditing ? (recipeToEdit?.status === 'Active' ? 'Next Version' : recipeToEdit?.version) : 'V1'}
                disabled
                className="w-full px-3 py-2 text-xs rounded-lg border font-mono font-bold bg-slate-100 text-brand-800 border-slate-200 cursor-not-allowed"
                title="Auto-generated version number (V1 for first recipe)"
              />
            </div>

            {/* 3. Grade Selection */}
            <div className="md:col-span-2">
              <SearchableSelect
                label="Grade"
                required
                disabled={isEditing}
                options={activeGrades.map((g) => ({
                  value: g.id,
                  label: `${g.code} - ${g.name}`,
                  sublabel: g.activeRecipeVersion ? `Current Active: ${g.activeRecipeVersion}` : 'No active recipe'
                }))}
                value={gradeId}
                onChange={handleGradeChange}
                placeholder="Searchable dropdown of Active Grades..."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Base Batch Quantity & Unit */}
            <div className="grid grid-cols-2 gap-2 md:col-span-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Base Batch Quantity <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  value={baseBatchQuantity}
                  onChange={(e) => setBaseBatchQuantity(e.target.value)}
                  placeholder="100"
                  className="w-full bg-white font-mono px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Base Batch Unit <span className="text-rose-500">*</span>
                </label>
                <select
                  value={baseBatchUnitId}
                  onChange={(e) => setBaseBatchUnitId(e.target.value)}
                  className="w-full bg-white font-mono px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                >
                  {units
                    .filter((u) => u.status === 'Active')
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.shortCode} ({u.family})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {/* Process Loss / Wastage % */}
            <div className="md:col-span-1">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Process Loss / Wastage %
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="50"
                  value={wastagePercent}
                  onChange={(e) => setWastagePercent(e.target.value)}
                  placeholder="0"
                  className="w-full bg-white font-mono px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  %
                </span>
              </div>
            </div>
          </div>

          {/* Remarks */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Remarks
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional notes about the recipe..."
              className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>
        </div>

        {/* Part B: Raw Material Items List */}
        <div className="space-y-3">
          <div ref={rowList.headRef} className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              B. Raw Material List (one row per material)
            </span>
            <button
              type="button"
              onClick={handleAddRow}
              className="px-3 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-800 border border-brand-200 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Row
            </button>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
            <div className="md:hidden px-3 py-1.5 bg-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-between border-b border-slate-200">
              <span>Swipe sideways to edit raw material quantities</span>
              <span>← →</span>
            </div>
            <div ref={rowList.boxRef} className="overflow-x-auto w-full scrollbar-thin touch-scroll">
              <table className="w-full text-left border-collapse text-sm min-w-[640px]">
                <thead>
                  <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-xs">
                    <th className="py-3 px-3 w-8 text-center">#</th>
                    <th className="py-3 px-3 min-w-[220px]">Raw Material *</th>
                    <th className="py-3 px-3 w-36">Percentage of Batch *</th>
                    <th className="py-3 px-3 w-36 text-right">Recipe Quantity</th>
                    <th className="py-3 px-3 w-28">Unit *</th>
                    <th className="py-3 px-3">Remarks</th>
                    <th className="py-3 px-3 w-10 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {rows.map((row, index) => {
                    const rowUnit = unitsMap.get(row.unitId);
                    const rowQty = calculation.rowQtys[index] ?? 0;

                    // Compatible units within same family
                    const compatibleUnits = units.filter(
                      (u) => u.status === 'Active' && (!rowUnit || u.family === rowUnit.family)
                    );

                    return (
                      <tr key={row.id} className="hover:bg-slate-50/60 transition">
                        <td className="py-3 px-3 text-center text-slate-400 font-semibold">
                          {index + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={row.rawMaterialId}
                            onChange={(e) => handleRowMaterialChange(index, e.target.value)}
                            className="w-full bg-slate-50 font-semibold focus:bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                          >
                            <option value="">-- Choose Material --</option>
                            {activeMaterials.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.code} - {m.name} (Stock: {formatQuantity(m.availableStock)})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="relative">
                            <input
                              type="number"
                              step="any"
                              min="0.001"
                              max="100"
                              value={row.percent}
                              onChange={(e) => handleRowFieldChange(index, 'percent', e.target.value)}
                              aria-label={`Row ${index + 1} percentage of batch`}
                              inputMode="decimal"
                              placeholder="0.00"
                              className="no-spinner w-full bg-slate-50 font-mono font-bold focus:bg-white text-left pl-3 pr-8 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                              required
                            />
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 pointer-events-none">%</span>
                          </div>
                        </td>
                        <td
                          className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 text-sm whitespace-nowrap"
                          title="Calculated: Percentage of Batch x Base Batch Quantity"
                        >
                          {formatQuantity(rowQty)}
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={row.unitId}
                            onChange={(e) => handleRowFieldChange(index, 'unitId', e.target.value)}
                            className="w-full bg-slate-50 font-mono font-bold focus:bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                          >
                            {compatibleUnits.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.shortCode}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={row.remarks}
                            onChange={(e) => handleRowFieldChange(index, 'remarks', e.target.value)}
                            placeholder="e.g. Pigment carrier"
                            className="w-full bg-slate-50 text-slate-800 focus:bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(index)}
                            disabled={rows.length <= 1}
                            className="text-slate-400 hover:text-rose-600 disabled:opacity-30 disabled:cursor-not-allowed transition p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                            title="Remove Row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Part C: Totals and Balance Check */}
        <div className={`p-4 rounded-xl border transition ${
          hasVariance ? 'bg-amber-50/70 border-amber-300' : 'bg-emerald-50/70 border-emerald-300'
        }`}>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                {hasVariance ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <span className="text-xs font-bold text-slate-900">
                  {hasVariance ? 'Recipe Variance Detected' : 'Formula Balance Verified (100% Balanced)'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Total Quantity of all raw materials:{' '}
                <strong className="text-slate-900 font-mono">
                  {formatQuantity(calculation.totalQty)} {selectedBaseUnit?.shortCode}
                </strong>{' '}
                • Total Percentage:{' '}
                <strong className="text-slate-900 font-mono">{calculation.totalPct.toFixed(2)}%</strong>{' '}
                • Difference:{' '}
                <strong className={`font-mono ${hasVariance ? 'text-amber-800' : 'text-emerald-700'}`}>
                  {formatQuantity(calculation.diff)} {selectedBaseUnit?.shortCode}
                </strong>
              </p>
            </div>

            {hasVariance && (
              <span className="px-3 py-1 text-xs font-bold rounded-lg bg-amber-200/90 text-amber-950 border border-amber-300 shrink-0">
                Requires Confirmatory Remark
              </span>
            )}
          </div>

          {/* Variance confirmation field */}
          {hasVariance && (
            <div className="mt-3 pt-3 border-t border-amber-200">
              <label className="block text-xs font-bold text-amber-950 uppercase tracking-wider mb-1">
                Variance Explanation / Confirmatory Remark <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={varianceReason}
                onChange={(e) => setVarianceReason(e.target.value)}
                placeholder="e.g. Masterbatch contains external carrier resin not tracked in active materials..."
                className="w-full bg-white border-amber-300 px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                required
              />
            </div>
          )}
        </div>

        {/* Error message */}
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs font-semibold text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t border-slate-200">
          <div className="text-xs text-slate-500 italic">
            {canActivate
              ? '* Save & Activate atomically promotes this recipe and sets the previous Active version to Inactive.'
              : '* Save as Draft. The Admin activates a recipe.'}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => validateAndSubmit('Draft')}
              className="inline-flex flex-1 sm:flex-none text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer text-center items-center justify-center h-9 px-4 text-sm font-medium rounded-lg"
            >
              Save as Draft
            </button>
            {canActivate && (
              <button
                type="button"
                onClick={() => validateAndSubmit('Active')}
                className="w-full sm:w-auto text-white bg-brand-700 hover:bg-brand-800 transition flex items-center justify-center gap-1.5 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
              >
                <ShieldCheck className="w-4 h-4" />
                Save & Activate
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
