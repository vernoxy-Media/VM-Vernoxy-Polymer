import React, { useState } from 'react';
import { RawMaterialReceipt } from '../../../types';
import { useErp } from '../../../context/ErpContext';
import { useAuth } from '../../../context/AuthContext';
import { PermissionService } from '../../../lib/permissions';
import { Modal } from '../../../components/ui/Modal';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { formatQuantity, formatDate, formatDateTimeParts } from '../../../lib/domainServices';
import {
  PackageCheck,
  CheckCircle2,
  XCircle,
  Pencil,
  AlertTriangle,
  Building2,
  FileText,
  Calendar} from 'lucide-react';

interface ReceiptDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  receipt: RawMaterialReceipt | null;
  onEdit?: (receipt: RawMaterialReceipt) => void;
}

export const ReceiptDetailModal: React.FC<ReceiptDetailModalProps> = ({
  isOpen,
  onClose,
  receipt,
  onEdit
}) => {
  const {
    materialsMap,
    unitsMap,
    rmCategories,
    approveRawMaterialReceipt,
    cancelRawMaterialReceipt
  } = useErp();
  const { currentUser } = useAuth();
  const permissions = PermissionService.getRawMaterialReceiptPermission(currentUser.role);

  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');

  if (!receipt) return null;

  const handleApprove = () => {
    const res = approveRawMaterialReceipt(receipt.id);
    if (res.success) {
      onClose();
    }
  };

  const handleConfirmCancel = () => {
    if (!cancelReason.trim()) {
      setCancelError('Cancellation reason is mandatory.');
      return;
    }
    const res = cancelRawMaterialReceipt(receipt.id, cancelReason.trim());
    if (res.success) {
      setShowCancelDialog(false);
      setCancelReason('');
      onClose();
    } else {
      setCancelError(res.message);
    }
  };

  const totalReceived = receipt.items.reduce((s, i) => s + i.receivedQty, 0);
  const totalRejected = receipt.items.reduce((s, i) => s + (i.rejectedQty || 0), 0);
  const totalApproved = receipt.items.reduce((s, i) => s + i.approvedQty, 0);

  return (
    <>
      <Modal
        isOpen={isOpen && !showCancelDialog}
        onClose={onClose}
        title={`Receipt Details: ${receipt.receiptNo}`}
        subtitle={`Inward raw material transaction recorded on ${formatDate(receipt.receiptDate)}`}
        maxWidth="4xl"
      >
        <div className="space-y-6">
          {/* Header Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Receipt Status
              </span>
              <StatusBadge status={receipt.status} />
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Supplier
              </span>
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 truncate" title={receipt.supplierName}>
                <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate">{receipt.supplierName}</span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Invoice / Challan No
              </span>
              <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-slate-800 truncate">
                <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>{receipt.supplierInvoiceNo}</span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1">
                Receipt Date
              </span>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>{formatDate(receipt.receiptDate)}</span>
              </div>
            </div>
          </div>

          {/* Secondary Details */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-slate-50/60 border border-slate-200 rounded-xl text-xs">
            <div>
              <span className="text-slate-500 font-medium">Vehicle No: </span>
              <span className="font-mono font-semibold text-slate-800">{receipt.vehicleNo || 'N/A'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Storage Location: </span>
              <span className="font-semibold text-slate-800">{receipt.storageLocation || 'Main Warehouse'}</span>
            </div>
            {receipt.materialCategoryId && (
              <div>
                <span className="text-slate-500 font-medium">Material Category: </span>
                <span className="font-semibold text-slate-800">
                  {rmCategories.find((c) => c.id === receipt.materialCategoryId)?.name || '—'}
                </span>
              </div>
            )}
            <div>
              <span className="text-slate-500 font-medium">Created By: </span>
              <span className="font-semibold text-slate-800">{receipt.createdBy}</span>
            </div>
            {receipt.remarks && (
              <div className="md:col-span-3 text-slate-600">
                <span className="text-slate-500 font-medium">Remarks: </span>
                {receipt.remarks}
              </div>
            )}
          </div>

          {/* Cancellation Alert if Cancelled */}
          {receipt.status === 'Cancelled' && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 text-rose-800">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold">This receipt was cancelled by {receipt.cancelledBy || 'User'}</p>
                <p className="text-rose-700">Reason: {receipt.cancelledReason || 'No reason provided'}</p>
                {receipt.cancelledAt && (
                  <p className="text-xs text-rose-500">
                    {formatDateTimeParts(receipt.cancelledAt).dateStr} {formatDateTimeParts(receipt.cancelledAt).timeStr}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Items Table */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <PackageCheck className="w-4 h-4 text-brand-600" />
              Inward Raw Materials ({receipt.items.length})
            </h4>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Lot No</th>
                    <th className="py-2.5 px-3">Raw Material</th>
                    <th className="py-2.5 px-3">Supplier Lot #</th>
                    <th className="py-2.5 px-3 text-right">Received</th>
                    <th className="py-2.5 px-3 text-right">Rejected</th>
                    <th className="py-2.5 px-3 text-right">Approved</th>
                    <th className="py-2.5 px-3">Unit</th>
                    <th className="py-2.5 px-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receipt.items.map((item, idx) => {
                    const mat = materialsMap.get(item.rawMaterialId);
                    const unitObj = unitsMap.get(item.unitId);
                    return (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {item.lotNo || '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-bold text-slate-900">{mat?.code || 'RM-???'}</p>
                          <p className="text-slate-500 text-xs">{mat?.name || 'Unknown Material'}</p>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">
                          {item.supplierLotNo || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-medium text-slate-700">
                          {formatQuantity(item.receivedQty)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-medium text-rose-600">
                          {item.rejectedQty > 0 ? formatQuantity(item.rejectedQty) : '0'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 bg-emerald-50/50">
                          {formatQuantity(item.approvedQty)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {unitObj?.shortCode || 'KG'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 text-xs">
                          {item.remarks || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 font-bold border-t border-slate-200">
                  <tr>
                    <td colSpan={3} className="py-2 px-3 text-slate-700">
                      Totals
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-800">
                      {formatQuantity(totalReceived)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-rose-600">
                      {formatQuantity(totalRejected)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-emerald-800 bg-emerald-100/40">
                      {formatQuantity(totalApproved)}
                    </td>
                    <td colSpan={2}></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            <div>
              {receipt.status === 'Draft' && permissions.canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (onEdit) onEdit(receipt);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Draft
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
              >
                Close
              </button>

              {/* Approve Button for Draft */}
              {receipt.status === 'Draft' && permissions.canApprove && (
                <button
                  type="button"
                  onClick={handleApprove}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition shadow-2xs cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve & Credit Stock
                </button>
              )}

              {/* Cancel Button (Draft by authorized user, Approved by Admin only) */}
              {receipt.status !== 'Cancelled' && (
                (receipt.status === 'Draft' && permissions.canCreate) ||
                (receipt.status === 'Approved' && permissions.canCancel)
              ) && (
                <button
                  type="button"
                  onClick={() => setShowCancelDialog(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Cancel Receipt
                </button>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {/* Cancel Dialog */}
      {showCancelDialog && (
        <Modal
          isOpen={true}
          onClose={() => {
            setShowCancelDialog(false);
            setCancelReason('');
            setCancelError('');
          }}
          title={`Cancel Receipt: ${receipt.receiptNo}`}
          subtitle="Stock reversal will occur if this receipt was previously approved."
          maxWidth="md"
        >
          <div className="space-y-4">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Warning: Irreversible Action
              </p>
              <p className="mt-1">
                Cancelling this receipt will deduct {formatQuantity(totalApproved)} of approved raw materials
                from inventory. Cancellation will be blocked if inventory would become negative.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Reason for Cancellation <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  setCancelError('');
                }}
                placeholder="e.g. Invoiced to wrong entity, shipment returned to vendor..."
                className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                  cancelError ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
                autoFocus
              />
              {cancelError && <p className="text-xs text-rose-500 mt-1">{cancelError}</p>}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setShowCancelDialog(false);
                  setCancelReason('');
                  setCancelError('');
                }}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 rounded-lg cursor-pointer"
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="inline-flex text-white bg-rose-600 hover:bg-rose-700 transition cursor-pointer items-center h-8 px-3 text-xs font-medium rounded-lg"
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
};
