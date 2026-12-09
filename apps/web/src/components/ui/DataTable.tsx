import React, { useState, useEffect, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Inbox
} from 'lucide-react';

export interface Column<T> {
  key: string;
  header: string;
  render?: (item: T) => React.ReactNode;
  sortable?: boolean;
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (item: T) => string;
  pageSize?: number;
  pageSizeOptions?: number[];
  pageSizeKey?: string; // set to remember the chosen "Per page" value under this name
  emptyMessage?: string;
  emptySubtext?: string;
  onRowClick?: (item: T) => void;
  uppercaseHeaders?: boolean;
  headerClassName?: string;
}

export function DataTable<T extends Record<string, any>>({
  columns,
  data,
  keyExtractor,
  pageSize: initialPageSize = 10,
  pageSizeOptions = [5, 10, 20],
  pageSizeKey,
  emptyMessage = 'No records found',
  emptySubtext = 'Try adjusting your search criteria or filters.',
  onRowClick,
  uppercaseHeaders = false,
  headerClassName
}: DataTableProps<T>) {
  const [currentPage, setCurrentPage] = useState(1);
  // the default must be one of the choices, or the dropdown shows a different number from the rows
  const sizeOptions = Array.from(new Set([...pageSizeOptions, initialPageSize])).sort((a, b) => a - b);
  const storageName = pageSizeKey ? `table-page-size:${pageSizeKey}` : '';
  const [pageSize, setPageSize] = useState<number>(() => {
    try {
      const saved = Number(storageName && localStorage.getItem(storageName));
      if (sizeOptions.includes(saved)) return saved;
    } catch {
      // storage can be blocked by the browser; the default is used
    }
    return initialPageSize;
  });

  // Reset to page 1 if data length or page size changes
  useEffect(() => {
    setCurrentPage(1);
  }, [data.length, pageSize]);

  const totalPages = Math.max(1, Math.ceil(data.length / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedData = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return data.slice(start, start + pageSize);
  }, [data, safeCurrentPage, pageSize]);

  const startRecord = data.length === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const endRecord = Math.min(safeCurrentPage * pageSize, data.length);

  return (
    <div className="bg-white border border-slate-200/70 rounded-2xl shadow-card overflow-hidden">
      {/* Table View Layout */}
      <div>
        <div className="overflow-x-auto w-full scrollbar-thin touch-scroll">
          <table className="w-full text-left border-collapse text-sm min-w-[680px]">
            <thead>
              <tr
                className={`border-b text-[11px] font-medium uppercase tracking-widest ${
                  headerClassName || 'bg-slate-50/80 text-slate-500 border-slate-200/80'
                }`}
              >
                {columns.map((col) => (
                  <th
                    scope="col"
                    key={col.key}
                    className={`py-4 px-3 first:pl-6 last:pr-6 whitespace-nowrap ${col.className || ''}`}
                  >
                    <div
                      className={`flex items-center gap-1.5 sm:gap-2 ${
                        col.className?.includes('text-center')
                          ? 'justify-center'
                          : col.className?.includes('text-right')
                          ? 'justify-end'
                          : 'justify-start'
                      }`}
                    >
                      <span>{col.header}</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="py-14 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2.5">
                      <div className="w-11 h-11 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                        <Inbox className="w-5 h-5" />
                      </div>
                      <p className="text-sm font-semibold text-slate-800">{emptyMessage}</p>
                      <p className="text-sm text-slate-500 max-w-sm">{emptySubtext}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedData.map((item) => (
                  <tr
                    key={keyExtractor(item)}
                    onClick={() => onRowClick && onRowClick(item)}
                    className={`group hover:bg-brand-50/40 transition-colors ${
                      onRowClick ? 'cursor-pointer' : ''
                    }`}
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`py-4 px-3 first:pl-6 last:pr-6 ${
                          col.key === 'actions'
                            ? 'whitespace-nowrap'
                            : // Name-like columns are the most read: give them room so they stay on one or two lines
                              /name|customer|supplier|grade|material/i.test(`${col.key} ${col.header}`) && !/code|no$/i.test(col.header)
                              ? 'min-w-[160px]'
                              : /date|updated|no$|code$|qty|quantity/i.test(col.header)
                                ? 'whitespace-nowrap'
                                : 'min-w-[88px]'
                        } text-slate-700 text-sm align-middle leading-normal ${col.className || ''}`}
                      >
                        {col.render ? col.render(item) : item[col.key]}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Responsive Pagination Bar */}
      <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-slate-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-slate-600">
        {/* Records Count & Per Page Selector */}
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 sm:gap-4 text-sm text-slate-600 w-full sm:w-auto">
          <div className="flex items-center gap-1 text-xs sm:text-xs">
            <span>Showing</span>
            <span className="font-semibold text-slate-800">{startRecord}</span>
            <span>to</span>
            <span className="font-semibold text-slate-800">{endRecord}</span>
            <span>of</span>
            <span className="font-semibold text-slate-800">{data.length}</span>
          </div>

          <div className="flex items-center gap-1.5 sm:border-l sm:border-slate-300 sm:pl-3">
            <label className="text-xs text-slate-600 whitespace-nowrap">Per page:</label>
            <div className="relative">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  try {
                    if (storageName) localStorage.setItem(storageName, e.target.value);
                  } catch {
                    // the choice still applies until the page is left
                  }
                  setCurrentPage(1);
                }}
                className="h-8 px-2.5 pr-7 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 shadow-2xs cursor-pointer appearance-none transition"
              >
                {sizeOptions.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Page Navigation Controls */}
        <div className="flex items-center justify-center gap-1 sm:gap-1.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={safeCurrentPage <= 1}
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition text-xs font-medium text-slate-600 cursor-pointer min-h-[36px] shadow-2xs"
            title="Previous page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Prev</span>
          </button>

          {/* Page Indicators: Mobile compact view + Desktop numbers */}
          <span className="sm:hidden px-2.5 py-1 text-xs font-bold text-slate-800 bg-white border border-slate-200 rounded-lg shadow-2xs">
            {safeCurrentPage} / {totalPages}
          </span>

          <div className="hidden sm:flex items-center gap-1">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => {
              if (
                totalPages > 6 &&
                pg !== 1 &&
                pg !== totalPages &&
                Math.abs(pg - safeCurrentPage) > 1
              ) {
                if (pg === 2 || pg === totalPages - 1) {
                  return (
                    <span key={pg} className="px-1 text-xs text-slate-400">
                      ...
                    </span>
                  );
                }
                return null;
              }

              return (
                <button
                  key={pg}
                  type="button"
                  onClick={() => setCurrentPage(pg)}
                  className={`w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition cursor-pointer ${
                    safeCurrentPage === pg
                      ? 'bg-brand-700 text-white shadow-brand'
                      : 'bg-white hover:bg-slate-100 text-slate-600'
                  }`}
                >
                  {pg}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={safeCurrentPage >= totalPages}
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition text-xs font-medium text-slate-600 cursor-pointer min-h-[36px] shadow-2xs"
            title="Next page"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
