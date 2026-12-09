import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { BatchWorkOrder } from '../../types';
import { useErp } from '../../context/ErpContext';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { todayLocal } from '../../lib/domainServices';
import { IssueAllMaterialsModal } from './IssueAllMaterialsModal';
import { productionRuns, runBalance, nextRunNo } from '../../lib/productionRuns';
import { lotStockOf, fifoAllocate, lotAllocationError } from '../../lib/lotStock';
import { LotPicker, ManualLots, hasNumberedLots, manualAllocation } from './LotPicker';
import { ProductionRunSelect } from './ProductionRunSelect';

interface IssueMaterialModalProps {
  isOpen: boolean;
  onClose: () => void;
  batch: BatchWorkOrder | null;
  rawMaterialId?: string;
}

/** Issues ONE chosen material (used from a batch's material row and from the Raw Materials screen). */
const SingleMaterialIssueModal: React.FC<IssueMaterialModalProps> = ({
  isOpen,
  onClose,
  batch,
  rawMaterialId: initialRmId
}) => {
  const { issueMaterialToBatch, rawMaterials, rawMaterialReceipts, batches } = useErp();
  const [selectedRmId, setSelectedRmId] = useState<string>(initialRmId || '');
  const [issueDate, setIssueDate] = useState<string>(todayLocal());
  const [issueQty, setIssueQty] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [error, setError] = useState<string>('');
  // production batch 1..N; stays 0 for a batch without a Batch Size
  const [runNo, setRunNo] = useState(0);
  const [manualLots, setManualLots] = useState<ManualLots>(undefined);

  /** Selects a material and a production batch, and fills in what is still to be issued there */
  const select = (b: BatchWorkOrder, rmId: string, run: number) => {
    setSelectedRmId(rmId);
    setRunNo(run);
    setManualLots(undefined);
    const line = b.rawMaterials.find((r) => r.rawMaterialId === rmId);
    if (!line) return;
    const balance = run ? runBalance(b, line, run) : line.balanceToIssue;
    setIssueQty(String(balance > 0 ? balance : ''));
  };

  React.useEffect(() => {
    if (batch && batch.rawMaterials.length > 0) {
      const activeId = initialRmId || batch.rawMaterials[0].rawMaterialId;
      setIssueDate(todayLocal());
      select(batch, activeId, productionRuns(batch).length ? nextRunNo(batch, activeId) : 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch, initialRmId, isOpen]);

  if (!batch) return null;

  const currentRm = batch.rawMaterials.find((r) => r.rawMaterialId === selectedRmId);
  const master = rawMaterials.find((m) => m.id === selectedRmId);
  const lotOptions = master ? lotStockOf(master, rawMaterialReceipts, batches) : [];
  const lotWise = hasNumberedLots(lotOptions);
  const enteredQty = parseFloat(issueQty) > 0 ? parseFloat(issueQty) : 0;
  const allocation = !lotWise ? [] : manualLots ? manualAllocation(lotOptions, manualLots) : fifoAllocate(lotOptions, enteredQty);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!issueDate) {
      setError('Issue Date is required.');
      return;
    }

    if (!selectedRmId) {
      setError('Please select a raw material.');
      return;
    }

    const qty = parseFloat(issueQty);
    if (isNaN(qty) || qty <= 0) {
      setError('Issue quantity must be greater than zero.');
      return;
    }

    if (currentRm && qty > currentRm.balanceToIssue) {
      setError(`Cannot issue more than the Balance to Issue (${currentRm.balanceToIssue} ${currentRm.unit}).`);
      return;
    }

    if (currentRm && qty > currentRm.availableStock) {
      setError(`Cannot issue more than Available Stock (${currentRm.availableStock} ${currentRm.unit}).`);
      return;
    }

    if (currentRm && runNo && qty > runBalance(batch, currentRm, runNo) + 1e-9) {
      setError(`Production batch ${runNo} only needs ${runBalance(batch, currentRm, runNo)} ${currentRm.unit} more.`);
      return;
    }

    const lotProblem = lotWise ? lotAllocationError(lotOptions, allocation, qty, currentRm?.unit || '') : '';
    if (lotProblem) {
      setError(lotProblem);
      return;
    }

    const res = issueMaterialToBatch(batch.id, selectedRmId, qty, remarks.trim() || undefined, issueDate, {
      ...(runNo ? { batchRunNo: runNo } : {}),
      ...(lotWise ? { lots: allocation } : {})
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
      title={`Issue Raw Material – ${batch.batchNo}`}
      subtitle={`Grade: ${batch.gradeName} | Status: ${batch.status}`}
      maxWidth={lotWise ? '2xl' : 'md'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Issue Date */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Issue Date <span className="text-rose-500">*</span>
          </label>
          <input
            type="date"
            value={issueDate}
            onChange={(e) => {
              setIssueDate(e.target.value);
              setError('');
            }}
            required
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>

        {/* Selected Raw Material */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Raw Material <span className="text-rose-500">*</span>
          </label>
          <select
            value={selectedRmId}
            onChange={(e) => {
              select(batch, e.target.value, runNo);
              setError('');
            }}
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          >
            {batch.rawMaterials.map((rm) => (
              <option key={rm.rawMaterialId} value={rm.rawMaterialId}>
                {rm.rawMaterialCode} – {rm.rawMaterialName} (Balance: {rm.balanceToIssue} {rm.unit})
              </option>
            ))}
          </select>
        </div>

        {runNo > 0 && currentRm && (
          <div>
            <ProductionRunSelect
              batch={batch}
              value={runNo}
              onChange={(run) => {
                select(batch, selectedRmId, run);
                setError('');
              }}
            />
            <p className="mt-1 text-xs text-slate-600">
              Production batch {runNo} still needs <strong>{runBalance(batch, currentRm, runNo)} {currentRm.unit}</strong> of this material.
            </p>
          </div>
        )}

        {/* Stock & Balance Details Cards */}
        {currentRm && (
          <div className="grid grid-cols-3 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
            <div>
              <p className="text-xs font-extrabold uppercase text-slate-400">Final Required</p>
              <p className="text-sm font-black text-slate-800 mt-0.5">
                {currentRm.finalRequiredQty} {currentRm.unit}
              </p>
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase text-slate-400">Issued So Far</p>
              <p className="text-sm font-black text-indigo-700 mt-0.5">
                {currentRm.issuedQty} {currentRm.unit}
              </p>
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase text-slate-400">Balance to Issue</p>
              <p className="text-sm font-black text-emerald-700 mt-0.5">
                {currentRm.balanceToIssue} {currentRm.unit}
              </p>
            </div>
          </div>
        )}

        {/* Stock Alert */}
        {currentRm && currentRm.availableStock < currentRm.balanceToIssue && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Short Stock Warning</p>
              <p className="mt-0.5">
                Available unreserved warehouse stock is only {currentRm.availableStock} {currentRm.unit}.
              </p>
            </div>
          </div>
        )}

        {/* Issue Quantity */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Quantity to Issue ({currentRm?.unit || 'KG'}) <span className="text-rose-500">*</span>
          </label>
          <input
            type="number"
            step="0.001"
            min="0.001"
            value={issueQty}
            onChange={(e) => {
              setIssueQty(e.target.value);
              setManualLots(undefined); // pick the lots again
              setError('');
            }}
            placeholder="Enter issue quantity..."
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>

        {lotWise && currentRm && (
          <LotPicker
            materialName={currentRm.rawMaterialName}
            unit={currentRm.unit}
            options={lotOptions}
            allocation={allocation}
            manual={manualLots}
            onChange={(next, total) => {
              setManualLots(next);
              setIssueQty(total > 0 ? String(total) : '');
              setError('');
            }}
            onAuto={() => {
              setManualLots(undefined);
              setError('');
            }}
          />
        )}

        {/* Remarks */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Remarks (Optional)
          </label>
          <input
            type="text"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="e.g. Dispensed from Bag #12 / Lot A"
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
            <CheckCircle2 className="w-4 h-4" />
            Issue to Batch
          </button>
        </div>
      </form>
    </Modal>
  );
};

/**
 * Issue Material for a batch. With no material chosen (the Issue Material button of a batch) it issues ALL the
 * batch's materials at once; with a material chosen it issues just that one, as before.
 */
export const IssueMaterialModal: React.FC<IssueMaterialModalProps> = (props) => {
  if (!props.rawMaterialId) {
    return <IssueAllMaterialsModal isOpen={props.isOpen} onClose={props.onClose} batch={props.batch} />;
  }
  return <SingleMaterialIssueModal {...props} />;
};
