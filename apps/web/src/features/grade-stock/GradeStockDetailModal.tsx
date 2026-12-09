import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { useErp } from '../../context/ErpContext';
import { summarizeGradeLedger } from '../../lib/domainServices';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import {
  Layers,
  History,
  Trash2} from 'lucide-react';

interface GradeStockDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  gradeId: string;
  gradeCode: string;
  gradeName: string;
  unit: string;
  onOpenRecordWaste?: (gradeId: string, customerName?: string) => void;
  onOpenAdjustment?: (
    gradeId: string,
    gradeName: string,
    customerName: string,
    avail: number,
    unit: string
  ) => void;
}

export const GradeStockDetailModal: React.FC<GradeStockDetailModalProps> = ({
  isOpen,
  onClose,
  gradeId,
  gradeCode,
  gradeName,
  unit,
  onOpenRecordWaste,
  onOpenAdjustment
}) => {
  const { currentUser } = useAuth();
  const { gradeStockLedger, wasteRecords, cancelGradeWaste } = useErp();
  const stockPerm = PermissionService.getStockPermission(currentUser.role);

  const [activeTab, setActiveTab] = useState<'customer-stock' | 'ledger' | 'waste'>('customer-stock');
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancellingWasteId, setCancellingWasteId] = useState<string | null>(null);

  if (!isOpen) return null;

  // Filter ledgers & waste records for this grade
  const gradeLedgers = gradeStockLedger.filter((l) => l.gradeId === gradeId);
  const gradeWastes = wasteRecords.filter((w) => w.gradeId === gradeId);

  // Group by Customer to find latest balance per customer
  const customerStockMap = new Map<
    string,
    { produced: number; dispatched: number; waste: number; available: number }
  >();

  Array.from(new Set(gradeLedgers.map((l) => l.customerName))).forEach((custName) => {
    const sum = summarizeGradeLedger(gradeLedgers.filter((l) => l.customerName === custName));
    customerStockMap.set(custName, {
      produced: sum.produced,
      dispatched: sum.dispatched,
      waste: sum.waste,
      available: 0
    });
  });

  // Latest balance per customer is the first item matching customer in descending ledger
  customerStockMap.forEach((val, custName) => {
    const latest = gradeLedgers.find((l) => l.customerName === custName);
    val.available = latest ? latest.balanceAfter : 0;
  });

  const totalAvailableStock = Array.from(customerStockMap.values()).reduce(
    (acc, curr) => acc + curr.available,
    0
  );

  const handleCancelWasteSubmit = (wasteId: string) => {
    if (!cancelReason.trim()) {
      alert('A cancellation reason is required.');
      return;
    }
    cancelGradeWaste(wasteId, cancelReason.trim());
    setCancellingWasteId(null);
    setCancelReason('');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Grade Stock Detail – ${gradeName} (${gradeCode})`}
      subtitle={`Total Available Stock across all allocations: ${totalAvailableStock} ${unit}`}
      maxWidth="5xl"
    >
      <div className="space-y-5">
        {/* Top Summary Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-center">
          <div>
            <p className="text-xs font-extrabold uppercase text-slate-400">Total Produced</p>
            <p className="text-base font-black text-slate-900 mt-0.5">
              {Array.from(customerStockMap.values()).reduce((a, c) => a + c.produced, 0)} {unit}
            </p>
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase text-slate-400">Total Dispatched</p>
            <p className="text-base font-black text-indigo-700 mt-0.5">
              {Array.from(customerStockMap.values()).reduce((a, c) => a + c.dispatched, 0)} {unit}
            </p>
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase text-slate-400">Total Stock Waste</p>
            <p className="text-base font-black text-amber-700 mt-0.5">
              {Array.from(customerStockMap.values()).reduce((a, c) => a + c.waste, 0)} {unit}
            </p>
          </div>
          <div className="bg-white p-2 rounded-xl border border-brand-200">
            <p className="text-xs font-extrabold uppercase text-brand-800">Total Available</p>
            <p className="text-lg font-black text-brand-900 mt-0.5">
              {totalAvailableStock} {unit}
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs font-bold">
          <button
            onClick={() => setActiveTab('customer-stock')}
            className={`px-3.5 py-2 rounded-xl transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'customer-stock'
                ? 'bg-brand-700 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            Customer-wise Breakdown ({customerStockMap.size})
          </button>

          <button
            onClick={() => setActiveTab('ledger')}
            className={`px-3.5 py-2 rounded-xl transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'ledger'
                ? 'bg-brand-700 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <History className="w-4 h-4" />
            Stock Ledger Movements ({gradeLedgers.length})
          </button>

          <button
            onClick={() => setActiveTab('waste')}
            className={`px-3.5 py-2 rounded-xl transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'waste'
                ? 'bg-brand-700 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Trash2 className="w-4 h-4" />
            Waste Records ({gradeWastes.length})
          </button>
        </div>

        {/* Tab 1: Customer-wise Breakdown */}
        {activeTab === 'customer-stock' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-600 font-medium">
                Customer-allocated finished stock vs General Stock available for general dispatch.
              </p>
              {stockPerm.canRecordWaste && onOpenRecordWaste && (
                <button
                  type="button"
                  onClick={() => onOpenRecordWaste(gradeId)}
                  className="inline-flex items-center gap-1.5 text-white bg-rose-700 hover:bg-rose-800 transition cursor-pointer h-8 px-3 text-xs font-medium rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Record Waste
                </button>
              )}
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 border-b border-slate-200 font-extrabold uppercase text-slate-700">
                  <tr>
                    <th className="py-3 px-4">Customer Allocation</th>
                    <th className="py-3 px-3 text-right">Produced Qty</th>
                    <th className="py-3 px-3 text-right">Dispatched Qty</th>
                    <th className="py-3 px-3 text-right">Waste Qty</th>
                    <th className="py-3 px-4 text-right">Available Stock</th>
                    <th className="py-3 px-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {Array.from(customerStockMap.entries()).map(([custName, item]) => (
                    <tr key={custName} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <span
                          className={`font-bold ${
                            custName === 'General Stock' ? 'text-brand-900 italic' : 'text-slate-900'
                          }`}
                        >
                          {custName}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600">
                        {item.produced} {unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600">
                        {item.dispatched} {unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-amber-700">
                        {item.waste} {unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-slate-900">
                        {item.available} {unit}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {stockPerm.canAdjustStock && onOpenAdjustment && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenAdjustment(gradeId, gradeName, custName, item.available, unit)
                              }
                              className="px-2.5 py-1 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
                            >
                              Adjust
                            </button>
                          )}
                          {stockPerm.canRecordWaste && onOpenRecordWaste && (
                            <button
                              type="button"
                              onClick={() => onOpenRecordWaste(gradeId, custName)}
                              className="px-2 py-1 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition cursor-pointer"
                            >
                              Waste
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Full Stock Ledger Movements */}
        {activeTab === 'ledger' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 font-medium">
              Complete stock ledger of every incoming production entry, dispatch, stock waste, and authorized adjustment.
            </p>
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="md:hidden px-3 py-1.5 bg-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-between border-b border-slate-200">
                <span>Swipe sideways to view ledger details</span>
                <span>← →</span>
              </div>
              <div className="overflow-x-auto w-full touch-scroll scrollbar-thin">
                <table className="w-full text-left text-xs min-w-[700px]">
                  <thead className="bg-slate-100 border-b border-slate-200 font-extrabold uppercase text-slate-700">
                    <tr>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3">Type</th>
                      <th className="py-3 px-3">Reference</th>
                      <th className="py-3 px-3">Customer</th>
                      <th className="py-3 px-2 text-right">In (+Qty)</th>
                      <th className="py-3 px-2 text-right">Out (−Qty)</th>
                      <th className="py-3 px-3 text-right">Balance</th>
                      <th className="py-3 px-3">User</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {gradeLedgers.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-bold text-slate-800">{l.date}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-xs font-extrabold ${
                              l.type === 'Production Entry'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : l.type === 'Dispatch'
                                ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                                : l.type === 'Stock Waste'
                                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {l.type}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-700">{l.referenceNo}</td>
                        <td className="py-2.5 px-3 text-slate-700">{l.customerName}</td>
                        <td className="py-2.5 px-2 text-right font-mono font-bold text-emerald-700">
                          {l.qtyIn > 0 ? `+${l.qtyIn}` : '–'}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono font-bold text-rose-700">
                          {l.qtyOut > 0 ? `−${l.qtyOut}` : '–'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900">
                          {l.balanceAfter} {l.unit}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{l.user}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Waste Records */}
        {activeTab === 'waste' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 font-medium">
              Waste records cannot be edited directly. An incorrect Stock Waste record can be cancelled by an Administrator with a mandatory reason.
            </p>
            {gradeWastes.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                No waste records recorded for this Grade.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200 font-extrabold uppercase text-slate-700">
                    <tr>
                      <th className="py-3 px-3">Waste No</th>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3">Type</th>
                      <th className="py-3 px-3">Customer</th>
                      <th className="py-3 px-3 text-right">Quantity</th>
                      <th className="py-3 px-3">Reason</th>
                      <th className="py-3 px-3">Remarks</th>
                      <th className="py-3 px-3 text-center">Status / Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {gradeWastes.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{w.wasteNo}</td>
                        <td className="py-2.5 px-3 text-slate-700">{w.wasteDate}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-bold ${
                              w.wasteType === 'Stock Waste'
                                ? 'bg-rose-50 text-rose-800'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {w.wasteType}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{w.customerName}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                          {w.wasteQuantity} {w.unit}
                        </td>
                        <td className="py-2.5 px-3 text-slate-800 font-bold">{w.wasteReason}</td>
                        <td className="py-2.5 px-3 text-slate-500 italic">{w.remarks || '–'}</td>
                        <td className="py-2.5 px-3 text-center">
                          {w.isCancelled ? (
                            <span className="text-xs font-bold text-slate-400 line-through">
                              Cancelled ({w.cancelledReason})
                            </span>
                          ) : stockPerm.canCancelWaste ? (
                            cancellingWasteId === w.id ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  placeholder="Reason *"
                                  value={cancelReason}
                                  onChange={(e) => setCancelReason(e.target.value)}
                                  className="text-xs p-1 border rounded"
                                />
                                <button
                                  onClick={() => handleCancelWasteSubmit(w.id)}
                                  className="px-1.5 py-0.5 bg-rose-700 text-white rounded text-xs"
                                >
                                  OK
                                </button>
                                <button
                                  onClick={() => setCancellingWasteId(null)}
                                  className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-xs"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setCancellingWasteId(w.id)}
                                className="px-2 py-0.5 text-xs font-bold text-rose-700 hover:bg-rose-50 rounded border border-rose-200"
                              >
                                Cancel Waste
                              </button>
                            )
                          ) : (
                            <span className="text-xs font-bold text-emerald-700">Active</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};
