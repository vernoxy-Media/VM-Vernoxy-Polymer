import React from 'react';
import { Modal } from '../../components/ui/Modal';
import { BatchWorkOrder } from '../../types';
import { IssueAllMaterialsForm } from './IssueAllMaterialsForm';

interface IssueAllMaterialsModalProps {
  isOpen: boolean;
  onClose: () => void;
  batch: BatchWorkOrder | null;
}

/** The Material Issue form in a popup. The app itself opens the Material Issue screen (MaterialIssueView). */
export const IssueAllMaterialsModal: React.FC<IssueAllMaterialsModalProps> = ({ isOpen, onClose, batch }) => {
  if (!batch) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Issue Materials – ${batch.batchNo}`}
      subtitle={`Grade: ${batch.gradeName} | Status: ${batch.status} | ${batch.rawMaterials.length} material${batch.rawMaterials.length === 1 ? '' : 's'}`}
      maxWidth="5xl"
    >
      {isOpen && <IssueAllMaterialsForm batch={batch} onIssued={onClose} onCancel={onClose} />}
    </Modal>
  );
};
