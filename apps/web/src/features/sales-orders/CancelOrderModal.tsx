import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { SalesOrder } from '../../types';
import { AlertTriangle } from 'lucide-react';

interface CancelOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: SalesOrder | null;
  onConfirm: (reason: string) => void;
}

export const CancelOrderModal: React.FC<CancelOrderModalProps> = ({
  isOpen,
  onClose,
  order,
  onConfirm
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  if (!order) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Please provide a reason for cancelling this Sales Order.');
      return;
    }
    onConfirm(reason.trim());
    setReason('');
    setError('');
    onClose();
  };

  const hasBatches = order.linkedBatches && order.linkedBatches.length > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setError('');
        setReason('');
        onClose();
      }}
      title={`Cancel Sales Order – ${order.salesOrderNo}`}
      subtitle={`Customer: ${order.customerName}`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs text-rose-900 space-y-1">
            <p className="font-bold">Are you sure you want to cancel this Sales Order?</p>
            <p>
              A Sales Order is never permanently deleted, only marked as Cancelled. It cannot be dispatched once cancelled.
            </p>
          </div>
        </div>

        {/* Rule 6.7 Proposed: A Sales Order with Batches shows the list of Batches when cancelled */}
        {hasBatches && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
            <span className="text-xs font-bold text-amber-900 block">
              Active Linked Batches ({order.linkedBatches.length})
            </span>
            <p className="text-xs text-amber-800">
              The following production batches are associated with this order. Please review production plans accordingly:
            </p>
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {order.linkedBatches.map((b) => (
                <div key={b.id} className="text-xs bg-white/80 p-2 rounded border border-amber-200/80 flex items-center justify-between">
                  <div>
                    <span className="font-mono font-bold text-slate-800">{b.batchNo}</span>
                    <span className="text-xs text-slate-500 ml-2">({b.gradeName})</span>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                    {b.status} • {b.producedQty} {b.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Cancellation Reason <span className="text-rose-500">*</span>
          </label>
          <textarea
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError('');
            }}
            placeholder="Enter justification for cancelling this order (e.g. Customer cancelled PO, commercial renegotiation, grade unavailable)..."
            rows={3}
            className={`w-full border px-3 py-2 text-sm rounded-lg focus:outline-none ${
              error ? 'border-rose-400 focus:ring-rose-400' : 'border-slate-300 focus:ring-rose-500'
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
            Go Back
          </button>
          <button
            type="submit"
            className="inline-flex text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer items-center h-9 px-4 text-sm font-medium rounded-lg"
          >
            Confirm Cancellation
          </button>
        </div>
      </form>
    </Modal>
  );
};
