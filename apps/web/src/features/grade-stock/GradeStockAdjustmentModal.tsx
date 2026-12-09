import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { Save } from 'lucide-react';

interface GradeStockAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  gradeId: string;
  gradeName: string;
  customerName: string;
  currentAvailable: number;
  unit: string;
}

export const GradeStockAdjustmentModal: React.FC<GradeStockAdjustmentModalProps> = ({
  isOpen,
  onClose,
  gradeId,
  gradeName,
  customerName,
  currentAvailable,
  unit
}) => {
  const { currentUser } = useAuth();
  const { recordGradeStockAdjustment } = useErp();

  const [adjustmentDelta, setAdjustmentDelta] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [error, setError] = useState<string>('');

  React.useEffect(() => {
    if (isOpen) {
      setAdjustmentDelta('');
      setReason('');
      setError('');
    }
  }, [isOpen]);

  const delta = parseFloat(adjustmentDelta) || 0;
  const resultingStock = currentAvailable + delta;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (delta === 0) {
      setError('Adjustment quantity cannot be zero.');
      return;
    }

    if (resultingStock < 0) {
      setError(`Stock cannot go below zero. Resulting stock would be ${resultingStock} ${unit}.`);
      return;
    }

    if (!reason.trim()) {
      setError('Adjustment reason is mandatory.');
      return;
    }

    const res = recordGradeStockAdjustment({
      gradeId,
      customerName,
      adjustmentDelta: delta,
      reason: reason.trim(),
      referenceNo: 'Physical Audit'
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
      title={`Stock Adjustment – ${gradeName}`}
      subtitle={`Customer: ${customerName} | Authorized: ${currentUser.name}`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Current Stock vs Resulting Stock Cards */}
        <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
          <div>
            <p className="text-xs font-extrabold uppercase text-slate-400">Current Stock</p>
            <p className="text-base font-black text-slate-900 mt-0.5">
              {currentAvailable} {unit}
            </p>
          </div>

          <div>
            <p className="text-xs font-extrabold uppercase text-slate-400">Resulting Stock</p>
            <p
              className={`text-base font-black mt-0.5 ${
                resultingStock < 0 ? 'text-rose-600' : 'text-brand-700'
              }`}
            >
              {resultingStock} {unit}
            </p>
          </div>
        </div>

        {/* Adjustment Delta Input */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Adjustment Quantity (+ or −) ({unit}) <span className="text-rose-500">*</span>
          </label>
          <input
            type="number"
            step="0.001"
            value={adjustmentDelta}
            onChange={(e) => {
              setAdjustmentDelta(e.target.value);
              setError('');
            }}
            placeholder="e.g. +50 to add, or -20 to subtract"
            className="w-full font-semibold bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
          <p className="text-xs text-slate-500 mt-1">
            Enter a positive number to add stock, or a negative number to reduce stock.
          </p>
        </div>

        {/* Reason Input */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Adjustment Reason <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError('');
            }}
            placeholder="e.g. Physical inventory count discrepancy"
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>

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
            <Save className="w-4 h-4" />
            Apply Adjustment
          </button>
        </div>
      </form>
    </Modal>
  );
};
