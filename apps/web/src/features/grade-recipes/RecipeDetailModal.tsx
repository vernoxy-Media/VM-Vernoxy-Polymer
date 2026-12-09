import React from 'react';
import { GradeRecipe, Grade, RawMaterial, UnitOfMeasurement } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatQuantity } from '../../lib/domainServices';
import { formulaStatusLabel } from '../../lib/formulation';
import { Calculator, Pencil } from 'lucide-react';

interface RecipeDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipe: GradeRecipe | null;
  grade: Grade | null;
  materialsMap: Map<string, RawMaterial>;
  unitsMap: Map<string, UnitOfMeasurement>;
  onEdit?: (recipe: GradeRecipe) => void;
  onNavigateToCalculator?: (gradeId: string) => void;
  canEdit?: boolean;
}

export const RecipeDetailModal: React.FC<RecipeDetailModalProps> = ({
  isOpen,
  onClose,
  recipe,
  grade,
  materialsMap,
  unitsMap,
  onEdit,
  onNavigateToCalculator,
  canEdit
}) => {
  if (!recipe) return null;

  const baseUnit = unitsMap.get(recipe.baseBatchUnitId);
  const bom = recipe.formulaType === 'F1F2';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Recipe Details: ${recipe.id}`}
      subtitle={`${grade?.code ? grade.code + ' • ' : ''}${grade?.name || 'Grade Recipe'} (${recipe.version})`}
      maxWidth="3xl"
    >
      <div className="space-y-5">
        {/* Header Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="flex items-center gap-3">
            <span className="font-mono font-bold text-base text-brand-900 bg-white px-3 py-1 rounded-xl border border-slate-200 shadow-2xs">
              {recipe.id}
            </span>
            <span className="font-mono font-semibold text-xs text-slate-700 bg-slate-200/70 px-2.5 py-1 rounded-lg">
              {recipe.version}
            </span>
            <StatusBadge status={bom ? formulaStatusLabel(recipe.formulaStatus) || recipe.status : recipe.status} size="sm" />
          </div>

          <div className="flex items-center gap-2">
            {recipe.status === 'Active' && onNavigateToCalculator && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToCalculator(recipe.gradeId);
                }}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Calculator className="w-3.5 h-3.5 text-emerald-600" />
                Recipe Calculator
              </button>
            )}
            {canEdit && recipe.status !== 'Inactive' && onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(recipe);
                }}
                className="bg-brand-700 hover:bg-brand-800 text-white transition flex items-center gap-1.5 cursor-pointer h-8 px-3 text-xs font-medium rounded-lg"
              >
                <Pencil className="w-3.5 h-3.5" />
                {bom ? 'Open Formulation' : 'Edit Recipe'}
              </button>
            )}
          </div>
        </div>

        {/* Parameters Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div>
            <span className="text-xs font-extrabold uppercase text-slate-400 tracking-wider block">Base Batch Qty</span>
            <span className="font-bold text-sm text-slate-900 mt-0.5 block">
              {formatQuantity(recipe.baseBatchQuantity)} {baseUnit?.shortCode || ''}
            </span>
          </div>
          <div>
            <span className="text-xs font-extrabold uppercase text-slate-400 tracking-wider block">Wastage %</span>
            <span className="font-bold text-sm text-slate-900 mt-0.5 block">
              {recipe.wastagePercent || 0}%
            </span>
          </div>
          <div>
            <span className="text-xs font-extrabold uppercase text-slate-400 tracking-wider block">Created By</span>
            <span className="font-semibold text-xs text-slate-800 mt-0.5 block truncate">
              {recipe.createdBy || 'System'}
            </span>
          </div>
          <div>
            <span className="text-xs font-extrabold uppercase text-slate-400 tracking-wider block">Last Updated</span>
            <span className="font-semibold text-xs text-slate-800 mt-0.5 block">
              {new Date(recipe.updatedAt || recipe.createdAt).toLocaleDateString()}
            </span>
          </div>
        </div>

        {bom && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs" data-testid="formulation-detail">
            <div>
              <span className="text-xs font-extrabold uppercase text-slate-400 tracking-wider block">Formula No</span>
              <span className="font-mono font-bold text-sm text-slate-900 mt-0.5 block">{recipe.formulaNo || recipe.id}</span>
            </div>
            <div>
              <span className="text-xs font-extrabold uppercase text-slate-400 tracking-wider block">F1 % / F2 %</span>
              <span className="font-bold text-sm text-slate-900 mt-0.5 block">
                {recipe.f1Pct ?? '—'}% / {recipe.f2Pct ?? '—'}%
              </span>
            </div>
            <div>
              <span className="text-xs font-extrabold uppercase text-slate-400 tracking-wider block">Std Output / Yield</span>
              <span className="font-semibold text-xs text-slate-800 mt-0.5 block">
                {recipe.stdOutputKgHr ?? '—'} kg/hr · {recipe.expectedYieldPct ?? '—'}%
              </span>
            </div>
            <div>
              <span className="text-xs font-extrabold uppercase text-slate-400 tracking-wider block">Prepared / Approved by</span>
              <span className="font-semibold text-xs text-slate-800 mt-0.5 block truncate">
                {recipe.preparedBy || '—'} / {recipe.approvedBy || '—'}
              </span>
            </div>
            {recipe.reasonForChange && (
              <div className="col-span-2 sm:col-span-4">
                <span className="text-xs font-extrabold uppercase text-slate-400 tracking-wider block">Reason for change</span>
                <span className="text-xs text-slate-700">{recipe.reasonForChange}</span>
              </div>
            )}
          </div>
        )}

        {/* Raw Materials BOM Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Raw Materials Formulation ({recipe.items.length} items)
            </h4>
            <span className="text-xs font-semibold text-slate-500">
              Total: <span className="font-bold text-slate-900">{formatQuantity(recipe.items.reduce((acc, it) => acc + (it.quantity || 0), 0))} {baseUnit?.shortCode}</span>
            </span>
          </div>

          <div className="overflow-hidden border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold uppercase text-xs">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Raw Material</th>
                  {bom && <th className="py-2.5 px-3 text-center">Feeder</th>}
                  {bom && <th className="py-2.5 px-3 text-right">% of F1</th>}
                  <th className="py-2.5 px-3 text-right">Quantity</th>
                  <th className="py-2.5 px-3 text-right">Batch %</th>
                  <th className="py-2.5 px-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recipe.items.map((item, idx) => {
                  const mat = materialsMap.get(item.rawMaterialId);
                  const itemUnit = unitsMap.get(item.unitId);
                  return (
                    <tr key={item.id || idx} className="hover:bg-slate-50/70 transition">
                      <td className="py-2.5 px-3 text-slate-400 font-mono text-xs">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-slate-900 block">{mat?.name || 'Raw Material'}</span>
                        <span className="font-mono text-xs text-brand-800">{mat?.code}</span>
                      </td>
                      {bom && <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-600">{item.feeder || '—'}</td>}
                      {bom && (
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                          {item.pctOfF1 !== undefined ? item.pctOfF1.toFixed(3) : '—'}
                        </td>
                      )}
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                        {formatQuantity(item.quantity)} {itemUnit?.shortCode || ''}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-brand-700 tabular-nums">
                        {item.percentageOfBatch ? `${item.percentageOfBatch}%` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 italic max-w-xs truncate">
                        {item.remarks || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Remarks / Variance */}
        {recipe.remarks && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <span className="font-bold text-slate-700 block mb-1">Remarks:</span>
            <p className="text-slate-600">{recipe.remarks}</p>
          </div>
        )}

        {/* Footer */}
        <div className="flex justify-end pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};
