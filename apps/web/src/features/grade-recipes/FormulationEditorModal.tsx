import React, { useState, useEffect, useMemo, useRef } from 'react';
import { GradeRecipe } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import {
  calculateFormulation,
  validateFormulation,
  f1PrefillText,
  formulaNoFor,
  formulaStatusLabel,
  round,
  DEFAULT_STD_BATCH_KG,
  FormulationMaterialInfo
} from '../../lib/formulation';
import { Plus, Trash2, Lock, CheckCircle2, XCircle, AlertTriangle, Copy } from 'lucide-react';

/** Pre-filled lines when an existing quantity recipe is converted to a formulation. */
export interface FormulationSeed {
  gradeId: string;
  f1Pct: number;
  wastagePercent?: number;
  baseBatchQuantity?: number;
  rows: { rawMaterialId: string; pctOfF1: number }[];
}

interface FormulationEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** An existing formulation (edit a Draft/Trial, or view an Approved one and copy it to a new version) */
  recipe: GradeRecipe | null;
  seed?: FormulationSeed | null;
  preselectedGradeId?: string;
}

interface Row {
  id: string;
  rawMaterialId: string;
  pct: string;
  remarks: string;
}

/** A number box must not change when the mouse wheel is turned over it while scrolling the form. */
const blurOnWheel = (e: React.WheelEvent<HTMLInputElement>) => e.currentTarget.blur();

/** Feeder drop-down. One line can be put on F2: that material is the glass fibre of the recipe and takes the whole F2 %. */
const feederSelectCls =
  'h-8 w-[76px] px-2 text-xs font-mono font-semibold text-slate-600 bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500/20 cursor-pointer disabled:cursor-default';

const inputCls =
  'w-full bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg disabled:bg-slate-100 disabled:text-slate-500';
const readonlyCls =
  'w-full px-3 py-2 text-sm rounded-lg border bg-slate-100 text-slate-700 border-slate-200 font-mono cursor-not-allowed';

let rowSeq = 0;
const newRowId = () => `frow-${Date.now()}-${rowSeq++}`;

