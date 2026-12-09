import React from 'react';
import { GradeRecipe, Grade, RawMaterial, UnitOfMeasurement } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatQuantity } from '../../lib/domainServices';
import { ShieldCheck, CheckCircle2 } from 'lucide-react';

interface RecipeVersionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  grade: Grade | null;
  recipes: GradeRecipe[];
  materialsMap: Map<string, RawMaterial>;
  unitsMap: Map<string, UnitOfMeasurement>;
  onActivateVersion: (recipeId: string) => void;
  canActivate: boolean;
}

export const RecipeVersionHistoryModal: React.FC<RecipeVersionHistoryModalProps> = ({
  isOpen,
  onClose,
  grade,
  recipes,
  materialsMap,
  unitsMap,
  onActivateVersion,
  canActivate
}) => {
  if (!grade) return null;

  const gradeRecipes = recipes.filter((r) => r.gradeId === grade.id);
  // Sort latest first
  const sortedRecipes = [...gradeRecipes].sort((a, b) => {
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Recipe Version History: ${grade.code}`}
      subtitle={`${grade.name} • ${gradeRecipes.length} version(s) archived in history`}
      maxWidth="4xl"
    >
      <div className="space-y-4">
        {sortedRecipes.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No recipes have been created for this grade yet.
          </div>
        ) : (
          sortedRecipes.map((rec) => {
            const baseUnit = unitsMap.get(rec.baseBatchUnitId);
            const isActive = rec.status === 'Active';

            return (
              <div
                key={rec.id}
                className={`p-4 rounded-xl border transition ${
                  isActive ? 'bg-brand-50/50 border-brand-300 ring-2 ring-brand-500/10' : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-sm bg-white border border-slate-200 px-2 py-0.5 rounded text-brand-800 shadow-2xs">
                      {rec.id} ({rec.version})
                    </span>
                    <StatusBadge status={rec.status} size="sm" />
                    {isActive && (
                      <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Current Active Formula
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {!isActive && canActivate && (
                      <button
                        onClick={() => onActivateVersion(rec.id)}
                        className="px-2.5 py-1 text-xs font-bold text-brand-800 bg-white hover:bg-brand-50 border border-brand-300 rounded-lg shadow-2xs transition flex items-center gap-1"
                        title="Promote this older version to Active"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
                        Make Active
                      </button>
                    )}
                  </div>
                </div>

                {/* Details Row */}
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <span className="text-slate-400 block text-xs font-bold uppercase">Base Batch</span>
                    <span className="font-mono font-bold text-slate-800">
                      {formatQuantity(rec.baseBatchQuantity)} {baseUnit?.shortCode}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs font-bold uppercase">Created By</span>
                    <span className="font-semibold text-slate-800 truncate block">{rec.createdBy}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs font-bold uppercase">Created At</span>
                    <span className="text-slate-600">{new Date(rec.createdAt).toLocaleDateString()}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-xs font-bold uppercase">Wastage %</span>
                    <span className="font-mono text-slate-800">{rec.wastagePercent || 0}%</span>
                  </div>
                </div>

                {/* Formula Items */}
                <div className="mt-3 pt-3 border-t border-slate-200">
                  <span className="text-xs font-bold uppercase text-slate-400 tracking-wider block mb-2">
                    Materials Formula ({rec.items.length} items)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {rec.items.map((it) => {
                      const mat = materialsMap.get(it.rawMaterialId);
                      const itUnit = unitsMap.get(it.unitId);
                      return (
                        <div
                          key={it.id}
                          className="bg-white px-2.5 py-1.5 rounded-md border border-slate-200 flex items-center justify-between text-xs"
                        >
                          <span className="font-medium text-slate-800 truncate mr-2">
                            {mat?.code} - {mat?.name}
                          </span>
                          <span className="font-mono font-bold text-brand-800 shrink-0">
                            {formatQuantity(it.quantity)} {itUnit?.shortCode} ({it.percentageOfBatch}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {rec.remarks && (
                  <p className="mt-2 text-xs text-slate-500 italic bg-white/60 p-2 rounded border border-slate-200">
                    Remarks: {rec.remarks}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </Modal>
  );
};
