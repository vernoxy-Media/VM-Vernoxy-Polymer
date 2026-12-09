import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Database, Info, Save } from 'lucide-react';
import { RoleRecord, PermissionMatrix } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { PERMISSION_MODULES, PermissionModule, normalizeMatrix } from '../../lib/permissionCatalog';
import { effectiveMatrix } from './RoleMasterView';

interface PermissionMatrixViewProps {
  /** Role to highlight first (e.g. when arriving from Role Master). */
  initialRoleId?: string;
}

type Level = 'none' | 'view' | 'edit' | 'full';

/** What the "Edit" level grants: View + Create + Edit (or the module's own list, e.g. FG Stock = View + Record Waste). */
const editFlagsOf = (mod: PermissionModule): string[] =>
  mod.editFlags ?? mod.actions.map((a) => a.flag).filter((f) => f === 'canView' || f === 'canCreate' || f === 'canEdit');

const flagsForLevel = (mod: PermissionModule, level: Level): string[] =>
  level === 'none' ? [] : level === 'view' ? ['canView'] : level === 'edit' ? editFlagsOf(mod) : mod.actions.map((a) => a.flag);

const sameFlags = (a: string[], b: string[]) => a.length === b.length && a.every((f) => b.includes(f));

const sameMatrix = (a: PermissionMatrix, b: PermissionMatrix) =>
  PERMISSION_MODULES.every((m) => {
    const x = [...(a[m.key] || [])].sort().join(',');
    const y = [...(b[m.key] || [])].sort().join(',');
    return x === y;
  });


/** The highest level fully contained in what the role has (never shows more than the role really has). */
const levelOf = (mod: PermissionModule, flags: string[]): Level => {
  if (!flags.includes('canView')) return 'none';
  if (mod.actions.every((a) => flags.includes(a.flag))) return 'full';
  if (editFlagsOf(mod).every((f) => flags.includes(f))) return 'edit';
  return 'view';
};

