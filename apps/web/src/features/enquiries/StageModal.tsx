import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Enquiry, EnquiryStage } from '../../types';
import { useErp } from '../../context/ErpContext';
import { useAuth } from '../../context/AuthContext';
import {
  AlertTriangle,
  CheckCircle2,
  Info
} from 'lucide-react';

interface StageModalProps {
  isOpen: boolean;
  onClose: () => void;
  enquiry: Enquiry | null;
}

const STAGES: { stage: EnquiryStage; label: string; description: string }[] = [
  { stage: 'New', label: 'New', description: 'An enquiry has just been received.' },
  { stage: 'In Discussion', label: 'In Discussion', description: 'Talking to customer about quantity, price or specifications.' },
  { stage: 'Quotation Sent', label: 'Quotation Sent', description: 'Quotation has been shared with customer.' },
  { stage: 'On Hold', label: 'On Hold', description: 'Customer asked to wait. Can be moved back to In Discussion later.' },
  { stage: 'Won', label: 'Won', description: 'Customer confirmed order. Enables Sales Order creation.' },
  { stage: 'Lost', label: 'Lost', description: 'Customer not confirmed. Mandatory Lost Reason required.' }
];

export const StageModal: React.FC<StageModalProps> = ({
  isOpen,
  onClose,
  enquiry
}) => {
  const { changeEnquiryStage, reopenEnquiry } = useErp();
  const { currentUser } = useAuth();

  const [selectedStage, setSelectedStage] = useState<EnquiryStage | ''>('');
  const [remark, setRemark] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [error, setError] = useState('');

  if (!enquiry) return null;

  const isClosed = enquiry.stage === 'Won' || enquiry.stage === 'Lost';
  const isAdmin = currentUser.role === 'Admin';

  const handleStageSelect = (s: EnquiryStage) => {
    setSelectedStage(s);
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStage) {
      setError('Please select a stage to proceed.');
      return;
    }

    if (selectedStage === 'Lost' && !lostReason.trim()) {
      setError('Lost Reason is mandatory when changing stage to Lost.');
      return;
    }

    const result = changeEnquiryStage(enquiry.id, selectedStage, remark, lostReason);
    if (result.success) {
      onClose();
    }
  };

  const handleReopen = () => {
    const res = reopenEnquiry(enquiry.id, remark || 'Admin re-opened enquiry');
    if (res.success) {
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Update Stage – ${enquiry.enquiryNo}`}
      subtitle={`Customer: ${enquiry.customerName}`}
      maxWidth="md"
    >
      <div className="space-y-5">
        {/* Current Stage Indicator */}
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">
              Current Stage
            </span>
            <span className="text-sm font-extrabold text-slate-900 mt-0.5 inline-block">
              {enquiry.stage}
            </span>
          </div>

          <div className="text-right">
            <span className="text-xs text-slate-400 block font-medium">History Logs</span>
            <span className="text-xs font-bold text-brand-700">
              {enquiry.stageHistory.length} transition{enquiry.stageHistory.length > 1 ? 's' : ''}
            </span>
          </div>
        </div>

        {isClosed && !isAdmin ? (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>Enquiry is Closed ({enquiry.stage})</span>
            </div>
            <p className="text-xs text-rose-700 leading-relaxed">
              A Won or Lost enquiry is finalized and cannot change stage directly. Only an Administrator has permission to re-open it.
            </p>
          </div>
        ) : isClosed && isAdmin ? (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3">
            <div className="flex items-center gap-2 text-amber-800 font-bold text-xs">
              <Info className="w-4 h-4 shrink-0 text-amber-600" />
              <span>Admin Re-open Access</span>
            </div>
            <p className="text-xs text-amber-700 leading-relaxed">
              This enquiry is currently marked as <span className="font-bold">{enquiry.stage}</span>. As an Administrator, you can re-open it back to <span className="font-bold">In Discussion</span>.
            </p>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Re-open Reason / Remark
              </label>
              <input
                type="text"
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="Reason for re-opening this enquiry..."
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReopen}
                className="px-4 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-2xs cursor-pointer"
              >
                Re-open to In Discussion
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">
                Select New Stage:
              </label>

              <div className="space-y-2">
                {STAGES.map((s) => {
                  const isCurrent = enquiry.stage === s.stage;
                  const isSelected = selectedStage === s.stage;

                  return (
                    <div
                      key={s.stage}
                      onClick={() => !isCurrent && handleStageSelect(s.stage)}
                      className={`p-3 rounded-xl border text-xs transition cursor-pointer flex items-center justify-between ${
                        isCurrent
                          ? 'bg-slate-100/70 border-slate-200 text-slate-400 cursor-not-allowed'
                          : isSelected
                          ? 'bg-brand-50/80 border-brand-500 text-brand-950 ring-2 ring-brand-500/20 shadow-2xs'
                          : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-xs">{s.label}</span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-slate-200 text-slate-600">
                              Current
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{s.description}</p>
                      </div>

                      {isSelected && <CheckCircle2 className="w-4 h-4 text-brand-700 shrink-0" />}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Lost Reason (Mandatory if stage = Lost) */}
            {selectedStage === 'Lost' && (
              <div className="p-3.5 bg-rose-50/80 border border-rose-200 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-rose-900">
                  Lost Reason <span className="text-rose-600">* (Mandatory)</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
                  placeholder="e.g. Price too high, competitor selected, project shelved by client, delivery timeline not feasible..."
                  className="w-full bg-white border-rose-300 px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>
            )}

            {/* Remarks */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Stage Transition Remark <span className="text-slate-400 font-normal">(Saved in History)</span>
              </label>
              <input
                type="text"
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="e.g. Revised quote shared over WhatsApp; follow-up scheduled for Friday..."
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            {error && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!selectedStage}
                className="inline-flex text-white bg-brand-700 hover:bg-brand-800 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer items-center h-9 px-4 text-sm font-medium rounded-lg"
              >
                Save Stage Transition
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};
