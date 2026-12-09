import React from 'react';
import { StockStatus, RecipeStatus } from '../../types';

interface StatusBadgeProps {
  status: 'Active' | 'Inactive' | RecipeStatus | StockStatus | string;
  size?: 'sm' | 'md';
}

/**
 * One meaning per colour, everywhere in the ERP:
 *   success (emerald)  - done / healthy / approved
 *   info    (brand)    - planned / in flight / informational
 *   warning (amber)    - needs attention / draft / trial
 *   danger  (rose)     - stopped / rejected / out of stock
 *   neutral (slate)    - inactive / unknown
 * The label text is always shown, so status never relies on colour alone.
 */
type Tone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

const TONE_CLASSES: Record<Tone, { badge: string; dot: string }> = {
  success: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500' },
  info: { badge: 'bg-brand-50 text-brand-700 ring-brand-600/20', dot: 'bg-brand-500' },
  warning: { badge: 'bg-amber-50 text-amber-800 ring-amber-600/25', dot: 'bg-amber-500' },
  danger: { badge: 'bg-rose-50 text-rose-700 ring-rose-600/20', dot: 'bg-rose-500' },
  neutral: { badge: 'bg-slate-100 text-slate-600 ring-slate-500/20', dot: 'bg-slate-400' }
};

const STATUS_TONES: Record<string, { tone: Tone; dot?: boolean }> = {
  // Master records
  Active: { tone: 'success', dot: true },
  Inactive: { tone: 'neutral', dot: true },
  // Recipes
  Draft: { tone: 'warning', dot: true },
  // Formulation (BOM) lifecycle: Draft -> Trial -> Approved -> Obsolete
  Approved: { tone: 'success', dot: true },
  Obsolete: { tone: 'neutral', dot: true },
  // Stock
  'In Stock': { tone: 'success', dot: true },
  'Low Stock': { tone: 'warning', dot: true },
  'Out of Stock': { tone: 'danger', dot: true },
  // Batch & workflow
  Planned: { tone: 'info', dot: true },
  'In Progress': { tone: 'info', dot: true },
  Completed: { tone: 'success', dot: true },
  Cancelled: { tone: 'danger', dot: true },
  Dispatched: { tone: 'info', dot: true },
  Accepted: { tone: 'success', dot: true },
  Rejected: { tone: 'danger', dot: true },
  // Sales orders
  Open: { tone: 'info', dot: true },
  'In Production': { tone: 'warning', dot: true },
  'Partially Dispatched': { tone: 'info', dot: true },
  // Enquiry stages
  New: { tone: 'info', dot: true },
  'In Discussion': { tone: 'warning', dot: true },
  'Quotation Sent': { tone: 'info', dot: true },
  'On Hold': { tone: 'neutral', dot: true },
  Won: { tone: 'success', dot: true },
  Lost: { tone: 'danger', dot: true },
  // Batch type
  Main: { tone: 'info' },
  Trial: { tone: 'warning' }
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-0.5 text-xs';
  const config = STATUS_TONES[status] ?? { tone: 'neutral' as Tone };
  const tone = TONE_CLASSES[config.tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap ring-1 ring-inset ${tone.badge} ${sizeClasses}`}
    >
      {config.dot && <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />}
      {status}
    </span>
  );
};
