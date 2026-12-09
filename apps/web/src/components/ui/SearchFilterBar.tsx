import React, { useState } from 'react';
import { Search, RotateCcw, Download, X, SlidersHorizontal, ChevronDown } from 'lucide-react';

export interface FilterConfig {
  key: string;
  label: string;
  value: string;
  type?: 'select' | 'date';
  placeholder?: string;
  options?: { label: string; value: string }[];
  onChange: (val: string) => void;
}

interface SearchFilterBarProps {
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  searchPlaceholder?: string;
  filters?: FilterConfig[];
  onResetFilters: () => void;
  onExportCsv?: () => void;
  exportLabel?: string;
  totalCount?: number;
  filteredCount?: number;
  /**
   * Keeps search, filters and count on one row (they still wrap when the screen is too narrow).
   * Left out: one row for a screen with up to 3 filters, two rows for more.
   */
  singleLine?: boolean;
}

const MAX_FILTERS_ON_ONE_LINE = 3;

const controlBase =
  'h-10 text-sm bg-white border border-slate-200 rounded-xl text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-4 focus:ring-brand-500/10 focus:border-brand-500 transition shadow-2xs';

export const SearchFilterBar: React.FC<SearchFilterBarProps> = ({
  searchQuery = '',
  onSearchChange,
  searchPlaceholder = 'Search by name or code...',
  filters = [],
  onResetFilters,
  onExportCsv,
  exportLabel = 'Export Excel / CSV',
  totalCount,
  filteredCount,
  singleLine = filters.length <= MAX_FILTERS_ON_ONE_LINE
}) => {
  const activeFilters = filters.filter((f) => f.value && f.value !== 'ALL');
  const hasActiveFilters = activeFilters.length > 0;
  const hasAnyRefinement = hasActiveFilters || !!searchQuery;
  const [showMobileFilters, setShowMobileFilters] = useState(hasActiveFilters);

  return (
    <div className="bg-white border border-slate-200/70 rounded-2xl shadow-card">
      {/* One row with singleLine. Otherwise row 1: search + record count + export, row 2: filters + reset */}
      <div className="p-4 sm:p-5 flex flex-wrap items-center gap-3">
        <div
          className={`order-1 flex items-center gap-2 flex-1 basis-full min-w-0 ${
            singleLine ? 'sm:basis-[220px] sm:max-w-xs' : 'sm:basis-[280px] sm:max-w-md'
          }`}
        >
          {onSearchChange && (
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label="Search"
                className={`${controlBase} w-full pl-9 pr-9 placeholder-slate-400`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded hover:bg-slate-100 transition cursor-pointer"
                  title="Clear search"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Mobile: filters collapse behind a toggle */}
          {filters.length > 0 && (
            <button
              type="button"
              onClick={() => setShowMobileFilters(!showMobileFilters)}
              className={`${controlBase} sm:hidden inline-flex items-center justify-center gap-1.5 px-3 font-medium cursor-pointer shrink-0`}
              aria-expanded={showMobileFilters}
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-500" />
              <span>Filters{hasActiveFilters ? ` (${activeFilters.length})` : ''}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showMobileFilters ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>

        {/* Filters */}
        {filters.length > 0 && (
          <div
            className={`${showMobileFilters ? 'flex' : 'hidden sm:flex'} order-3 basis-full ${
              singleLine ? 'sm:order-2 sm:basis-auto' : ''
            } flex-wrap items-center gap-3`}
          >
            {filters.map((filter) =>
              filter.type === 'date' ? (
                <label
                  key={filter.key}
                  className={`${controlBase} flex items-center gap-1.5 px-2.5 w-full sm:w-auto cursor-pointer`}
                >
                  <span className="text-xs font-medium text-slate-500 whitespace-nowrap">{filter.label}</span>
                  <input
                    type="date"
                    value={filter.value}
                    onChange={(e) => filter.onChange(e.target.value)}
                    aria-label={filter.label}
                    className="text-sm bg-transparent text-slate-700 focus:outline-none cursor-pointer min-w-0"
                  />
                  {filter.value && (
                    <button
                      type="button"
                      onClick={() => filter.onChange('')}
                      className="text-slate-400 hover:text-slate-600 p-0.5"
                      title="Clear date"
                      aria-label={`Clear ${filter.label}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </label>
              ) : (
                <div key={filter.key} className="relative w-full sm:w-auto">
                  <select
                    value={filter.value}
                    onChange={(e) => filter.onChange(e.target.value)}
                    aria-label={filter.label}
                    className={`${controlBase} w-full sm:w-auto pl-3 pr-9 cursor-pointer truncate appearance-none ${
                      filter.value && filter.value !== 'ALL' ? 'border-brand-300 bg-brand-50/60 text-brand-800 font-medium' : ''
                    }`}
                  >
                    {filter.options?.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              )
            )}

            {hasAnyRefinement && (
              <button
                type="button"
                onClick={onResetFilters}
                className="h-10 inline-flex items-center gap-1.5 px-2.5 text-sm font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer whitespace-nowrap"
                title="Clear all active filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        )}

        {/* Count + export */}
        {(totalCount !== undefined || onExportCsv) && (
          <div
            className={`order-2 ${
              singleLine ? 'sm:order-3' : ''
            } flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto sm:ml-auto shrink-0`}
          >
            {totalCount !== undefined && (
              <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
                <span className="font-semibold text-slate-700">{filteredCount ?? totalCount}</span> of {totalCount} records
              </span>
            )}
            {onExportCsv && (
              <button
                type="button"
                onClick={onExportCsv}
                className={`${controlBase} inline-flex items-center gap-1.5 px-3 font-medium cursor-pointer whitespace-nowrap`}
              >
                <Download className="w-4 h-4 text-slate-500" />
                <span>{exportLabel}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Active refinements: only shown when something is applied */}
      {hasAnyRefinement && (
        <div className="px-4 sm:px-5 py-2.5 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
          <span className="text-xs text-slate-500 mr-0.5">Filtered by</span>
          {searchQuery && (
            <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 pl-2 pr-1 py-0.5 rounded-md text-xs font-medium whitespace-nowrap">
              Search: "{searchQuery}"
              <button
                onClick={() => onSearchChange?.('')}
                className="hover:text-slate-950 hover:bg-slate-200 rounded p-0.5 cursor-pointer"
                aria-label="Remove search"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          )}
          {activeFilters.map((f) => {
            const optLabel = f.options?.find((o) => o.value === f.value)?.label || f.value;
            return (
              <span
                key={f.key}
                className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 pl-2 pr-1 py-0.5 rounded-md text-xs font-medium whitespace-nowrap"
              >
                {f.label}: {optLabel}
                <button
                  onClick={() => f.onChange(f.type === 'date' ? '' : 'ALL')}
                  className="hover:text-slate-950 hover:bg-slate-200 rounded p-0.5 cursor-pointer"
                  aria-label={`Remove ${f.label} filter`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};
