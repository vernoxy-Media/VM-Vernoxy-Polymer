import React, { useMemo, useState } from 'react';
import { Eye, Search } from 'lucide-react';
import { useErp } from '../../context/ErpContext';
import { lotLabel } from '../../lib/lotStock';
import { formatQuantity, round3 } from '../../lib/domainServices';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DataTable, Column } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { BatchMaterialIssueEntry, BatchWorkOrder } from '../../types';

type HistoryTab = 'batch' | 'salesOrder';

interface IssueRow extends BatchMaterialIssueEntry {
  batch: BatchWorkOrder;
}

interface HistoryGroup {
  key: string;
  title: string; // Batch No or Sales Order No
  subtitle: string; // shown in the popup
  batch: BatchWorkOrder; // batch of the latest issue
  rows: IssueRow[]; // newest first
}

const NO_SALES_ORDER = 'no-sales-order';

/** Units can differ between materials, so each unit gets its own total. */
const totalText = (rows: IssueRow[]): string => {
  const totals = new Map<string, number>();
  rows.forEach((r) => totals.set(r.unit, round3((totals.get(r.unit) || 0) + r.issueQty)));
  return Array.from(totals, ([unit, qty]) => `${formatQuantity(qty)} ${unit}`).join(' + ');
};

const groupRows = (rows: IssueRow[], tab: HistoryTab): HistoryGroup[] => {
  const groups = new Map<string, HistoryGroup>();
  // rows arrive newest first, so the group with the latest issue is listed first
  rows.forEach((row) => {
    const b = row.batch;
    const key = tab === 'batch' ? b.id : b.salesOrderId || NO_SALES_ORDER;
    let group = groups.get(key);
    if (!group) {
      group =
        tab === 'batch'
          ? {
              key,
              title: b.batchNo,
              subtitle: [`${b.gradeName} (${b.batchType})`, b.customerName, b.salesOrderNo].filter(Boolean).join(' · '),
              batch: b,
              rows: []
            }
          : {
              key,
              title: b.salesOrderId ? b.salesOrderNo || b.salesOrderId : 'Without Sales Order',
              subtitle: b.salesOrderId ? b.customerName : 'Batches not linked to a Sales Order',
              batch: b,
              rows: []
            };
      groups.set(key, group);
    }
    group.rows.push(row);
  });
  return Array.from(groups.values());
};

const unique = (values: string[]) => Array.from(new Set(values));

/** The facts shown in boxes at the top of the popup. */
const summaryOf = (group: HistoryGroup, tab: HistoryTab): Array<{ label: string; value: string; highlight?: boolean }> => {
  const b = group.batch;
  const details =
    tab === 'batch'
      ? [
          { label: 'Grade', value: `${b.gradeName} (${b.gradeCode})` },
          { label: 'Customer', value: b.customerName },
          { label: 'Sales Order', value: b.salesOrderNo || '–' },
          { label: 'Batch Status', value: b.status }
        ]
      : []; // Sales Order Wise shows its batches in a drop-down instead
  return [
    ...details,
    { label: 'Entries', value: String(group.rows.length) },
    { label: 'Total Issued', value: totalText(group.rows), highlight: true }
  ];
};

// The cells look the same as in the Production (Batches) list
const twoLines = (first: string, second: string) => (
  <div>
    <p className="text-sm font-semibold text-slate-900">{first}</p>
    <p className="font-mono text-xs text-slate-500">{second}</p>
  </div>
);

const customerCell = (name: string) => (
  <span className={`text-sm ${name === 'General Stock' ? 'text-slate-500 italic' : 'text-slate-900 font-semibold'}`}>{name}</span>
);

const lastIssuedCell = (group: HistoryGroup) => {
  const d = new Date(group.rows[0].issuedAt);
  return (
    <div className="whitespace-nowrap text-sm text-slate-700">
      <span className="block">{d.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: '2-digit' })}</span>
      <span className="text-xs text-slate-500">{d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
    </div>
  );
};

const issuedColumns: Column<HistoryGroup>[] = [
  {
    key: 'entries',
    header: 'Entries',
    className: 'text-right',
    render: (g) => <span className="font-mono text-sm text-slate-700">{g.rows.length}</span>
  },
  {
    key: 'issuedQty',
    header: 'Issued Qty',
    className: 'text-right',
    render: (g) => <span className="font-mono font-bold text-emerald-700">{totalText(g.rows)}</span>
  }
];

