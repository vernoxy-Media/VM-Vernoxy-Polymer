import React, { useState, useMemo } from 'react';
import { AuditLog } from '../../types';
import { useErp } from '../../context/ErpContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { DataTable, Column } from '../../components/ui/DataTable';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { ShieldCheck } from 'lucide-react';
import { formatDateTimeParts } from '../../lib/domainServices';

export const AuditTrailView: React.FC = () => {
  const { auditLogs } = useErp();

  const [searchQuery, setSearchQuery] = useState('');
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const matchDetails = log.details.toLowerCase().includes(q);
        const matchEntity = log.entityName.toLowerCase().includes(q);
        const matchActor = log.actor.toLowerCase().includes(q);
        if (!matchDetails && !matchEntity && !matchActor) return false;
      }

      if (entityFilter !== 'ALL' && log.entityType !== entityFilter) {
        return false;
      }

      if (actionFilter !== 'ALL' && log.action !== actionFilter) {
        return false;
      }

      return true;
    });
  }, [auditLogs, searchQuery, entityFilter, actionFilter]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setEntityFilter('ALL');
    setActionFilter('ALL');
  };

  const handleExportCsv = () => {
    const headers = ['Timestamp', 'Entity Type', 'Target Entity', 'Action', 'Details', 'Actor', 'Role'];
    const rows = filteredLogs.map((l) => [
      new Date(l.createdAt).toLocaleString(),
      l.entityType,
      `"${l.entityName.replace(/"/g, '""')}"`,
      l.action,
      `"${l.details.replace(/"/g, '""')}"`,
      `"${l.actor}"`,
      l.actorRole
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `system_audit_trail_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const columns: Column<AuditLog>[] = [
    {
      key: 'createdAt',
      header: 'Timestamp',
      sortable: true,
      render: (l) => {
        const { dateStr, timeStr } = formatDateTimeParts(l.createdAt);
        return (
          <div className="whitespace-nowrap tabular-nums">
            <span className="block leading-tight text-sm text-slate-700">{dateStr}</span>
            {timeStr && <span className="block mt-0.5 text-xs text-slate-500">{timeStr}</span>}
          </div>
        );
      }
    },
    {
      key: 'entityType',
      header: 'Module / Entity',
      sortable: true,
      render: (l) => (
        <span className="text-slate-800 bg-slate-100 px-2.5 py-1 rounded-md text-xs border border-slate-200 shadow-2xs font-medium">
          {l.entityType}
        </span>
      )
    },
    {
      key: 'entityName',
      header: 'Target Record',
      sortable: true,
      render: (l) => <span className="font-bold text-brand-900 text-sm block leading-snug">{l.entityName}</span>
    },
    {
      key: 'action',
      header: 'Action',
      sortable: true,
      render: (l) => {
        const colors: Record<string, string> = {
          CREATE: 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold',
          UPDATE: 'bg-blue-50 text-blue-800 border-blue-300 font-bold',
          ACTIVATE: 'bg-brand-50 text-brand-800 border-brand-300 font-extrabold',
          DEACTIVATE: 'bg-amber-50 text-amber-900 border-amber-300 font-bold',
          STOCK_ADJUSTMENT: 'bg-purple-50 text-purple-800 border-purple-300 font-bold',
          VERSION_INCREMENT: 'bg-indigo-50 text-indigo-800 border-indigo-300 font-extrabold',
          STAGE_CHANGE: 'bg-cyan-50 text-cyan-800 border-cyan-300 font-bold',
          CONVERT_SO: 'bg-emerald-100 text-emerald-900 border-emerald-400 font-extrabold'
        };

        return (
          <span className={`px-2.5 py-1 rounded-md text-xs border shadow-2xs tracking-wide inline-block ${colors} font-medium`}>
            {l.action}
          </span>
        );
      }
    },
    {
      key: 'details',
      header: 'Audit Description',
      render: (l) => <span className="leading-relaxed block text-sm text-slate-700">{l.details}</span>
    },
    {
      key: 'actor',
      header: 'Executed By',
      sortable: true,
      render: (l) => (
        <div>
          <span className="block text-sm font-semibold text-slate-900">{l.actor}</span>
          <span className="block text-xs text-slate-500">{l.actorRole}</span>
        </div>
      )
    }
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Security & System Audit Trail"
        breadcrumbs={[{ label: 'System' }, { label: 'Audit Trail', active: true }]}
        badge={
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
            Append-Only Log
          </span>
        }
      />

      <SearchFilterBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search audit details, actor or record ID..."
        onResetFilters={handleResetFilters}
        onExportCsv={handleExportCsv}
        exportLabel="Export Audit Log CSV"
        totalCount={auditLogs.length}
        filteredCount={filteredLogs.length}
        filters={[
          {
            key: 'entityType',
            label: 'Entity',
            value: entityFilter,
            onChange: setEntityFilter,
            options: [
              { label: 'All Modules', value: 'ALL' },
              { label: 'Customer', value: 'Customer' },
              { label: 'RawMaterial', value: 'RawMaterial' },
              { label: 'Grade', value: 'Grade' },
              { label: 'GradeRecipe', value: 'GradeRecipe' },
              { label: 'Stock', value: 'Stock' }
            ]
          },
          {
            key: 'action',
            label: 'Action',
            value: actionFilter,
            onChange: setActionFilter,
            options: [
              { label: 'All Actions', value: 'ALL' },
              { label: 'CREATE', value: 'CREATE' },
              { label: 'UPDATE', value: 'UPDATE' },
              { label: 'ACTIVATE', value: 'ACTIVATE' },
              { label: 'DEACTIVATE', value: 'DEACTIVATE' },
              { label: 'STOCK_ADJUSTMENT', value: 'STOCK_ADJUSTMENT' },
              { label: 'VERSION_INCREMENT', value: 'VERSION_INCREMENT' }
            ]
          }
        ]}
      />

      <DataTable
        columns={columns}
        data={filteredLogs}
        keyExtractor={(l) => l.id}
        pageSize={10}
        emptyMessage="No audit records match your filters"
      />
    </div>
  );
};
