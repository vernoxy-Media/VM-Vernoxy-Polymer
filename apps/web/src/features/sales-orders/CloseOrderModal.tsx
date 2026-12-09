import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { SalesOrder } from '../../types';
import { CheckCircle2, AlertCircle } from 'lucide-react';

interface CloseOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: SalesOrder | null;
  onConfirm: (remark: string) => void;
}

export const CloseOrderModal: React.FC<CloseOrderModalProps> = ({
  isOpen,
  onClose,
  order,
  onConfirm
}) => {
  const [remark, setRemark] = useState('');
  const [error, setError] = useState('');

  if (!order) return null;

  const totalPending = order.items.reduce((sum, it) => sum + (it.pendingQty || 0), 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remark.trim()) {
      setError('Please provide a remark explaining the manual closure with pending quantity.');
      return;
    }
    onConfirm(remark.trim());
    setRemark('');
    setError('');
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setError('');
        setRemark('');
        onClose();
      }}
      title={`Close Sales Order – ${order.salesOrderNo}`}
      subtitle={`Customer: ${order.customerName}`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <div className="text-xs text-blue-900 space-y-1">
            <p className="font-bold">Manual Order Closure</p>
            <p>
              This order currently has <strong className="font-mono">{totalPending.toLocaleString()} units</strong> of Pending Quantity. As a Sales User, you can mark it Completed by recording a mandatory closure remark.
            </p>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Closure Remark <span className="text-rose-500">*</span>
          </label>
          <textarea
            value={remark}
            onChange={(e) => {
              setRemark(e.target.value);
              if (error) setError('');
            }}
            placeholder="Explain why this order is being closed early (e.g. Customer requested short-close, balance delivery waived by mutual agreement)..."
            rows={3}
            className={`w-full border px-3 py-2 text-sm rounded-lg focus:outline-none ${
              error ? 'border-rose-400 focus:ring-rose-400' : 'border-slate-300 focus:ring-blue-500'
            } focus:outline-none focus:ring-2`}
          />
          {error && <p className="text-xs text-rose-600 mt-1">{error}</p>}
        </div>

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
            className="px-4 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs transition cursor-pointer flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            Close Order
          </button>
        </div>
      </form>
    </Modal>
  );
};
