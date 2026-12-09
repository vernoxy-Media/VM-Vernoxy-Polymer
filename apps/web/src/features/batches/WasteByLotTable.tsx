import React from 'react';
import { BatchWorkOrder } from '../../types';
import { useErp } from '../../context/ErpContext';
import { lotLabel } from '../../lib/lotStock';
import { formatQuantity } from '../../lib/domainServices';

/** The lot-wise production waste of a batch. Nothing is shown until such waste is recorded. */
export const WasteByLotTable: React.FC<{ batch: BatchWorkOrder }> = ({ batch }) => {
  const { wasteRecords } = useErp();
  const records = wasteRecords.filter((w) => w.batchNo === batch.batchNo && !w.isCancelled && w.lotDetails?.length);
  if (records.length === 0) return null;

  return (
    <div className="space-y-2" data-testid="waste-by-lot">
      <h5 className="text-xs font-black uppercase text-slate-800 tracking-wider">Waste by Lot</h5>
      <div className="border border-slate-200 rounded-xl overflow-auto max-h-72 slim-scroll">
        <table className="w-full text-left text-xs min-w-[560px]">
          <thead className="bg-slate-50 border-b border-slate-200 font-extrabold text-slate-600">
            <tr>
              <th className="py-2 px-3">Waste No</th>
              <th className="py-2 px-3">Date</th>
              <th className="py-2 px-3">Material</th>
              <th className="py-2 px-3">Lot No</th>
              <th className="py-2 px-3 text-right">Waste Qty</th>
              <th className="py-2 px-3">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.flatMap((w) =>
              w.lotDetails!.map((lot) => (
                <tr key={`${w.id}-${lot.rawMaterialId}-${lotLabel(lot.lotNo)}`}>
                  <td className="py-2 px-3 font-mono font-bold text-slate-900">{w.wasteNo}</td>
                  <td className="py-2 px-3 text-slate-700">{w.wasteDate}</td>
                  <td className="py-2 px-3 text-slate-900">{lot.rawMaterialName}</td>
                  <td className="py-2 px-3 font-mono font-bold text-slate-800">{lotLabel(lot.lotNo)}</td>
                  <td className="py-2 px-3 text-right font-mono text-slate-800">
                    {formatQuantity(lot.quantity)} {w.unit}
                  </td>
                  <td className="py-2 px-3 text-slate-600">{w.wasteReason}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
