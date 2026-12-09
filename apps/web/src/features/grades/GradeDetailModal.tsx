import React, { useState } from 'react';
import { Grade, GradeCategory, UnitOfMeasurement, GradeRecipe } from '../../types';
import { useErp } from '../../context/ErpContext';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TrialComparisonModal } from '../batches/TrialComparisonModal';
import { formatQuantity, formatDate } from '../../lib/domainServices';
import {
  Layers,
  FlaskConical,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Clock,
  GitCompare,
  TestTube2} from 'lucide-react';

interface GradeDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  grade: Grade | null;
  category?: GradeCategory;
  unit?: UnitOfMeasurement;
  activeRecipe?: GradeRecipe;
  onOpenRecipe: (grade: Grade) => void;
}

export const GradeDetailModal: React.FC<GradeDetailModalProps> = ({
  isOpen,
  onClose,
  grade,
  category,
  unit,
  activeRecipe,
  onOpenRecipe
}) => {
  const { batches } = useErp();
  const [activeTab, setActiveTab] = useState<'overview' | 'trials'>('overview');
  const [showCompareModal, setShowCompareModal] = useState(false);

  if (!grade) return null;

  const gradeTrials = batches.filter(
    (b) => b.gradeId === grade.id && b.batchType === 'Trial'
  );

  return (
    <>
      <Modal
        isOpen={isOpen && !showCompareModal}
        onClose={onClose}
        title={`Grade 360° Profile: ${grade.code}`}
        subtitle={grade.name}
        maxWidth="3xl"
      >
        <div className="space-y-5">
          {/* Top Product Summary */}
          <div className="flex flex-col sm:flex-row gap-4 items-start bg-slate-50 p-4 rounded-xl border border-slate-200">
            {grade.imageUrl ? (
              <img
                src={grade.imageUrl}
                alt={grade.name}
                className="w-20 h-20 rounded-lg object-cover border border-slate-200 shadow-2xs shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-lg bg-brand-100/60 border border-brand-200 flex items-center justify-center text-brand-700 font-bold text-xl shrink-0">
                <Layers className="w-7 h-7 text-brand-600" />
              </div>
            )}

            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-sm text-brand-800">{grade.code}</span>
                <StatusBadge status={grade.status} size="sm" />
                {grade.activeRecipeVersion ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    Active: {grade.activeRecipeVersion}
                  </span>
                ) : (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                    No Active Recipe
                  </span>
                )}
              </div>
              <h4 className="font-bold text-slate-900 text-base truncate">{grade.name}</h4>
              <p className="text-xs text-slate-500">
                Category: <strong className="text-slate-700">{category?.name || 'Unassigned'}</strong> • Base Unit:{' '}
                <strong className="text-slate-700">{unit?.name} ({unit?.shortCode})</strong>
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-slate-200 gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition cursor-pointer ${
                activeTab === 'overview'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Overview & Specifications
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('trials')}
              className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'trials'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <TestTube2 className="w-3.5 h-3.5" />
              Trial & Formula History
              <span className="px-1.5 py-0.2 rounded-full text-xs bg-slate-200 text-slate-700">
                {gradeTrials.length}
              </span>
            </button>
          </div>

          {/* Tab 1: Overview */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div>
                <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Technical Specifications
                </h5>
                <div className="bg-white p-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {grade.specifications || 'No technical specifications provided for this grade.'}
                </div>
              </div>

              {grade.description && (
                <div>
                  <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Description & Applications
                  </h5>
                  <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200">
                    {grade.description}
                  </p>
                </div>
              )}

              {/* Recipe Summary Box */}
              <div className="p-4 rounded-xl border border-brand-200 bg-brand-50/50 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-lg bg-brand-600 text-white">
                    <FlaskConical className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-brand-950">
                      {activeRecipe ? `Active Formula: ${activeRecipe.id} (${activeRecipe.version})` : 'No Active Recipe'}
                    </p>
                    <p className="text-xs text-brand-700">
                      {activeRecipe
                        ? `Base Batch: ${activeRecipe.baseBatchQuantity} ${unit?.shortCode} • ${activeRecipe.items.length} raw materials specified`
                        : 'A batch work order cannot be created until an active recipe formula is configured.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRecipe(grade);
                  }}
                  className="bg-brand-700 hover:bg-brand-800 text-white transition flex items-center gap-1 shrink-0 cursor-pointer h-8 px-3 text-xs font-medium rounded-lg"
                >
                  {activeRecipe ? 'View / Edit Recipe' : 'Formulate Recipe'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Tab 2: Trial & Formula History */}
          {activeTab === 'trials' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    R&D Trial Batches ({gradeTrials.length})
                  </h5>
                  <p className="text-xs text-slate-500">
                    Experimental trials, testing results, and formula evolutions for this grade.
                  </p>
                </div>

                {gradeTrials.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setShowCompareModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-lg transition shadow-2xs cursor-pointer"
                  >
                    <GitCompare className="w-3.5 h-3.5" />
                    Compare Trials Side-by-Side
                  </button>
                )}
              </div>

              {gradeTrials.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-xl">
                  <TestTube2 className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-700">No R&D Trials Recorded</p>
                  <p className="text-xs text-slate-500 mt-1">
                    No trial work orders have been created for {grade.code} yet. Trials can be initiated from the Batches module.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Trial / Batch</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3 text-right">Trial Qty</th>
                        <th className="py-2.5 px-3">Result</th>
                        <th className="py-2.5 px-3">Created Recipe</th>
                        <th className="py-2.5 px-3">Waste %</th>
                        <th className="py-2.5 px-3">Created By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {gradeTrials.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-3">
                            <span className="font-bold text-brand-800 font-mono">
                              {t.trialVersion || 'Trial'}
                            </span>
                            <span className="text-xs text-slate-500 font-mono ml-1.5">
                              ({t.batchNo})
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{formatDate(t.batchDate)}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-800">
                            {formatQuantity(t.requiredQuantity)} {t.unit}
                          </td>
                          <td className="py-2.5 px-3">
                            {t.trialResult === 'Accepted' && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                Accepted
                              </span>
                            )}
                            {t.trialResult === 'Rejected' && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                                <XCircle className="w-3 h-3" />
                                Rejected
                              </span>
                            )}
                            {!t.trialResult && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock className="w-3 h-3" />
                                In Progress
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                            {t.createdRecipeId || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">
                            {t.actualWastePercent != null ? `${t.actualWastePercent.toFixed(1)}%` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{t.createdBy}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Close Action */}
          <div className="flex justify-end pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>

      {/* Trial Comparison Modal */}
      {showCompareModal && (
        <TrialComparisonModal
          isOpen={true}
          onClose={() => setShowCompareModal(false)}
          trials={gradeTrials}
          initialTrial1Id={gradeTrials[0]?.id}
          initialTrial2Id={gradeTrials[1]?.id}
        />
      )}
    </>
  );
};
