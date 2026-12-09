import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { BatchWorkOrder } from '../../types';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { StatusBadge } from '../../components/ui/StatusBadge';
import {
  Layers,
  Factory,
  Beaker,
  History as HistoryIcon,
  CheckCircle2,
  AlertCircle,
  FileText,
  GitCompare,
  PlusCircle,
  FlaskConical
} from 'lucide-react';
import { formatDate, formatQuantity } from '../../lib/domainServices';
import { calculateTotalBatches } from '../../lib/batchSize';
import { lotLabel } from '../../lib/lotStock';
import { ProductionRunsTable } from './ProductionRunsTable';
import { TotalsSummary } from './TotalsSummary';
import { WasteByLotTable } from './WasteByLotTable';
import { recipeFromText, feederOf, shownValue } from '../../lib/formulation';

interface BatchDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  batch: BatchWorkOrder | null;
  onOpenIssueModal?: (batch: BatchWorkOrder, rmId?: string) => void;
  onOpenProductionModal?: (batch: BatchWorkOrder) => void;
  onOpenTrialResultModal?: (batch: BatchWorkOrder) => void;
  onOpenCompareModal?: (batch: BatchWorkOrder) => void;
  onEditBatch?: (batch: BatchWorkOrder) => void;
}

export const BatchDetailModal: React.FC<BatchDetailModalProps> = ({
  isOpen,
  onClose,
  batch,
  onOpenIssueModal,
  onOpenProductionModal,
  onOpenTrialResultModal,
  onOpenCompareModal,
  onEditBatch
}) => {
  const { currentUser } = useAuth();
  const {
    batches,
    planBatch,
    cancelBatch,
    completeBatch,
    createNextTrial,
    createRecipeFromTrial,
    recipes
  } = useErp();

  const [activeTab, setActiveTab] = useState<
    'details' | 'materials' | 'production' | 'trial' | 'history'
  >('details');

  React.useEffect(() => {
    if (batch) {
      if (batch.batchType === 'Trial' && batch.status === 'Completed') {
        setActiveTab('trial');
      } else {
        setActiveTab('details');
      }
    }
  }, [batch, isOpen]);

  if (!batch) return null;

  const formulaRecipe = recipeFromText(recipes, batch.recipeVersion);
  const batchPerm = PermissionService.getBatchPermission(currentUser.role);
  const isDraft = batch.status === 'Draft';
  const isPlanned = batch.status === 'Planned';
  const isInProgress = batch.status === 'In Progress';
  const isCompleted = batch.status === 'Completed';
  const isCancelled = batch.status === 'Cancelled';

  // Material left on the batch formula that has been reserved but not issued yet
  const unissuedBalance = batch.rawMaterials.reduce((acc, r) => acc + r.balanceToIssue, 0);
  // A newer trial of the same grade already continues from this one
  const hasNewerTrial =
    batch.batchType === 'Trial' &&
    batches.some(
      (b) => b.gradeId === batch.gradeId && b.batchType === 'Trial' && b.id !== batch.id && b.createdAt > batch.createdAt
    );

  // Overall materials issued balance
  const totalRequired = batch.rawMaterials.reduce((acc, r) => acc + r.finalRequiredQty, 0);
  const totalIssued = batch.rawMaterials.reduce((acc, r) => acc + r.issuedQty, 0);
  const totalBalance = batch.rawMaterials.reduce((acc, r) => acc + r.balanceToIssue, 0);
  const issuePercentage = totalRequired > 0 ? Math.min(100, Math.round((totalIssued / totalRequired) * 100)) : 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${batch.batchType} Batch – ${batch.batchNo} ${batch.trialVersion !== '–' ? `(${batch.trialVersion})` : ''}`}
      subtitle={`Grade: ${batch.gradeName} | Customer: ${batch.customerName}`}
      maxWidth="5xl"
    >
      <div className="space-y-5">
        {/* Top Header Summary Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge status={batch.status} />
            <span className="text-xs font-black uppercase tracking-wider text-slate-500 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
              Type: {batch.batchType}
            </span>
            {batch.trialVersion && batch.trialVersion !== '–' && (
              <span className="text-xs font-black text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                Trial Version: {batch.trialVersion}
              </span>
            )}
            {batch.salesOrderNo && (
              <span className="text-xs font-bold text-brand-800 bg-brand-50 px-2.5 py-1 rounded-lg border border-brand-200">
                SO: {batch.salesOrderNo}
              </span>
            )}
          </div>

          <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
            <div>
              Batch Qty: <strong className="text-slate-900 font-black">{batch.requiredQuantity} {batch.unit}</strong>
            </div>
            {batch.batchType === 'Main' && (
              <div>
                Produced: <strong className="text-emerald-700 font-black">{batch.producedQty} {batch.unit}</strong>
              </div>
            )}
            <div>
              Date: <strong className="text-slate-900 font-bold">{batch.batchDate}</strong>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto text-xs font-bold">
          <button
            onClick={() => setActiveTab('details')}
            className={`px-3.5 py-2 rounded-xl transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'details'
                ? 'bg-brand-700 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-4 h-4" />
            Details
          </button>

          <button
            onClick={() => setActiveTab('materials')}
            className={`px-3.5 py-2 rounded-xl transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'materials'
                ? 'bg-brand-700 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            Raw Material ({batch.rawMaterials.length})
          </button>

          {batch.batchType === 'Main' && (
            <button
              onClick={() => setActiveTab('production')}
              className={`px-3.5 py-2 rounded-xl transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'production'
                  ? 'bg-brand-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Factory className="w-4 h-4" />
              Production ({batch.productionEntries.length})
            </button>
          )}

          {batch.batchType === 'Trial' && (
            <button
              onClick={() => setActiveTab('trial')}
              className={`px-3.5 py-2 rounded-xl transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'trial'
                  ? 'bg-brand-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Beaker className="w-4 h-4" />
              Trial Result {batch.trialResult && `(${batch.trialResult})`}
            </button>
          )}

          <button
            onClick={() => setActiveTab('history')}
            className={`px-3.5 py-2 rounded-xl transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'history'
                ? 'bg-brand-700 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <HistoryIcon className="w-4 h-4" />
            History
          </button>
        </div>

        {/* Tab 1: Details */}
        {activeTab === 'details' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Batch No</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">{batch.batchNo}</p>
              </div>

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Batch Date</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">{batch.batchDate}</p>
              </div>

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Grade</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">{batch.gradeName} ({batch.gradeCode})</p>
              </div>

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Customer</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">{batch.customerName}</p>
              </div>

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Linked Sales Order</p>
                <p className="text-sm font-black text-brand-800 mt-0.5">{batch.salesOrderNo || '–'}</p>
              </div>

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Required Quantity</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">{batch.requiredQuantity} {batch.unit}</p>
              </div>

              {batch.batchSize !== undefined && (
                <>
                  <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                    <p className="text-xs font-extrabold uppercase text-slate-400">Batch Size</p>
                    <p className="text-sm font-black text-slate-900 mt-0.5">{batch.batchSize} {batch.unit}</p>
                  </div>
                  <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                    <p className="text-xs font-extrabold uppercase text-slate-400">Total Batches</p>
                    <p className="text-sm font-black text-slate-900 mt-0.5">
                      {calculateTotalBatches(batch.requiredQuantity, batch.batchSize).total ?? '–'}
                    </p>
                    <p className="text-xs font-semibold text-emerald-700 mt-0.5">
                      {calculateTotalBatches(batch.requiredQuantity, batch.batchSize, batch.unit).breakdown}
                    </p>
                  </div>
                </>
              )}

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Recipe ID / Version</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">{batch.recipeVersion || 'New formula'}</p>
              </div>

              {formulaRecipe?.formulaType === 'F1F2' && (
                <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                  <p className="text-xs font-extrabold uppercase text-slate-400">F1 % / F2 %</p>
                  <p className="text-sm font-black text-slate-900 mt-0.5">
                    {batch.f1Pct ?? formulaRecipe.f1Pct}% / {Math.round((100 - (batch.f1Pct ?? formulaRecipe.f1Pct ?? 100)) * 1000) / 1000}%
                  </p>
                </div>
              )}

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Std output (kg/hr)</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">{shownValue(batch.stdOutputKgHr ?? formulaRecipe?.stdOutputKgHr)}</p>
              </div>

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Expected yield %</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">{shownValue(batch.expectedYieldPct ?? formulaRecipe?.expectedYieldPct, '%')}</p>
              </div>

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Planned Start Date</p>
                <p className="text-sm font-bold text-slate-800 mt-0.5">{batch.plannedStartDate || '-'}</p>
              </div>

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Expected Completion Date</p>
                <p className="text-sm font-bold text-slate-800 mt-0.5">{batch.expectedCompletionDate || '-'}</p>
              </div>

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Status</p>
                <div className="mt-0.5"><StatusBadge status={batch.status} /></div>
              </div>

              <div className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                <p className="text-xs font-extrabold uppercase text-slate-400">Created By & Timestamp</p>
                <p className="text-xs font-bold text-slate-800 mt-0.5">{batch.createdBy} on {formatDate(batch.createdAt)}</p>
              </div>
            </div>

            {batch.remarks && (
              <div className="p-3.5 bg-amber-50/60 border border-amber-200/70 rounded-xl text-xs text-amber-900">
                <span className="font-extrabold uppercase tracking-wider text-amber-950 block mb-1">
                  Remarks
                </span>
                {batch.remarks}
              </div>
            )}

            <TotalsSummary batch={batch} />

            {/* Material Issuance Progress Indicator */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span>Material Dispensing & Issue Progress</span>
                <span className="text-brand-800 font-extrabold">{issuePercentage}% Issued ({totalIssued.toFixed(3)} / {totalRequired.toFixed(3)} {batch.unit} • Balance: {totalBalance.toFixed(3)} {batch.unit})</span>
              </div>
              <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-brand-600 h-full rounded-full transition-all duration-300"
                  style={{ width: `${issuePercentage}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Raw Material BOM */}
        {activeTab === 'materials' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-600 font-medium">
                Ingredients calculated using Recipe scaling factor. Materials are issued from inventory into this batch.
              </p>
              {batchPerm.canIssueMaterial && (isPlanned || isInProgress) && onOpenIssueModal && (
                <button
                  type="button"
                  onClick={() => onOpenIssueModal(batch)}
                  className="inline-flex items-center gap-1.5 text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer h-8 px-3 text-xs font-medium rounded-lg"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Issue Material
                </button>
              )}
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="md:hidden px-3 py-1.5 bg-brand-50 text-xs font-semibold text-brand-800 flex items-center justify-between border-b border-brand-100">
                <span>Swipe sideways to view full materials breakdown</span>
                <span>← →</span>
              </div>
              <div className="overflow-x-auto w-full touch-scroll scrollbar-thin">
                <table className="w-full text-left text-xs min-w-[700px]">
                  <thead className="bg-slate-100 border-b border-slate-200 font-extrabold uppercase text-slate-700">
                    <tr>
                      <th className="py-3 px-3">Raw Material</th>
                      <th className="py-3 px-2 text-center">Feeder</th>
                      {batch.batchType === 'Main' && <th className="py-3 px-2 text-right">Recipe Qty</th>}
                      <th className="py-3 px-2 text-right">Required Qty</th>
                      <th className="py-3 px-2 text-right">Final Required Qty</th>
                      <th className="py-3 px-2 text-right">Share %</th>
                      <th className="py-3 px-2 text-right">Available Stock</th>
                      <th className="py-3 px-2 text-right">Issued Qty</th>
                      <th className="py-3 px-2 text-right">Balance to Issue</th>
                      <th className="py-3 px-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {batch.rawMaterials.map((rm) => (
                      <tr key={rm.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          <p className="font-bold text-slate-900">{rm.rawMaterialName}</p>
                          <p className="text-xs text-slate-400 font-mono">{rm.rawMaterialCode}</p>
                          {rm.changeRemark && (
                            <p className="text-xs text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded mt-0.5 inline-block">
                              Note: {rm.changeRemark}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-700">
                          {feederOf(formulaRecipe, rm.rawMaterialId)}
                        </td>
                        {batch.batchType === 'Main' && (
                          <td className="py-2.5 px-2 text-right font-mono text-slate-600">
                            {formatQuantity(rm.recipeQty)} {rm.unit}
                          </td>
                        )}
                        <td className="py-2.5 px-2 text-right font-mono text-slate-600">
                          {formatQuantity(rm.requiredQty)} {rm.unit}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono font-bold text-slate-900">
                          {formatQuantity(rm.finalRequiredQty)} {rm.unit}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-slate-600">
                          {rm.percentageOfBatch}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono text-slate-700">
                          {formatQuantity(rm.availableStock)} {rm.unit}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono font-bold text-indigo-700">
                          {formatQuantity(rm.issuedQty)} {rm.unit}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono font-bold text-emerald-700">
                          {formatQuantity(rm.balanceToIssue)} {rm.unit}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {batchPerm.canIssueMaterial && (isPlanned || isInProgress) && rm.balanceToIssue > 0 && onOpenIssueModal && (
                            <button
                              type="button"
                              onClick={() => onOpenIssueModal(batch, rm.rawMaterialId)}
                              className="px-2.5 py-1 text-xs font-bold text-brand-800 bg-brand-50 hover:bg-brand-100 rounded-lg border border-brand-200 transition cursor-pointer"
                            >
                              Issue
                            </button>
                          )}
                          {rm.balanceToIssue === 0 && (
                            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                              Completed
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <ProductionRunsTable batch={batch} />

            {/* Issuance Transaction Log */}
            {batch.materialIssues.length > 0 && (
              <div className="space-y-2 pt-2">
                <h5 className="text-xs font-black uppercase text-slate-800 tracking-wider">
                  Material Issuance Log
                </h5>
                <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 font-extrabold text-slate-600">
                      <tr>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Material</th>
                        {batch.batchSize !== undefined && <th className="py-2 px-3">Production Batch</th>}
                        <th className="py-2 px-3">Lot No</th>
                        <th className="py-2 px-3 text-right">Quantity Issued</th>
                        <th className="py-2 px-3">Issued By</th>
                        <th className="py-2 px-3">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {batch.materialIssues.map((iss) => (
                        <tr key={iss.id}>
                          <td className="py-2 px-3 font-bold text-slate-700">{iss.issueDate}</td>
                          <td className="py-2 px-3 font-bold text-slate-900">{iss.rawMaterialName}</td>
                          {batch.batchSize !== undefined && (
                            <td className="py-2 px-3 text-slate-700">{iss.batchRunNo ?? '–'}</td>
                          )}
                          <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">{lotLabel(iss.lotNo)}</td>
                          <td className="py-2 px-3 text-right font-mono font-black text-brand-800">
                            {iss.issueQty} {iss.unit}
                          </td>
                          <td className="py-2 px-3 text-slate-600">{iss.issuedBy}</td>
                          <td className="py-2 px-3 text-slate-500 italic">{iss.remarks || '–'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Production Entries (Main Batch Only) */}
        {activeTab === 'production' && batch.batchType === 'Main' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-600 font-medium">
                Production output entries directly credit Grade Stock for {batch.customerName}.
              </p>
              {batchPerm.canRecordProduction && isInProgress && onOpenProductionModal && (
                <button
                  type="button"
                  onClick={() => onOpenProductionModal(batch)}
                  className="inline-flex items-center gap-1.5 text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer h-8 px-3 text-xs font-medium rounded-lg"
                >
                  <Factory className="w-3.5 h-3.5" />
                  Record Production
                </button>
              )}
            </div>

            {/* Production Stats Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center">
                <p className="text-xs font-extrabold uppercase text-slate-400">Target Qty</p>
                <p className="text-base font-black text-slate-900 mt-0.5">{batch.requiredQuantity} {batch.unit}</p>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-center">
                <p className="text-xs font-extrabold uppercase text-emerald-800">Total Good Produced</p>
                <p className="text-base font-black text-emerald-900 mt-0.5">{batch.producedQty} {batch.unit}</p>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-center">
                <p className="text-xs font-extrabold uppercase text-amber-800">Production Waste</p>
                <p className="text-base font-black text-amber-900 mt-0.5">{batch.totalWasteQty} {batch.unit}</p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center">
                <p className="text-xs font-extrabold uppercase text-slate-400">Actual Waste %</p>
                <p className="text-base font-black text-slate-800 mt-0.5">{batch.actualWastePercent || 0}%</p>
              </div>
            </div>

            <WasteByLotTable batch={batch} />

            {batch.productionEntries.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                No production entries recorded yet. Once machinery finishes running, click "Record Production".
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200 font-extrabold uppercase text-slate-700">
                    <tr>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3 text-right">Good Produced Qty</th>
                      <th className="py-3 px-3 text-right">Waste Qty</th>
                      <th className="py-3 px-3">Waste Reason</th>
                      <th className="py-3 px-3">Recorded By</th>
                      <th className="py-3 px-3">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {batch.productionEntries.map((prod) => (
                      <tr key={prod.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-bold text-slate-800">{prod.productionDate}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-emerald-700">
                          +{prod.producedQty} {batch.unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-800">
                          {prod.wasteQty > 0 ? `${prod.wasteQty} ${batch.unit}` : '0'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{prod.wasteReason || '–'}</td>
                        <td className="py-2.5 px-3 text-slate-600">{prod.recordedBy}</td>
                        <td className="py-2.5 px-3 text-slate-500 italic">{prod.remarks || '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Trial Result (Trial Batch Only) */}
        {activeTab === 'trial' && batch.batchType === 'Trial' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-amber-50/60 border border-amber-200/80 rounded-xl">
              <div>
                <span className="text-xs font-black uppercase text-amber-950 tracking-wider">
                  Trial Status & Testing Evaluation
                </span>
                <p className="text-xs text-amber-800 mt-0.5">
                  Trial batches test formulation adjustments. Raw materials are consumed from stock, but output is sample only.
                </p>
              </div>

              <div className="flex items-center gap-2">
                {batchPerm.canEnterTrialResult && isInProgress && onOpenTrialResultModal && (
                  <button
                    type="button"
                    onClick={() => onOpenTrialResultModal(batch)}
                    className="inline-flex items-center gap-1.5 text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer h-8 px-3 text-xs font-medium rounded-lg"
                  >
                    <Beaker className="w-3.5 h-3.5" />
                    Record Trial Result
                  </button>
                )}

                {onOpenCompareModal && (
                  <button
                    type="button"
                    onClick={() => onOpenCompareModal(batch)}
                    className="inline-flex items-center gap-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer h-8 px-3 text-xs font-medium rounded-lg"
                  >
                    <GitCompare className="w-3.5 h-3.5 text-slate-500" />
                    Compare Trials
                  </button>
                )}
              </div>
            </div>

            {/* Result details card */}
            {batch.trialResult ? (
              <div className="p-5 bg-white border border-slate-200 rounded-xl space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500 uppercase">Test Result:</span>
                    {batch.trialResult === 'Accepted' ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1 text-xs font-black rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Accepted
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1 text-xs font-black rounded-full bg-rose-100 text-rose-900 border border-rose-300">
                        <AlertCircle className="w-4 h-4 text-rose-600" /> Rejected
                      </span>
                    )}
                  </div>

                  <span className="text-xs text-slate-500 font-medium">
                    Tested By: <strong>{batch.testedBy || batch.createdBy}</strong> on {batch.resultDate || batch.batchDate}
                  </span>
                </div>

                <div>
                  <h6 className="text-xs font-bold uppercase text-slate-700 tracking-wider mb-1">
                    Quality Inspection Findings & Test Remarks
                  </h6>
                  <p className="text-sm text-slate-800 bg-slate-50 p-3 rounded-xl border border-slate-200 font-medium leading-relaxed">
                    {batch.testRemarks || 'No remarks entered.'}
                  </p>
                </div>

                {/* Workflow Next Steps */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  {batch.trialResult === 'Accepted' && batch.createdRecipeId && (
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                      <FlaskConical className="w-4 h-4" />
                      Draft recipe {batch.createdRecipeId} was created from this trial (Admin activates it).
                    </div>
                  )}
                  {batch.trialResult === 'Accepted' && !batch.createdRecipeId && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => createRecipeFromTrial(batch.id)}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-black text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl shadow-xs transition cursor-pointer"
                      >
                        <FlaskConical className="w-4 h-4" />
                        Create Recipe from Trial
                      </button>
                      <span className="text-xs text-slate-500 font-medium">
                        (Generates Draft Recipe scaled to a 100 {batch.unit} base batch for Admin activation)
                      </span>
                    </div>
                  )}

                  {batch.trialResult === 'Rejected' && hasNewerTrial && (
                    <div className="text-xs font-bold text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                      A newer trial of this grade already continues from this one.
                    </div>
                  )}
                  {batch.trialResult === 'Rejected' && !hasNewerTrial && batchPerm.canCreate && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => createNextTrial(batch.id)}
                        className="inline-flex items-center gap-2 text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
                      >
                        <PlusCircle className="w-4 h-4" />
                        Create Next Trial
                      </button>
                      <span className="text-xs text-slate-500 font-medium">
                        (Opens next version T2, T3... to adjust raw material ratios)
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                Trial outcome has not been recorded yet. Click "Record Trial Result" to log lab quality findings.
              </div>
            )}
          </div>
        )}

        {/* Tab 5: History */}
        {activeTab === 'history' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 font-medium">
              Formula and audit history is immutable and permanently preserved for full traceability.
            </p>
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 border-b border-slate-200 font-extrabold uppercase text-slate-700">
                  <tr>
                    <th className="py-2.5 px-3">Timestamp</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3">User</th>
                    <th className="py-2.5 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {batch.history.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">
                        {h.timestamp.replace('T', ' ').substring(0, 19)}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                        {h.action}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{h.user}</td>
                      <td className="py-2.5 px-4 text-slate-600">{h.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Bottom Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-slate-200">
          <div className="flex items-center gap-2">
            {batchPerm.canCancel && !isCancelled && !isInProgress && !isCompleted && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Are you sure you want to cancel Batch ${batch.batchNo}?`)) {
                    cancelBatch(batch.id, 'User cancelled batch');
                  }
                }}
                className="px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl transition cursor-pointer"
              >
                Cancel Batch
              </button>
            )}

            {(isDraft || (isPlanned && totalIssued === 0)) && batchPerm.canEdit && onEditBatch && (
              <button
                type="button"
                onClick={() => onEditBatch(batch)}
                className="px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-xl transition cursor-pointer"
              >
                Edit Batch
              </button>
            )}

            {isDraft && batchPerm.canEdit && (
              <button
                type="button"
                onClick={() => planBatch(batch.id)}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition cursor-pointer"
              >
                Move to Planned
              </button>
            )}

            {batch.batchType === 'Main' && isInProgress && batchPerm.canRecordProduction && (
              <button
                type="button"
                onClick={() => {
                  if (
                    unissuedBalance > 0 &&
                    !window.confirm(
                      `Material is still left to issue on this batch (${unissuedBalance} in total). Completing the batch releases the unused reservation. Complete anyway?`
                    )
                  ) {
                    return;
                  }
                  completeBatch(batch.id);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl shadow-xs transition cursor-pointer"
              >
                Complete Batch
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
