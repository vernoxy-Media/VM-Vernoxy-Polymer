import React, { useState, useMemo, useEffect } from 'react';
import { useErp } from '../../context/ErpContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import {
  RecipeCalculationService,
  formatQuantity
} from '../../lib/domainServices';
import {
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Download,
  Printer,
  Sliders,
  Boxes,
  ChevronLeft,
  ChevronRight,
  ChevronDown
} from 'lucide-react';

interface RecipeCalculatorViewProps {
  initialGradeId?: string;
  onBack?: () => void;
}

export const RecipeCalculatorView: React.FC<RecipeCalculatorViewProps> = ({ initialGradeId, onBack }) => {
  const {
    grades,
    recipes,
    units,
    unitsMap,
    materialsMap
  } = useErp();

  // Grades that have an active recipe
  const gradesWithActiveRecipe = useMemo(() => {
    return grades.filter((g) => {
      const activeRecipe = recipes.find((r) => r.gradeId === g.id && r.status === 'Active');
      return Boolean(activeRecipe);
    });
  }, [grades, recipes]);

  const [selectedGradeId, setSelectedGradeId] = useState<string>(() => {
    if (initialGradeId) return initialGradeId;
    return gradesWithActiveRecipe[0]?.id || '';
  });

  const [requiredQuantity, setRequiredQuantity] = useState<string>('5000');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [applyWastage, setApplyWastage] = useState<boolean>(false);
  const [customWastage, setCustomWastage] = useState<string>('0');
  const [considerReservedStock, setConsiderReservedStock] = useState<boolean>(true);
  const [pageSize, setPageSize] = useState<number>(5);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Active Recipe for current grade
  const activeRecipe = useMemo(() => {
    return recipes.find((r) => r.gradeId === selectedGradeId && r.status === 'Active');
  }, [recipes, selectedGradeId]);

  const selectedGrade = useMemo(() => {
    return grades.find((g) => g.id === selectedGradeId);
  }, [grades, selectedGradeId]);

  // Set default unit when grade changes
  useEffect(() => {
    if (selectedGrade) {
      const defaultUnit = unitsMap.get(selectedGrade.unitId) || units.find((u) => u.shortCode === 'KG');
      if (defaultUnit) {
        setSelectedUnitId(defaultUnit.id);
      }
    }
  }, [selectedGrade, unitsMap, units]);

  // If active recipe has wastage, set it as default custom wastage
  useEffect(() => {
    if (activeRecipe) {
      setCustomWastage(String(activeRecipe.wastagePercent || 0));
    }
  }, [activeRecipe]);

  const currentGradeUnit = unitsMap.get(selectedGrade?.unitId || '');
  const calculationUnit = unitsMap.get(selectedUnitId) || currentGradeUnit;
  const recipeUnit = unitsMap.get(activeRecipe?.baseBatchUnitId || '') || currentGradeUnit;

  // Compatible units for the selected grade
  const compatibleUnits = useMemo(() => {
    if (!currentGradeUnit) return units.filter((u) => u.status === 'Active');
    return units.filter((u) => u.status === 'Active' && u.family === currentGradeUnit.family);
  }, [units, currentGradeUnit]);

  // Perform domain calculation
  const calculationResult = useMemo(() => {
    const qty = parseFloat(requiredQuantity);
    if (!activeRecipe || !selectedGrade || !recipeUnit || !calculationUnit || isNaN(qty) || qty <= 0) {
      return null;
    }

    try {
      return RecipeCalculationService.calculateRequirements({
        gradeId: selectedGrade.id,
        gradeCode: selectedGrade.code,
        gradeName: selectedGrade.name,
        recipe: activeRecipe,
        recipeUnit,
        requiredGradeQty: qty,
        requiredGradeUnit: calculationUnit,
        materialsMap,
        unitsMap,
        applyWastage,
        customWastagePercent: parseFloat(customWastage) || 0,
        considerReservedStock
      });
    } catch (e) {
      console.error('Calculation error:', e);
      return null;
    }
  }, [
    activeRecipe,
    selectedGrade,
    recipeUnit,
    calculationUnit,
    requiredQuantity,
    materialsMap,
    unitsMap,
    applyWastage,
    customWastage,
    considerReservedStock
  ]);

  // Reset pagination on filter or input change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedGradeId, requiredQuantity, selectedUnitId, applyWastage, customWastage, considerReservedStock]);

  const totalRows = calculationResult?.rows.length || 0;
  const totalPages = Math.ceil(totalRows / pageSize) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const paginatedRows = useMemo(() => {
    if (!calculationResult?.rows) return [];
    return calculationResult.rows.slice(startIndex, startIndex + pageSize);
  }, [calculationResult?.rows, startIndex, pageSize]);

  const startRecord = totalRows === 0 ? 0 : startIndex + 1;
  const endRecord = Math.min(startIndex + pageSize, totalRows);

  // Quick preset loader (matching test cases in VM-036)
  const applyPreset = (qty: string, unitCode: string, wastage?: boolean) => {
    setRequiredQuantity(qty);
    const targetUnit = compatibleUnits.find((u) => u.shortCode === unitCode);
    if (targetUnit) {
      setSelectedUnitId(targetUnit.id);
    }
    if (wastage !== undefined) {
      setApplyWastage(wastage);
    }
  };

  const handleExportCsv = () => {
    if (!calculationResult) return;

    const headers = [
      'Raw Material Code',
      'Raw Material Name',
      'Recipe Qty (per Base Batch)',
      'Recipe Unit',
      'Required Qty',
      'With Wastage Qty',
      'Available Stock',
      'Reserved Qty',
      'Usable Stock',
      'Shortage',
      'Remaining Balance',
      'Status'
    ];

    const rows = calculationResult.rows.map((r) => [
      r.rawMaterialCode,
      `"${r.rawMaterialName.replace(/"/g, '""')}"`,
      r.recipeQty,
      r.recipeUnit,
      r.requiredQty,
      r.wastageAdjustedQty,
      r.availableStock,
      r.reservedQty,
      r.usableStock,
      r.shortage,
      r.remainingBalance,
      r.isSufficient ? 'Sufficient' : `Short by ${r.shortage}`
    ]);

    const summary = [
      `"Calculation Summary for ${calculationResult.gradeCode} - ${calculationResult.gradeName}"`,
      `"Required Quantity: ${calculationResult.requiredGradeQty} ${calculationResult.requiredGradeUnit}"`,
      `"Scaling Factor: ${calculationResult.scalingFactor}"`,
      `"Overall Result: ${calculationResult.isOverallSufficient ? 'ALL MATERIALS SUFFICIENT' : 'SHORTAGE DETECTED'}"`,
      ''
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [summary.join('\n'), headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `recipe_calculation_${calculationResult.gradeCode}_${calculationResult.requiredGradeQty}${calculationResult.requiredGradeUnit}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recipe Formulation Calculator"
        description="Automated scaling engine that computes exact raw material requirements, verifies live stock availability, and pinpoints material shortages prior to batch creation."
        breadcrumbs={[
          ...(onBack ? [{ label: 'Grade Recipes', onClick: onBack }] : [{ label: 'Formulation' }]),
          { label: 'Recipe Calculator', active: true }
        ]}
        actions={
          <div className="flex items-center gap-2">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition flex items-center gap-1.5 cursor-pointer mr-1 h-9 px-4 text-sm font-medium rounded-lg"
                title="Return to Grade Recipes list"
              >
                <ChevronLeft className="w-4 h-4 text-slate-500" />
                Back to Recipes
              </button>
            )}
            {calculationResult && (
              <>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition flex items-center gap-1.5 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                  Print Indent Slip
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="bg-brand-700 hover:bg-brand-800 text-white transition flex items-center gap-1.5 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Formulation CSV
                </button>
              </>
            )}
          </div>
        }
      />

      {/* Benchmark Test Scenarios */}
      <div className="bg-slate-100/90 border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <Sliders className="w-5 h-5 text-brand-700 shrink-0" />
          <div>
            <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Quick Calculation Presets:</span>
            <p className="text-xs font-medium text-slate-600">
              One-click standard batch simulations and formula verification.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            onClick={() => applyPreset('5000', 'KG', false)}
            className="px-3 sm:px-3.5 py-2 text-xs font-bold bg-white hover:bg-brand-50 hover:text-brand-900 text-slate-800 border border-slate-300 rounded-xl transition shadow-2xs cursor-pointer text-center truncate"
          >
            5,000 KG (Order)
          </button>
          <button
            onClick={() => applyPreset('10000', 'KG', false)}
            className="px-3 sm:px-3.5 py-2 text-xs font-extrabold bg-amber-50 text-amber-950 hover:bg-amber-100 border border-amber-300 rounded-xl transition shadow-2xs cursor-pointer text-center truncate"
          >
            10,000 KG (Shortage)
          </button>
          <button
            onClick={() => applyPreset('50', 'KG', false)}
            className="px-3 sm:px-3.5 py-2 text-xs font-bold bg-white hover:bg-brand-50 hover:text-brand-900 text-slate-800 border border-slate-300 rounded-xl transition shadow-2xs cursor-pointer text-center truncate"
          >
            50 KG (Pilot)
          </button>
          <button
            onClick={() => applyPreset('250', 'g', false)}
            className="px-3 sm:px-3.5 py-2 text-xs font-bold bg-white hover:bg-brand-50 hover:text-brand-900 text-slate-800 border border-slate-300 rounded-xl transition shadow-2xs cursor-pointer text-center truncate"
          >
            250 g (Sample)
          </button>
        </div>
      </div>

      {/* Main Calculator Inputs Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* 1. Grade Selection */}
          <div className="md:col-span-2">
            <SearchableSelect
              label="Select Grade (With Active Formula)"
              required
              options={gradesWithActiveRecipe.map((g) => ({
                value: g.id,
                label: `${g.code} - ${g.name}`,
                sublabel: `Active Recipe: ${g.activeRecipeVersion} • Category: ${g.categoryId}`
              }))}
              value={selectedGradeId}
              onChange={setSelectedGradeId}
              placeholder="Search manufactured grade..."
            />
            {gradesWithActiveRecipe.length === 0 && (
              <p className="text-xs text-amber-600 mt-1">
                No grades have an active recipe yet. Go to Grade Recipes and activate one first.
              </p>
            )}
          </div>

          {/* 2. Required Quantity */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Required Quantity <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="any"
              min="0.001"
              value={requiredQuantity}
              onChange={(e) => setRequiredQuantity(e.target.value)}
              placeholder="e.g. 5000"
              className="w-full bg-white font-mono font-bold px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              required
            />
          </div>

          {/* 3. Unit Selection (same family) */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Production Unit <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="w-full bg-white font-mono font-bold cursor-pointer px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            >
              {compatibleUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.shortCode})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Advanced Formula Modifiers: Wastage & Stock Reservation */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            {/* Wastage Toggle */}
            <div className="flex items-center gap-2">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyWastage}
                  onChange={(e) => setApplyWastage(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-600"></div>
              </label>
              <span className="text-xs font-semibold text-slate-700">
                Include Process Loss / Wastage
              </span>
              {applyWastage && (
                <div className="flex items-center gap-1 ml-2">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="50"
                    value={customWastage}
                    onChange={(e) => setCustomWastage(e.target.value)}
                    className="w-16 px-2 py-1 text-xs border border-slate-200 rounded text-center font-mono font-bold"
                  />
                  <span className="text-xs font-bold text-slate-500">%</span>
                </div>
              )}
            </div>

            {/* Reserved Stock Policy (VM-036 Section 5.7 & Section 8 item 9) */}
            <div className="flex items-center gap-2">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={considerReservedStock}
                  onChange={(e) => setConsiderReservedStock(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-600"></div>
              </label>
              <span className="text-xs font-semibold text-slate-700" title="Usable Stock = Available Stock - Reserved Qty">
                Deduct Reserved Stock for other Batches
              </span>
            </div>
          </div>

          {activeRecipe && (
            <div className="text-xs text-slate-500">
              Active Formula: <strong className="text-slate-800 font-mono">{activeRecipe.id} ({activeRecipe.version})</strong> • Base Batch:{' '}
              <strong className="text-slate-800 font-mono">
                {activeRecipe.baseBatchQuantity} {recipeUnit?.shortCode}
              </strong>
            </div>
          )}
        </div>
      </div>

      {/* Calculation Results Output */}
      {calculationResult ? (
        <div className="space-y-5">
          {/* Sufficiency Status Banner */}
          <div
            className={`p-5 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 shadow-xs ${
              calculationResult.isOverallSufficient
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : 'bg-rose-50 border-rose-300 text-rose-950'
            }`}
          >
            <div className="flex items-center gap-4">
              <div
                className={`p-3 rounded-xl shrink-0 ${
                  calculationResult.isOverallSufficient
                    ? 'bg-emerald-200/90 text-emerald-900 border border-emerald-300'
                    : 'bg-rose-200/90 text-rose-900 border border-rose-300'
                }`}
              >
                {calculationResult.isOverallSufficient ? (
                  <CheckCircle2 className="w-7 h-7" />
                ) : (
                  <AlertTriangle className="w-7 h-7" />
                )}
              </div>
              <div>
                <h3 className="font-extrabold text-base md:text-lg leading-tight">
                  {calculationResult.isOverallSufficient
                    ? 'Production Feasibility: 100% Sufficient Inventory'
                    : `Stock Shortage Warning: Immediate Purchase Indent Required`}
                </h3>
                <p className="text-xs md:text-sm mt-1 font-medium opacity-90 leading-relaxed">
                  {calculationResult.isOverallSufficient
                    ? `Warehouse stock is sufficient to manufacture ${formatQuantity(calculationResult.requiredGradeQty)} ${calculationResult.requiredGradeUnit} of ${calculationResult.gradeName}.`
                    : `Shortage of ${formatQuantity(calculationResult.totalShortageWeight)} ${calculationResult.baseBatchUnit} across ${
                        calculationResult.rows.filter((r) => !r.isSufficient).length
                      } material(s). Order raw materials before scheduling batch.`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
              <div className="bg-white/95 backdrop-blur px-4 py-2.5 rounded-xl border border-current text-right shadow-2xs">
                <span className="text-xs font-bold uppercase tracking-wider block opacity-75">
                  Scaling Factor
                </span>
                <span className="text-xl font-extrabold tabular-nums leading-none block my-1">
                  {calculationResult.scalingFactor.toFixed(4).replace(/\.?0+$/, '')}x
                </span>
                <span className="text-xs font-semibold opacity-75 block tabular-nums">
                  ({formatQuantity(calculationResult.requiredGradeQty)} ÷ {calculationResult.baseBatchQty} {calculationResult.baseBatchUnit})
                </span>
              </div>
            </div>
          </div>

          {/* Detailed Materials Requirement Table */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1.5 sm:gap-2 bg-slate-50/80">
              <div className="flex items-center gap-2.5">
                <Boxes className="w-5 h-5 text-brand-700 shrink-0" />
                <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                  Raw Material Requirement & Availability Breakdown
                </h4>
              </div>
              <span className="text-xs sm:text-xs font-medium text-slate-500 font-mono">
                Scaling Factor: {calculationResult.scalingFactor}
              </span>
            </div>

            {/* Mobile Swipe Hint */}
            <div className="md:hidden px-3 py-1.5 bg-brand-50/80 border-b border-brand-100 text-xs font-semibold text-brand-800 flex items-center justify-between">
              <span>Swipe table horizontally to view all columns</span>
              <span>← →</span>
            </div>

            <div className="overflow-x-auto touch-scroll scrollbar-thin">
              <table className="w-full text-left border-collapse text-sm min-w-[700px]">
                <thead>
                  <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-xs">
                    <th className="py-3 px-4">Raw Material</th>
                    <th className="py-3 px-4 text-right">Base Recipe Qty</th>
                    <th className="py-3 px-4 text-right">Required Quantity</th>
                    {applyWastage && (
                      <th className="py-3 px-4 text-right text-brand-800">
                        With {calculationResult.wastagePercent}% Wastage
                      </th>
                    )}
                    <th className="py-3 px-4 text-right">Available Stock</th>
                    {considerReservedStock && (
                      <th className="py-3 px-4 text-right text-slate-500">Reserved</th>
                    )}
                    <th className="py-3 px-4 text-right font-bold">Usable Stock</th>
                    <th className="py-3 px-4 text-right">Status / Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {paginatedRows.map((row) => {

                    return (
                      <tr
                        key={row.rawMaterialId}
                        className={`transition ${
                          !row.isSufficient ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-4 px-4">
                          <span className="font-mono font-bold text-xs text-brand-800 block">
                            {row.rawMaterialCode}
                          </span>
                          <span className="font-bold text-sm text-slate-900 block leading-snug">
                            {row.rawMaterialName}
                          </span>
                        </td>

                        <td className="py-4 px-4 text-right tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-sm text-slate-700">{formatQuantity(row.recipeQty)}</span>
                          <span className="text-xs font-semibold text-slate-500 ml-1.5">{row.recipeUnit}</span>
                        </td>

                        <td className="py-4 px-4 text-right tabular-nums whitespace-nowrap">
                          <span className="font-extrabold text-sm text-slate-950">{formatQuantity(row.requiredQty)}</span>
                          <span className="text-xs font-semibold text-slate-500 ml-1.5">{row.materialUnit}</span>
                        </td>

                        {applyWastage && (
                          <td className="py-4 px-4 text-right tabular-nums whitespace-nowrap">
                            <span className="font-bold text-sm text-brand-800">{formatQuantity(row.wastageAdjustedQty)}</span>
                            <span className="text-xs font-semibold text-brand-600 ml-1.5">{row.materialUnit}</span>
                          </td>
                        )}

                        <td className="py-4 px-4 text-right tabular-nums whitespace-nowrap">
                          <span className="font-medium text-sm text-slate-800">{formatQuantity(row.availableStock)}</span>
                          <span className="text-xs font-semibold text-slate-500 ml-1.5">{row.materialUnit}</span>
                        </td>

                        {considerReservedStock && (
                          <td className="py-4 px-4 text-right tabular-nums whitespace-nowrap">
                            <span className="font-medium text-sm text-slate-500">{formatQuantity(row.reservedQty)}</span>
                            <span className="text-xs font-semibold text-slate-400 ml-1.5">{row.materialUnit}</span>
                          </td>
                        )}

                        <td className="py-4 px-4 text-right tabular-nums whitespace-nowrap">
                          <span className="font-extrabold text-sm text-slate-900">{formatQuantity(row.usableStock)}</span>
                          <span className="text-xs font-semibold text-slate-500 ml-1.5">{row.materialUnit}</span>
                        </td>

                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          {row.isSufficient ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-2xs">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              Sufficient (balance {formatQuantity(row.remainingBalance)} {row.materialUnit})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-rose-50 text-rose-800 border border-rose-300 shadow-2xs">
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                              Short by {formatQuantity(row.shortage)} {row.materialUnit}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalRows > 0 && (
              <div className="px-3 sm:px-5 py-3 border-t border-slate-200 bg-slate-50/90 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 sm:gap-3 w-full sm:w-auto">
                  <div>
                    Showing <span className="font-bold text-slate-900">{startRecord}</span> to{' '}
                    <span className="font-bold text-slate-900">{endRecord}</span> of{' '}
                    <span className="font-bold text-slate-900">{totalRows}</span> records
                  </div>

                  <div className="flex items-center gap-1.5 sm:border-l sm:border-slate-300 sm:pl-3">
                    <label className="text-slate-600 font-medium">Per page:</label>
                    <div className="relative">
                      <select
                        value={pageSize}
                        onChange={(e) => {
                          setPageSize(Number(e.target.value));
                          setCurrentPage(1);
                        }}
                        className="px-2 py-1 pr-5 text-xs font-bold text-slate-800 bg-white border border-slate-300 rounded hover:border-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500 cursor-pointer appearance-none shadow-2xs"
                      >
                        {[5, 10, 20].map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3 h-3 text-slate-500 absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-1 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safeCurrentPage <= 1}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition shadow-2xs min-h-[32px] min-w-[32px] flex items-center justify-center"
                    aria-label="Previous Page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-3 py-1 font-bold text-slate-800 bg-white border border-slate-200 rounded-lg shadow-2xs text-xs">
                    Page {safeCurrentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safeCurrentPage >= totalPages}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition shadow-2xs min-h-[32px] min-w-[32px] flex items-center justify-center"
                    aria-label="Next Page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="p-12 text-center bg-white border border-slate-200 rounded-xl">
          <Calculator className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h4 className="font-bold text-slate-700 text-sm">Select a Grade to Calculate Formulation</h4>
          <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
            Choose a manufactured grade and required order quantity above to run the auto-scaling requirement analysis.
          </p>
        </div>
      )}
    </div>
  );
};
