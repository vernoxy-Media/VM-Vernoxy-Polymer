import React, { useState, useMemo } from 'react';
import { GradeRecipe } from '../../types';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { RecipeEditorModal } from './RecipeEditorModal';
import { FormulationEditorModal, FormulationSeed } from './FormulationEditorModal';
import { RecipeVersionHistoryModal } from './RecipeVersionHistoryModal';
import { RecipeDetailModal } from './RecipeDetailModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatQuantity, formatDateTimeParts } from '../../lib/domainServices';
import { convertLegacyToF1F2, formulaStatusLabel } from '../../lib/formulation';
import {
  Plus,
  History,
  Calculator,
  Pencil,
  Power,
  ShieldCheck,
  FlaskConical,
  Eye,
  Shuffle
} from 'lucide-react';

interface RecipeListViewProps {
  onNavigateToCalculator: (gradeId?: string) => void;
  preselectedGradeId?: string;
}

export const RecipeListView: React.FC<RecipeListViewProps> = ({
  onNavigateToCalculator,
  preselectedGradeId
}) => {
  const {
    recipes,
    grades,
    rawMaterials,
    units,
    unitsMap,
    materialsMap,
    gradesMap,
    createRecipe,
    editRecipe,
    activateRecipe,
    deactivateRecipe,
    approveFormulation,
    setFormulationTrial
  } = useErp();

  const { currentUser } = useAuth();
  const permissions = PermissionService.getRecipePermission(currentUser.role);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modals
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [recipeToEdit, setRecipeToEdit] = useState<GradeRecipe | null>(null);
  const [recipeToView, setRecipeToView] = useState<GradeRecipe | null>(null);
  const [historyGradeId, setHistoryGradeId] = useState<string | null>(null);
  const [activateTarget, setActivateTarget] = useState<GradeRecipe | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<GradeRecipe | null>(null);

  // Formulation (BOM) F1/F2 editor
  const [formulationOpen, setFormulationOpen] = useState(false);
  const [formulationRecipe, setFormulationRecipe] = useState<GradeRecipe | null>(null);
  const [formulationSeed, setFormulationSeed] = useState<FormulationSeed | null>(null);

  const openFormulation = (recipe: GradeRecipe | null, seed: FormulationSeed | null = null) => {
    setFormulationRecipe(recipe);
    setFormulationSeed(seed);
    setFormulationOpen(true);
  };

  // An existing quantity recipe becomes a NEW Draft formulation. The recipe itself is not touched.
  const openConversion = (r: GradeRecipe) => {
    const conv = convertLegacyToF1F2(
      r.items.map((it) => ({ rawMaterialId: it.rawMaterialId, percentOfBatch: it.percentageOfBatch || 0 }))
    );
    openFormulation(null, {
      gradeId: r.gradeId,
      f1Pct: conv.f1Pct,
      wastagePercent: r.wastagePercent || 0,
      baseBatchQuantity: r.baseBatchQuantity,
      rows: conv.lines.map((l) => ({ rawMaterialId: l.rawMaterialId, pctOfF1: l.pctOfF1 }))
    });
  };

  const filteredRecipes = useMemo(() => {
    return recipes.filter((r) => {
      const grade = gradesMap.get(r.gradeId);

      // 1. Text search
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const matchId = r.id.toLowerCase().includes(q);
        const matchVersion = r.version.toLowerCase().includes(q);
        const matchGradeCode = grade?.code.toLowerCase().includes(q) ?? false;
        const matchGradeName = grade?.name.toLowerCase().includes(q) ?? false;
        if (!matchId && !matchVersion && !matchGradeCode && !matchGradeName) return false;
      }

      // 2. Status filter
      if (statusFilter !== 'ALL' && r.status !== statusFilter) {
        return false;
      }

      return true;
    });
  }, [recipes, gradesMap, searchQuery, statusFilter]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
  };

  const handleExportCsv = () => {
    const headers = [
      'Recipe ID',
      'Grade Code',
      'Grade Name',
      'Version',
      'Base Batch Qty',
      'Base Unit',
      'No. of Raw Materials',
      'Process Loss / Wastage %',
      'Status',
      'Created By',
      'Last Updated'
    ];

    const rows = filteredRecipes.map((r) => {
      const g = gradesMap.get(r.gradeId);
      const u = unitsMap.get(r.baseBatchUnitId);
      return [
        r.id,
        g?.code || '',
        `"${g?.name.replace(/"/g, '""') || ''}"`,
        r.version,
        r.baseBatchQuantity,
        u?.shortCode || '',
        r.items.length,
        r.wastagePercent || 0,
        r.status,
        `"${r.createdBy}"`,
        new Date(r.updatedAt).toLocaleString()
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `grade_recipes_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSaveRecipe = (formData: any, targetStatus: 'Draft' | 'Active') => {
    if (recipeToEdit) {
      editRecipe(recipeToEdit.id, { ...formData, status: targetStatus });
    } else {
      createRecipe({ ...formData, status: targetStatus });
    }
  };

  const columns: Column<GradeRecipe>[] = [
    {
      key: 'id',
      header: 'Recipe ID',
      sortable: true,
      render: (r) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setHistoryGradeId(r.gradeId);
          }}
          className="font-mono hover:underline flex items-center gap-1.5 cursor-pointer text-sm font-medium text-brand-700 hover:text-brand-900"
          title="Click to view full version history"
        >
          {r.id}
        </button>
      )
    },
    {
      key: 'gradeId',
      header: 'Grade Code / Grade Name',
      sortable: true,
      render: (r) => {
        const grade = gradesMap.get(r.gradeId);
        return (
          <div>
            <span className="font-mono block text-sm font-medium text-brand-700">{grade?.code}</span>
            <span className="block leading-snug text-sm font-semibold text-slate-900">{grade?.name}</span>
          </div>
        );
      }
    },
    {
      key: 'version',
      header: 'Version',
      sortable: true,
      render: (r) => (
        <div>
          <span className="font-mono text-xs bg-slate-100 text-slate-900 px-2.5 py-1 rounded-md border border-slate-300 shadow-2xs font-medium">
            {r.version}
          </span>
          {r.formulaType === 'F1F2' && (
            <span className="block mt-1 text-xs text-slate-500 font-mono whitespace-nowrap">
              F1 {r.f1Pct}% · F2 {r.f2Pct}%
            </span>
          )}
        </div>
      )
    },
    {
      key: 'baseBatchQuantity',
      header: 'Base Batch Qty',
      sortable: true,
      className: 'text-right',
      render: (r) => {
        const u = unitsMap.get(r.baseBatchUnitId);
        return (
          <div className="text-right tabular-nums whitespace-nowrap">
            <span className="text-sm font-semibold text-slate-900">
              {formatQuantity(r.baseBatchQuantity)}
            </span>
            <span className="ml-1.5 text-xs text-slate-500">
              {u?.shortCode}
            </span>
          </div>
        );
      }
    },
    {
      key: 'itemsCount',
      header: 'No. of Raw Materials',
      sortable: true,
      className: 'text-center',
      render: (r) => (
        <span className="text-sm font-semibold text-slate-900">
          {r.items.length}
        </span>
      )
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusBadge
          status={r.formulaType === 'F1F2' ? formulaStatusLabel(r.formulaStatus) || r.status : r.status}
          size="sm"
        />
      )
    },
    {
      key: 'updatedAt',
      header: 'Last Updated',
      sortable: true,
      render: (r) => {
        const { dateStr, timeStr } = formatDateTimeParts(r.updatedAt);
        return (
          <div className="whitespace-nowrap tabular-nums">
            <span className="block leading-tight text-sm text-slate-700">{dateStr}</span>
            {timeStr && <span className="block mt-0.5 text-xs text-slate-500">{timeStr}</span>}
          </div>
        );
      }
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => {
        return (
          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            {/* View Recipe Details */}
            <button
              onClick={() => setRecipeToView(r)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
              title="View Recipe Details"
              aria-label="View Recipe Details"
            >
              <Eye className="w-4 h-4" />
            </button>

            {/* Version History */}
            <button
              onClick={() => setHistoryGradeId(r.gradeId)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
              title="View Version History"
            >
              <History className="w-4 h-4" />
            </button>

            {/* Launch Recipe Calculator with this Grade */}
            {r.status === 'Active' && (
              <button
                type="button"
                onClick={() => onNavigateToCalculator(r.gradeId)}
                className="p-1.5 rounded-lg text-emerald-700 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/60 transition cursor-pointer"
                title={`Launch Recipe Calculator for ${gradesMap.get(r.gradeId)?.name || 'this Grade'}`}
                aria-label="Calculate Recipe"
              >
                <Calculator className="w-4 h-4 text-emerald-600" />
              </button>
            )}

            {/* Edit (creates new version if Active). Inactive recipes are retired history and are never edited. */}
            {permissions.canEdit && r.status !== 'Inactive' && (
              <button
                onClick={() => {
                  if (r.formulaType === 'F1F2') {
                    openFormulation(r);
                    return;
                  }
                  setRecipeToEdit(r);
                  setIsEditorOpen(true);
                }}
                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
                title={
                  r.formulaType === 'F1F2'
                    ? r.status === 'Active'
                      ? 'Open Formulation (Copy to new version)'
                      : 'Edit Draft Formulation'
                    : r.status === 'Active'
                      ? 'Edit Formula (Creates New Version)'
                      : 'Edit Draft Recipe'
                }
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            {/* Atomic Activation */}
            {r.status !== 'Active' &&
              permissions.canActivateRecipe &&
              (r.formulaType !== 'F1F2' || r.formulaStatus === 'DRAFT' || r.formulaStatus === 'TRIAL') && (
                <button
                  onClick={() => setActivateTarget(r)}
                  className="p-1.5 rounded-lg text-brand-600 hover:text-brand-800 hover:bg-brand-50 transition"
                  title={r.formulaType === 'F1F2' ? 'Approve this formulation' : 'Activate this recipe formula'}
                >
                  <ShieldCheck className="w-4 h-4" />
                </button>
              )}

            {/* Formulation: Draft <-> Trial */}
            {r.formulaType === 'F1F2' && permissions.canEdit && (r.formulaStatus === 'DRAFT' || r.formulaStatus === 'TRIAL') && (
              <button
                onClick={() => setFormulationTrial(r.id, r.formulaStatus === 'DRAFT')}
                className="p-1.5 rounded-lg text-amber-600 hover:text-amber-800 hover:bg-amber-50 transition"
                title={r.formulaStatus === 'DRAFT' ? 'Mark formulation as Trial' : 'Move formulation back to Draft'}
              >
                <FlaskConical className="w-4 h-4" />
              </button>
            )}

            {/* Convert a quantity recipe to a Formulation (new Draft, the recipe is untouched) */}
            {r.formulaType !== 'F1F2' && r.status !== 'Inactive' && permissions.canCreate && (
              <button
                onClick={() => openConversion(r)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-brand-700 hover:bg-brand-50 transition"
                title="Convert to Formulation (F1/F2) as a new Draft"
                aria-label="Convert to Formulation"
              >
                <Shuffle className="w-4 h-4" />
              </button>
            )}

            {/* Deactivate */}
            {r.status === 'Active' && permissions.canDeactivate && (
              <button
                onClick={() => setDeactivateTarget(r)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                title="Deactivate Recipe"
              >
                <Power className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      }
    }
  ];

  const historyGrade = historyGradeId ? gradesMap.get(historyGradeId) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Grade Recipe Management"
        description="Standard Bill of Materials defining raw material quantities and percentages for a Base Batch size. Supports immutable version history and atomic activation."
        breadcrumbs={[{ label: 'Formulation' }, { label: 'Grade Recipes', active: true }]}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateToCalculator()}
              className="px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100/90 text-emerald-800 border border-emerald-300/80 rounded-xl text-sm font-bold shadow-2xs transition flex items-center gap-2 cursor-pointer"
              title="Launch Recipe Scaling & Shortage Calculator"
            >
              <Calculator className="w-4 h-4 text-emerald-600" />
              <span>Recipe Calculator</span>
            </button>
            {/* One way to create a recipe: the F1/F2 form (Feeder & Percentage logic) */}
            {permissions.canCreate && (
              <button
                type="button"
                onClick={() => openFormulation(null)}
                className="bg-brand-700 hover:bg-brand-800 text-white transition flex items-center gap-2 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
              >
                <Plus className="w-4 h-4" />
                Create Recipe
              </button>
            )}
          </div>
        }
      />

      {/* Filter and Search Bar */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search recipe ID, grade name or code..."
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        totalCount={recipes.length}
        filteredCount={filteredRecipes.length}
        filters={[
          {
            key: 'status',
            label: 'Recipe Status',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { label: 'All Recipes', value: 'ALL' },
              { label: 'Active', value: 'Active' },
              { label: 'Draft', value: 'Draft' },
              { label: 'Inactive', value: 'Inactive' }
            ]
          }
        ]}
      />

      {/* Data Table */}
      <DataTable
        columns={columns}
        data={filteredRecipes}
        keyExtractor={(r) => r.id}
        pageSize={8}
        emptyMessage="No recipe formulas found"
        emptySubtext="Click 'Create Recipe' above to formulate a new Bill of Materials."
      />

      {/* Recipe Editor Modal */}
      <RecipeEditorModal
        canActivate={Boolean(permissions.canActivateRecipe)}
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        recipeToEdit={recipeToEdit}
        preselectedGradeId={preselectedGradeId}
        grades={grades}
        rawMaterials={rawMaterials}
        units={units}
        unitsMap={unitsMap}
        materialsMap={materialsMap}
        recipes={recipes}
        onSave={handleSaveRecipe}
      />

      {/* Formulation (BOM) F1/F2 editor */}
      <FormulationEditorModal
        isOpen={formulationOpen}
        onClose={() => setFormulationOpen(false)}
        recipe={formulationRecipe}
        seed={formulationSeed}
        preselectedGradeId={preselectedGradeId}
      />

      {/* Recipe Version History Modal */}
      <RecipeVersionHistoryModal
        isOpen={Boolean(historyGradeId)}
        onClose={() => setHistoryGradeId(null)}
        grade={historyGrade || null}
        recipes={recipes}
        materialsMap={materialsMap}
        unitsMap={unitsMap}
        onActivateVersion={(id) => {
          if (recipes.find((x) => x.id === id)?.formulaType === 'F1F2') approveFormulation(id);
          else activateRecipe(id);
          setHistoryGradeId(null);
        }}
        canActivate={Boolean(permissions.canActivateRecipe)}
      />

      {/* Recipe Detail Modal (Read-only View) */}
      <RecipeDetailModal
        isOpen={Boolean(recipeToView)}
        onClose={() => setRecipeToView(null)}
        recipe={recipeToView}
        grade={recipeToView ? gradesMap.get(recipeToView.gradeId) || null : null}
        materialsMap={materialsMap}
        unitsMap={unitsMap}
        onEdit={(rec) => {
          if (rec.formulaType === 'F1F2') {
            openFormulation(rec);
            return;
          }
          setRecipeToEdit(rec);
          setIsEditorOpen(true);
        }}
        onNavigateToCalculator={onNavigateToCalculator}
        canEdit={Boolean(permissions.canEdit)}
      />

      {/* Activate Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(activateTarget)}
        onClose={() => setActivateTarget(null)}
        onConfirm={() => {
          if (activateTarget) {
            if (activateTarget.formulaType === 'F1F2') approveFormulation(activateTarget.id);
            else activateRecipe(activateTarget.id);
          }
        }}
        title={activateTarget?.formulaType === 'F1F2' ? 'Approve Formulation?' : 'Activate Recipe Formula?'}
        message={
          activateTarget?.formulaType === 'F1F2'
            ? `Approving ${activateTarget?.formulaNo || activateTarget?.id} validates it and locks its F1 % and % of F1 values. It becomes the formula for batch calculations and the previous approved version of this grade becomes Obsolete.`
            : `Activating ${activateTarget?.id} (${activateTarget?.version}) will make it the authoritative formula for all batch calculations. Any other active recipe for this grade will be atomically marked as Inactive.`
        }
        confirmLabel={activateTarget?.formulaType === 'F1F2' ? 'Approve Formulation' : 'Activate Recipe'}
        variant="primary"
      />

      {/* Deactivate Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) {
            deactivateRecipe(deactivateTarget.id);
          }
        }}
        title="Deactivate Recipe?"
        message={`Are you sure you want to retire ${deactivateTarget?.id}? The grade will not have an active recipe until a new or historical version is activated.`}
        confirmLabel="Deactivate"
        variant="warning"
      />
    </div>
  );
};
