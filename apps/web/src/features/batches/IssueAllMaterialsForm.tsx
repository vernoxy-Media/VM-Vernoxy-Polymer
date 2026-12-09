import React, { Fragment, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, RotateCcw } from 'lucide-react';
import { BatchWorkOrder, LotAllocation } from '../../types';
import { useErp } from '../../context/ErpContext';
import { todayLocal, formatQuantity } from '../../lib/domainServices';
import { productionRuns } from '../../lib/productionRuns';
import { lotStockOf, fifoAllocate, lotAllocationError, lotLabel, LotOption } from '../../lib/lotStock';
import { ManualLots, hasNumberedLots, manualAllocation, allocationTotal } from './LotPicker';
import { TotalsSummary } from './TotalsSummary';

interface IssueAllMaterialsFormProps {
  batch: BatchWorkOrder;
  onIssued: () => void;
  onCancel: () => void;
  cancelLabel?: string;
}

const inputCls =
  'w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500';

/**
 * Material Issue: every material of a batch, listed lot by lot, issued in one step for all its production
 * batches together. Each quantity starts at the full balance to issue, taken from the oldest lots first,
 * and can be changed. All-or-nothing: if any material has a problem, nothing is issued.
 */
export const IssueAllMaterialsForm: React.FC<IssueAllMaterialsFormProps> = ({ batch, onIssued, onCancel, cancelLabel = 'Cancel' }) => {
  const { rawMaterials, rawMaterialReceipts, batches, issueAllMaterialsToBatch } = useErp();
  const [issueDate, setIssueDate] = useState<string>(todayLocal());
  const [remarks, setRemarks] = useState('');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [serverMessage, setServerMessage] = useState('');
  const [manualLots, setManualLots] = useState<Record<string, ManualLots>>({});

  const fullBalances = (b: BatchWorkOrder) =>
    Object.fromEntries(b.rawMaterials.map((r) => [r.rawMaterialId, r.balanceToIssue > 0 ? String(r.balanceToIssue) : '']));
  const fillAll = (b: BatchWorkOrder) => {
    setQty(fullBalances(b));
    setManualLots({});
    setServerMessage('');
  };

  useEffect(() => {
    setIssueDate(todayLocal());
    setRemarks('');
    fillAll(batch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch]);

  // Live check of every line, using the current stock of each material
  const rows = useMemo(() => {
    return batch.rawMaterials.map((r) => {
      const master = rawMaterials.find((m) => m.id === r.rawMaterialId);
      // Live stock of the material, exactly what the issue itself checks (a material missing from stock counts as 0)
      const available = master ? master.availableStock : 0;
      const entered = qty[r.rawMaterialId] ?? '';
      const value = parseFloat(entered);
      const quantity = Number.isFinite(value) && value > 0 ? value : 0;
      const options = master ? lotStockOf(master, rawMaterialReceipts, batches) : [];
      const lotWise = hasNumberedLots(options);
      const manual = manualLots[r.rawMaterialId];
      const allocation = !lotWise ? [] : manual ? manualAllocation(options, manual) : fifoAllocate(options, quantity);
      let problem = '';
      if (r.balanceToIssue <= 0) problem = '';
      else if (entered !== '' && (!Number.isFinite(value) || value < 0)) problem = 'Enter a valid quantity.';
      else if (quantity > r.balanceToIssue + 1e-9) problem = `More than the balance to issue (${formatQuantity(r.balanceToIssue)} ${r.unit}).`;
      else if (quantity > available + 1e-9) problem = `Short stock: need ${formatQuantity(quantity)} ${r.unit}, available ${formatQuantity(available)} ${r.unit}.`;
      else if (lotWise && (quantity > 0 || allocation.length > 0)) problem = lotAllocationError(options, allocation, quantity, r.unit);
      return {
        r,
        available,
        entered,
        quantity,
        problem,
        done: r.balanceToIssue <= 0,
        options,
        lotWise,
        manual,
        allocation
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch, rawMaterials, rawMaterialReceipts, batches, qty, manualLots]);

  const problems = rows.filter((x) => x.problem);
  const toIssue = rows.filter((x) => x.quantity > 0 && !x.done);
  const canSubmit = problems.length === 0 && toIssue.length > 0 && Boolean(issueDate);
  const runCount = productionRuns(batch).length; // 0 for a batch without a Batch Size

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setServerMessage('');
    if (!canSubmit) return;
    const res = issueAllMaterialsToBatch(
      batch.id,
      toIssue.map((x) => ({
        rawMaterialId: x.r.rawMaterialId,
        quantity: x.quantity,
        ...(x.lotWise ? { lots: x.allocation } : {})
      })),
      remarks.trim() || undefined,
      issueDate,
      runCount > 0 ? 'all' : undefined // each production batch still gets its own record
    );
    if (res.success) onIssued();
    else setServerMessage(res.problems?.map((p) => p.message).join(' ') || res.message);
  };

  return (
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="issue-all-date">
              Issue Date <span className="text-rose-500">*</span>
            </label>
            <input id="issue-all-date" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="issue-all-remarks">
              Remarks (Optional)
            </label>
            <input
              id="issue-all-remarks"
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Dispensed from Bag #12 / Lot A (applies to every material)"
              className={inputCls}
            />
          </div>
        </div>

        {runCount > 0 && (
          <dl className="grid grid-cols-3 gap-3 p-3 rounded-xl bg-brand-50 border border-brand-200" data-testid="issue-batch-summary">
            {[
              ['Required Quantity', `${formatQuantity(batch.requiredQuantity)} ${batch.unit}`],
              ['Batch Size', `${formatQuantity(batch.batchSize || 0)} ${batch.unit}`],
              ['Total Batches', String(runCount)]
            ].map(([label, value]) => (
              <div key={label} className="text-center">
                <dt className="text-xs font-semibold text-slate-500">{label}</dt>
                <dd className="mt-0.5 text-base font-bold text-brand-800">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        <TotalsSummary batch={batch} />

        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[820px]">
              <thead>
                <tr className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 text-left">
                  <th className="py-2.5 px-3">Material</th>
                  <th className="py-2.5 px-3 text-right">Required</th>
                  <th className="py-2.5 px-3 text-right">Issued</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                  <th className="py-2.5 px-3">Lot No</th>
                  <th className="py-2.5 px-3 text-right">Available</th>
                  <th className="py-2.5 px-3 w-[150px]">Quantity to issue</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ r, available, entered, quantity, problem, done, options, lotWise, manual, allocation }) => {
                  // one line per lot; a material without numbered lots (or fully issued) has a single line
                  const lines: Array<LotOption | null> = !done && lotWise ? options : [null];
                  const span = lines.length;

                  const setLot = (key: string, value: string) => {
                    // the first edit keeps what the system had picked for the other lots
                    const next: Record<string, string> = manual
                      ? { ...manual }
                      : Object.fromEntries(allocation.map((a: LotAllocation) => [lotLabel(a.lotNo), String(a.quantity)]));
                    next[key] = value;
                    const total = allocationTotal(manualAllocation(options, next));
                    setManualLots((prev) => ({ ...prev, [r.rawMaterialId]: next }));
                    setQty((prev) => ({ ...prev, [r.rawMaterialId]: total > 0 ? String(total) : '' }));
                    setServerMessage('');
                  };

                  return (
                    <Fragment key={r.rawMaterialId}>
                      {lines.map((lot, index) => {
                        const key = lot ? lotLabel(lot.lotNo) : 'Without Lot';
                        const picked = lot ? allocation.find((a) => a.lotNo === lot.lotNo) : undefined;
                        const lotValue = !lot ? entered : manual ? manual[key] ?? '' : picked ? String(picked.quantity) : '';
                        const over = lot ? Number(lotValue || 0) > lot.available + 1e-9 : Boolean(problem);
                        return (
                          <tr
                            key={key}
                            data-testid={`lot-row-${r.rawMaterialCode}-${key}`}
                            className={`${index === 0 ? 'border-t border-slate-200' : 'border-t border-dashed border-slate-100'} ${problem ? 'bg-rose-50/50' : ''}`}
                          >
                            {index === 0 && (
                              <>
                                <td rowSpan={span} className="py-2.5 px-3 align-top">
                                  <div className="font-medium text-slate-900">{r.rawMaterialName}</div>
                                  <div className="text-xs text-slate-500">{r.rawMaterialCode}</div>
                                  {!done && lotWise && (
                                    <div className="text-xs text-slate-600 mt-1">
                                      Selected: <strong className="tabular-nums">{formatQuantity(quantity)} {r.unit}</strong>
                                      {manual && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setManualLots((prev) => ({ ...prev, [r.rawMaterialId]: undefined }));
                                            setServerMessage('');
                                          }}
                                          className="block font-medium text-brand-700 hover:text-brand-900 cursor-pointer"
                                        >
                                          Oldest first
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  {problem && <div className="text-xs text-rose-700 font-medium mt-1">{problem}</div>}
                                </td>
                                <td rowSpan={span} className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap align-top">
                                  {formatQuantity(r.finalRequiredQty)} {r.unit}
                                </td>
                                <td rowSpan={span} className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap text-slate-600 align-top">
                                  {formatQuantity(r.issuedQty)} {r.unit}
                                </td>
                                <td rowSpan={span} className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap font-medium text-emerald-700 align-top">
                                  {formatQuantity(r.balanceToIssue)} {r.unit}
                                </td>
                              </>
                            )}
                            <td className="py-2 px-3 align-top">
                              {done ? (
                                <span className="text-slate-400">–</span>
                              ) : (
                                <div className="font-mono font-bold text-xs text-slate-900">{key}</div>
                              )}
                            </td>
                            <td
                              className={`py-2 px-3 text-right tabular-nums whitespace-nowrap align-top ${
                                !done && !lot && available + 1e-9 < r.balanceToIssue ? 'text-rose-700 font-medium' : 'text-slate-600'
                              }`}
                            >
                              {formatQuantity(lot ? lot.available : available)} {r.unit}
                            </td>
                            <td className="py-2 px-3 align-top">
                              {done ? (
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                                  <CheckCircle2 className="w-4 h-4" /> Fully issued
                                </span>
                              ) : (
                                <div className="relative">
                                  <input
                                    type="number"
                                    onWheel={(e) => e.currentTarget.blur()}
                                    step="0.001"
                                    min="0"
                                    value={lotValue}
                                    placeholder="0"
                                    onChange={(e) => {
                                      if (lot) {
                                        setLot(key, e.target.value);
                                        return;
                                      }
                                      setQty((prev) => ({ ...prev, [r.rawMaterialId]: e.target.value }));
                                      setServerMessage('');
                                    }}
                                    aria-label={lot ? `Quantity from ${key} for ${r.rawMaterialName}` : `Quantity to issue for ${r.rawMaterialName}`}
                                    className={`no-spinner w-full bg-white pl-3 pr-9 py-1.5 text-sm tabular-nums rounded-lg border focus:outline-none focus:ring-2 ${
                                      over
                                        ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                                        : 'border-slate-300 focus:ring-brand-500/20 focus:border-brand-500'
                                    }`}
                                  />
                                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400 pointer-events-none">
                                    {r.unit}
                                  </span>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap text-xs text-slate-500">
          <span>
            {toIssue.length} of {batch.rawMaterials.length} material{batch.rawMaterials.length === 1 ? '' : 's'} will be issued.
          </span>
          <button
            type="button"
            onClick={() => fillAll(batch)}
            className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:text-brand-900 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Fill full balances
          </button>
        </div>

        {problems.length > 0 && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2 text-sm text-rose-900" role="alert">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Nothing can be issued yet</p>
              <p className="mt-0.5">
                {problems.length} material{problems.length === 1 ? '' : 's'} need attention (marked in red). All materials are issued together, so fix
                {problems.length === 1 ? ' it' : ' them'} or lower the quantity first.
              </p>
            </div>
          </div>
        )}
        {serverMessage && problems.length === 0 && <p className="text-sm text-rose-700 font-medium">{serverMessage}</p>}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="text-white bg-brand-700 hover:bg-brand-800 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer inline-flex items-center gap-1.5 h-9 px-4 text-sm font-medium rounded-lg"
          >
            <CheckCircle2 className="w-4 h-4" />
            Issue All Materials
          </button>
        </div>
      </form>
  );
};
