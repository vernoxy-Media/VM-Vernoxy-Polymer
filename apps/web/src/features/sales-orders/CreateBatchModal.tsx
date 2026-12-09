import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { SalesOrder } from '../../types';
import { useErp } from '../../context/ErpContext';
import { Factory, AlertCircle } from 'lucide-react';
import { calculateTotalBatches } from '../../lib/batchSize';

interface CreateBatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: SalesOrder | null;
  preselectedGradeId?: string;
}

export const CreateBatchModal: React.FC<CreateBatchModalProps> = ({
  isOpen,
  onClose,
  order,
  preselectedGradeId
}) => {
  const { recipes, createBatchForSalesOrder } = useErp();
  const [selectedGradeId, setSelectedGradeId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [batchSize, setBatchSize] = useState('');
  const [error, setError] = useState('');

  React.useEffect(() => {
    setBatchSize('');
    if (order && order.items.length > 0) {
      if (preselectedGradeId) {
        setSelectedGradeId(preselectedGradeId);
        const item = order.items.find((i) => i.gradeId === preselectedGradeId);
        if (item) setQuantity(String(item.pendingQty > 0 ? item.pendingQty : item.orderedQty));
      } else {
        setSelectedGradeId(order.items[0].gradeId);
        setQuantity(String(order.items[0].pendingQty > 0 ? order.items[0].pendingQty : order.items[0].orderedQty));
      }
    }
  }, [order, preselectedGradeId, isOpen]);

  if (!order) return null;

  const currentItem = order.items.find((i) => i.gradeId === selectedGradeId);
  const activeRecipe = recipes.find((r) => r.gradeId === selectedGradeId && r.status === 'Active');
  const isRecipeActive = Boolean(activeRecipe);
  const unit = currentItem?.unit || 'KG';
  const batchCount =
    batchSize.trim() !== '' && Number(quantity) > 0 ? calculateTotalBatches(Number(quantity), Number(batchSize), unit) : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGradeId) {
      setError('Please select a Grade.');
      return;
    }
    if (!isRecipeActive) {
      setError(`Cannot create Main Batch: Grade "${currentItem?.gradeName}" has no Active recipe.`);
      return;
    }
    const numQty = parseFloat(quantity);
    if (isNaN(numQty) || numQty <= 0) {
      setError('Please enter a valid batch quantity greater than 0.');
      return;
    }

    if (batchSize.trim() === '') {
      setError('Please enter the Batch Size.');
      return;
    }
    const count = calculateTotalBatches(numQty, Number(batchSize), unit);
    if (count.error) {
      setError(count.error);
      return;
    }

    const res = createBatchForSalesOrder(order.id, selectedGradeId, numQty, Number(batchSize));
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
      title={`Create Main Batch – ${order.salesOrderNo}`}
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
              if (it) setQuantity(String(it.pendingQty > 0 ? it.pendingQty : it.orderedQty));
              setError('');
            }}
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          >
            {order.items.map((it) => (
              <option key={it.gradeId} value={it.gradeId}>
                {it.gradeName} ({it.gradeCode}) – Ordered: {it.orderedQty} {it.unit} (Pending: {it.pendingQty} {it.unit})
              </option>
            ))}
          </select>
        </div>

        {/* Recipe Check Alert */}
        {!isRecipeActive ? (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">No Active Recipe Found</p>
              <p className="mt-0.5">
                A Main Batch cannot be created until the Grade has an Active recipe version.
              </p>
            </div>
          </div>
        ) : (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs text-emerald-900">
            <Factory className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Active recipe confirmed: <strong className="font-bold">{activeRecipe?.version}</strong>
            </span>
          </div>
        )}

        {/* Quantity */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Batch Required Quantity ({currentItem?.unit || 'KG'}) <span className="text-rose-500">*</span>
          </label>
          <input
            type="number"
            step="0.001"
            min="0.001"
            value={quantity}
            onChange={(e) => {
              setQuantity(e.target.value);
              setError('');
            }}
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            placeholder="Enter batch quantity..."
          />
        </div>

        {/* Batch Size & Total Batches */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Batch Size ({unit}) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              onWheel={(e) => e.currentTarget.blur()}
              step="0.001"
              min="0.001"
              aria-label="Batch Size"
              value={batchSize}
              onChange={(e) => {
                setBatchSize(e.target.value);
                setError('');
              }}
              className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              placeholder="Quantity per batch..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Total Batches <span className="text-xs font-normal text-slate-400">(Auto)</span>
            </label>
            <input
              type="text"
              readOnly
              disabled
              aria-label="Total Batches"
              value={batchCount?.total != null ? String(batchCount.total) : ''}
              className="w-full bg-brand-50 px-3 py-2 text-sm rounded-lg border border-brand-200 text-brand-800 font-mono font-bold cursor-not-allowed"
            />
          </div>
        </div>

        {batchCount?.breakdown && <p className="-mt-2 text-xs font-semibold text-emerald-700">{batchCount.breakdown}</p>}

        {(error || batchCount?.error) && <p className="text-xs text-rose-600">{error || batchCount?.error}</p>}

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
            disabled={!isRecipeActive}
            className="text-white bg-brand-700 hover:bg-brand-800 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer flex items-center gap-1.5 h-9 px-4 text-sm font-medium rounded-lg"
          >
            <Factory className="w-4 h-4" />
            Create Main Batch
          </button>
        </div>
      </form>
    </Modal>
  );
};