/** Every material issue made so far, grouped by Batch or by Sales Order. View only. */
export const MaterialIssueHistory: React.FC = () => {
  const { batches } = useErp();
  const [tab, setTab] = useState<HistoryTab>('batch');
  const [search, setSearch] = useState('');
  const [openKey, setOpenKey] = useState('');

  // popup of a Sales Order: which of its batches is shown ('' = all)
  const [batchFilter, setBatchFilter] = useState('');
  const openPopup = (key: string) => {
    setBatchFilter('');
    setOpenKey(key);
  };

  const allRows = useMemo<IssueRow[]>(
    () =>
      batches
        .flatMap((batch) => batch.materialIssues.map((issue) => ({ ...issue, batch })))
        .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)),
    [batches]
  );

  const allGroups = useMemo(() => groupRows(allRows, tab), [allRows, tab]);
  const openGroup = allGroups.find((g) => g.key === openKey);
  const popupBatches = Array.from(new Map((openGroup?.rows || []).map((r) => [r.batch.id, r.batch.batchNo]))).sort((a, b) =>
    a[1].localeCompare(b[1])
  );
  const popupRows = (openGroup?.rows || []).filter((r) => !batchFilter || r.batch.id === batchFilter);

  // a group is shown, with all of its entries, when any of its entries matches
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allGroups;
    return allGroups.filter((g) =>
      g.rows.some((r) =>
        [r.batch.batchNo, r.batch.salesOrderNo, r.batch.customerName, r.batch.gradeName, r.rawMaterialName, r.rawMaterialCode, r.lotNo]
          .some((value) => value?.toLowerCase().includes(q))
      )
    );
  }, [allGroups, search]);

  const open = (e: React.MouseEvent, key: string) => {
    e.stopPropagation();
    openPopup(key);
  };

  const linkCell = (group: HistoryGroup, note: string) => (
    <div className="whitespace-nowrap">
      <button
        type="button"
        onClick={(e) => open(e, group.key)}
        className="font-mono text-sm font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-900 cursor-pointer"
      >
        {group.title}
      </button>
      <p className="text-xs text-slate-500">{note}</p>
    </div>
  );

  const lastColumns: Column<HistoryGroup>[] = [
    { key: 'lastIssued', header: 'Last Issued', render: lastIssuedCell },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-center',
      render: (g) => (
        <button
          type="button"
          onClick={(e) => open(e, g.key)}
          className="p-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
          title="View issue entries"
          aria-label={`View issue entries of ${g.title}`}
        >
          <Eye className="w-4 h-4" />
        </button>
      )
    }
  ];

  const columns: Column<HistoryGroup>[] =
    tab === 'batch'
      ? [
          { key: 'batchNo', header: 'Batch No', render: (g) => linkCell(g, g.batch.batchDate) },
          {
            key: 'batchType',
            header: 'Batch Type',
            render: (g) => (
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                  g.batch.batchType === 'Main'
                    ? 'bg-purple-50 text-purple-800 border border-purple-200'
                    : 'bg-amber-50 text-amber-900 border border-amber-300'
                }`}
              >
                {g.batch.batchType}
              </span>
            )
          },
          { key: 'gradeName', header: 'Grade Code / Grade Name', render: (g) => twoLines(g.batch.gradeName, g.batch.gradeCode) },
          { key: 'customerName', header: 'Customer', render: (g) => customerCell(g.batch.customerName) },
          {
            key: 'salesOrderNo',
            header: 'Sales Order No',
            render: (g) => <span className="font-mono text-sm font-medium text-brand-700">{g.batch.salesOrderNo || '–'}</span>
          },
          ...issuedColumns,
          { key: 'status', header: 'Status', render: (g) => <StatusBadge status={g.batch.status} size="sm" /> },
          ...lastColumns
        ]
      : [
          {
            key: 'salesOrderNo',
            header: 'Sales Order No',
            render: (g) => {
              const count = unique(g.rows.map((r) => r.batch.id)).length;
              return linkCell(g, `${count} ${count === 1 ? 'batch' : 'batches'}`);
            }
          },
          {
            key: 'customerName',
            header: 'Customer',
            render: (g) => customerCell(unique(g.rows.map((r) => r.batch.customerName)).join(', '))
          },
          {
            key: 'batches',
            header: 'Batches',
            render: (g) => (
              <span className="font-mono text-xs text-slate-700">{unique(g.rows.map((r) => r.batch.batchNo)).sort().join(', ')}</span>
            )
          },
          {
            key: 'gradeName',
            header: 'Grades',
            render: (g) => (
              <span className="text-sm font-semibold text-slate-900">{unique(g.rows.map((r) => r.batch.gradeName)).join(', ')}</span>
            )
          },
          ...issuedColumns,
          ...lastColumns
        ];

  const tabs: Array<{ id: HistoryTab; label: string }> = [
    { id: 'batch', label: 'Batch Wise' },
    { id: 'salesOrder', label: 'Sales Order Wise' }
  ];

  return (
    <div className="space-y-3" data-testid="material-issue-history">
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-xs px-4 sm:px-5 pt-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-900">Issue History</h3>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search issue history"
              placeholder="Search batch, sales order, material, lot..."
              className="w-full bg-white pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>
        </div>

        <div className="flex gap-1 mt-2" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => {
                setTab(t.id);
                setOpenKey('');
              }}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer ${
                tab === t.id ? 'border-brand-700 text-brand-800' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* key: each tab starts on its first page */}
      <DataTable
        key={tab}
        columns={columns}
        data={groups}
        keyExtractor={(g) => g.key}
        onRowClick={(g) => openPopup(g.key)}
        pageSizeKey="material-issue-history"
        emptyMessage={allRows.length === 0 ? 'No material has been issued yet.' : 'No issue history matches your search.'}
        emptySubtext={allRows.length === 0 ? 'Issued material will be listed here.' : 'Try a different search.'}
      />

      {openGroup && (
        <Modal
          isOpen
          onClose={() => setOpenKey('')}
          title={`Issue History – ${openGroup.title}`}
          subtitle={tab === 'batch' ? `Batch Date: ${openGroup.batch.batchDate}` : openGroup.subtitle}
          maxWidth="5xl"
        >
          <dl className="flex flex-wrap gap-2 mb-4" data-testid="issue-history-summary">
            {tab === 'salesOrder' && (
              <div className="flex-1 min-w-[220px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                <dt className="text-[11px] font-medium uppercase tracking-widest text-slate-500">Batches</dt>
                <dd className="mt-1">
                  <select
                    value={batchFilter}
                    onChange={(e) => setBatchFilter(e.target.value)}
                    aria-label="Batches"
                    className="w-full bg-white px-2.5 py-1.5 text-sm font-semibold rounded-lg border border-slate-300 text-slate-900 cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  >
                    <option value="">All Batches</option>
                    {popupBatches.map(([id, batchNo]) => (
                      <option key={id} value={id}>
                        {batchNo}
                      </option>
                    ))}
                  </select>
                </dd>
              </div>
            )}
            {/* Entries and Total Issued follow the batch chosen above */}
            {summaryOf({ ...openGroup, rows: popupRows }, tab).map((item) => (
              <div key={item.label} className="flex-1 min-w-[130px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                <dt className="text-[11px] font-medium uppercase tracking-widest text-slate-500">{item.label}</dt>
                <dd className={`mt-1 text-sm font-semibold break-words ${item.highlight ? 'font-mono text-emerald-700' : 'text-slate-900'}`}>
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[760px]">
              {/* the header stays on top while scrolling, so its colour must be solid */}
              <thead className="bg-slate-100 shadow-[0_1px_0_0_#e2e8f0] text-[11px] font-semibold uppercase tracking-widest text-slate-600">
                <tr className="whitespace-nowrap">
                  <th className="py-3 px-3">Date</th>
                  {tab === 'salesOrder' && <th className="py-3 px-3">Batch No</th>}
                  <th className="py-3 px-3">Material</th>
                  <th className="py-3 px-3">Production Batch</th>
                  <th className="py-3 px-3">Lot No</th>
                  <th className="py-3 px-3 text-right">Quantity Issued</th>
                  <th className="py-3 px-3">Issued By</th>
                  <th className="py-3 px-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {popupRows.map((r) => (
                  <tr key={`${r.batch.id}-${r.id}`} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">{r.issueDate}</td>
                    {tab === 'salesOrder' && (
                      <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">{r.batch.batchNo}</td>
                    )}
                    <td className="py-2.5 px-3">{twoLines(r.rawMaterialName, r.rawMaterialCode)}</td>
                    <td className="py-2.5 px-3 text-slate-700">{r.batchRunNo ?? '–'}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">{lotLabel(r.lotNo)}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                      {formatQuantity(r.issueQty)} {r.unit}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{r.issuedBy}</td>
                    <td className="py-2.5 px-3 text-slate-500">{r.remarks || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Modal>
      )}
    </div>
  );
};
