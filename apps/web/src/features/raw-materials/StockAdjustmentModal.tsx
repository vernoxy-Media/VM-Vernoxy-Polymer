import React, { useState } from 'react';
import { RawMaterial, UnitOfMeasurement } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { formatQuantity } from '../../lib/domainServices';
import { AlertTriangle, Plus, Minus } from 'lucide-react';

interface StockAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  material: RawMaterial | null;
  unit?: UnitOfMeasurement;
  onSubmit: (params: {
    rawMaterialId: string;
    adjustmentDelta: number;
    reason: string;
    referenceId?: string;
  }) => void;
}

export const StockAdjustmentModal: React.FC<StockAdjustmentModalProps> = ({
  isOpen,
  onClose,
  material,
  unit,
  onSubmit
}) => {
  const [adjustmentType, setAdjustmentType] = useState<'INCREASE' | 'DECREASE'>('INCREASE');
  const [amount, setAmount] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [referenceId, setReferenceId] = useState<string>('');
  const [error, setError] = useState<string>('');

  if (!material) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      setError('Please enter a valid positive adjustment quantity.');
      return;
    }

    if (!reason.trim()) {
      setError('A mandatory adjustment reason is required (e.g. Physical stock count reconciliation, Spillage, Calibration).');
      return;
    }

    const delta = adjustmentType === 'INCREASE' ? numAmount : -numAmount;
    const finalStock = material.availableStock + delta;

    if (finalStock < 0) {
      setError(`Stock safety violation: Cannot reduce stock below zero. Current stock is ${formatQuantity(material.availableStock)} ${unit?.shortCode}.`);
      return;
    }

    onSubmit({
      rawMaterialId: material.id,
      adjustmentDelta: delta,
      reason: reason.trim(),
      referenceId: referenceId.trim() || undefined
    });

    setAmount('');
    setReason('');
    setReferenceId('');
    onClose();
  };

  const previewDelta = parseFloat(amount) || 0;
  const simulatedNewStock = adjustmentType === 'INCREASE'
    ? material.availableStock + previewDelta
    : material.availableStock - previewDelta;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Adjust Stock: ${material.code}`}
      subtitle={`${material.name} • Current Available Stock: ${formatQuantity(material.availableStock)} ${unit?.shortCode}`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Adjustment Direction */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Adjustment Type <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAdjustmentType('INCREASE')}
              className={`py-2 px-3 text-xs font-bold rounded-lg border flex items-center justify-center gap-1.5 transition ${
                adjustmentType === 'INCREASE'
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-800 ring-2 ring-emerald-500/20'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Plus className="w-4 h-4 text-emerald-600" />
              Increase (+)
            </button>
            <button
              type="button"
              onClick={() => setAdjustmentType('DECREASE')}
              className={`py-2 px-3 text-xs font-bold rounded-lg border flex items-center justify-center gap-1.5 transition ${
                adjustmentType === 'DECREASE'
                  ? 'bg-rose-50 border-rose-500 text-rose-800 ring-2 ring-rose-500/20'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Minus className="w-4 h-4 text-rose-600" />
              Decrease (-)
            </button>
          </div>
        </div>

        {/* Quantity Input */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Adjustment Quantity ({unit?.shortCode || 'Unit'}) <span className="text-rose-500">*</span>
          </label>
          <input
            type="number"
            step="any"
            min="0.001"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 150"
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            required
          />
        </div>

        {/* Stock Outcome Preview */}
        <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs flex items-center justify-between">
          <div>
            <span className="text-slate-500 block">Projected Balance After Adjustment:</span>
            <span className={`font-mono font-bold text-sm ${simulatedNewStock < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
              {formatQuantity(simulatedNewStock)} {unit?.shortCode}
            </span>
          </div>
          {simulatedNewStock < 0 && (
            <span className="text-rose-600 font-semibold flex items-center gap-1">
              <AlertTriangle className="w-4 h-4" /> Stock cannot be negative
            </span>
          )}
        </div>

        {/* Mandatory Reason */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Reason for Adjustment <span className="text-rose-500">* (Mandatory)</span>
          </label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            placeholder="e.g. Physical inventory count variance, bag breakage correction..."
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            required
          />
        </div>

        {/* Reference */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Reference Document / Audit ID (Optional)
          </label>
          <input
            type="text"
            value={referenceId}
            onChange={(e) => setReferenceId(e.target.value)}
            placeholder="e.g. AUDIT-2026-Q4"
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>

        {error && (
          <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={simulatedNewStock < 0 || !amount}
            className="px-4 py-2 text-xs font-bold text-white bg-brand-700 hover:bg-brand-800 rounded-lg shadow-sm transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Confirm & Save to Ledger
          </button>
        </div>
      </form>
    </Modal>
  );
};
