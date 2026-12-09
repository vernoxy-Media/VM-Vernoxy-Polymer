import React, { useMemo, useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { useErp } from '../../context/ErpContext';
import { IssueMaterialModal } from '../batches/IssueMaterialModal';
import { openMaterialIssueScreen } from '../batches/materialIssueRoute';
import { Layers, AlertCircle } from 'lucide-react';

interface IssueMaterialPickerProps {
  isOpen: boolean;
  onClose: () => void;
  /** When given, only batches whose formula still needs this material are offered. */
  rawMaterialId?: string;
}

/**
 * VM-036 Section 7.7: raw material is issued to a Batch. This lets the Raw Material Inventory screen
 * start that same Issue Material flow: pick a Planned / In Progress batch, then issue against it.
 */
export const IssueMaterialPicker: React.FC<IssueMaterialPickerProps> = ({
  isOpen,
  onClose,
  rawMaterialId
}) => {
  const { batches } = useErp();
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [issuingBatchId, setIssuingBatchId] = useState<string>('');

  const eligibleBatches = useMemo(
    () =>
      batches.filter(
        (b) =>
          (b.status === 'Planned' || b.status === 'In Progress') &&
          b.rawMaterials.some(
            (r) => r.balanceToIssue > 0 && (!rawMaterialId || r.rawMaterialId === rawMaterialId)
          )
      ),
    [batches, rawMaterialId]
  );

  const issuingBatch = issuingBatchId ? batches.find((b) => b.id === issuingBatchId) || null : null;

  const closeAll = () => {
    setSelectedBatchId('');
    setIssuingBatchId('');
    onClose();
  };

  if (issuingBatch) {
    return (
      <IssueMaterialModal
        isOpen={isOpen}
        onClose={closeAll}
        batch={issuingBatch}
        rawMaterialId={rawMaterialId}
      />
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeAll}
      title="Issue Material to Batch"
      subtitle="Select the Batch / Work Order that the material is being issued to"
      maxWidth="md"
    >
      <div className="space-y-4">
        {eligibleBatches.length === 0 ? (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-xs text-amber-900 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              No Planned or In Progress batch is waiting for this material. Plan a batch first (material
              cannot be issued from a Draft or Cancelled batch).
            </span>
          </div>
        ) : (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Batch / Work Order <span className="text-rose-500">*</span>
            </label>
            <select
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            >
              <option value="">Select a batch...</option>
              {eligibleBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchNo} – {b.gradeName} ({b.batchType}
                  {b.trialVersion && b.trialVersion !== '–' ? ` ${b.trialVersion}` : ''}) – {b.status}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={closeAll}
            className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedBatchId}
            onClick={() => {
              if (rawMaterialId) {
                setIssuingBatchId(selectedBatchId);
                return;
              }
              closeAll();
              openMaterialIssueScreen(selectedBatchId);
            }}
            className="text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 h-9 px-4 text-sm font-medium rounded-lg"
          >
            <Layers className="w-4 h-4" />
            Continue
          </button>
        </div>
      </div>
    </Modal>
  );
};
