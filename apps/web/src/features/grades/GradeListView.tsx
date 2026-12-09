import React, { useState, useMemo } from 'react';
import { Grade } from '../../types';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { DataTable, Column } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { GradeDrawer } from './GradeDrawer';
import { GradeDetailModal } from './GradeDetailModal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Plus, Eye, Pencil, Power, FlaskConical, CheckCircle2 } from 'lucide-react';
import { formatDateTimeParts } from '../../lib/domainServices';

interface GradeListViewProps {
  onNavigateToRecipe: (gradeId: string) => void;
}

export const GradeListView: React.FC<GradeListViewProps> = ({ onNavigateToRecipe }) => {
  const {
    grades,
    gradeCategories,
    units,
    unitsMap,
    recipes,
    createGrade,
    updateGrade,
    toggleGradeStatus
  } = useErp();

  const { currentUser } = useAuth();
  const permissions = PermissionService.getGradePermission(currentUser.role);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [recipeStatusFilter, setRecipeStatusFilter] = useState('ALL');

  // Modals & Drawers
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedGradeForEdit, setSelectedGradeForEdit] = useState<Grade | null>(null);
  const [detailGrade, setDetailGrade] = useState<Grade | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Grade | null>(null);

  const filteredGrades = useMemo(() => {
    return grades.filter((g) => {
      // 1. Text search
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const matchCode = g.code.toLowerCase().includes(q);
        const matchName = g.name.toLowerCase().includes(q);
        if (!matchCode && !matchName) return false;
      }

      // 2. Category
      if (categoryFilter !== 'ALL' && g.categoryId !== categoryFilter) {
        return false;
      }

      // 3. Status
      if (statusFilter !== 'ALL' && g.status !== statusFilter) {
        return false;
      }

      // 4. Recipe Status
      if (recipeStatusFilter === 'AVAILABLE' && !g.activeRecipeVersion) {
        return false;
      }
      if (recipeStatusFilter === 'NOT_AVAILABLE' && g.activeRecipeVersion) {
        return false;
      }

      return true;
    });
  }, [grades, searchQuery, categoryFilter, statusFilter, recipeStatusFilter]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('ALL');
    setStatusFilter('ALL');
    setRecipeStatusFilter('ALL');
  };

  const handleExportCsv = () => {
    const headers = [
      'Grade Code',
      'Grade Name',
      'Category',
      'Unit',
      'Active Recipe Version',
      'Reorder Level',
      'Status',
      'Last Updated'
    ];

    const rows = filteredGrades.map((g) => {
      const cat = gradeCategories.find((c) => c.id === g.categoryId)?.name || '';
      const unit = unitsMap.get(g.unitId)?.shortCode || '';
      return [
        g.code,
        `"${g.name.replace(/"/g, '""')}"`,
        `"${cat}"`,
        unit,
        g.activeRecipeVersion || 'Not Available',
        g.reorderLevel || 0,
        g.status,
        new Date(g.lastUpdated).toLocaleString()
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `grades_catalog_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSaveGrade = (data: any) => {
    if (selectedGradeForEdit) {
      updateGrade(selectedGradeForEdit.id, data);
    } else {
      createGrade(data);
    }
  };

  const columns: Column<Grade>[] = [
    {
      key: 'code',
      header: 'Grade Code',
      sortable: true,
      render: (g) => (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setDetailGrade(g);
          }}
          className="font-mono hover:underline cursor-pointer text-sm font-medium text-brand-700 hover:text-brand-900"
          title="Click to view full Grade specifications"
        >
          {g.code}
        </button>
      )
    },
    {
      key: 'name',
      header: 'Grade Name',
      sortable: true,
      render: (g) => (
        <span className="block leading-snug text-sm font-semibold text-slate-900">{g.name}</span>
      )
    },
    {
      key: 'categoryId',
      header: 'Category',
      sortable: true,
      render: (g) => {
        const cat = gradeCategories.find((c) => c.id === g.categoryId);
        return <span className="text-sm font-semibold text-slate-900">{cat?.name || 'Unassigned'}</span>;
      }
    },
    {
      key: 'unitId',
      header: 'Unit',
      render: (g) => {
        const u = unitsMap.get(g.unitId);
        return <span className="font-mono text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md text-xs border border-slate-200 font-medium">{u?.shortCode || 'KG'}</span>;
      }
    },
    {
      key: 'activeRecipe',
      header: 'Active Recipe',
      sortable: true,
      render: (g) => {
        if (g.activeRecipeVersion) {
          return (
            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-brand-900 bg-brand-50 px-3 py-1 rounded-full border border-brand-300 shadow-2xs font-medium">
              <CheckCircle2 className="w-4 h-4 text-brand-700" />
              {g.activeRecipeVersion} Active
            </span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 text-slate-500 text-xs font-semibold italic bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">
            Not Available
          </span>
        );
      }
    },
    {
      key: 'status',
      header: 'Status',
      render: (g) => <StatusBadge status={g.status} size="sm" />
    },
    {
      key: 'lastUpdated',
      header: 'Last Updated',
      sortable: true,
      render: (g) => {
        const { dateStr, timeStr } = formatDateTimeParts(g.lastUpdated);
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
      className: 'text-right min-w-[160px] whitespace-nowrap',
      render: (g) => {
        return (
          <div className="flex items-center justify-end gap-1.5 pr-1" onClick={(e) => e.stopPropagation()}>
            {/* 1. View Details */}
            <button
              onClick={() => setDetailGrade(g)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
              title="View Grade Details & Specifications"
            >
              <Eye className="w-4 h-4" />
            </button>

            {/* 2. Edit */}
            {permissions.canEdit && (
              <button
                onClick={() => {
                  setSelectedGradeForEdit(g);
                  setIsDrawerOpen(true);
                }}
                className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                title="Edit Grade Properties"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}

            {/* 3. View Recipe */}
            <button
              onClick={() => onNavigateToRecipe(g.id)}
              className="p-1.5 rounded-lg text-brand-600 hover:text-brand-800 hover:bg-brand-50 transition cursor-pointer"
              title={g.activeRecipeVersion ? 'View / Manage Recipe Formula' : 'Create Recipe Formula'}
            >
              <FlaskConical className="w-4 h-4" />
            </button>

            {/* 4. Activate / Deactivate */}
            {permissions.canDeactivate && (
              <button
                onClick={() => setDeactivateTarget(g)}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  g.status === 'Active'
                    ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                    : 'text-brand-600 hover:text-brand-800 hover:bg-brand-50'
                }`}
                title={g.status === 'Active' ? 'Deactivate Grade' : 'Activate Grade'}
              >
                <Power className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      }
    }
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Grade Management"
        description="Catalog of finished polymer product grades manufactured by Vernoxy Polymers. Each grade links to an authorized formulation recipe."
        breadcrumbs={[{ label: 'Products' }, { label: 'Grades Catalog', active: true }]}
        actions={
          permissions.canCreate && (
            <button
              onClick={() => {
                setSelectedGradeForEdit(null);
                setIsDrawerOpen(true);
              }}
              className="bg-brand-700 hover:bg-brand-800 text-white transition flex items-center gap-2 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Add Grade
            </button>
          )
        }
      />

      {/* Filter and Search Bar */}
      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search grade name or GR code..."
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        totalCount={grades.length}
        filteredCount={filteredGrades.length}
        filters={[
          {
            key: 'category',
            label: 'Grade Category',
            value: categoryFilter,
            onChange: setCategoryFilter,
            options: [
              { label: 'All Categories', value: 'ALL' },
              ...gradeCategories.map((c) => ({ label: c.name, value: c.id }))
            ]
          },
          {
            key: 'status',
            label: 'Status',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { label: 'All Statuses', value: 'ALL' },
              { label: 'Active', value: 'Active' },
              { label: 'Inactive', value: 'Inactive' }
            ]
          },
          {
            key: 'recipeStatus',
            label: 'Recipe Status',
            value: recipeStatusFilter,
            onChange: setRecipeStatusFilter,
            options: [
              { label: 'All Recipe Statuses', value: 'ALL' },
              { label: 'Recipe Available', value: 'AVAILABLE' },
              { label: 'Recipe Not Available', value: 'NOT_AVAILABLE' }
            ]
          }
        ]}
      />

      {/* Table */}
      <DataTable
        columns={columns}
        data={filteredGrades}
        keyExtractor={(g) => g.id}
        pageSize={8}
        emptyMessage="No product grades found"
        emptySubtext="Try adjusting your search criteria or click 'Add Grade' above to create one."
      />

      {/* Add / Edit Drawer */}
      <GradeDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        gradeToEdit={selectedGradeForEdit}
        categories={gradeCategories}
        units={units}
        hasLockedUnit={
          selectedGradeForEdit ? recipes.some((r) => r.gradeId === selectedGradeForEdit.id) : false
        }
        onSubmit={handleSaveGrade}
      />

      {/* Detail Modal */}
      <GradeDetailModal
        isOpen={Boolean(detailGrade)}
        onClose={() => setDetailGrade(null)}
        grade={detailGrade}
        category={detailGrade ? gradeCategories.find((c) => c.id === detailGrade.categoryId) : undefined}
        unit={detailGrade ? unitsMap.get(detailGrade.unitId) : undefined}
        activeRecipe={detailGrade ? recipes.find((r) => r.gradeId === detailGrade.id && r.status === 'Active') : undefined}
        onOpenRecipe={(grade) => onNavigateToRecipe(grade.id)}
      />

      {/* Deactivate / Reactivate Confirm Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) {
            toggleGradeStatus(deactivateTarget.id);
          }
        }}
        title={deactivateTarget?.status === 'Active' ? 'Deactivate Grade?' : 'Reactivate Grade?'}
        message={
          deactivateTarget?.status === 'Active'
            ? `Deactivating ${deactivateTarget.code} (${deactivateTarget.name}) will exclude it from selection in new Customer POs and production batches, while preserving historical records.`
            : `Reactivate ${deactivateTarget?.code} (${deactivateTarget?.name}) for active sales and production.`
        }
        confirmLabel={deactivateTarget?.status === 'Active' ? 'Deactivate' : 'Reactivate'}
        variant={deactivateTarget?.status === 'Active' ? 'warning' : 'primary'}
      />
    </div>
  );
};
