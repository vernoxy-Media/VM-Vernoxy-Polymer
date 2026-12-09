import React, { useRef, useState } from 'react';
import { RawMaterial } from '../../types';
import { useErp } from '../../context/ErpContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { useMasterFilters } from './useMasterFilters';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { RawMaterialEditModal } from './RawMaterialEditModal';
import { Plus, Trash2, Pencil, Power } from 'lucide-react';

// Same default as the Add Raw Material form on the Raw Materials screen
const DEFAULT_REORDER_LEVEL = 100;

export const RawMaterialMasterView: React.FC = () => {
  const { rawMaterials, rmCategories, units, createRawMaterials, toggleRawMaterialStatus } = useErp();
  const { filtered, barProps } = useMasterFilters(
    rawMaterials,
    (m) => [m.code, m.name],
    [
      {
        key: 'category',
        label: 'Category',
        allLabel: 'All Categories',
        options: rmCategories.map((c) => ({ label: c.name, value: c.id })),
        getValue: (m) => m.categoryId
      },
      {
        key: 'unit',
        label: 'Unit',
        allLabel: 'All Units',
        options: units.map((u) => ({ label: u.shortCode, value: u.id })),
        getValue: (m) => m.unitId
      }
    ]
  );

  const [editTarget, setEditTarget] = useState<RawMaterial | null>(null);
  const [statusTarget, setStatusTarget] = useState<RawMaterial | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [rows, setRows] = useState<{ key: number; name: string }[]>([{ key: 0, name: '' }]);
  const [nextKey, setNextKey] = useState(1);
  const [error, setError] = useState('');
  const [nameErrors, setNameErrors] = useState<Record<number, string>>({});
  // The row that takes the cursor when it appears (the browser also scrolls it into view)
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const filledCount = rows.filter((r) => r.name.trim()).length;

  const kgUnitId = units.find((u) => u.status === 'Active' && u.shortCode === 'KG')?.id || '';

  const clearErrors = () => {
    setError('');
    setNameErrors({});
  };

  const handleOpen = () => {
    setCategoryId('');
    setUnitId(kgUnitId);
    setRows([{ key: 0, name: '' }]);
    setNextKey(1);
    setFocusKey(null);
    clearErrors();
    setIsModalOpen(true);
  };

  // Adds rows below the given position, one for each name
  const insertRows = (index: number, names: string[]) => {
    const added = names.map((name, i) => ({ key: nextKey + i, name }));
    setRows((prev) => [...prev.slice(0, index + 1), ...added, ...prev.slice(index + 1)]);
    setNextKey((k) => k + added.length);
    setFocusKey(added[added.length - 1].key);
    clearErrors();
  };

  // A list copied from Excel or a text file (one name per line) fills one row per name
  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>, index: number) => {
    const lines = e.clipboardData
      .getData('text')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length < 2) return;
    e.preventDefault();

    const input = e.currentTarget;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    const first = input.value.slice(0, start) + lines[0] + input.value.slice(end);
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, name: first } : r)));
    insertRows(index, lines.slice(1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();
    const res = createRawMaterials({
      categoryId,
      unitId,
      reorderLevel: DEFAULT_REORDER_LEVEL,
      names: rows.map((r) => r.name)
    });

    if (res.success) {
      setIsModalOpen(false);
    } else {
      setError(res.message);
      setNameErrors(res.nameErrors || {});
      // Jump to the first wrong name, which may be scrolled out of sight
      const firstWrong = Object.keys(res.nameErrors || {})[0];
      if (firstWrong !== undefined) listRef.current?.querySelectorAll('input')[Number(firstWrong)]?.focus();
    }
  };

  const columns: Column<RawMaterial>[] = [
    {
      key: 'code',
      header: 'Material Code',
      sortable: true,
      render: (m) => <span className="font-mono text-sm font-medium text-slate-700">{m.code}</span>
    },
    {
      key: 'name',
      header: 'Material Name',
      sortable: true,
      render: (m) => <span className="text-sm font-semibold text-slate-900">{m.name}</span>
    },
    {
      key: 'categoryId',
      header: 'Material Category',
      sortable: true,
      render: (m) => (
        <span className="text-sm text-slate-700">
          {rmCategories.find((c) => c.id === m.categoryId)?.name || 'Unassigned'}
        </span>
      )
    },
    {
      key: 'unitId',
      header: 'Unit',
      render: (m) => (
        <span className="font-mono text-xs font-medium text-slate-700">
          {units.find((u) => u.id === m.unitId)?.shortCode || '—'}
        </span>
      )
    },
    {
      key: 'status',
      header: 'Status',
      render: (m) => <StatusBadge status={m.status} size="sm" />
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (m) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={() => setEditTarget(m)}
            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            title="Edit Raw Material"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() => setStatusTarget(m)}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              m.status === 'Active'
                ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                : 'text-brand-600 hover:text-brand-800 hover:bg-brand-50'
            }`}
            title={m.status === 'Active' ? 'Deactivate' : 'Activate'}
          >
            <Power className="w-4 h-4" />
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Raw Material"
        description="Add raw materials under a category, several at a time."
        breadcrumbs={[{ label: 'Masters' }, { label: 'Raw Material', active: true }]}
        actions={
          <button
            onClick={handleOpen}
            className="bg-brand-700 hover:bg-brand-800 text-white transition flex items-center gap-1.5 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Add Raw Material
          </button>
        }
      />

      <SearchFilterBar {...barProps} searchPlaceholder="Search material name or RM code..." />

      <DataTable
        columns={columns}
        data={filtered}
        keyExtractor={(m) => m.id}
        pageSize={10}
      />

      {editTarget && <RawMaterialEditModal material={editTarget} onClose={() => setEditTarget(null)} />}

      <ConfirmDialog
        isOpen={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={() => {
          if (statusTarget) toggleRawMaterialStatus(statusTarget.id);
        }}
        title={statusTarget?.status === 'Active' ? 'Deactivate Raw Material?' : 'Activate Raw Material?'}
        message={`${statusTarget?.status === 'Active' ? 'Deactivate' : 'Activate'} ${statusTarget?.code} (${statusTarget?.name})?`}
        confirmLabel={statusTarget?.status === 'Active' ? 'Deactivate' : 'Activate'}
        variant={statusTarget?.status === 'Active' ? 'warning' : 'primary'}
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add Raw Materials"
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-4">
            <SearchableSelect
              label="Material Category"
              required
              options={rmCategories
                .filter((c) => c.status === 'Active')
                .map((c) => ({ value: c.id, label: c.name, sublabel: c.description }))}
              value={categoryId}
              onChange={(val) => {
                setCategoryId(val);
                setError('');
              }}
              placeholder="Select raw material category..."
            />

            <SearchableSelect
              label="Unit of Measurement"
              required
              options={units
                .filter((u) => u.status === 'Active')
                .map((u) => ({ value: u.id, label: `${u.name} (${u.shortCode})` }))}
              value={unitId}
              onChange={(val) => {
                setUnitId(val);
                setError('');
              }}
              placeholder="Select unit of measurement..."
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-baseline gap-2">
                <label className="block text-sm font-medium text-slate-700">
                  Material Name <span className="text-rose-500">*</span>
                </label>
                <span className="text-xs text-slate-500">
                  {filledCount} of {rows.length} filled
                </span>
              </div>
              <button
                type="button"
                onClick={() => insertRows(rows.length - 1, [''])}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-900 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add another name
              </button>
            </div>

            {/* Only the names scroll, so the dropdowns, Add and Save stay in place */}
            <div className="rounded-lg border border-slate-200 bg-slate-50">
              <div ref={listRef} className="slim-scroll max-h-[32vh] overflow-y-auto p-2 space-y-2">
                {rows.map((row, i) => (
                  <div key={row.key}>
                    <div className="flex items-center gap-2">
                      <span className="w-6 shrink-0 text-right text-xs tabular-nums text-slate-500">{i + 1}.</span>
                      <input
                        type="text"
                        value={row.name}
                        aria-label={`Material Name ${i + 1}`}
                        autoFocus={row.key === focusKey}
                        onChange={(e) => {
                          const value = e.target.value;
                          setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, name: value } : r)));
                          clearErrors();
                        }}
                        onKeyDown={(e) => {
                          // Enter moves on to a new name; only the Save button saves
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            insertRows(i, ['']);
                          }
                        }}
                        onPaste={(e) => handlePaste(e, i)}
                        placeholder="e.g. LLDPE Granules, Masterbatch White"
                        className={`w-full bg-white px-3 py-1.5 text-sm rounded-lg border text-slate-900 focus:outline-none focus:ring-2 ${
                          nameErrors[i]
                            ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500'
                            : 'border-slate-300 focus:ring-brand-500/20 focus:border-brand-500'
                        }`}
                      />
                      <button
                        type="button"
                        disabled={rows.length === 1}
                        onClick={() => {
                          setRows((prev) => prev.filter((r) => r.key !== row.key));
                          setFocusKey(null);
                          clearErrors();
                        }}
                        className="p-1.5 rounded-lg text-slate-400 enabled:hover:text-rose-600 enabled:hover:bg-rose-50 disabled:opacity-30 transition enabled:cursor-pointer"
                        title="Remove this name"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {nameErrors[i] && <p className="text-xs text-rose-500 mt-1 ml-8 font-medium">{nameErrors[i]}</p>}
                  </div>
                ))}
              </div>            </div>
          </div>

          {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold text-white bg-brand-700 hover:bg-brand-800 rounded-lg shadow-sm transition cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
