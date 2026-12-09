import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { BatchWorkOrder } from '../../types';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { CheckCircle2, XCircle } from 'lucide-react';

interface TrialComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  trials: BatchWorkOrder[];
  initialTrial1Id?: string;
  initialTrial2Id?: string;
}

export const TrialComparisonModal: React.FC<TrialComparisonModalProps> = ({
  isOpen,
  onClose,
  trials,
  initialTrial1Id,
  initialTrial2Id
}) => {
  const trialOptions = trials.map((t) => ({
    value: t.id,
    label: `${t.trialVersion || 'Trial'} (${t.batchNo})`,
    sublabel: `${t.gradeName} | Date: ${t.batchDate} | Result: ${t.trialResult || 'Pending'}`
  }));

  const [trial1Id, setTrial1Id] = useState<string>(initialTrial1Id || trials[0]?.id || '');
  const [trial2Id, setTrial2Id] = useState<string>(
    initialTrial2Id || (trials.length > 1 ? trials[1].id : trials[0]?.id || '')
  );

  React.useEffect(() => {
    if (initialTrial1Id) setTrial1Id(initialTrial1Id);
    if (initialTrial2Id) setTrial2Id(initialTrial2Id);
    else if (trials.length > 1 && !initialTrial2Id) setTrial2Id(trials[1].id);
  }, [initialTrial1Id, initialTrial2Id, isOpen, trials]);

  const trial1 = trials.find((t) => t.id === trial1Id);
  const trial2 = trials.find((t) => t.id === trial2Id);

  // Collect all unique raw material IDs present across both trials
  const rmMap = new Map<string, { code: string; name: string; unit: string }>();
  trial1?.rawMaterials.forEach((rm) => {
    rmMap.set(rm.rawMaterialId, { code: rm.rawMaterialCode, name: rm.rawMaterialName, unit: rm.unit });
  });
  trial2?.rawMaterials.forEach((rm) => {
    rmMap.set(rm.rawMaterialId, { code: rm.rawMaterialCode, name: rm.rawMaterialName, unit: rm.unit });
  });

  const comparisonRows = Array.from(rmMap.entries()).map(([rmId, meta]) => {
    const item1 = trial1?.rawMaterials.find((r) => r.rawMaterialId === rmId);
    const item2 = trial2?.rawMaterials.find((r) => r.rawMaterialId === rmId);

    const qty1 = item1?.finalRequiredQty || 0;
    const qty2 = item2?.finalRequiredQty || 0;
    const delta = qty2 - qty1;

    return {
      rmId,
      code: meta.code,
      name: meta.name,
      unit: meta.unit,
      qty1,
      qty2,
      delta
    };
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Trial Formula Side-by-Side Comparison"
      subtitle="Analyze formula changes and ingredient variances across trial versions"
      maxWidth="4xl"
    >
      <div className="space-y-6">
        {/* Trial Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Base Trial (e.g. T1)
            </label>
            <SearchableSelect
              options={trialOptions}
              value={trial1Id}
              onChange={setTrial1Id}
              placeholder="Select first trial..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Comparison Trial (e.g. T2)
            </label>
            <SearchableSelect
              options={trialOptions}
              value={trial2Id}
              onChange={setTrial2Id}
              placeholder="Select second trial..."
            />
          </div>
        </div>

        {/* Comparison Header Meta */}
        {trial1 && trial2 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-black text-slate-900">
                  {trial1.trialVersion} ({trial1.batchNo})
                </span>
                <span className="text-xs text-slate-500 font-bold">{trial1.batchDate}</span>
              </div>
              <p className="text-xs text-slate-600 font-medium">
                Sample Quantity: <strong>{trial1.requiredQuantity} {trial1.unit}</strong>
              </p>
              <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-500">Result:</span>
                {trial1.trialResult === 'Accepted' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Accepted
                  </span>
                ) : trial1.trialResult === 'Rejected' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-black text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                    <XCircle className="w-3.5 h-3.5" /> Rejected
                  </span>
                ) : (
                  <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                    Pending
                  </span>
                )}
              </div>
              {trial1.testRemarks && (
                <p className="text-xs text-slate-600 bg-slate-50 p-2 rounded-lg italic">
                  "{trial1.testRemarks}"
                </p>
              )}
            </div>

            <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-black text-slate-900">
                  {trial2.trialVersion} ({trial2.batchNo})
                </span>
                <span className="text-xs text-slate-500 font-bold">{trial2.batchDate}</span>
              </div>
              <p className="text-xs text-slate-600 font-medium">
                Sample Quantity: <strong>{trial2.requiredQuantity} {trial2.unit}</strong>
              </p>
              <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-500">Result:</span>
                {trial2.trialResult === 'Accepted' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Accepted
                  </span>
                ) : trial2.trialResult === 'Rejected' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-black text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                    <XCircle className="w-3.5 h-3.5" /> Rejected
                  </span>
                ) : (
                  <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                    Pending
                  </span>
                )}
              </div>
              {trial2.testRemarks && (
                <p className="text-xs text-slate-600 bg-slate-50 p-2 rounded-lg italic">
                  "{trial2.testRemarks}"
                </p>
              )}
            </div>
          </div>
        )}

        {/* Side by Side Formula Table */}
        <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 border-b border-slate-200 font-extrabold text-xs uppercase text-slate-700">
              <tr>
                <th className="py-3 px-4">Raw Material</th>
                <th className="py-3 px-4 text-right">
                  {trial1?.trialVersion || 'T1'}
                </th>
                <th className="py-3 px-4 text-right">
                  {trial2?.trialVersion || 'T2'}
                </th>
                <th className="py-3 px-4 text-right">
                  Variance (Δ {trial2?.trialVersion || 'T2'} − {trial1?.trialVersion || 'T1'})
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {comparisonRows.map((row) => {
                const isIncreased = row.delta > 0;
                const isDecreased = row.delta < 0;
                return (
                  <tr key={row.rmId} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900">{row.name}</p>
                      <p className="text-xs text-slate-500">{row.code}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-700">
                      {row.qty1} {row.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                      {row.qty2} {row.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold">
                      {isIncreased && (
                        <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          +{row.delta.toFixed(3)} {row.unit}
                        </span>
                      )}
                      {isDecreased && (
                        <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                          {row.delta.toFixed(3)} {row.unit}
                        </span>
                      )}
                      {!isIncreased && !isDecreased && (
                        <span className="text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
                          0 {row.unit}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            Close Comparison
          </button>
        </div>
      </div>
    </Modal>
  );
};
