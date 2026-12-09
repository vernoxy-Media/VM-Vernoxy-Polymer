import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { BatchWorkOrder } from '../../types';
import { useErp } from '../../context/ErpContext';
import { Factory } from 'lucide-react';
import { todayLocal, formatQuantity } from '../../lib/domainServices';
import { wasteLotSources, wasteLotError, wasteLotKey } from '../../lib/wasteLots';
import { lotLabel } from '../../lib/lotStock';
import { calculateTotalBatches } from '../../lib/batchSize';

interface ProductionEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  batch: BatchWorkOrder | null;
}

export const ProductionEntryModal: React.FC<ProductionEntryModalProps> = ({
  isOpen,
  onClose,
  batch
}) => {
  const { recordProductionForBatch, wasteReasons, wasteRecords, units } = useErp();
  const [productionDate, setProductionDate] = useState<string>(todayLocal());
  const [producedQty, setProducedQty] = useState<string>('');
  const [wasteQty, setWasteQty] = useState<string>('0');
  const activeWasteReasons = wasteReasons.filter((r) => r.status === 'Active');
  const [wasteReason, setWasteReason] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [lotWaste, setLotWaste] = useState<Record<string, string>>({});

  React.useEffect(() => {
    if (batch && isOpen) {
      const remainingToProduce = Math.max(0, batch.requiredQuantity - batch.producedQty);
      setProducedQty(remainingToProduce > 0 ? String(remainingToProduce) : '');
      setWasteQty('0');
      setWasteReason(wasteReasons.find((r) => r.status === 'Active')?.reasonName || '');
      setRemarks('');
      setError('');
      setLotWaste({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch, isOpen]);

  if (!batch) return null;

  const numProduced = parseFloat(producedQty) || 0;
  const numWaste = parseFloat(wasteQty) || 0;

  // The batch's figures, shown above the entry fields. Older batches have no Batch Size.
  const batchCount = batch.batchSize ? calculateTotalBatches(batch.requiredQuantity, batch.batchSize, batch.unit) : null;
  const quantity = (value: number) => `${formatQuantity(value)} ${batch.unit}`;
  const summary = [
    { label: 'Required Quantity', value: quantity(batch.requiredQuantity) },
    { label: 'Produced Qty', value: quantity(batch.producedQty), note: 'Recorded so far' },
    { label: 'Batch Size', value: batch.batchSize ? quantity(batch.batchSize) : '–' },
    { label: 'Required Batches', value: batchCount?.total != null ? String(batchCount.total) : '–', note: batchCount?.breakdown }
  ];

  const calculatedWastePercent =
    batch.requiredQuantity > 0 ? ((numWaste / batch.requiredQuantity) * 100).toFixed(2) : '0';

  // Waste is recorded lot-wise, against the material lots issued to this batch
  const sources = wasteLotSources(batch, wasteRecords, units);
  const askLots = numWaste > 0 && sources.length > 0;
  const wasteLots = sources
    .map((s) => ({
      rawMaterialId: s.rawMaterialId,
      rawMaterialCode: s.rawMaterialCode,
      rawMaterialName: s.rawMaterialName,
      lotNo: s.lotNo,
      quantity: Number(lotWaste[wasteLotKey(s)] || 0)
    }))
    .filter((l) => l.quantity !== 0);
  const lotTotal = Math.round(wasteLots.reduce((sum, l) => sum + l.quantity, 0) * 1000) / 1000;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (numProduced <= 0) {
      setError('Good produced quantity must be greater than zero.');
      return;
    }

    if (numWaste < 0) {
      setError('Waste quantity cannot be negative.');
      return;
    }

    if (numWaste > 0 && !wasteReason) {
      setError('Waste Reason is mandatory when Waste Quantity is greater than zero.');
      return;
    }

    if (askLots) {
      const lotProblem = wasteLotError(sources, wasteLots, numWaste, batch.unit);
      if (lotProblem) {
        setError(lotProblem);
        return;
      }
    }

    const res = recordProductionForBatch(batch.id, {
      ...(askLots ? { wasteLots } : {}),
      productionDate,
      producedQty: numProduced,
      wasteQty: numWaste,
      wasteReason: numWaste > 0 ? wasteReason : undefined,
      remarks: remarks.trim() || undefined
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
      title={`Production Entry – ${batch.batchNo}`}
      subtitle={`Customer: ${batch.customerName} | Grade: ${batch.gradeName}`}
      maxWidth={askLots ? '3xl' : 'xl'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* one line on wider screens, 2 x 2 on phones */}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="production-batch-summary">
          {summary.map((item) => (
            <div key={item.label} className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
              <dt className="text-[11px] font-medium uppercase tracking-widest text-slate-500">{item.label}</dt>
              <dd className="mt-1 text-sm font-bold font-mono text-slate-900">{item.value}</dd>
              {item.note && <dd className="mt-0.5 text-xs text-slate-500">{item.note}</dd>}
            </div>
          ))}
        </dl>

        {/* Production Date & Produced Quantity */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Production Date <span className="text-rose-500">*</span>
          </label>
          <input
            type="date"
            value={productionDate}
            onChange={(e) => setProductionDate(e.target.value)}
            required
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Produced Qty <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <input
              type="number"
              step="0.001"
              min="0.001"
              value={producedQty}
              onChange={(e) => {
                setProducedQty(e.target.value);
                setError('');
              }}
              placeholder={`Enter good quantity in ${batch.unit}...`}
              required
              className="w-full pr-14 font-semibold bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
              {batch.unit}
            </span>
          </div>
        </div>
        </div>

        {/* Waste Quantity & Reason */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Waste Qty
            </label>
            <div className="relative">
              <input
                type="number"
                step="0.001"
                min="0"
                value={wasteQty}
                onChange={(e) => {
                  setWasteQty(e.target.value);
                  setError('');
                }}
                placeholder="0"
                className="w-full pr-14 bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                {batch.unit}
              </span>
            </div>
            {numWaste > 0 && (
              <p className="text-xs font-semibold text-amber-700 mt-1">
                Waste: {calculatedWastePercent}% of required
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Waste Reason {numWaste > 0 && <span className="text-rose-500">*</span>}
            </label>
            <select
              value={wasteReason}
              disabled={numWaste <= 0}
              onChange={(e) => setWasteReason(e.target.value)}
              className="w-full bg-white disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            >
              <option value="">{numWaste > 0 ? 'Select Waste Reason...' : 'Not applicable (Waste Qty is 0)'}</option>
              {activeWasteReasons.map((wr) => (
                <option key={wr.id} value={wr.reasonName}>
                  {wr.reasonName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {askLots && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-700">
                Waste by Lot <span className="text-rose-500">*</span>
              </p>
              <p
                className={`text-xs font-semibold ${Math.abs(lotTotal - numWaste) > 0.0005 ? 'text-rose-700' : 'text-emerald-700'}`}
                data-testid="waste-lot-total"
              >
                Entered {formatQuantity(lotTotal)} of {formatQuantity(numWaste)} {batch.unit}
              </p>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-auto max-h-64 slim-scroll">
              <table className="w-full text-left text-xs min-w-[520px]">
                <thead className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Material</th>
                    <th className="py-2 px-3">Lot No</th>
                    <th className="py-2 px-3 text-right">Issued</th>
                    <th className="py-2 px-3 w-[140px]">Waste ({batch.unit})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sources.map((s) => {
                    const key = wasteLotKey(s);
                    const over = Number(lotWaste[key] || 0) > s.remaining + 1e-9;
                    return (
                      <tr key={key}>
                        <td className="py-1.5 px-3 text-slate-900">{s.rawMaterialName}</td>
                        <td className="py-1.5 px-3 font-mono font-bold text-slate-800">{lotLabel(s.lotNo)}</td>
                        <td className="py-1.5 px-3 text-right font-mono text-slate-600">
                          {formatQuantity(s.issued)} {batch.unit}
                          {s.remaining < s.issued && <span className="block text-slate-400">left {formatQuantity(s.remaining)}</span>}
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="number"
                            onWheel={(e) => e.currentTarget.blur()}
                            step="0.001"
                            min="0"
                            placeholder="0"
                            value={lotWaste[key] || ''}
                            onChange={(e) => {
                              setLotWaste((prev) => ({ ...prev, [key]: e.target.value }));
                              setError('');
                            }}
                            aria-label={`Waste of ${s.rawMaterialName} ${lotLabel(s.lotNo)}`}
                            className={`no-spinner w-full bg-white px-2 py-1 text-xs text-right font-mono rounded-md border focus:outline-none focus:ring-2 focus:ring-brand-500/20 ${
                              over ? 'border-rose-400' : 'border-slate-300 focus:border-brand-500'
                            }`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Remarks */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Remarks
          </label>
          <input
            type="text"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Optional remarks"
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
            <Factory className="w-4 h-4" />
            Record Production
          </button>
        </div>
      </form>
    </Modal>
  );
};
