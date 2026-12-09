import React, { useState, useMemo } from 'react';
import { Modal } from '../../components/ui/Modal';
import { BatchWorkOrder, BatchType, RawMaterial } from '../../types';
import { useErp } from '../../context/ErpContext';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { nextBatchNo } from '../../lib/batchNumber';
import { calculateTotalBatches } from '../../lib/batchSize';
import {
  UnitConversionService,
  calculateBatchLine,
  round3,
  todayLocal,
  formatQuantity
} from '../../lib/domainServices';
import { Factory, AlertCircle, FlaskConical, Save, Plus, Trash2, Lock } from 'lucide-react';
import { recipeFromText, feederOf, feederOutput } from '../../lib/formulation';
import { batchF1Error, recipeAtF1 } from '../../lib/batchFormula';

/** Pre-filled on a new batch; the user can change both. */
const DEFAULT_BATCH_SIZE_KG = 50;
const DEFAULT_STD_OUTPUT_KG_HR = 250;

interface BatchDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  batch?: BatchWorkOrder | null;
  defaultType?: BatchType;
  preselectedSalesOrderId?: string;
  preselectedGradeId?: string;
}

/** One row of the formula as calculated by the system (before the user's changes). */
interface SourceRow {
  rawMaterialId: string;
  recipeQty: number;
  calcRequired: number; // in the material's own unit
  baseFinal: number; // starting Final Required Qty (calculated, or the batch's own saved value when editing)
  baseRemark: string;
}

interface Override {
  finalQty: number;
  remark: string;
}

