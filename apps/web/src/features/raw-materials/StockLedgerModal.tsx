import React, { useState } from 'react';
import { RawMaterial, StockLedgerEntry, UnitOfMeasurement } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { formatQuantity, formatDateTimeParts } from '../../lib/domainServices';
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';

interface StockLedgerModalProps {
  isOpen: boolean;
  onClose: () => void;
  material: RawMaterial | null;
  ledgerEntries: StockLedgerEntry[];
  unit?: UnitOfMeasurement;
}

export const StockLedgerModal: React.FC<StockLedgerModalProps> = ({
  isOpen,
  onClose,
  material,
  ledgerEntries,
  unit
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);

  if (!material) return null;

  const materialEntries = ledgerEntries.filter((e) => e.rawMaterialId === material.id);
  const totalPages = Math.max(1, Math.ceil(materialEntries.length / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedEntries = materialEntries.slice(
    (safeCurrentPage - 1) * pageSize,
    safeCurrentPage * pageSize
  );

  const startRecord = materialEntries.length === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const endRecord = Math.min(safeCurrentPage * pageSize, materialEntries.length);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Stock Movement Ledger: ${material.code}`}
      subtitle={`${material.name} • Available Balance: ${formatQuantity(material.availableStock)} ${unit?.shortCode || ''}`}
      maxWidth="4xl"
    >
      <div className="space-y-4">
        {/* Summary Header */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs">
          <div>
            <span className="text-slate-400 block font-medium">Material Code & Name</span>
            <span className="font-bold text-slate-800">{material.code} - {material.name}</span>
          </div>
          <div>
            <span className="text-slate-400 block font-medium">Reorder Level</span>
            <span className="font-bold text-slate-800">{formatQuantity(material.reorderLevel)} {unit?.shortCode}</span>
          </div>
          <div>
            <span className="text-slate-400 block font-medium">Total Ledger Movements</span>
            <span className="font-bold text-brand-700">{materialEntries.length} entries recorded</span>
          </div>
        </div>

        {/* Ledger Table */}
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-100/90 border-b border-slate-200 text-slate-700 font-extrabold uppercase tracking-wider text-xs">
                  <th className="py-3 px-3.5">Date & Time</th>
                  <th className="py-3 px-3.5">Movement Type</th>
                  <th className="py-3 px-3.5">Reference / ID</th>
                  <th className="py-3 px-3.5 text-right">Delta Qty</th>
                  <th className="py-3 px-3.5 text-right">Balance After</th>
                  <th className="py-3 px-3.5">Reason / Remarks</th>
                  <th className="py-3 px-3.5">Recorded By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No stock movement history recorded for this material.
                    </td>
                  </tr>
                ) : (
                  paginatedEntries.map((entry) => {
                    const isPositive = entry.quantityDelta > 0;
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-3.5 whitespace-nowrap tabular-nums">
                          {(() => {
                            const { dateStr, timeStr } = formatDateTimeParts(entry.createdAt);
                            return (
                              <div>
                                <span className="font-bold text-slate-900 text-xs block leading-tight">{dateStr}</span>
                                {timeStr && <span className="text-xs font-medium text-slate-500 block mt-0.5">{timeStr}</span>}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-3.5 font-semibold text-slate-800">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold shadow-2xs ${
                            isPositive ? 'bg-emerald-50 text-emerald-800 border border-emerald-300' : 'bg-slate-100 text-slate-800 border border-slate-300'
                          }`}>
                            {isPositive ? <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" /> : <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />}
                            {entry.movementType}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-xs text-slate-800">
                          <span className="font-semibold text-slate-800">{entry.referenceType}</span>
                          {entry.referenceId && (
                            <span className="text-slate-500 font-medium"> ({entry.referenceId})</span>
                          )}
                        </td>
                        <td className={`py-3 px-3.5 text-right tabular-nums whitespace-nowrap font-bold text-sm ${isPositive ? 'text-emerald-700' : 'text-slate-800'}`}>
                          <span>{isPositive ? '+' : ''}{formatQuantity(entry.quantityDelta)}</span>
                          <span className="text-xs font-semibold text-slate-500 ml-1">{unit?.shortCode}</span>
                        </td>
                        <td className="py-3 px-3.5 text-right tabular-nums whitespace-nowrap font-extrabold text-sm text-slate-950">
                          <span>{formatQuantity(entry.balanceAfter)}</span>
                          <span className="text-xs font-semibold text-slate-500 ml-1">{unit?.shortCode}</span>
                        </td>
                        <td className="py-3 px-3.5 text-slate-800 text-sm max-w-xs truncate" title={entry.reason}>
                          {entry.reason || '—'}
                        </td>
                        <td className="py-3 px-3.5 text-slate-700 text-xs font-medium whitespace-nowrap">
                          {entry.createdBy}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div className="px-3.5 py-2.5 border-t border-slate-200 bg-slate-50/90 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-600">
            <div className="flex items-center gap-3">
              <div>
                Showing <span className="font-bold text-slate-900">{startRecord}</span> to{' '}
                <span className="font-bold text-slate-900">{endRecord}</span> of{' '}
                <span className="font-bold text-slate-900">{materialEntries.length}</span> records
              </div>

              <div className="flex items-center gap-1.5 border-l border-slate-300 pl-3">
                <label className="text-slate-600 font-medium">Records per page:</label>
                <div className="relative">
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="px-2 py-0.5 pr-5 text-xs font-bold text-slate-800 bg-white border border-slate-300 rounded hover:border-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500 cursor-pointer appearance-none shadow-2xs"
                  >
                    {[5, 10, 20].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-500 absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safeCurrentPage <= 1}
                  className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  title="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 font-semibold text-slate-800">
                  {safeCurrentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safeCurrentPage >= totalPages}
                  className="p-1 rounded border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  title="Next page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </Modal>
  );
};
