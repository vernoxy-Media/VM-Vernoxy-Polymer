import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { SalesOrder } from '../../types';
import { useErp } from '../../context/ErpContext';
import { Truck } from 'lucide-react';

interface CreateDispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: SalesOrder | null;
  preselectedGradeId?: string;
}

export const CreateDispatchModal: React.FC<CreateDispatchModalProps> = ({
  isOpen,
  onClose,
  order,
  preselectedGradeId
}) => {
  const { createDispatchForSalesOrder } = useErp();
  const [selectedGradeId, setSelectedGradeId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (order && order.items.length > 0) {
      if (preselectedGradeId) {
        setSelectedGradeId(preselectedGradeId);
        const item = order.items.find((i) => i.gradeId === preselectedGradeId);
        if (item) setQuantity(String(item.pendingQty));
      } else {
        setSelectedGradeId(order.items[0].gradeId);
        setQuantity(String(order.items[0].pendingQty));
      }
    }
  }, [order, preselectedGradeId, isOpen]);

  if (!order) return null;

  const currentItem = order.items.find((i) => i.gradeId === selectedGradeId);
  const pendingQty = currentItem?.pendingQty || 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGradeId) {
      setError('Please select a Grade.');
      return;
    }
    const numQty = parseFloat(quantity);
    if (isNaN(numQty) || numQty <= 0) {
      setError('Please enter a valid dispatch quantity greater than 0.');
      return;
    }
    if (numQty > pendingQty) {
      setError(`Dispatch quantity cannot exceed pending quantity (${pendingQty} ${currentItem?.unit || 'KG'}).`);
      return;
    }

    const res = createDispatchForSalesOrder(order.id, selectedGradeId, numQty);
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
      title={`Create Dispatch – ${order.salesOrderNo}`}
      subtitle={`Customer: ${order.customerName}`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Grade Selection */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Select Order Grade <span className="text-rose-500">*</span>
          </label>
          <select
            value={selectedGradeId}
            onChange={(e) => {
              const gid = e.target.value;
              setSelectedGradeId(gid);
              const it = order.items.find((i) => i.gradeId === gid);
              if (it) setQuantity(String(it.pendingQty));
              setError('');
            }}
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          >
            {order.items.map((it) => (
              <option key={it.gradeId} value={it.gradeId}>
                {it.gradeName} ({it.gradeCode}) – Pending: {it.pendingQty} {it.unit} (Ordered: {it.orderedQty} {it.unit})
              </option>
            ))}
          </select>
        </div>

        {/* Pending Qty Indicator */}
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between text-xs text-blue-900">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Available to Dispatch:</span>
          </div>
          <span className="font-mono font-bold text-sm text-blue-950">
            {pendingQty} {currentItem?.unit || 'KG'}
          </span>
        </div>

        {/* Quantity */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Dispatch Quantity ({currentItem?.unit || 'KG'}) <span className="text-rose-500">*</span>
          </label>
          <input
            type="number"
            step="0.001"
            min="0.001"
            max={pendingQty}
            value={quantity}
            onChange={(e) => {
              setQuantity(e.target.value);
              setError('');
            }}
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            placeholder="Enter quantity to dispatch..."
          />
        </div>

        {error && <p className="text-xs text-rose-600">{error}</p>}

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
            disabled={pendingQty <= 0}
            className="text-white bg-brand-700 hover:bg-brand-800 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer flex items-center gap-1.5 h-9 px-4 text-sm font-medium rounded-lg"
          >
            <Truck className="w-4 h-4" />
            Confirm Dispatch
          </button>
        </div>
      </form>
    </Modal>
  );
};