export const BatchDrawer: React.FC<BatchDrawerProps> = ({
  isOpen,
  onClose,
  batch,
  defaultType = 'Main',
  preselectedSalesOrderId,
  preselectedGradeId
}) => {
  const {
    batches,
    grades,
    recipes,
    customers,
    salesOrders,
    rawMaterials,
    units,
    unitsMap,
    createBatch,
    updateBatch
  } = useErp();

  const isEdit = Boolean(batch);

  const [batchType, setBatchType] = useState<BatchType>(batch?.batchType || defaultType);
  const [gradeId, setGradeId] = useState<string>(batch?.gradeId || preselectedGradeId || '');
  const [salesOrderId, setSalesOrderId] = useState<string>(batch?.salesOrderId || preselectedSalesOrderId || '');
  const [customerId, setCustomerId] = useState<string>(batch?.customerId || '');
  const [requiredQuantity, setRequiredQuantity] = useState<string>(
    batch ? String(batch.requiredQuantity) : ''
  );
  const [qtyUnitId, setQtyUnitId] = useState<string>('');
  // entered in the same unit as the Required Quantity
  // null = not touched: the box shows the saved size, or the default on a new batch
  const [batchSizeInput, setBatchSizeInput] = useState<string | null>(null);
  const [batchDate, setBatchDate] = useState<string>(batch?.batchDate || todayLocal());
  const [plannedStartDate, setPlannedStartDate] = useState<string>(batch?.plannedStartDate || '');
  const [expectedCompletionDate, setExpectedCompletionDate] = useState<string>(batch?.expectedCompletionDate || '');
  const [remarks, setRemarks] = useState<string>(batch?.remarks || '');
  const [error, setError] = useState<string>('');
  // null = not touched: the box shows the value from the batch / recipe
  const [f1Input, setF1Input] = useState<string | null>(null);
  const [stdOutputInput, setStdOutputInput] = useState<string | null>(null);
  const [yieldInput, setYieldInput] = useState<string | null>(null);

  // User changes on top of the system-calculated formula
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  // Trial formula editing: rows the user removed / added by hand
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [addedRows, setAddedRows] = useState<Array<{ rawMaterialId: string; finalQty: number }>>([]);
  const [newMaterialId, setNewMaterialId] = useState<string>('');
  const [newMaterialQty, setNewMaterialQty] = useState<string>('');

  // When opening or changing batch prop
  React.useEffect(() => {
    if (batch) {
      setBatchType(batch.batchType);
      setGradeId(batch.gradeId);
      setSalesOrderId(batch.salesOrderId || '');
      setCustomerId(batch.customerId || '');
      setRequiredQuantity(String(batch.requiredQuantity));
      setBatchDate(batch.batchDate);
      setPlannedStartDate(batch.plannedStartDate || '');
      setExpectedCompletionDate(batch.expectedCompletionDate || '');
      setRemarks(batch.remarks || '');
    } else {
      setBatchType(defaultType);
      const initialGid = preselectedGradeId || '';
      setGradeId(initialGid);
      setSalesOrderId(preselectedSalesOrderId || '');
      setCustomerId('');
      setRequiredQuantity('');
      setBatchDate(todayLocal());
      setPlannedStartDate('');
      setExpectedCompletionDate('');
      setRemarks('');
    }
    setQtyUnitId('');
    setBatchSizeInput(null);
    setF1Input(null);
    setStdOutputInput(null);
    setYieldInput(null);
    setOverrides({});
    setRemovedIds([]);
    setAddedRows([]);
    setNewMaterialId('');
    setNewMaterialQty('');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch, isOpen, defaultType, preselectedSalesOrderId, preselectedGradeId]);

  // Derived auto-generated fields
  const batchNoPreview = useMemo(() => {
    if (batch?.batchNo) return batch.batchNo;
    return nextBatchNo(batches.map((b) => b.batchNo), batchDate);
  }, [batch, batches, batchDate]);

  const previousTrials = useMemo(
    () =>
      batches
        .filter((b) => b.gradeId === gradeId && b.batchType === 'Trial' && b.trialVersion)
        .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)),
    [batches, gradeId]
  );

  const trialVersionPreview = useMemo(() => {
    if (batch?.trialVersion) return batch.trialVersion;
    if (batchType !== 'Trial') return '–';
    if (!gradeId) return 'T1';
    const nums = previousTrials.map((b) => {
      const match = b.trialVersion?.match(/^T(\d+)$/i);
      return match ? parseInt(match[1], 10) : 0;
    });
    return `T${(nums.length > 0 ? Math.max(...nums) : 0) + 1}`;
  }, [batch, batchType, gradeId, previousTrials]);

  // Selected Grade & Active Recipe
  const selectedGrade = grades.find((g) => g.id === gradeId);
  const activeRecipe = recipes.find((r) => r.gradeId === gradeId && r.status === 'Active');
  const gradeUnitObj = unitsMap.get(selectedGrade?.unitId || '');
  const gradeUnit = gradeUnitObj?.shortCode || 'KG';

  // Required Quantity can be entered in any unit of the Grade's family and is saved in the Grade unit (7.4)
  const unitChoices = units.filter(
    (u) => u.status === 'Active' && gradeUnitObj && u.family === gradeUnitObj.family
  );
  const enteredUnit = unitsMap.get(qtyUnitId) || gradeUnitObj;
  const enteredQty = parseFloat(requiredQuantity) || 0;
  const numReqQty = useMemo(() => {
    if (!enteredUnit || !gradeUnitObj || enteredQty <= 0) return enteredQty;
    return round3(UnitConversionService.convert(enteredQty, enteredUnit, gradeUnitObj));
  }, [enteredQty, enteredUnit, gradeUnitObj]);

  // Batch Size and Total Batches. A batch saved before Batch Size existed may be edited without one.
  const batchSizeRequired = !isEdit || Boolean(batch?.batchSize);
  // The default is a weight: shown in the selected unit, and left empty for a Grade not measured by weight
  const defaultBatchSizeText = (() => {
    if (isEdit) return batch?.batchSize ? String(batch.batchSize) : '';
    const kg = units.find((u) => u.shortCode.toUpperCase() === 'KG');
    if (!kg || !enteredUnit) return String(DEFAULT_BATCH_SIZE_KG);
    if (enteredUnit.family !== kg.family) return '';
    return String(round3(UnitConversionService.convert(DEFAULT_BATCH_SIZE_KG, kg, enteredUnit)));
  })();
  const batchSizeText = batchSizeInput ?? defaultBatchSizeText;
  const hasBatchSize = batchSizeText.trim() !== '';
  const numBatchSize = useMemo(() => {
    const entered = Number(batchSizeText);
    if (!enteredUnit || !gradeUnitObj || !(entered > 0)) return entered;
    // not rounded here, so a size finer than 3 decimals is reported instead of silently changed
    return UnitConversionService.convert(entered, enteredUnit, gradeUnitObj);
  }, [batchSizeText, enteredUnit, gradeUnitObj]);
  const batchCount = hasBatchSize && numReqQty > 0 ? calculateTotalBatches(numReqQty, numBatchSize, gradeUnit) : null;

  // Recipe ID / Version display
  const recipeDisplayInfo = useMemo(() => {
    if (isEdit && batch?.recipeVersion) return batch.recipeVersion;
    if (batchType === 'Main') {
      if (activeRecipe) {
        return `${activeRecipe.id} (Version ${activeRecipe.version}) - Active`;
      }
      return 'No Active recipe found';
    }
    if (activeRecipe) {
      return `Copied from Active recipe (${activeRecipe.id} ${activeRecipe.version})`;
    }
    if (previousTrials.length > 0 && previousTrials[0].rawMaterials.length > 0) {
      return `Copied from Trial ${previousTrials[0].trialVersion || 'T1'}`;
    }
    return 'New formula';
  }, [isEdit, batch, batchType, activeRecipe, previousTrials]);

  // The formulation behind this batch: gives Std output, Expected yield % and the F1 / F2 feeder of each material
  const formulaRecipe = isEdit ? recipeFromText(recipes, batch?.recipeVersion) : activeRecipe;

  // F1 % comes from the recipe and can be changed while creating the batch. F2 = 100 - F1.
  const hasF1F2 = formulaRecipe?.formulaType === 'F1F2';
  const defaultF1 = batch?.f1Pct ?? formulaRecipe?.f1Pct ?? 100;
  const f1Text = f1Input ?? String(defaultF1);
  const f1Value = f1Text.trim() === '' ? NaN : Number(f1Text);
  const f1Problem = hasF1F2 && !isEdit && formulaRecipe ? batchF1Error(formulaRecipe, f1Value) : '';
  const batchF1 = isEdit || f1Problem ? defaultF1 : f1Value;
  const f2Text = !hasF1F2 || f1Problem ? '' : String(round3(100 - batchF1));
  // The Active recipe's lines at this batch's F1 % (the recipe object itself when F1 % is unchanged)
  const formulaAtF1 = useMemo(
    () => (activeRecipe && !f1Problem && !isEdit ? recipeAtF1(activeRecipe, batchF1, unitsMap) : activeRecipe),
    [activeRecipe, f1Problem, isEdit, batchF1, unitsMap]
  );

  const defaultStdOutput = batch?.stdOutputKgHr ?? formulaRecipe?.stdOutputKgHr ?? null;
  const defaultYield = batch?.expectedYieldPct ?? formulaRecipe?.expectedYieldPct ?? null;
  // A new batch whose recipe has no Std output starts at the default, which is then saved on the batch
  const prefillStdOutput = defaultStdOutput ?? (isEdit ? null : DEFAULT_STD_OUTPUT_KG_HR);
  const stdOutputText = stdOutputInput ?? (prefillStdOutput === null ? '' : String(prefillStdOutput));
  const yieldText = yieldInput ?? (defaultYield === null ? '' : String(defaultYield));

  // If a sales order is picked, auto-fill Customer and match Grade
  const handleSalesOrderChange = (soId: string) => {
    setSalesOrderId(soId);
    if (soId && soId !== 'NONE') {
      const so = salesOrders.find((s) => s.id === soId);
      if (so) {
        setCustomerId(so.customerId);
        const matchItem = so.items.find((i) => i.gradeId === gradeId) || so.items[0];
        if (matchItem) {
          if (matchItem.gradeId !== gradeId) setGradeId(matchItem.gradeId);
          // default to what is still un-batched (batching the whole pending quantity again would double it)
          const notYetBatched = Math.max(0, round3(matchItem.orderedQty - (matchItem.batchQty || 0)));
          const suggested =
            notYetBatched > 0 ? notYetBatched : matchItem.pendingQty > 0 ? matchItem.pendingQty : matchItem.orderedQty;
          setRequiredQuantity(String(suggested));
          setQtyUnitId('');
        }
      }
    }
  };

  // Grade options
  const gradeOptions = grades
    .filter((g) => (isEdit ? true : g.status === 'Active'))
    .map((g) => ({
      value: g.id,
      label: `${g.name} (${g.code})`,
      sublabel: `Active Recipe: ${recipes.some((r) => r.gradeId === g.id && r.status === 'Active') ? 'Yes' : 'No'}`
    }));

  // Customer options (Optional, defaults to General Stock)
  const customerOptions = [
    { value: 'GENERAL_STOCK', label: 'General Stock (No Customer Assigned)' },
    ...customers
      .filter((c) => (isEdit ? true : c.status === 'Active'))
      .map((c) => ({
        value: c.id,
        label: c.name,
        sublabel: `Code: ${c.code}`
      }))
  ];

  // Sales Order options: open orders (not Completed / Cancelled) of the customer that contain this grade
  const salesOrderOptions = [
    { value: 'NONE', label: 'None (Direct Production / General Stock)' },
    ...salesOrders
      .filter((s) => {
        if (s.id === salesOrderId) return true;
        if (s.status === 'Completed' || s.status === 'Cancelled') return false;
        if (customerId && customerId !== 'GENERAL_STOCK' && s.customerId !== customerId) return false;
        if (gradeId && !s.items.some((i) => i.gradeId === gradeId)) return false;
        return true;
      })
      .map((s) => {
        const item = s.items.find((i) => i.gradeId === gradeId);
        return {
          value: s.id,
          label: `${s.salesOrderNo} – ${s.customerName}`,
          sublabel: `Delivery: ${s.deliveryDate} | Pending: ${item ? `${item.pendingQty} ${gradeUnit}` : 'N/A'}`
        };
      })
  ];

  // ---- Formula: system-calculated source rows (VM-036 Section 7.4 B) -----------------------------
  const { sourceRows, unitError } = useMemo((): { sourceRows: SourceRow[]; unitError: string } => {
    if (numReqQty <= 0 || !gradeUnitObj) return { sourceRows: [], unitError: '' };

    // Editing: the batch's own (locked) formula, rescaled in proportion to the new Required Quantity
    if (isEdit && batch) {
      const scale = batch.requiredQuantity > 0 ? numReqQty / batch.requiredQuantity : 1;
      return {
        unitError: '',
        sourceRows: batch.rawMaterials.map((rm) => ({
          rawMaterialId: rm.rawMaterialId,
          recipeQty: rm.recipeQty,
          calcRequired: round3(rm.requiredQty * scale),
          baseFinal: round3(rm.finalRequiredQty * scale),
          baseRemark: rm.changeRemark || ''
        }))
      };
    }

    if (activeRecipe && formulaAtF1) {
      // an unusable F1 % shows no quantities, only the reason
      if (f1Problem) return { sourceRows: [], unitError: f1Problem };
      const baseUnit = unitsMap.get(activeRecipe.baseBatchUnitId) || gradeUnitObj;
      const rows: SourceRow[] = [];
      try {
        for (const item of formulaAtF1.items) {
          const rm = rawMaterials.find((m) => m.id === item.rawMaterialId);
          if (!rm) continue;
          const itemUnit = unitsMap.get(item.unitId) || baseUnit;
          const matUnit = unitsMap.get(rm.unitId) || itemUnit;
          const line = calculateBatchLine({
            baseBatchQuantity: activeRecipe.baseBatchQuantity,
            baseBatchUnit: baseUnit,
            requiredGradeQty: numReqQty,
            requiredGradeUnit: gradeUnitObj,
            recipeItemQty: item.quantity,
            recipeItemUnit: itemUnit,
            materialUnit: matUnit,
            wastagePercent: activeRecipe.wastagePercent || 0
          });
          const calc = round3(line.requiredInMaterialUnit);
          rows.push({ rawMaterialId: rm.id, recipeQty: item.quantity, calcRequired: calc, baseFinal: calc, baseRemark: '' });
        }
      } catch (err: any) {
        return { sourceRows: [], unitError: err?.message || 'Recipe units cannot be converted.' };
      }
      return { sourceRows: rows, unitError: '' };
    }

    // No Active recipe: a Trial starts from the previous Trial of the grade (VM-036 Section 7.5 step 2)
    if (batchType === 'Trial' && previousTrials.length > 0) {
      const prev = previousTrials[0];
      const factor = prev.requiredQuantity > 0 ? numReqQty / prev.requiredQuantity : 1;
      return {
        unitError: '',
        sourceRows: prev.rawMaterials.map((rm) => {
          const calc = round3(rm.finalRequiredQty * factor);
          return { rawMaterialId: rm.rawMaterialId, recipeQty: 0, calcRequired: calc, baseFinal: calc, baseRemark: '' };
        })
      };
    }

    return { sourceRows: [], unitError: '' };
  }, [numReqQty, gradeUnitObj, isEdit, batch, activeRecipe, formulaAtF1, f1Problem, unitsMap, rawMaterials, batchType, previousTrials]);

  const isTrialFormulaEditable = batchType === 'Trial';
  const ownReservation = (rmId: string) =>
    isEdit && batch?.status === 'Planned'
      ? batch.rawMaterials.find((r) => r.rawMaterialId === rmId)?.finalRequiredQty || 0
      : 0;

  // Rows as shown / saved: source rows + the user's changes (+ rows added / removed by hand for a Trial)
  const displayRows = useMemo(() => {
    const rows: Array<{
      rawMaterialId: string;
      rm?: RawMaterial;
      unit: string;
      recipeQty: number;
      calcRequired: number;
      finalQty: number;
      remark: string;
      isAdded: boolean;
      isSufficient: boolean;
      shortage: number;
      availableStock: number;
      pctOfBatch: string;
      issuedQty: number;
      balanceToIssue: number;
    }> = [];

    const push = (src: SourceRow | null, rawMaterialId: string, addedQty?: number) => {
      const rm = rawMaterials.find((m) => m.id === rawMaterialId);
      const matUnit = unitsMap.get(rm?.unitId || '');
      const o = overrides[rawMaterialId];
      const finalQty = src ? (o ? o.finalQty : src.baseFinal) : (o ? o.finalQty : addedQty || 0);
      const remark = src ? (o ? o.remark : src.baseRemark) : '';
      const avail = rm ? rm.availableStock - rm.reservedQty + ownReservation(rawMaterialId) : 0;
      const isSufficient = avail >= finalQty;
      const shortage = isSufficient ? 0 : round3(finalQty - avail);

      let pct = '–';
      if (numReqQty > 0) {
        let inGradeUnit = finalQty;
        if (matUnit && gradeUnitObj && matUnit.family === gradeUnitObj.family) {
          inGradeUnit = UnitConversionService.convert(finalQty, matUnit, gradeUnitObj);
        }
        pct = ((inGradeUnit / numReqQty) * 100).toFixed(2) + '%';
      }

      const issuedQty = batch
        ? batch.materialIssues.filter((mi) => mi.rawMaterialId === rawMaterialId).reduce((acc, c) => acc + c.issueQty, 0)
        : 0;

      rows.push({
        rawMaterialId,
        rm,
        unit: matUnit?.shortCode || 'KG',
        recipeQty: src?.recipeQty || 0,
        calcRequired: src ? src.calcRequired : finalQty,
        finalQty,
        remark,
        isAdded: !src,
        isSufficient,
        shortage,
        availableStock: Math.max(0, avail),
        pctOfBatch: pct,
        issuedQty,
        balanceToIssue: Math.max(0, round3(finalQty - issuedQty))
      });
    };

    sourceRows.forEach((src) => {
      if (isTrialFormulaEditable && removedIds.includes(src.rawMaterialId)) return;
      push(src, src.rawMaterialId);
    });
    if (isTrialFormulaEditable) {
      addedRows.forEach((a) => {
        if (!sourceRows.some((s) => s.rawMaterialId === a.rawMaterialId)) push(null, a.rawMaterialId, a.finalQty);
      });
    }
    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceRows, overrides, removedIds, addedRows, isTrialFormulaEditable, rawMaterials, unitsMap, numReqQty, gradeUnitObj, batch]);

  const setOverride = (rmId: string, patch: Partial<Override>, row: { finalQty: number; remark: string }) => {
    setOverrides((prev) => ({
      ...prev,
      [rmId]: { ...(prev[rmId] || { finalQty: row.finalQty, remark: row.remark }), ...patch }
    }));
  };

  const availableToAdd = rawMaterials.filter(
    (m) => m.status === 'Active' && !displayRows.some((r) => r.rawMaterialId === m.id)
  );

  const handleAddMaterial = () => {
    const qty = parseFloat(newMaterialQty);
    if (!newMaterialId) {
      setError('Select a raw material to add to the trial formula.');
      return;
    }
    if (isNaN(qty) || qty <= 0) {
      setError('Enter a quantity greater than zero for the added raw material.');
      return;
    }
    setError('');
    setRemovedIds((prev) => prev.filter((id) => id !== newMaterialId));
    setAddedRows((prev) => [...prev.filter((a) => a.rawMaterialId !== newMaterialId), { rawMaterialId: newMaterialId, finalQty: qty }]);
    setOverrides((prev) => ({ ...prev, [newMaterialId]: { finalQty: qty, remark: '' } }));
    setNewMaterialId('');
    setNewMaterialQty('');
  };

  const handleRemoveRow = (rmId: string, isAdded: boolean) => {
    if (isAdded) {
      setAddedRows((prev) => prev.filter((a) => a.rawMaterialId !== rmId));
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[rmId];
        return next;
      });
    } else {
      setRemovedIds((prev) => [...prev, rmId]);
    }
  };

  const handleSubmit = (actionStatus: 'Draft' | 'Planned') => {
    setError('');

    if (!gradeId) {
      setError('Please select an Active Grade.');
      return;
    }

    if (numReqQty <= 0) {
      setError('Required quantity must be a positive number greater than zero.');
      return;
    }

    if (!hasBatchSize && batchSizeRequired) {
      setError('Please enter the Batch Size.');
      return;
    }

    if (batchCount?.error) {
      setError(batchCount.error);
      return;
    }
    // rounding only removes unit conversion noise: the size was checked above
    const batchSizeValue = hasBatchSize ? { batchSize: round3(numBatchSize) } : {};

    if (f1Problem) {
      setError(f1Problem);
      return;
    }

    if (unitError) {
      setError(unitError);
      return;
    }

    if (batchType === 'Main' && !activeRecipe && !isEdit) {
      setError(`Cannot create Main Batch: Grade "${selectedGrade?.name}" does not have an Active recipe.`);
      return;
    }

    if (plannedStartDate && expectedCompletionDate && expectedCompletionDate < plannedStartDate) {
      setError('Expected Completion Date cannot be earlier than Planned Start Date.');
      return;
    }

    if (displayRows.length === 0) {
      setError(
        batchType === 'Trial'
          ? 'Add at least one raw material to the trial formula.'
          : 'The batch has no raw materials. Check the recipe of the Grade.'
      );
      return;
    }

    const stdOutputValue = stdOutputText.trim() === '' ? null : Number(stdOutputText);
    const yieldValue = yieldText.trim() === '' ? null : Number(yieldText);
    if (stdOutputValue !== null && !(stdOutputValue >= 0)) {
      setError('Std output cannot be negative.');
      return;
    }
    if (yieldValue !== null && !(yieldValue >= 0 && yieldValue <= 100)) {
      setError('Expected yield % must be between 0 and 100.');
      return;
    }
    // only a changed value is saved on the batch
    const batchRunValues = {
      ...(stdOutputValue !== defaultStdOutput ? { stdOutputKgHr: stdOutputValue } : {}),
      ...(yieldValue !== defaultYield ? { expectedYieldPct: yieldValue } : {})
    };

    // Check mandatory change remark if final quantity differs from calculated
    for (const row of displayRows) {
      if (!row.isAdded && Math.abs(row.finalQty - row.calcRequired) > 0.0005 && !row.remark.trim()) {
        setError(`A remark is mandatory when changing Final Required Qty for ${row.rm?.name || 'a material'}.`);
        return;
      }
      if (isNaN(row.finalQty) || row.finalQty < 0) {
        setError(`Final Required Qty for ${row.rm?.name || 'a material'} must be zero or more.`);
        return;
      }
    }

    // Trial: the rows ARE the formula. Main: only the changed rows are sent as overrides.
    const customRawMaterials =
      batchType === 'Trial'
        ? displayRows.map((r) => ({
            rawMaterialId: r.rawMaterialId,
            finalRequiredQty: r.finalQty,
            changeRemark: r.remark.trim() || undefined
          }))
        : displayRows
            .filter((r) => Math.abs(r.finalQty - r.calcRequired) > 0.0005)
            .map((r) => ({
              rawMaterialId: r.rawMaterialId,
              finalRequiredQty: r.finalQty,
              changeRemark: r.remark.trim() || undefined
            }));

    const actualCustomerId = customerId && customerId !== 'GENERAL_STOCK' ? customerId : undefined;
    const actualSalesOrderId = salesOrderId && salesOrderId !== 'NONE' ? salesOrderId : undefined;

    if (isEdit && batch) {
      const res = updateBatch(batch.id, {
        ...batchRunValues,
        ...batchSizeValue,
        batchDate,
        requiredQuantity: numReqQty,
        plannedStartDate: plannedStartDate || undefined,
        expectedCompletionDate: expectedCompletionDate || undefined,
        remarks: remarks.trim() || undefined,
        replaceFormula: batchType === 'Trial',
        customRawMaterials
      });
      if (res.success) onClose();
    } else {
      const res = createBatch({
        ...batchRunValues,
        ...batchSizeValue,
        ...(hasF1F2 && batchF1 !== formulaRecipe?.f1Pct ? { f1Pct: batchF1 } : {}),
        batchDate,
        batchType,
        gradeId,
        customerId: actualCustomerId,
        salesOrderId: actualSalesOrderId,
        requiredQuantity: numReqQty,
        plannedStartDate: plannedStartDate || undefined,
        expectedCompletionDate: expectedCompletionDate || undefined,
        remarks: remarks.trim() || undefined,
        status: actionStatus,
        replaceFormula: batchType === 'Trial',
        customRawMaterials
      });
      if (res.success) onClose();
    }
  };

  const scalingFactorText = (() => {
    if (!activeRecipe || !gradeUnitObj || numReqQty <= 0 || isEdit) return null;
    const baseUnit = unitsMap.get(activeRecipe.baseBatchUnitId) || gradeUnitObj;
    try {
      const inBase = UnitConversionService.convert(numReqQty, gradeUnitObj, baseUnit);
      return (inBase / activeRecipe.baseBatchQuantity).toFixed(3);
    } catch {
      return null;
    }
  })();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Edit Batch – ${batch?.batchNo}` : `Create New Batch / Work Order`}
      subtitle={
        isEdit
          ? `Status: ${batch?.status} | ${batch?.batchType} Batch`
          : 'Define batch header, scale recipe formulation, and allocate stock'
      }
      maxWidth="4xl"
    >
      <div className="space-y-6 pb-6">
        {/* Batch Type Switcher (Only on Create) */}
        {!isEdit && (
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Batch Type <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setBatchType('Main');
                  setOverrides({});
                  setRemovedIds([]);
                  setAddedRows([]);
                }}
                className={`p-3 rounded-xl border flex flex-col items-start gap-1 text-left transition cursor-pointer ${
                  batchType === 'Main'
                    ? 'bg-white text-brand-950 border-brand-600 ring-2 ring-brand-500/20 shadow-xs'
                    : 'bg-white/60 text-slate-600 border-slate-200 hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Factory className="w-4 h-4 text-brand-700" />
                  <span className="font-extrabold text-sm">Main Batch</span>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Actual production run. Requires active recipe. Output adds to Grade Stock.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBatchType('Trial');
                  setOverrides({});
                  setRemovedIds([]);
                  setAddedRows([]);
                }}
                className={`p-3 rounded-xl border flex flex-col items-start gap-1 text-left transition cursor-pointer ${
                  batchType === 'Trial'
                    ? 'bg-white text-amber-950 border-amber-600 ring-2 ring-amber-500/20 shadow-xs'
                    : 'bg-white/60 text-slate-600 border-slate-200 hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-amber-600" />
                  <span className="font-extrabold text-sm">Trial Batch</span>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  R&D formulation attempt (T1, T2...). No active recipe required. Output is sample.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* Section A: Batch Header Details */}
        <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <Factory className="w-4 h-4 text-brand-700" />
              A. Batch Header
            </h4>
            <span className="text-xs font-semibold text-slate-500">
              Status: <strong className="text-brand-800">{isEdit ? batch?.status : 'Set by the system'}</strong>
            </span>
          </div>

          {/* Row 1: Batch No, Batch Date, Trial Version */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Batch No
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={batchNoPreview}
                  disabled
                  readOnly
                  className="w-full text-sm px-3.5 py-2.5 pl-8 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 font-mono font-bold cursor-not-allowed shadow-2xs"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 top-3" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Batch Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={batchDate}
                onChange={(e) => setBatchDate(e.target.value)}
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Trial Version
              </label>
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-200 font-mono font-bold text-sm text-slate-600 shadow-2xs">
                {trialVersionPreview}
              </div>
            </div>
          </div>

          {/* Row 2: Target Grade & Recipe ID / Version */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Grade <span className="text-rose-500">*</span>
              </label>
              <SearchableSelect
                options={gradeOptions}
                value={gradeId}
                disabled={isEdit}
                onChange={(gid) => {
                  setGradeId(gid);
                  setQtyUnitId('');
                  setF1Input(null);
                  setStdOutputInput(null);
                  setYieldInput(null);
                  setOverrides({});
                  setRemovedIds([]);
                  setAddedRows([]);
                  setError('');
                }}
                placeholder="Search Active Grades..."
              />
              {batchType === 'Main' && selectedGrade && !activeRecipe && !isEdit && (
                <p className="text-xs text-rose-600 font-semibold mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Grade has no Active recipe (required for Main Batch).
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Recipe ID / Version
              </label>
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-sm font-bold text-slate-700 truncate shadow-2xs">
                {recipeDisplayInfo}
              </div>
            </div>
          </div>

          {/* Feeder split: F1 from the formulation (editable while creating), F2 calculated */}
          {hasF1F2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  F1 % <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  step="0.001"
                  min="0"
                  max="100"
                  aria-label="Batch F1 %"
                  value={isEdit ? String(defaultF1) : f1Text}
                  readOnly={isEdit}
                  title={isEdit ? 'F1 % is fixed once the batch is created' : 'Taken from the recipe; you can change it for this batch'}
                  onChange={(e) => {
                    if (isEdit) return;
                    setF1Input(e.target.value);
                    setOverrides({}); // quantities are calculated again from the new F1 / F2
                    setError('');
                  }}
                  className={`w-full px-3.5 py-2.5 text-sm font-bold font-mono rounded-xl border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 ${
                    isEdit ? 'bg-slate-100 border-slate-200 cursor-not-allowed' : f1Problem ? 'bg-white border-rose-400' : 'bg-white border-slate-300 focus:border-brand-600'
                  }`}
                />
                {f1Problem && <p className="text-xs text-rose-600 font-semibold mt-1">{f1Problem}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">F2 % (glass)</label>
                <input
                  type="text"
                  readOnly
                  disabled
                  aria-label="Batch F2 %"
                  value={f2Text}
                  className="w-full px-3.5 py-2.5 text-sm font-bold font-mono rounded-xl border bg-slate-100 border-slate-200 text-slate-700 cursor-not-allowed"
                />
              </div>
            </div>
          )}

          {/* Filled from the formulation; can be changed for this batch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Std output (kg/hr)</label>
              <input
                type="number"
                onWheel={(e) => e.currentTarget.blur()}
                step="any"
                min="0"
                data-testid="batch-std-output"
                aria-label="Std output (kg/hr)"
                value={stdOutputText}
                onChange={(e) => {
                  setStdOutputInput(e.target.value);
                  setError('');
                }}
                placeholder="Optional"
                className="w-full bg-white px-3.5 py-2.5 text-sm font-bold font-mono rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Expected yield %</label>
              <input
                type="number"
                onWheel={(e) => e.currentTarget.blur()}
                step="any"
                min="0"
                max="100"
                data-testid="batch-expected-yield"
                aria-label="Expected yield %"
                value={yieldText}
                onChange={(e) => {
                  setYieldInput(e.target.value);
                  setError('');
                }}
                placeholder="Optional"
                className="w-full bg-white px-3.5 py-2.5 text-sm font-bold font-mono rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
              />
            </div>
          </div>

          {/* Row 3: Customer & Linked Sales Order */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Customer
              </label>
              <SearchableSelect
                options={customerOptions}
                value={customerId}
                disabled={isEdit || Boolean(salesOrderId)}
                onChange={setCustomerId}
                placeholder="Select customer or General Stock..."
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Sales Order
              </label>
              <SearchableSelect
                options={salesOrderOptions}
                value={salesOrderId}
                disabled={isEdit}
                onChange={handleSalesOrderChange}
                placeholder="Select open Sales Order with this Grade..."
              />
            </div>
          </div>

          {/* Row 4: Required Quantity & Planned Start Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Required Quantity <span className="text-rose-500">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={requiredQuantity}
                  onChange={(e) => {
                    setRequiredQuantity(e.target.value);
                    setError('');
                  }}
                  placeholder="e.g. 5000"
                  className="flex-1 min-w-0 text-sm px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 bg-white font-mono font-bold shadow-2xs"
                />
                <select
                  value={enteredUnit?.id || ''}
                  onChange={(e) => setQtyUnitId(e.target.value)}
                  disabled={unitChoices.length <= 1}
                  className="w-24 text-sm px-2.5 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 shadow-2xs text-center uppercase"
                  title="Enter the quantity in any unit of the Grade's family"
                >
                  {unitChoices.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.shortCode}
                    </option>
                  ))}
                  {unitChoices.length === 0 && <option value="">{gradeUnit}</option>}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Planned Start Date
              </label>
              <input
                type="date"
                value={plannedStartDate}
                onChange={(e) => setPlannedStartDate(e.target.value)}
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>
          </div>

          {/* Batch Size & Total Batches */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Batch Size {batchSizeRequired && <span className="text-rose-500">*</span>}
              </label>
              <div className="relative">
                <input
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  step="0.001"
                  min="0.001"
                  aria-label="Batch Size"
                  value={batchSizeText}
                  onChange={(e) => {
                    setBatchSizeInput(e.target.value);
                    setError('');
                  }}
                  placeholder="Quantity per batch, e.g. 500"
                  className={`w-full text-sm pl-3.5 pr-14 py-2.5 rounded-xl border focus:outline-none focus:ring-2 focus:ring-brand-500/20 bg-white font-mono font-bold shadow-2xs ${
                    batchCount?.error ? 'border-rose-400' : 'border-slate-300 focus:border-brand-600'
                  }`}
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 uppercase">
                  {enteredUnit?.shortCode || gradeUnit}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Total Batches <span className="text-xs font-normal text-slate-400">(Auto)</span>
              </label>
              <input
                type="text"
                readOnly
                disabled
                aria-label="Total Batches"
                value={batchCount?.total != null ? String(batchCount.total) : ''}
                placeholder="Required Quantity ÷ Batch Size"
                className="w-full text-sm px-3.5 py-2.5 rounded-xl border bg-brand-50 border-brand-200 text-brand-800 font-mono font-bold cursor-not-allowed"
              />
            </div>

            {batchCount?.breakdown && (
              <p className="sm:col-span-2 -mt-2 text-xs text-emerald-700 font-semibold" data-testid="batch-size-breakdown">
                {batchCount.breakdown}
              </p>
            )}

            {batchCount?.error && (
              <p className="sm:col-span-2 -mt-2 text-xs text-rose-600 font-semibold flex items-center gap-1" data-testid="batch-size-error">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {batchCount.error}
              </p>
            )}
          </div>

          {/* Row 5: Expected Completion Date & Remarks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Expected Completion Date
              </label>
              <input
                type="date"
                value={expectedCompletionDate}
                onChange={(e) => setExpectedCompletionDate(e.target.value)}
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Remarks
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Priority dispatch for extrusion line #1"
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>
          </div>
        </div>

        {/* Section B: Raw Material List (filled by the system) */}
        <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                <Factory className="w-4 h-4 text-brand-700" />
                B. Raw Material List (filled by the system)
              </h4>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">
                {isTrialFormulaEditable
                  ? 'Starts from the Active recipe or the previous Trial. Change any quantity, remove rows or add materials.'
                  : 'Calculated using recipe BOM & wastage percentage. Production Manager can adjust Final Qty with remark.'}
              </p>
            </div>
            {scalingFactorText && (
              <span className="text-xs font-bold text-brand-900 bg-brand-50 px-2.5 py-1 rounded-md border border-brand-200 shrink-0">
                Scaling Factor: {scalingFactorText}x
              </span>
            )}
          </div>

          {unitError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800 font-bold">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{unitError}</span>
            </div>
          )}

          {displayRows.length === 0 ? (
            <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
              {batchType === 'Main'
                ? 'Select an active Grade with an approved recipe to automatically scale raw materials.'
                : 'New formula: no recipe or earlier trial exists for this Grade. Add the raw materials of this trial below.'}
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
              <div className="md:hidden px-3 py-1.5 bg-slate-100/90 border-b border-slate-200 text-xs font-semibold text-slate-800 flex items-center justify-between">
                <span>Swipe sideways to view material calculation</span>
                <span>← →</span>
              </div>
              <div className="overflow-x-auto touch-scroll scrollbar-thin">
                <table className="w-full text-left text-xs min-w-[820px]">
                  <thead className="bg-slate-100 border-b border-slate-200 font-bold text-slate-900">
                    <tr>
                      <th className="py-2.5 px-3">Raw Material</th>
                      <th className="py-2.5 px-2 text-center">Feeder</th>
                      {batchType === 'Main' && <th className="py-2.5 px-2 text-right">Recipe Qty (Base)</th>}
                      <th className="py-2.5 px-2 text-right">Required Qty</th>
                      <th className="py-2.5 px-3 text-right">Final Required Qty</th>
                      <th className="py-2.5 px-2 text-right">% of Batch</th>
                      <th className="py-2.5 px-2 text-right">Available Stock</th>
                      <th className="py-2.5 px-2 text-center">Result</th>
                      <th className="py-2.5 px-2 text-right">Issued Qty</th>
                      <th className="py-2.5 px-3 text-right">Balance to Issue</th>
                      {isTrialFormulaEditable && <th className="py-2.5 px-2" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium bg-white">
                    {displayRows.map((row) => {
                      const changed = !row.isAdded && Math.abs(row.finalQty - row.calcRequired) > 0.0005;
                      return (
                        <tr key={row.rawMaterialId} className="hover:bg-slate-50/70 transition">
                          <td className="py-2 px-3">
                            <p className="font-bold text-slate-900">{row.rm?.name || 'Raw Material'}</p>
                            <p className="text-xs text-slate-400 font-mono">{row.rm?.code || 'RM'}</p>
                          </td>
                          <td className="py-2 px-2 text-center font-mono font-bold text-slate-700">
                            {feederOf(formulaRecipe, row.rawMaterialId)}
                          </td>
                          {batchType === 'Main' && (
                            <td className="py-2 px-2 text-right font-mono text-slate-700">
                              {formatQuantity(row.recipeQty)}
                            </td>
                          )}
                          <td className="py-2 px-2 text-right font-mono text-slate-600">
                            {formatQuantity(row.calcRequired)} {row.unit}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <input
                                type="number"
                                step="0.001"
                                min="0"
                                value={row.finalQty}
                                onChange={(e) =>
                                  setOverride(
                                    row.rawMaterialId,
                                    { finalQty: parseFloat(e.target.value) || 0 },
                                    { finalQty: row.finalQty, remark: row.remark }
                                  )
                                }
                                className="w-24 text-right text-xs p-1 font-mono font-bold rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-brand-500"
                              />
                              {changed && (
                                <input
                                  type="text"
                                  value={row.remark}
                                  onChange={(e) =>
                                    setOverride(
                                      row.rawMaterialId,
                                      { remark: e.target.value },
                                      { finalQty: row.finalQty, remark: row.remark }
                                    )
                                  }
                                  placeholder="Reason for change *"
                                  className="w-40 text-right text-xs p-1 rounded border border-rose-300 bg-rose-50/50 text-rose-900 focus:outline-none placeholder-rose-400"
                                />
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2 text-right font-mono font-bold text-slate-700">
                            {row.pctOfBatch}
                          </td>
                          <td className="py-2 px-2 text-right font-mono text-slate-700">
                            {formatQuantity(row.availableStock)} {row.unit}
                          </td>
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            {row.isSufficient ? (
                              <span className="text-xs font-extrabold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                                Sufficient
                              </span>
                            ) : (
                              <span className="text-xs font-extrabold text-rose-800 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                                Short by {formatQuantity(row.shortage)} {row.unit}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-mono text-slate-600">
                            {formatQuantity(row.issuedQty)} {row.unit}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-brand-900">
                            {formatQuantity(row.balanceToIssue)} {row.unit}
                          </td>
                          {isTrialFormulaEditable && (
                            <td className="py-2 px-2 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveRow(row.rawMaterialId, row.isAdded)}
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                title="Remove this material from the trial formula"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {formulaRecipe?.formulaType === 'F1F2' && displayRows.length > 0 && (() => {
            const f1Pct = batchF1;
            const f2Pct = round3(100 - f1Pct);
            const std = stdOutputText.trim() === '' ? null : Number(stdOutputText);
            // quantities are added up in the Grade unit; a dash is shown if a unit cannot be converted
            const totalQty = (feeder?: 'F1' | 'F2'): string => {
              if (!gradeUnitObj) return '—';
              try {
                let sum = 0;
                for (const row of displayRows) {
                  if (feeder && feederOf(formulaRecipe, row.rawMaterialId) !== feeder) continue;
                  const from = unitsMap.get(row.rm?.unitId || '') || gradeUnitObj;
                  sum += UnitConversionService.convert(row.finalQty, from, gradeUnitObj);
                }
                return `${formatQuantity(round3(sum))} ${gradeUnit}`;
              } catch {
                return '—';
              }
            };
            const output = (pct: number): string => {
              const v = feederOutput(std, pct);
              return v === null ? '—' : `${formatQuantity(v)} kg/hr`;
            };
            // kg per minute is the hourly output / 60
            const perMinute = (pct: number): string => {
              const v = feederOutput(std, pct);
              return v === null ? '—' : `${(v / 60).toFixed(3)} kg/min`;
            };
            const lines = [
              { key: 'F1', label: 'F1', pct: f1Pct, qty: totalQty('F1') },
              { key: 'F2', label: 'F2 (glass)', pct: f2Pct, qty: totalQty('F2') }
            ];
            return (
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white" data-testid="batch-totals">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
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
                      {lines.map((l) => (
                        <tr key={l.key} className="border-t border-slate-100" data-testid={`batch-total-${l.key}`}>
                          <td className="py-2 px-3 font-sans font-bold text-slate-900">{l.label}</td>
                          <td className="py-2 px-3 text-right text-slate-700">{formatQuantity(l.pct)}%</td>
                          <td className="py-2 px-3 text-right text-slate-700">{l.qty}</td>
                          <td className="py-2 px-3 text-right font-bold text-slate-900">{output(l.pct)}</td>
                          <td className="py-2 px-3 text-right font-bold text-slate-900">{perMinute(l.pct)}</td>
                        </tr>
                      ))}
                      <tr className="border-t border-slate-200 bg-slate-50 font-bold" data-testid="batch-total-all">
                        <td className="py-2 px-3 font-sans text-slate-900">Total</td>
                        <td className="py-2 px-3 text-right">100%</td>
                        <td className="py-2 px-3 text-right">{totalQty()}</td>
                        <td className="py-2 px-3 text-right">{output(100)}</td>
                        <td className="py-2 px-3 text-right">{perMinute(100)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                {std === null && (
                  <p className="px-3 py-2 border-t border-slate-100 text-xs text-slate-500">
                    Enter Std output (kg/hr) above to see the output of each feeder.
                  </p>
                )}
              </div>
            );
          })()}

          {/* Add a material to a Trial formula (VM-036 Section 7.5 step 2) */}
          {isTrialFormulaEditable && (
            <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 p-3 bg-amber-50/50 border border-amber-200 rounded-xl">
              <div className="flex-1 min-w-0">
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Add raw material to trial formula
                </label>
                <select
                  value={newMaterialId}
                  onChange={(e) => setNewMaterialId(e.target.value)}
                  className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                >
                  <option value="">Select material...</option>
                  {availableToAdd.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} – {m.name} ({unitsMap.get(m.unitId)?.shortCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:w-36">
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Quantity{newMaterialId ? ` (${unitsMap.get(rawMaterials.find((m) => m.id === newMaterialId)?.unitId || '')?.shortCode || ''})` : ''}
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={newMaterialQty}
                  onChange={(e) => setNewMaterialQty(e.target.value)}
                  placeholder="0.000"
                  className="w-full bg-white font-mono px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>
              <button
                type="button"
                onClick={handleAddMaterial}
                className="px-3.5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800 font-bold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Section 7.4 Buttons: Save as Draft, Save & Plan, Cancel */}
        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>

          {!isEdit && (
            <button
              type="button"
              onClick={() => handleSubmit('Draft')}
              className="text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer flex items-center gap-1.5 h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Save className="w-4 h-4 text-slate-500" />
              Save as Draft
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSubmit(isEdit ? (batch?.status as 'Draft' | 'Planned') : 'Planned')}
            className="text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer flex items-center gap-1.5 h-9 px-4 text-sm font-medium rounded-lg"
          >
            <Factory className="w-4 h-4" />
            {isEdit ? 'Save Changes' : 'Save & Plan'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
