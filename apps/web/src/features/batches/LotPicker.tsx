import React from 'react';
import { RotateCcw } from 'lucide-react';
import { LotAllocation } from '../../types';
import { LotOption, lotLabel } from '../../lib/lotStock';
import { formatQuantity } from '../../lib/domainServices';

/** Quantities typed by the user per lot; undefined = the system picks the oldest lots first. */
export type ManualLots = Record<string, string> | undefined;

/** Lot-wise choice is offered once the material has stock with a Lot No. */
export const hasNumberedLots = (options: LotOption[]) => options.some((o) => o.lotNo);

export const manualAllocation = (options: LotOption[], manual: Record<string, string>): LotAllocation[] =>
  options
    .map((o) => ({ lotNo: o.lotNo, quantity: Number(manual[lotLabel(o.lotNo)] || 0) }))
    .filter((a) => a.quantity !== 0);

export const allocationTotal = (lots: LotAllocation[]) => Math.round(lots.reduce((s, a) => s + a.quantity, 0) * 1000) / 1000;

interface LotPickerProps {
  materialName: string;
  unit: string;
  options: LotOption[];
  allocation: LotAllocation[]; // what is selected now
  manual: ManualLots;
  /** The new per-lot values and what they add up to */
  onChange: (manual: Record<string, string>, total: number) => void;
  onAuto: () => void;
}

export const LotPicker: React.FC<LotPickerProps> = ({ materialName, unit, options, allocation, manual, onChange, onAuto }) => {
  const shownValue = (key: string, lotNo: string | null) => {
    if (manual) return manual[key] ?? '';
    const found = allocation.find((a) => a.lotNo === lotNo);
    return found ? String(found.quantity) : '';
  };

  const handleChange = (key: string, value: string) => {
    // the first edit keeps what the system had picked for the other lots
    const next: Record<string, string> = manual
      ? { ...manual }
      : Object.fromEntries(allocation.map((a) => [lotLabel(a.lotNo), String(a.quantity)]));
    next[key] = value;
    onChange(next, allocationTotal(manualAllocation(options, next)));
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-200 text-xs">
        <span className="font-semibold text-slate-700">
          Lots <span className="font-normal text-slate-500">({manual ? 'chosen by you' : 'oldest first'})</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="text-slate-600">
            Selected: <strong className="tabular-nums">{formatQuantity(allocationTotal(allocation))} {unit}</strong>
          </span>
          {manual && (
            <button type="button" onClick={onAuto} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:text-brand-900 cursor-pointer">
              <RotateCcw className="w-3 h-3" /> Oldest first
            </button>
          )}
        </span>
      </div>
      <ul className="divide-y divide-slate-100 max-h-48 overflow-y-auto slim-scroll">
        {options.map((o) => {
          const key = lotLabel(o.lotNo);
          const value = shownValue(key, o.lotNo);
          const over = Number(value || 0) > o.available + 1e-9;
          return (
            <li key={key} className="flex items-center justify-between gap-3 px-3 py-1.5">
              <p className="min-w-0 text-xs font-mono font-bold text-slate-900">{key}</p>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-xs tabular-nums ${over ? 'text-rose-700 font-semibold' : 'text-slate-600'}`}>
                  Available {formatQuantity(o.available)} {unit}
                </span>
                <input
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  step="0.001"
                  min="0"
                  value={value}
                  onChange={(e) => handleChange(key, e.target.value)}
                  aria-label={`Quantity from ${key} for ${materialName}`}
                  placeholder="0"
                  className={`no-spinner w-24 bg-white px-2 py-1 text-xs text-right tabular-nums rounded-md border focus:outline-none focus:ring-2 focus:ring-brand-500/20 ${
                    over ? 'border-rose-400' : 'border-slate-300 focus:border-brand-500'
                  }`}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
