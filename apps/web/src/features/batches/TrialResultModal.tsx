import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { BatchWorkOrder, TrialResultStatus } from '../../types';
import { useErp } from '../../context/ErpContext';
import { CheckCircle2, XCircle, Beaker } from 'lucide-react';
import { todayLocal } from '../../lib/domainServices';

interface TrialResultModalProps {
  isOpen: boolean;
  onClose: () => void;
  batch: BatchWorkOrder | null;
}

export const TrialResultModal: React.FC<TrialResultModalProps> = ({
  isOpen,
  onClose,
  batch
}) => {
  const { recordTrialResult } = useErp();
  const [trialResult, setTrialResult] = useState<TrialResultStatus>('Accepted');
  const [testRemarks, setTestRemarks] = useState<string>('');
  const [testedBy, setTestedBy] = useState<string>('');
  const [resultDate, setResultDate] = useState<string>(todayLocal());
  const [error, setError] = useState<string>('');

  React.useEffect(() => {
    if (batch && isOpen) {
      setTrialResult(batch.trialResult || 'Accepted');
      setTestRemarks(batch.testRemarks || '');
      setTestedBy(batch.testedBy || '');
      setResultDate(batch.resultDate || todayLocal());
      setError('');
    }
  }, [batch, isOpen]);

  if (!batch) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!testRemarks.trim()) {
      setError('Test remarks are mandatory (e.g. melt index, density, whiteness, tensile strength).');
      return;
    }

    const res = recordTrialResult(batch.id, {
      trialResult,
      testRemarks: testRemarks.trim(),
      testedBy: testedBy.trim() || undefined,
      resultDate
    });

    if (res.success) {
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setError('');
        onClose();
      }}
      title={`Record Trial Result – ${batch.batchNo} (${batch.trialVersion})`}
      subtitle={`Grade: ${batch.gradeName} | Sample Qty: ${batch.requiredQuantity} ${batch.unit}`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Trial Result Option Selector */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Trial Result <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTrialResult('Accepted')}
              className={`p-3.5 rounded-xl border flex items-center justify-center gap-2 text-sm font-black transition cursor-pointer ${
                trialResult === 'Accepted'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-500 ring-2 ring-emerald-500/20'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>Accepted</span>
            </button>

            <button
              type="button"
              onClick={() => setTrialResult('Rejected')}
              className={`p-3.5 rounded-xl border flex items-center justify-center gap-2 text-sm font-black transition cursor-pointer ${
                trialResult === 'Rejected'
                  ? 'bg-rose-50 text-rose-900 border-rose-500 ring-2 ring-rose-500/20'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <XCircle className="w-5 h-5 text-rose-600" />
              <span>Rejected</span>
            </button>
          </div>
        </div>

        {/* Test Remarks */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Test Remarks <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={3}
            value={testRemarks}
            onChange={(e) => {
              setTestRemarks(e.target.value);
              setError('');
            }}
            placeholder="What was checked and found. Example: melt index, whiteness, strength."
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>

        {/* Tested By */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Tested By
          </label>
          <input
            type="text"
            value={testedBy}
            onChange={(e) => setTestedBy(e.target.value)}
            placeholder="Name of the person. Filled from the user by default."
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>

        {/* Result Date */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Result Date
          </label>
          <input
            type="date"
            value={resultDate}
            onChange={(e) => setResultDate(e.target.value)}
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>

        {trialResult === 'Accepted' && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start gap-2">
            <Beaker className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p>
              Once accepted, you will be able to click <strong>"Create Recipe from Trial"</strong> in Batch Detail to generate a standardized production recipe.
            </p>
          </div>
        )}

        {trialResult === 'Rejected' && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
            <XCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p>
              If rejected, click <strong>"Create Next Trial"</strong> in Batch Detail to generate the next iteration (T2, T3...) with the same ingredients to tweak quantities.
            </p>
          </div>
        )}

        {error && <p className="text-xs text-rose-600 font-bold">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer flex items-center gap-1.5 h-9 px-4 text-sm font-medium rounded-lg"
          >
            <CheckCircle2 className="w-4 h-4" />
            Save Trial Result
          </button>
        </div>
      </form>
    </Modal>
  );
};