const LEVEL_STYLE: Record<Level, string> = {
  none: 'bg-slate-50 text-slate-400 border-slate-200',
  view: 'bg-blue-50 text-blue-700 border-blue-200',
  edit: 'bg-violet-50 text-violet-700 border-violet-200',
  full: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const selectClass =
  'h-8 bg-white px-2 text-xs font-medium rounded-md border text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/20 cursor-pointer';

export const PermissionMatrixView: React.FC<PermissionMatrixViewProps> = ({ initialRoleId }) => {
  const { roles, currentUser, saveRole } = useAuth();
  const { showSuccess, showError } = useToast();

  // Only the roles the user touched are kept here; every other role is read straight from the saved data.
  const [edits, setEdits] = useState<Record<string, PermissionMatrix>>({});
  const [isSaving, setIsSaving] = useState(false);
  const highlightRef = useRef<HTMLTableCellElement>(null);

  useEffect(() => {
    highlightRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [initialRoleId, roles.length]);

  const baseOf = (r: RoleRecord): PermissionMatrix => effectiveMatrix(r);
  const currentOf = (r: RoleRecord): PermissionMatrix => edits[r.id] ?? baseOf(r);
  const isAdmin = (r: RoleRecord) => r.name === 'Admin';

  const dirtyRoles = useMemo(
    () => roles.filter((r) => edits[r.id] && !sameMatrix(edits[r.id], effectiveMatrix(r))),
    [roles, edits]
  );
  const isDirty = dirtyRoles.length > 0;

  const setRoleMatrix = (r: RoleRecord, m: PermissionMatrix) => {
    if (isAdmin(r)) return;
    setEdits((prev) => ({ ...prev, [r.id]: m }));
  };
  const setModule = (r: RoleRecord, modKey: string, flags: string[]) => setRoleMatrix(r, { ...currentOf(r), [modKey]: flags });

  // Remembers the level the user picked, so a module where Edit and Full are the same (Enquiries) keeps showing what was chosen.
  const [picked, setPicked] = useState<Record<string, Level>>({});
  const setLevel = (r: RoleRecord, mod: PermissionModule, level: Level) => {
    setPicked((prev) => ({ ...prev, [`${r.id}|${mod.key}`]: level }));
    setModule(r, mod.key, flagsForLevel(mod, level));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const failed: string[] = [];
      let saved = 0;
      for (const r of dirtyRoles) {
        const res = await saveRole({ id: r.id, permissions: normalizeMatrix(edits[r.id]) });
        if (res.success) {
          saved += 1;
          setEdits((prev) => {
            const next = { ...prev };
            delete next[r.id];
            return next;
          });
        } else {
          failed.push(`${r.name}: ${res.message}`);
        }
      }
      if (saved > 0) showSuccess('Permissions Saved', `${saved} role${saved === 1 ? '' : 's'} updated.`);
      if (failed.length > 0) showError('Could not save permissions', failed.join(' | '));
    } finally {
      setIsSaving(false);
    }
  };

  if (roles.length === 0) {
    return (
      <div className="space-y-4">
        <PageHeader title="Permission Matrix" description="Choose what each role can see and do." />
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs p-8 text-center max-w-2xl mx-auto">
          <div className="w-11 h-11 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-3">
            <Database className="w-5 h-5" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">Role Master is not set up yet</h3>
          <p className="text-sm text-slate-600 mt-1.5">
            Run <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">database/migrations/20261030000012_role_master.sql</span> in
            your database, then reload this page.
          </p>
        </div>
      </div>
    );
  }

  const groups = Array.from(new Set(PERMISSION_MODULES.map((m) => m.group)));
  const ownRoleEdited = dirtyRoles.some((r) => r.name === currentUser.role);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Permission Matrix"
        description="Pick a level for every role in every module. Changes apply to everyone holding the role."
      />

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-xl shadow-xs px-4 py-3">
        <span className="font-semibold text-slate-700">Levels:</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-slate-300" /> None – no access</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-blue-400" /> View – can only look</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-violet-400" /> Edit – can create and edit</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Full – every action</span>
        {ownRoleEdited && (
          <span className="inline-flex items-center gap-1.5 text-amber-800 font-medium">
            <AlertTriangle className="w-3.5 h-3.5" /> You are editing your own role. Saved changes apply to you immediately.
          </span>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm" style={{ minWidth: 220 + roles.length * 150 }}>
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th scope="col" className="sticky left-0 z-10 bg-slate-50 py-3 px-4 w-[220px] text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Module
                </th>
                {roles.map((r) => {
                  const highlighted = r.id === initialRoleId;
                  const changed = dirtyRoles.some((d) => d.id === r.id);
                  return (
                    <th
                      key={r.id}
                      scope="col"
                      ref={highlighted ? highlightRef : undefined}
                      aria-current={highlighted ? 'true' : undefined}
                      className={`py-3 px-2 text-center align-top min-w-[150px] ${highlighted ? 'bg-brand-50/60' : ''}`}
                    >
                      <div className="text-xs font-semibold uppercase tracking-wide text-slate-700 leading-tight">
                        {r.name}
                        {changed && <span className="ml-1 text-amber-600" title="Unsaved changes">•</span>}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <React.Fragment key={group}>
                  <tr className="bg-slate-50/60">
                    <td
                      colSpan={roles.length + 1}
                      className="sticky left-0 py-1.5 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wider border-y border-slate-100"
                    >
                      {group}
                    </td>
                  </tr>
                  {PERMISSION_MODULES.filter((m) => m.group === group).map((mod) => (
                    <tr key={mod.key} className="border-b border-slate-100 hover:bg-slate-50/50">
                      <td className="sticky left-0 z-10 bg-white py-2.5 px-4 font-medium text-slate-900">{mod.label}</td>
                      {roles.map((r) => {
                        const admin = isAdmin(r);
                        const flags = admin ? mod.actions.map((a) => a.flag) : currentOf(r)[mod.key] || [];
                        const chosen = picked[`${r.id}|${mod.key}`];
                        const level: Level = chosen && sameFlags(flagsForLevel(mod, chosen), flags.includes('canView') ? flags : []) ? chosen : levelOf(mod, flags);
                        return (
                          <td key={r.id} className={`py-2 px-2 ${r.id === initialRoleId ? 'bg-brand-50/30' : ''}`}>
                            <div className="flex items-center justify-center">
                              <select
                                aria-label={`${mod.label}: ${r.name}`}
                                value={level}
                                disabled={admin}
                                onChange={(e) => setLevel(r, mod, e.target.value as Level)}
                                className={`${selectClass} w-[110px] ${LEVEL_STYLE[level]} disabled:cursor-not-allowed disabled:opacity-80`}
                              >
                                <option value="none">None</option>
                                <option value="view">View</option>
                                <option value="edit">Edit</option>
                                <option value="full">Full</option>
                              </select>
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 text-xs text-slate-500 flex items-start gap-2">
          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            <strong className="text-slate-700">Admin</strong> always has full access and cannot be changed. <strong className="text-slate-700">View</strong> is
            required for every other permission. User Management, Role Master, Master Data, Audit Trail and Flush Test Data are always Admin-only and are not
            part of the matrix.
          </span>
        </div>
      </div>

      {/* Save bar */}
      <div
        className={`sticky bottom-3 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-md transition-colors bg-white ${
          isDirty ? 'border-brand-200' : 'border-slate-200'
        }`}
      >
        <span className={`text-sm ${isDirty ? 'text-slate-900 font-medium' : 'text-slate-500'}`}>
          {isDirty
            ? `You have unsaved changes in ${dirtyRoles.length} role${dirtyRoles.length === 1 ? '' : 's'}: ${dirtyRoles.map((r) => r.name).join(', ')}.`
            : 'No changes to save.'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEdits({})}
            disabled={!isDirty || isSaving}
            className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition cursor-pointer"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className="h-9 px-4 inline-flex items-center gap-2 text-sm font-medium text-white bg-brand-700 hover:bg-brand-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition cursor-pointer"
          >
            {isSaving ? (
              'Saving…'
            ) : (
              <>
                {isDirty ? <Save className="w-4 h-4" /> : <Check className="w-4 h-4" />} Save Permissions
              </>
            )}
          </button>
        </div>
      </div>

    </div>
  );
};
