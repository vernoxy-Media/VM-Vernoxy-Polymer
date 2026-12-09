import React from 'react';
import { Modal } from '../../components/ui/Modal';
import { Enquiry } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useErp } from '../../context/ErpContext';
import { formatQuantity } from '../../lib/domainServices';
import {
  FileText,
  History,
  ShoppingCart,
  Pencil,
  GitCommit} from 'lucide-react';

interface EnquiryDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  enquiry: Enquiry | null;
  onOpenEdit: (enquiry: Enquiry) => void;
  onOpenStageModal: (enquiry: Enquiry) => void;
  canEdit?: boolean;
}

export const EnquiryDetailModal: React.FC<EnquiryDetailModalProps> = ({
  isOpen,
  onClose,
  enquiry,
  onOpenEdit,
  onOpenStageModal,
  canEdit = true
}) => {
  const { currentUser } = useAuth();
  const { convertEnquiryToSalesOrder } = useErp();

  if (!enquiry) return null;

  const isClosed = enquiry.stage === 'Won' || enquiry.stage === 'Lost';
  const isWon = enquiry.stage === 'Won';
  const isAdmin = currentUser.role === 'Admin';

  const handleCreateSalesOrder = () => {
    convertEnquiryToSalesOrder(enquiry.id);
  };

  const getStageBadgeColor = (stage: string) => {
    switch (stage) {
      case 'New':
        return 'bg-blue-50 text-blue-800 border-blue-200';
      case 'In Discussion':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'Quotation Sent':
        return 'bg-purple-50 text-purple-800 border-purple-200';
      case 'On Hold':
        return 'bg-slate-100 text-slate-700 border-slate-300';
      case 'Won':
        return 'bg-emerald-50 text-emerald-800 border-emerald-300';
      case 'Lost':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Enquiry Details – ${enquiry.enquiryNo}`}
      subtitle={`Customer: ${enquiry.customerName}`}
      maxWidth="4xl"
    >
      <div className="space-y-5">
        {/* Top Summary Header Banner */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-brand-100/70 text-brand-800 rounded-xl">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900 font-mono">
                  {enquiry.enquiryNo}
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getStageBadgeColor(
                    enquiry.stage
                  )}`}
                >
                  {enquiry.stage}
                </span>
                {enquiry.linkedSalesOrderNo && (
                  <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1">
                    <ShoppingCart className="w-3 h-3" />
                    {enquiry.linkedSalesOrderNo}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Received on <span className="font-semibold text-slate-700">{enquiry.enquiryDate}</span> • Created by <span className="font-semibold text-slate-700">{enquiry.createdBy}</span>
              </p>
            </div>
          </div>

          {/* Quick Actions in Detail Modal */}
          <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto justify-end">
            {canEdit && (!isClosed || isAdmin) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEdit(enquiry);
                }}
                className="inline-flex items-center gap-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer h-8 px-3 text-xs font-medium rounded-lg"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStageModal(enquiry);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-brand-800 bg-brand-50 hover:bg-brand-100 border border-brand-200/80 rounded-xl transition cursor-pointer shadow-2xs"
              >
                <GitCommit className="w-3.5 h-3.5" />
                Change Stage
              </button>
            )}

            {/* Rule 5.5 & 5.7: Create Sales Order shown only when Stage = Won */}
            {isWon && (
              <button
                type="button"
                onClick={handleCreateSalesOrder}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl shadow-sm transition cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                {enquiry.linkedSalesOrderNo ? 'View Sales Order' : 'Create Sales Order'}
              </button>
            )}
          </div>
        </div>

        {/* Section 1: Header Information */}
        <div className="space-y-3">
          <h4 className="text-xs font-extrabold text-slate-600 uppercase tracking-wider">
            1. Enquiry Information
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 bg-white border border-slate-200 rounded-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Customer Name
              </span>
              <span className="text-xs font-extrabold text-slate-900 mt-0.5 block truncate">
                {enquiry.customerName}
              </span>
            </div>

            <div className="p-3 bg-white border border-slate-200 rounded-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Contact Person
              </span>
              <span className="text-xs font-bold text-slate-800 mt-0.5 block">
                {enquiry.contactPerson || '—'}
              </span>
            </div>

            <div className="p-3 bg-white border border-slate-200 rounded-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Enquiry Source
              </span>
              <span className="text-xs font-bold text-slate-800 mt-0.5 block">
                {enquiry.enquirySource || 'Direct / Unspecified'}
              </span>
            </div>

            <div className="p-3 bg-white border border-slate-200 rounded-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Expected Delivery Date
              </span>
              <span className="text-xs font-bold text-slate-800 mt-0.5 block">
                {enquiry.expectedDeliveryDate || 'Flexible / Unspecified'}
              </span>
            </div>

            <div className="p-3 bg-white border border-slate-200 rounded-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Follow-up Date
              </span>
              <span className="text-xs font-bold text-brand-800 mt-0.5 block font-mono">
                {enquiry.followUpDate || '—'}
              </span>
            </div>

            <div className="p-3 bg-white border border-slate-200 rounded-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Current Stage
              </span>
              <span className="text-xs font-bold text-slate-900 mt-0.5 block">
                {enquiry.stage}
              </span>
            </div>

            <div className="p-3 bg-white border border-slate-200 rounded-xl sm:col-span-2">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                Linked Sales Order
              </span>
              <span className="text-xs font-mono font-bold text-emerald-800 mt-0.5 block">
                {enquiry.linkedSalesOrderNo || 'None (Created once Won)'}
              </span>
            </div>
          </div>

          {enquiry.lostReason && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl space-y-1">
              <span className="text-xs font-extrabold text-rose-900 uppercase tracking-wider block">
                Lost Reason
              </span>
              <p className="text-xs text-rose-800 font-medium leading-relaxed">
                {enquiry.lostReason}
              </p>
            </div>
          )}

          {enquiry.remarks && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block">
                Remarks / Commercial Notes
              </span>
              <p className="text-xs text-slate-800 leading-relaxed font-medium">
                {enquiry.remarks}
              </p>
            </div>
          )}
        </div>

        {/* Section 2: Grade Items Table */}
        <div className="space-y-3">
          <h4 className="text-xs font-extrabold text-slate-600 uppercase tracking-wider flex items-center justify-between">
            <span>2. Requested Grades ({enquiry.items.length})</span>
            <span className="text-xs text-slate-500 font-normal">
              Total Quantity:{' '}
              <strong className="text-slate-800">
                {formatQuantity(
                  enquiry.items.reduce((s, it) => s + (it.requiredQuantity || 0), 0)
                )}{' '}
                KG
              </strong>
            </span>
          </h4>

          <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5">#</th>
                  <th className="px-3.5 py-2.5">Grade</th>
                  <th className="px-3.5 py-2.5 text-right">Required Qty</th>
                  <th className="px-3.5 py-2.5 text-center">Unit</th>
                  <th className="px-3.5 py-2.5 text-center">Active Recipe</th>
                  <th className="px-3.5 py-2.5">Special Requirement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enquiry.items.map((item, idx) => {
                  const hasRecipe =
                    item.activeRecipeVersion !== 'Not Available' &&
                    item.activeRecipeVersion !== '—';

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-3.5 py-2.5 font-bold text-slate-400">{idx + 1}</td>
                      <td className="px-3.5 py-2.5">
                        <span className="font-bold text-slate-900 block">{item.gradeName}</span>
                        <span className="text-xs text-slate-500 font-mono">{item.gradeCode}</span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900">
                        {formatQuantity(item.requiredQuantity)}
                      </td>
                      <td className="px-3.5 py-2.5 text-center font-bold text-slate-600">
                        {item.unit}
                      </td>
                      <td className="px-3.5 py-2.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-extrabold border inline-block ${
                            hasRecipe
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {item.activeRecipeVersion}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-700">
                        {item.specialRequirement || <span className="text-slate-400 italic">None specified</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section 3: Stage History Log (Rule 5.5 & 5.6) */}
        <div className="space-y-3">
          <h4 className="text-xs font-extrabold text-slate-600 uppercase tracking-wider flex items-center gap-2">
            <History className="w-4 h-4 text-brand-700" />
            3. Stage Transition History
          </h4>

          <div className="border border-slate-200 rounded-xl bg-white shadow-2xs divide-y divide-slate-100">
            {enquiry.stageHistory.map((hist, idx) => (
              <div key={hist.id} className="p-3.5 flex items-start gap-3 text-xs">
                <div className="p-1.5 bg-slate-100 rounded-lg text-slate-600 shrink-0 mt-0.5">
                  <GitCommit className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-slate-900">{hist.stage}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-600 font-medium">
                        By <strong className="text-slate-800">{hist.changedBy}</strong> ({hist.changedByRole})
                      </span>
                    </div>
                    <span className="text-xs text-slate-400 font-mono">
                      {new Date(hist.timestamp).toLocaleString()}
                    </span>
                  </div>

                  {hist.remark && (
                    <p className="text-xs text-slate-700 mt-1 bg-slate-50 p-2 rounded-lg border border-slate-100">
                      Remark: {hist.remark}
                    </p>
                  )}

                  {hist.lostReason && (
                    <p className="text-xs text-rose-700 mt-1 bg-rose-50 p-2 rounded-lg border border-rose-200 font-medium">
                      Lost Reason: {hist.lostReason}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
};
