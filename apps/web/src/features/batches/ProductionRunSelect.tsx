import React from 'react';
import { BatchWorkOrder } from '../../types';
import { productionRuns, runStatus } from '../../lib/productionRuns';
import { formatQuantity } from '../../lib/domainServices';

interface ProductionRunSelectProps {
  batch: BatchWorkOrder;
  value: number;
  onChange: (runNo: number) => void;
}

/** Which production batch (1..N) the material is issued to. */
export const ProductionRunSelect: React.FC<ProductionRunSelectProps> = ({ batch, value, onChange }) => {
  const runs = productionRuns(batch);
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="issue-production-batch">
        Production Batch <span className="text-rose-500">*</span>
      </label>
      <select
        id="issue-production-batch"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
      >
        {runs.map((run) => (
          <option key={run.no} value={run.no}>
            Batch {run.no} of {runs.length}: {formatQuantity(run.size)} {batch.unit} ({runStatus(batch, run.no)})
          </option>
        ))}
      </select>
    </div>
  );
};
