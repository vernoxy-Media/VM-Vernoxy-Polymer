import React from 'react';
import { BatchWorkOrder } from '../../types';
import { productionRuns, runStatus } from '../../lib/productionRuns';
import { lotLabel } from '../../lib/lotStock';
import { formatQuantity } from '../../lib/domainServices';

const statusCls = {
  Pending: 'bg-slate-100 text-slate-700',
  'Partially Issued': 'bg-amber-50 text-amber-800',
  Issued: 'bg-emerald-50 text-emerald-700'
};

/** Traceability: every production batch of this Batch No with the material lots issued to it. */
export const ProductionRunsTable: React.FC<{ batch: BatchWorkOrder }> = ({ batch }) => {
  const runs = productionRuns(batch);
  if (runs.length === 0) return null;

  return (
    <div className="space-y-2 pt-2">
      <h5 className="text-xs font-black uppercase text-slate-800 tracking-wider">Production Batches ({runs.length})</h5>
      <div className="border border-slate-200 rounded-xl overflow-auto max-h-80 slim-scroll">
        <table className="w-full text-left text-xs min-w-[560px]">
          <thead className="bg-slate-50 border-b border-slate-200 font-extrabold text-slate-600 sticky top-0">
            <tr>
              <th className="py-2 px-3">Batch</th>
              <th className="py-2 px-3 text-right">Size</th>
              <th className="py-2 px-3">Material Status</th>
              <th className="py-2 px-3">Issued Material Lots</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {runs.map((run) => {
              const status = runStatus(batch, run.no);
              // oldest issue first; the log is stored newest first
              const issues = batch.materialIssues.filter((i) => i.batchRunNo === run.no).reverse();
              return (
                <tr key={run.no} className="align-top" data-testid={`production-batch-${run.no}`}>
                  <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">
                    {run.no} of {runs.length}
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                    {formatQuantity(run.size)} {batch.unit}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full font-bold ${statusCls[status]}`}>{status}</span>
                  </td>
                  <td className="py-2 px-3 text-slate-700">
                    {issues.length === 0
                      ? '–'
                      : issues.map((i) => (
                          <p key={i.id}>
                            {i.rawMaterialName}: <span className="font-mono font-bold">{lotLabel(i.lotNo)}</span> ({formatQuantity(i.issueQty)}{' '}
                            {i.unit})
                          </p>
                        ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