export const FormulationEditorModal: React.FC<FormulationEditorModalProps> = ({
  isOpen,
  onClose,
  recipe,
  seed,
  preselectedGradeId
}) => {
  const { grades, rawMaterials, recipes, unitsMap, createFormulation, editFormulation } = useErp();
  const { currentUser } = useAuth();
  const perms = PermissionService.getRecipePermission(currentUser.role);

  const [gradeId, setGradeId] = useState('');
  const [f1, setF1] = useState('100');
  const [glassItemId, setGlassItemId] = useState('');
  const [f2RowId, setF2RowId] = useState<string | null>(null); // the line the user put on F2, if any
  // No default values: the document asks for these fields but does not give any
  const [stdBatch, setStdBatch] = useState('');
  // Std output and Expected yield % are entered on the Batch. A recipe that already has them keeps them unchanged on save.
  const [stdOutput, setStdOutput] = useState('');
  const [yieldPct, setYieldPct] = useState('');
  const [wastage, setWastage] = useState('0');
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [copyMode, setCopyMode] = useState(false);

  const status = recipe?.formulaStatus;
  const approvedOrObsolete = status === 'APPROVED' || status === 'OBSOLETE';
  const locked = Boolean(recipe) && approvedOrObsolete && !copyMode;
  // Draft/Trial of an existing formulation is edited in place; everything else saves a new Draft
  const savesInPlace = Boolean(recipe) && !approvedOrObsolete;

  const activeGrades = useMemo(
    () => grades.filter((g) => g.status === 'Active' || g.id === gradeId),
    [grades, gradeId]
  );
  const grade = grades.find((g) => g.id === gradeId);

  // ---- initialise ----
  useEffect(() => {
    if (!isOpen) return;
    setCopyMode(false);
    setF2RowId(null);
    if (recipe) {
      setGradeId(recipe.gradeId);
      setF1(String(recipe.f1Pct ?? 100));
      setGlassItemId(recipe.glassItemId || '');
      setStdBatch(recipe.stdBatchKg !== undefined ? String(recipe.stdBatchKg) : '');
      setStdOutput(recipe.stdOutputKgHr !== undefined && recipe.stdOutputKgHr !== null ? String(recipe.stdOutputKgHr) : '');
      setYieldPct(recipe.expectedYieldPct !== undefined && recipe.expectedYieldPct !== null ? String(recipe.expectedYieldPct) : '');
      setWastage(String(recipe.wastagePercent ?? 0));
      setReason(recipe.reasonForChange || '');
      setRemarks(recipe.remarks || '');
      setRows(
        recipe.items
          .filter((it) => it.feeder !== 'F2')
          .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))
          .map((it) => ({
            id: it.id || newRowId(),
            rawMaterialId: it.rawMaterialId,
            pct: it.pctOfF1 !== undefined ? String(it.pctOfF1) : '',
            remarks: it.remarks || ''
          }))
      );
    } else if (seed) {
      const g = grades.find((x) => x.id === seed.gradeId);
      setGradeId(seed.gradeId);
      setF1(String(seed.f1Pct));
      setGlassItemId(rawMaterials.find((m) => m.itemType === 'GLASS_FIBRE' && m.status === 'Active')?.id || '');
      setStdBatch(seed.baseBatchQuantity !== undefined ? String(seed.baseBatchQuantity) : '');
      setStdOutput('');
      setYieldPct('');
      setWastage(String(seed.wastagePercent ?? 0));
      setReason('Converted from the quantity recipe to an F1/F2 formulation');
      setRemarks(g ? `Converted from the quantity recipe of ${g.code}.` : '');
      setRows(seed.rows.map((r) => ({ id: newRowId(), rawMaterialId: r.rawMaterialId, pct: String(r.pctOfF1), remarks: '' })));
    } else {
      const g = (preselectedGradeId && grades.find((x) => x.id === preselectedGradeId)) || grades.find((x) => x.status === 'Active');
      setGradeId(g?.id || '');
      setF1(f1PrefillText(g?.fillerPercent));
      setGlassItemId(rawMaterials.find((m) => m.itemType === 'GLASS_FIBRE' && m.status === 'Active')?.id || '');
      setStdBatch('');
      setStdOutput('');
      setYieldPct('');
      setWastage('0');
      setReason('');
      setRemarks('');
      setRows([{ id: newRowId(), rawMaterialId: '', pct: '', remarks: '' }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, recipe, seed, preselectedGradeId]);

  // choosing a grade in create mode sets the default F1 % from the grade's Filler %
  const handleGradeChange = (id: string) => {
    setGradeId(id);
    if (!recipe) setF1(f1PrefillText(grades.find((g) => g.id === id)?.fillerPercent));
  };

  // ---- version / numbers ----
  const versionNo = useMemo(() => {
    if (savesInPlace && recipe) return parseInt(recipe.version.replace(/\D/g, ''), 10) || 1;
    const nums = recipes
      .filter((r) => r.gradeId === gradeId)
      .map((r) => {
        const m = r.version.match(/^V(\d+)$/i);
        return m ? parseInt(m[1], 10) : 0;
      });
    return (nums.length > 0 ? Math.max(...nums) : 0) + 1;
  }, [savesInPlace, recipe, recipes, gradeId]);

  const formulaNo = savesInPlace && recipe?.formulaNo ? recipe.formulaNo : formulaNoFor(grade?.code || '—', versionNo);

  // ---- live calculation ----
  const f1Num = f1.trim() === '' ? NaN : Number(f1);
  const batchOk = Number(stdBatch) > 0;
  const batchNum = batchOk ? Number(stdBatch) : DEFAULT_STD_BATCH_KG; // only used to keep the maths running; kg are hidden until a batch size is entered
  const parsedRows = rows.map((r, i) => ({
    ...r,
    lineNo: i + 1,
    pctNum: r.pct.trim() === '' || Number.isNaN(Number(r.pct)) ? null : Number(r.pct)
  }));
  const f1Rows = parsedRows.filter((r) => r.id !== f2RowId);

  const calc = useMemo(
    () =>
      calculateFormulation(
        f1Rows.filter((r) => r.rawMaterialId).map((r) => ({ itemId: r.rawMaterialId, pctOfF1: r.pctNum ?? 0 })),
        Number.isNaN(f1Num) ? 0 : f1Num,
        batchNum,
        glassItemId || undefined
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, f1, batchNum, glassItemId, f2RowId]
  );
  const lineCalc = (rawMaterialId: string) => calc.lines.find((l) => l.itemId === rawMaterialId && l.feeder === 'F1');
  const glassCalc = calc.lines.find((l) => l.feeder === 'F2');
  const f2Display = Number.isNaN(f1Num) || f1Num < 0 || f1Num > 100 ? '' : String(round(100 - f1Num, 3));

  const materialInfo = useMemo(
    () =>
      new Map<string, FormulationMaterialInfo>(
        rawMaterials.map((m) => [m.id, { name: m.name, status: m.status, itemType: m.itemType }])
      ),
    [rawMaterials]
  );
  const validation = useMemo(
    () =>
      validateFormulation(
        {
          f1Pct: Number.isNaN(f1Num) ? null : f1Num,
          glassItemId: glassItemId || undefined,
          lines: f1Rows.map((r) => ({ rawMaterialId: r.rawMaterialId, pctOfF1: r.pctNum, lineNo: r.lineNo })),
          versionNo,
          reasonForChange: reason,
          fillerPercent: grade?.fillerPercent
        },
        materialInfo
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [f1, glassItemId, f2RowId, rows, versionNo, reason, grade, materialInfo]
  );
  const headerIssues: string[] = [];
  if (!batchOk) headerIssues.push('Enter the Base Batch Quantity.');
  const blockingErrors = [...validation.inputErrors, ...headerIssues];
  const approvalIssues = [...blockingErrors, ...validation.submitErrors];

  // ---- options ----
  const f1Materials = rawMaterials.filter((m) => m.status === 'Active' && m.itemType !== 'GLASS_FIBRE');
  const glassMaterials = rawMaterials.filter((m) => m.id === glassItemId || (m.itemType === 'GLASS_FIBRE' && m.status === 'Active'));
  const optionLabel = (id: string) => {
    const m = rawMaterials.find((x) => x.id === id);
    return m ? `${m.code} – ${m.name}` : '';
  };
  const unitOf = (id: string) => {
    const m = rawMaterials.find((x) => x.id === id);
    return m ? unitsMap.get(m.unitId)?.shortCode || '' : '';
  };

  // Percentage of Batch (% of total) can be typed too: it is turned back into the line's % of F1 (= typed % x 100 / F1 %).
  // While a value is being typed it is kept as typed, so the box is not rewritten under the cursor.
  const [totalDraft, setTotalDraft] = useState<Record<string, string>>({});
  const canTypeTotal = !locked && !Number.isNaN(f1Num) && f1Num > 0;
  /**
   * The typed Percentage of Batch stays on screen while it still matches the line's % of F1 (so 0.2 does not turn into 0.201 when
   * the box loses focus: % of F1 keeps 3 decimals). It is replaced by the calculated value as soon as % of F1 or F1 % changes.
   */
  const totalShown = (rowId: string, pct: string, calculated: string): string => {
    const draft = totalDraft[rowId];
    if (draft === undefined || !canTypeTotal) return calculated;
    const t = parseFloat(draft);
    return Number.isFinite(t) && String(round((t * 100) / f1Num, 3)) === pct ? draft : calculated;
  };
  const handleTotalChange = (rowId: string, text: string) => {
    setTotalDraft((prev) => ({ ...prev, [rowId]: text }));
    if (!canTypeTotal) return;
    const t = parseFloat(text);
    setRow(rowId, { pct: text.trim() === '' || !Number.isFinite(t) || t < 0 ? '' : String(round((t * 100) / f1Num, 3)) });
  };

  const setRow = (id: string, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  // After "Add Row" the table scrolls to the new line; the title bar with the button stays in view for the next one
  const tableBoxRef = useRef<HTMLDivElement>(null);
  const addRowRef = useRef<HTMLDivElement>(null);
  const justAdded = useRef(false);
  const handleAddRow = () => {
    justAdded.current = true;
    setRows((prev) => [...prev, { id: newRowId(), rawMaterialId: '', pct: '', remarks: '' }]);
  };
  useEffect(() => {
    if (!justAdded.current) return;
    justAdded.current = false;
    const box = tableBoxRef.current;
    if (box) box.scrollTop = box.scrollHeight;
    addRowRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [rows.length]);

  const changeFeeder = (row: Row, feeder: 'F1' | 'F2') => {
    if (feeder === 'F2') {
      const item = row.rawMaterialId || glassItemId;
      setF2RowId(row.id);
      setGlassItemId(item);
      setRow(row.id, { rawMaterialId: item, pct: '' });
    } else {
      setF2RowId(null);
      setGlassItemId('');
    }
  };
  const changeRowItem = (rowId: string, itemId: string) => {
    setRow(rowId, { rawMaterialId: itemId });
    if (rowId === f2RowId) setGlassItemId(itemId);
  };
  const changeGlassItem = (itemId: string) => {
    setGlassItemId(itemId);
    if (f2RowId) setRow(f2RowId, { rawMaterialId: itemId });
  };

  const f1PctSafe = Number.isNaN(f1Num) ? 0 : Math.min(Math.max(f1Num, 0), 100);

  const handleSave = () => {
    const data = {
      gradeId,
      f1Pct: f1Num,
      glassItemId: glassItemId || undefined,
      stdBatchKg: Number(stdBatch),
      stdOutputKgHr: stdOutput.trim() === '' ? undefined : Number(stdOutput),
      expectedYieldPct: yieldPct.trim() === '' ? undefined : Number(yieldPct),
      wastagePercent: wastage.trim() === '' ? 0 : Number(wastage),
      reasonForChange: reason.trim() || undefined,
      remarks: remarks.trim() || undefined,
      lines: f1Rows
        .filter((r) => r.rawMaterialId)
        .map((r) => ({ rawMaterialId: r.rawMaterialId, pctOfF1: r.pctNum, remarks: r.remarks.trim() || undefined }))
    };
    const res = savesInPlace && recipe ? editFormulation(recipe.id, data) : createFormulation(data);
    if (res.success) onClose();
  };

  const title = recipe
    ? locked
      ? `Formulation ${recipe.formulaNo || recipe.id}`
      : copyMode
        ? `Copy ${recipe.formulaNo || recipe.id} to a new version`
        : `Edit Formulation ${recipe.formulaNo || recipe.id}`
    : seed
      ? 'Convert to Formulation (F1/F2)'
      : 'Create Recipe (F1/F2)';

  const noteFor = (ok: boolean) =>
    ok ? <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-label="ok" /> : <XCircle className="w-4 h-4 text-rose-600" aria-label="error" />;

  const sumOk = Math.abs(calc.sumPctOfF1 - 100) <= 0.001;
  const f1BarOk = !Number.isNaN(f1Num) && f1Num >= 0 && f1Num <= 100;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={
        locked
          ? 'An approved formulation is locked. Use "Copy to new version" to change it; the new version needs approval again.'
          : 'Enter only F1 %. F2 % (glass fibre) is calculated as 100 − F1 % and every line recalculates.'
      }
      maxWidth="5xl"
    >
      <div className="space-y-5" data-testid="formulation-editor">
        {/* A. Header (same fields as the original Create Recipe, plus the F1/F2 fields) */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          <div className="pb-2 border-b border-slate-200 text-xs font-bold text-slate-700 uppercase tracking-wider">
            A. Recipe Header
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Recipe ID</label>
              <div className="relative">
                <input type="text" readOnly disabled value={formulaNo} aria-label="Recipe ID" className={`${readonlyCls} pl-8 font-bold`} />
                <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Version</label>
              <input
                type="text"
                readOnly
                disabled
                aria-label="Version"
                value={`V${String(versionNo).padStart(2, '0')} · ${recipe && !copyMode ? formulaStatusLabel(status) : 'Draft'}`}
                className={readonlyCls}
              />
            </div>
            <div>
              <SearchableSelect
                label="Grade"
                required
                disabled={Boolean(recipe) || locked}
                options={activeGrades.map((g) => ({
                  value: g.id,
                  label: `${g.code} - ${g.name}`,
                  sublabel: g.fillerPercent !== undefined ? `Filler ${g.fillerPercent}%` : 'No filler % set'
                }))}
                value={gradeId}
                onChange={handleGradeChange}
                placeholder="Searchable dropdown of Active Grades..."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Base Batch Quantity <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                onWheel={blurOnWheel}
                step="any"
                min="0.001"
                aria-label="Base Batch Quantity"
                value={stdBatch}
                disabled={locked}
                onChange={(e) => setStdBatch(e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Base Batch Unit <span className="text-rose-500">*</span>
              </label>
              <input type="text" readOnly disabled aria-label="Base Batch Unit" value="KG (Weight)" className={`${readonlyCls} font-sans`} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Process Loss / Wastage %</label>
              <div className="relative">
                <input
                  type="number"
                onWheel={blurOnWheel}
                  step="any"
                  min="0"
                  max="100"
                  aria-label="Process Loss / Wastage %"
                  value={wastage}
                  disabled={locked}
                  onChange={(e) => setWastage(e.target.value)}
                  className={`${inputCls} font-mono pr-8`}
                />
                <span className="absolute right-3 top-2.5 text-xs font-semibold text-slate-400 pointer-events-none">%</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Remarks</label>
            <input
              type="text"
              aria-label="Remarks"
              value={remarks}
              disabled={locked}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional notes about the recipe..."
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                F1 % <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                onWheel={blurOnWheel}
                step="0.001"
                min="0"
                max="100"
                aria-label="F1 %"
                value={f1}
                disabled={locked}
                onChange={(e) => setF1(e.target.value)}
                className={`${inputCls} font-mono font-bold ${validation.inputErrors.some((x) => x.startsWith('F1') || x.startsWith('Use up')) ? 'border-rose-400' : ''}`}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">F2 % (glass)</label>
              <input type="text" readOnly disabled aria-label="F2 %" value={f2Display} className={`${readonlyCls} font-bold`} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Glass fibre item</label>
              <select
                aria-label="Glass fibre item"
                value={glassItemId}
                disabled={locked}
                onChange={(e) => changeGlassItem(e.target.value)}
                className={inputCls}
              >
                <option value="">{glassMaterials.length === 0 ? 'No Glass Fibre item marked yet' : 'Select glass fibre item...'}</option>
                {glassMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} – {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {calc.noGlass && !Number.isNaN(f1Num) && (
            <p className="text-xs font-semibold text-slate-600" data-testid="no-glass-note">No glass in this grade</p>
          )}
          {!locked && f1.trim() === '' && (
            <p className="text-xs font-medium text-amber-700" data-testid="f1-blank-note">
              Enter the F1 %. This grade has no Filler % (Glass) set, so F1 % is not filled in automatically.
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Reason for change {versionNo > 1 && <span className="text-rose-500">*</span>}
              </label>
              <input
                type="text"
                aria-label="Reason for change"
                value={reason}
                disabled={locked}
                onChange={(e) => setReason(e.target.value)}
                placeholder={versionNo > 1 ? 'Mandatory from version 2' : 'Optional for the first version'}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Prepared by</label>
              <input type="text" readOnly disabled value={recipe?.preparedBy || currentUser.name} className={`${readonlyCls} font-sans`} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Approved by</label>
              <input type="text" readOnly disabled value={recipe?.approvedBy || '—'} className={`${readonlyCls} font-sans`} />
            </div>
          </div>
        </div>

        {/* B. Lines */}
        <div className="space-y-2">
          {/* Title with Add Row on the right, just above the table (not sticky, so it never covers rows) */}
          <div ref={addRowRef} className="flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">B. Raw Material List (one row per material)</span>
            {!locked && (
              <button
                type="button"
                onClick={handleAddRow}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-brand-700 bg-brand-50 border border-brand-200 rounded-lg hover:bg-brand-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
            )}
          </div>

          <div ref={tableBoxRef} className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-sm" data-testid="formulation-lines">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-2 py-2 text-left">#</th>
                  <th className="px-2 py-2 text-left min-w-[220px]">Raw Material *</th>
                  <th className="px-2 py-2 text-center">Feeder</th>
                  <th className="px-2 py-2 text-center">% of F1</th>
                  <th className="px-2 py-2 text-center">Percentage of Batch <span className="font-normal text-slate-400">(% of total)</span></th>
                  <th className="px-2 py-2 text-right">Per 1 kg</th>
                  <th className="px-2 py-2 text-right">Recipe Quantity</th>
                  <th className="px-2 py-2 text-center">Unit *</th>
                  <th className="px-2 py-2 text-left">Remarks</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, idx) => {
                  const isF2 = r.id === f2RowId;
                  const lc = !isF2 && r.rawMaterialId ? lineCalc(r.rawMaterialId) : undefined;
                  const used = new Set(rows.filter((x) => x.id !== r.id).map((x) => x.rawMaterialId));
                  // an F2 line can pick any active material; an F1 line never offers glass fibre
                  const pool = isF2 ? rawMaterials.filter((m) => m.status === 'Active') : f1Materials;
                  const options = pool.filter((m) => !used.has(m.id) || m.id === r.rawMaterialId);
                  // keep an already chosen item visible even if it is no longer selectable
                  if (r.rawMaterialId && !options.some((m) => m.id === r.rawMaterialId)) {
                    const cur = rawMaterials.find((m) => m.id === r.rawMaterialId);
                    if (cur) options.unshift(cur);
                  }
                  return (
                    <tr key={r.id} className="border-t border-slate-100">
                      <td className="px-2 py-1.5 text-slate-500">{idx + 1}</td>
                      <td className="px-2 py-1.5">
                        <SearchableSelect
                          floating
                          ariaLabel={`Line ${idx + 1} item`}
                          options={options.map((m) => ({ value: m.id, label: `${m.code} – ${m.name}` }))}
                          value={r.rawMaterialId}
                          disabled={locked}
                          onChange={(val) => changeRowItem(r.id, val)}
                          placeholder="Search or select item..."
                          className="min-w-[240px]"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <select
                          aria-label={`Line ${idx + 1} Feeder`}
                          value={isF2 ? 'F2' : 'F1'}
                          disabled={locked}
                          onChange={(e) => changeFeeder(r, e.target.value as 'F1' | 'F2')}
                          title={f2RowId && !isF2 ? 'Only one line can be on F2' : 'Choose the feeder for this material'}
                          className={feederSelectCls}
                        >
                          <option value="F1">F1</option>
                          <option value="F2" disabled={Boolean(f2RowId) && !isF2}>
                            F2
                          </option>
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                onWheel={blurOnWheel}
                          step="0.001"
                          min="0"
                          aria-label={`Line ${idx + 1} % of F1`}
                          value={isF2 ? '' : r.pct}
                          placeholder={isF2 ? '—' : undefined}
                          disabled={locked || isF2}
                          onChange={(e) => {
                            setRow(r.id, { pct: e.target.value });
                          }}
                          className={`${inputCls} text-left font-mono w-28 no-spinner`}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                onWheel={blurOnWheel}
                          step="any"
                          min="0"
                          inputMode="decimal"
                          aria-label={`Line ${idx + 1} Percentage of Batch`}
                          data-testid={`line-${idx}-total`}
                          title={canTypeTotal ? 'Type the Percentage of Batch, or the % of F1' : locked ? undefined : 'Enter the F1 % first'}
                          value={isF2 ? (f2Display ? Number(f2Display).toFixed(3) : '') : totalShown(r.id, r.pct, lc && r.pct.trim() !== '' ? lc.pctOfTotal.toFixed(3) : '')}
                          disabled={isF2 || !canTypeTotal || !r.rawMaterialId}
                          onChange={(e) => handleTotalChange(r.id, e.target.value)}
                          className={`${inputCls} text-left font-mono w-28 no-spinner`}
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono text-slate-700">{isF2 ? (f2Display ? (Number(f2Display) / 100).toFixed(4) : '—') : lc && r.pct.trim() !== '' ? lc.qtyPerKg.toFixed(4) : '—'}</td>
                      <td className="px-2 py-1.5 text-right font-mono text-slate-700">{isF2 ? (glassCalc && batchOk ? glassCalc.kgPerBatch.toFixed(3) : '—') : lc && batchOk && r.pct.trim() !== '' ? lc.kgPerBatch.toFixed(3) : '—'}</td>
                      <td className="px-2 py-1.5 text-center text-xs text-slate-600">{unitOf(r.rawMaterialId) || '—'}</td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          aria-label={`Line ${idx + 1} remarks`}
                          value={isF2 ? '' : r.remarks}
                          placeholder={isF2 ? 'Glass fibre (F2)' : undefined}
                          disabled={locked || isF2}
                          maxLength={200}
                          onChange={(e) => setRow(r.id, { remarks: e.target.value })}
                          className={inputCls}
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {!locked && (
                          <button
                            type="button"
                            title="Remove this line"
                            onClick={() => {
                              if (rows.length <= 1) return;
                              if (isF2) changeFeeder(r, 'F1');
                              setRows((prev) => prev.filter((x) => x.id !== r.id));
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {/* Locked glass fibre line on F2, shown while no line above has been put on F2 */}
                {!f2RowId && (
                <tr className="border-t-2 border-slate-200 bg-slate-50/70" data-testid="glass-line">
                  <td className="px-2 py-1.5 text-slate-400">
                    <Lock className="w-3.5 h-3.5" />
                  </td>
                  <td className="px-2 py-1.5 font-semibold text-slate-800">
                    {glassItemId ? optionLabel(glassItemId) : <span className="text-slate-400">Choose F2 on a line, or select the glass fibre item above</span>}
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <select
                      aria-label="Glass fibre line Feeder"
                      value="F2"
                      onChange={() => undefined}
                      title="The glass fibre line is always F2 and cannot be moved to F1."
                      className={feederSelectCls}
                    >
                      <option value="F1" disabled>
                        F1
                      </option>
                      <option value="F2">F2</option>
                    </select>
                  </td>
                  <td className="px-2 py-1.5 text-right text-slate-400">—</td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700" data-testid="glass-total">
                    {glassCalc ? glassCalc.pctOfTotal.toFixed(3) : f2Display ? Number(f2Display).toFixed(3) : '—'}
                  </td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700">
                    {glassCalc ? glassCalc.qtyPerKg.toFixed(4) : f2Display ? (Number(f2Display) / 100).toFixed(4) : '—'}
                  </td>
                  <td className="px-2 py-1.5 text-right font-mono text-slate-700">{glassCalc && batchOk ? glassCalc.kgPerBatch.toFixed(3) : '—'}</td>
                  <td className="px-2 py-1.5 text-center text-xs text-slate-600">{glassItemId ? unitOf(glassItemId) || '—' : '—'}</td>
                  <td className="px-2 py-1.5 text-slate-500 text-xs">Glass fibre (F2), fixed line</td>
                  <td />
                </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* C. Totals bar */}
        <div className="border border-slate-200 rounded-xl overflow-hidden" data-testid="totals-bar">
          <table className="w-full text-sm">
            <thead className="bg-slate-900 text-white text-xs">
              <tr>
                <th className="px-3 py-2 text-left">Row</th>
                <th className="px-3 py-2 text-right">% of F1</th>
                <th className="px-3 py-2 text-right">% of total</th>
                <th className="px-3 py-2 text-right">Per 1 kg</th>
                <th className="px-3 py-2 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              <tr className="border-t border-slate-100">
                <td className="px-3 py-1.5 font-sans font-semibold">F1</td>
                <td className="px-3 py-1.5 text-right" data-testid="bar-f1-of-f1">{calc.sumPctOfF1.toFixed(3)}</td>
                <td className="px-3 py-1.5 text-right" data-testid="bar-f1-total">{f1BarOk ? f1PctSafe.toFixed(3) : '—'}</td>
                <td className="px-3 py-1.5 text-right">{f1BarOk ? (f1PctSafe / 100).toFixed(4) : '—'}</td>
                <td className="px-3 py-1.5 text-center">{noteFor(sumOk && f1BarOk)}</td>
              </tr>
              <tr className="border-t border-slate-100">
                <td className="px-3 py-1.5 font-sans font-semibold">F2 (glass)</td>
                <td className="px-3 py-1.5 text-right text-slate-400">—</td>
                <td className="px-3 py-1.5 text-right" data-testid="bar-f2-total">{f2Display ? Number(f2Display).toFixed(3) : '—'}</td>
                <td className="px-3 py-1.5 text-right">{f2Display ? (Number(f2Display) / 100).toFixed(4) : '—'}</td>
                <td className="px-3 py-1.5 text-center">{noteFor(f1BarOk)}</td>
              </tr>
              <tr className="border-t border-slate-200 bg-slate-50 font-bold">
                <td className="px-3 py-1.5 font-sans">Total</td>
                <td className="px-3 py-1.5 text-right text-slate-400">—</td>
                <td className="px-3 py-1.5 text-right" data-testid="bar-total">{f1BarOk ? '100.000' : '—'}</td>
                <td className="px-3 py-1.5 text-right">{f1BarOk ? '1.0000' : '—'}</td>
                <td className="px-3 py-1.5 text-center">{noteFor(sumOk && f1BarOk)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* D. Preview of the standard batch / output */}
        {f1BarOk && batchOk && (
          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2" data-testid="output-preview">
            Std batch {batchNum} kg → total {calc.totalKgPerBatch.toFixed(3)} kg
          </div>
        )}

        {/* Messages */}
        {validation.warnings.length > 0 && (
          <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900" data-testid="formulation-warnings">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <div>{validation.warnings.map((w) => <div key={w}>{w}</div>)}</div>
          </div>
        )}
        {!locked && approvalIssues.length > 0 && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 space-y-0.5" data-testid="formulation-errors">
            <div className="font-semibold">
              {blockingErrors.length > 0 ? 'Fix before saving:' : 'You can save as a Draft. These must be fixed before Approve:'}
            </div>
            {approvalIssues.map((e) => (
              <div key={e}>• {e}</div>
            ))}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer items-center h-9 px-4 text-sm font-medium rounded-lg"
          >
            {locked ? 'Close' : 'Cancel'}
          </button>
          {locked && status === 'APPROVED' && perms.canCreate && (
            <button
              type="button"
              onClick={() => {
                setCopyMode(true);
                setReason('');
              }}
              className="inline-flex items-center gap-2 text-white bg-brand-700 hover:bg-brand-800 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Copy className="w-4 h-4" /> Copy to new version
            </button>
          )}
          {!locked && (
            <button
              type="button"
              onClick={handleSave}
              disabled={blockingErrors.length > 0 || !gradeId}
              className={`px-5 py-2 text-sm font-semibold text-white rounded-lg ${
                blockingErrors.length > 0 || !gradeId ? 'bg-slate-300 cursor-not-allowed' : 'bg-brand-700 hover:bg-brand-800 cursor-pointer'
              }`}
            >
              Save as Draft
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};
