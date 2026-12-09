import React from 'react';
import { BatchWorkOrder } from '../../types';
import { useErp } from '../../context/ErpContext';
import { UnitConversionService, formatQuantity, round3 } from '../../lib/domainServices';
import { recipeFromText, feederOf, feederOutput } from '../../lib/formulation';

/**
 * Production summary of a saved batch: Percentage, Final Required Qty and Output (kg/hr, kg/min).
 * An F1 / F2 formulation shows one line per feeder and the total; any other batch shows the total.
 * Output comes from the Std output of the batch, or of its recipe when the batch has none of its own.
 */
export const TotalsSummary: React.FC<{ batch: BatchWorkOrder }> = ({ batch }) => {
  const { recipes, rawMaterials, units, unitsMap } = useErp();

  const recipe = recipeFromText(recipes, batch.recipeVersion);
  const isF1F2 = recipe?.formulaType === 'F1F2';
  const f1Pct = batch.f1Pct ?? recipe?.f1Pct ?? 100;
  const stdOutput = batch.stdOutputKgHr ?? recipe?.stdOutputKgHr ?? null;
  const batchUnit = units.find((u) => u.shortCode === batch.unit);

  // quantities are added up in the batch unit; a dash is shown if a unit cannot be converted
  const totalQty = (feeder?: 'F1' | 'F2'): string => {
    let sum = 0;
    try {
      for (const line of batch.rawMaterials) {
        if (feeder && feederOf(recipe, line.rawMaterialId) !== feeder) continue;
        const from = unitsMap.get(rawMaterials.find((m) => m.id === line.rawMaterialId)?.unitId || '');
        sum += from && batchUnit ? UnitConversionService.convert(line.finalRequiredQty, from, batchUnit) : line.finalRequiredQty;
      }
    } catch {
      return '—';
    }
    return `${formatQuantity(round3(sum))} ${batch.unit}`;
  };
  const perHour = (pct: number): string => {
    const v = feederOutput(stdOutput, pct);
    return v === null ? '—' : `${formatQuantity(v)} kg/hr`;
  };
  const perMinute = (pct: number): string => {
    const v = feederOutput(stdOutput, pct);
    return v === null ? '—' : `${(v / 60).toFixed(3)} kg/min`;
  };

  const lines = isF1F2
    ? [
        { key: 'F1', label: 'F1', pct: f1Pct, qty: totalQty('F1') },
        { key: 'F2', label: 'F2 (glass)', pct: round3(100 - f1Pct), qty: totalQty('F2') }
      ]
    : [];
  const rows = [...lines, { key: 'all', label: 'Total', pct: 100, qty: totalQty() }];

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white" data-testid="totals-summary">
      <div className="overflow-x-auto">
        <table className="w-full text-xs min-w-[520px]">
          <thead className="bg-slate-900 text-white">
            <tr>
              <th className="py-2.5 px-3 text-left">Totals Summary</th>
              <th className="py-2.5 px-3 text-right">Percentage</th>
              <th className="py-2.5 px-3 text-right">Final Required Qty</th>
              <th className="py-2.5 px-3 text-right">Output (kg/hr)</th>
              <th className="py-2.5 px-3 text-right">Output (kg/min)</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {rows.map((l) => (
              <tr
                key={l.key}
                className={`border-t border-slate-100 ${l.key === 'all' ? 'bg-slate-50 font-bold' : ''}`}
                data-testid={`totals-${l.key}`}
              >
                <td className="py-2 px-3 font-sans font-bold text-slate-900">{l.label}</td>
                <td className="py-2 px-3 text-right text-slate-700">{formatQuantity(l.pct)}%</td>
                <td className="py-2 px-3 text-right text-slate-700">{l.qty}</td>
                <td className="py-2 px-3 text-right font-bold text-slate-900">{perHour(l.pct)}</td>
                <td className="py-2 px-3 text-right font-bold text-slate-900">{perMinute(l.pct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {stdOutput === null && (
        <p className="px-3 py-2 border-t border-slate-100 text-xs text-slate-500">
          Output is shown once Std output (kg/hr) is set on the batch or its recipe.
        </p>
      )}
    </div>
  );
};
