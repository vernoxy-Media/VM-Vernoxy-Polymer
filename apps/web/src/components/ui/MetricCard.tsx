import React from 'react';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon?: LucideIcon;
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
  badge?: string;
  onClick?: () => void;
  className?: string;
}

// The card itself stays neutral; the variant only tints the icon and badge.
const VARIANT_STYLES = {
  default: { iconBox: 'bg-slate-100 text-slate-600', badge: 'bg-slate-100 text-slate-700' },
  primary: { iconBox: 'bg-brand-50 text-brand-700', badge: 'bg-brand-50 text-brand-700' },
  success: { iconBox: 'bg-emerald-50 text-emerald-600', badge: 'bg-emerald-50 text-emerald-700' },
  warning: { iconBox: 'bg-amber-50 text-amber-600', badge: 'bg-amber-50 text-amber-800' },
  danger: { iconBox: 'bg-rose-50 text-rose-600', badge: 'bg-rose-50 text-rose-700' },
  info: { iconBox: 'bg-violet-50 text-violet-600', badge: 'bg-violet-50 text-violet-700' }
} as const;

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  variant = 'default',
  badge,
  onClick,
  className = ''
}) => {
  const styles = VARIANT_STYLES[variant];
  const interactive = !!onClick;

  return (
    <div
      onClick={onClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick!();
              }
            }
          : undefined
      }
      className={`p-5 rounded-2xl border border-slate-200/80 bg-white shadow-xs transition-colors ${
        interactive ? 'cursor-pointer hover:border-slate-300 hover:bg-slate-50/60' : ''
      } ${className}`}
    >
      <div className="flex items-center gap-3.5">
        {Icon && (
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${styles.iconBox}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
          <div className="flex items-baseline gap-2 flex-wrap mt-0.5">
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight tabular-nums truncate">{value}</h3>
            {badge && (
              <span className={`text-xs font-medium px-1.5 py-0.5 rounded-md ${styles.badge}`}>{badge}</span>
            )}
          </div>
          {subtext && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtext}</p>}
        </div>
      </div>
    </div>
  );
};
