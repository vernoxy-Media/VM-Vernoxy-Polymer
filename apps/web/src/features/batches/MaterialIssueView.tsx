import React from 'react';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { IssueAllMaterialsForm } from './IssueAllMaterialsForm';
import { MaterialIssueHistory } from './MaterialIssueHistory';

interface MaterialIssueViewProps {
  batchId: string;
  onSelectBatch: (batchId: string) => void;
  onBack: () => void;
}

/** The Material Issue screen: pick a batch, then issue its materials lot by lot. */
export const MaterialIssueView: React.FC<MaterialIssueViewProps> = ({ batchId, onSelectBatch, onBack }) => {
  const { batches } = useErp();
  const { currentUser } = useAuth();
  const canIssue = PermissionService.getBatchPermission(currentUser.role).canIssueMaterial;

  // material can only be issued to a Planned or In Progress batch
  const open = (status: string) => status === 'Planned' || status === 'In Progress';
  const batch = batches.find((b) => b.id === batchId) || null;
  const choices = batches.filter(
    (b) => b.id === batchId || (open(b.status) && b.rawMaterials.some((r) => r.balanceToIssue > 0))
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Material Issue"
        description="Issue raw materials to a batch, lot by lot. Every issue is recorded against its production batch."
        actions={
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
          >
            <ArrowLeft className="w-4 h-4 text-slate-500" />
            Back to Batches
          </button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
        <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="material-issue-batch">
          Batch / Work Order <span className="text-rose-500">*</span>
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <select
            id="material-issue-batch"
            value={batch ? batch.id : ''}
            onChange={(e) => onSelectBatch(e.target.value)}
            className="w-full sm:max-w-xl bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          >
            <option value="">Select a batch...</option>
            {choices.map((b) => (
              <option key={b.id} value={b.id}>
                {b.batchNo} – {b.gradeName} ({b.batchType}) – {b.status}
              </option>
            ))}
          </select>
          {batch && <StatusBadge status={batch.status} />}
        </div>
        {choices.length === 0 && (
          <p className="mt-2 text-xs text-slate-500">No Planned or In Progress batch is waiting for material.</p>
        )}
      </div>

      {batch && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          {canIssue && open(batch.status) ? (
            <IssueAllMaterialsForm key={batch.id} batch={batch} onIssued={() => {}} onCancel={onBack} cancelLabel="Back" />
          ) : (
            <p className="flex items-start gap-2 text-sm text-amber-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              {canIssue
                ? `Material cannot be issued to a batch in ${batch.status} status.`
                : 'Your role is not allowed to issue material.'}
            </p>
          )}
        </div>
      )}

      <MaterialIssueHistory />
    </div>
  );
};
