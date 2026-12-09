import React, { useEffect, useState } from 'react';
import { Box, Factory, ChartColumn } from 'lucide-react';
import { BackdropCurves } from '../ui/BackdropCurves';

/**
 * Full-screen splash shown while the session is being checked (AuthContext.isLoading).
 * The bar shows that work is going on: it eases towards 95% and the screen is replaced
 * as soon as loading finishes, so it never blocks or delays anything.
 */
const STEPS = [
  { icon: Box, label: 'Materials' },
  { icon: Factory, label: 'Production' },
  { icon: ChartColumn, label: 'Reports' }
];

export const AppLoader: React.FC = () => {
  const [progress, setProgress] = useState(8);

  useEffect(() => {
    const id = window.setInterval(() => {
      setProgress((p) => (p >= 95 ? p : p + Math.max(1, Math.round((95 - p) * 0.12))));
    }, 180);
    return () => window.clearInterval(id);
  }, []);

  const activeStep = Math.min(STEPS.length - 1, Math.floor((progress / 100) * STEPS.length));

  return (
    <div
      className="relative min-h-screen w-full flex items-center justify-center overflow-hidden bg-gradient-to-br from-white via-slate-50 to-brand-50/60 px-6"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <BackdropCurves />

      <div className="relative w-full max-w-xl flex flex-col items-center text-center">
        <img
          src="/logo.png"
          alt="Jay Polymer & Machinery"
          className="h-14 sm:h-16 w-auto object-contain mix-blend-multiply"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />

        <img src="/pellets-hero.png" alt="" aria-hidden="true" draggable={false} className="mt-10 w-full max-w-lg h-auto [filter:drop-shadow(0_2px_4px_rgb(15_23_42/0.08))]" />

        <p className="mt-8 text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
          Loading Jay Polymers ERP...
        </p>

        <div className="mt-6 w-full flex items-center gap-4">
          <div
            className="flex-1 h-2.5 rounded-full bg-slate-200/80 overflow-hidden"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-label="Loading progress"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-700 transition-[width] duration-200 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="min-w-[3.5rem] px-2.5 py-1 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-700 tabular-nums shadow-2xs">
            {progress}%
          </span>
        </div>

        <div className="mt-8 flex items-center gap-6">
          {STEPS.map(({ icon: Icon, label }, i) => (
            <span
              key={label}
              title={label}
              className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-colors duration-300 ${
                i === activeStep ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-100' : 'text-slate-400'
              }`}
            >
              <Icon className="w-7 h-7" strokeWidth={1.5} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
