import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { SalesOrder } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { PermissionService } from '../../lib/permissions';
import {
  FileText,
  Layers,
  History,
  Truck,
  Factory,
  Paperclip,
  XCircle,
  CheckCircle2,
  Pencil,
  Clock} from 'lucide-react';

interface SalesOrderDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: SalesOrder | null;
  onOpenEdit: (order: SalesOrder) => void;
  onOpenCancelModal: (order: SalesOrder) => void;
  onOpenCloseModal: (order: SalesOrder) => void;
  onOpenCreateBatchModal: (order: SalesOrder, gradeId?: string) => void;
  onOpenCreateDispatchModal: (order: SalesOrder, gradeId?: string) => void;
}

export const SalesOrderDetailModal: React.FC<SalesOrderDetailModalProps> = ({
  isOpen,
  onClose,
  order,
  onOpenEdit,
  onOpenCancelModal,
  onOpenCloseModal,
  onOpenCreateBatchModal,
  onOpenCreateDispatchModal
}) => {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'progress' | 'batches' | 'dispatches' | 'history'>('progress');

  if (!order) return null;

  const permissions = PermissionService.getSalesOrderPermission(currentUser.role);
  const isCancelled = order.status === 'Cancelled';
  const isCompleted = order.status === 'Completed';
  const hasDispatches = (order.linkedDispatches && order.linkedDispatches.length > 0) ||
    order.items.some((i) => (i.dispatchedQty || 0) > 0);
  const totalPending = order.items.reduce((sum, it) => sum + (it.pendingQty || 0), 0);
  const canClose = !isCancelled && !isCompleted && permissions.canClose && totalPending > 0;
  const canCancel = !isCancelled && !hasDispatches && permissions.canCancel;

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'Open':
        return 'bg-blue-50 text-blue-800 border-blue-200';
      case 'In Production':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'Partially Dispatched':
        return 'bg-purple-50 text-purple-800 border-purple-200';
      case 'Completed':
        return 'bg-emerald-50 text-emerald-800 border-emerald-300';
      case 'Cancelled':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Sales Order – ${order.salesOrderNo}`}
      subtitle={`Customer: ${order.customerName}`}
      maxWidth="4xl"
    >
      <div className="space-y-5">
        {/* Header Summary Card */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-brand-100/70 text-brand-800 rounded-xl">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-900 font-mono">
                  {order.salesOrderNo}
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${getStatusBadge(
                    order.status
                  )}`}
                >
                  {order.status}
                </span>
                {order.enquiryNo && (
                  <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-slate-200 text-slate-800 border border-slate-300">
                    From Won {order.enquiryNo}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                <span>Customer: <strong className="text-slate-800">{order.customerName}</strong></span>
                <span>•</span>
                <span>Order Date: <strong className="text-slate-800">{order.salesOrderDate}</strong></span>
                <span>•</span>
                <span>Delivery: <strong className="text-slate-800">{order.deliveryDate}</strong></span>
              </p>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200">
            {permissions.canEdit && !isCancelled && !isCompleted && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEdit(order);
                }}
                className="px-3 py-1.5 text-xs font-bold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            )}

            {canClose && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCloseModal(order);
                }}
                className="px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="Close order with pending quantity"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Close Order
              </button>
            )}

            {canCancel && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCancelModal(order);
                }}
                className="px-3 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                title="Cancel Sales Order"
              >
                <XCircle className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>
        </div>

        {/* Cancellation or Close Reason Alert */}
        {order.cancellationReason && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-900">
            <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Order Cancelled</p>
              <p className="mt-0.5 font-medium">{order.cancellationReason}</p>
            </div>
          </div>
        )}

        {order.closeRemark && (
          <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl flex items-start gap-2.5 text-xs text-blue-900">
            <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Order Closed with Remaining Quantity</p>
              <p className="mt-0.5 font-medium">{order.closeRemark}</p>
            </div>
          </div>
        )}

        {/* Section 6.5 Part 1: Header and Customer PO Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Header Details */}
          <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3 shadow-2xs">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
              Header Information
            </span>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-xs">Sales Order No</span>
                <span className="font-mono font-bold text-slate-900">{order.salesOrderNo}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-xs">Sales Order Date</span>
                <span className="font-semibold text-slate-900">{order.salesOrderDate}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-xs">Header Delivery Date</span>
                <span className="font-semibold text-slate-900">{order.deliveryDate}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-xs">Order Status</span>
                <span className="font-bold text-slate-900">{order.status}</span>
              </div>
              <div className="col-span-2">
                <span className="text-slate-400 block text-xs">Delivery Address</span>
                <span className="text-slate-700 leading-relaxed font-medium">
                  {order.deliveryAddress || 'Standard registered address'}
                </span>
              </div>
              {order.remarks && (
                <div className="col-span-2">
                  <span className="text-slate-400 block text-xs">Remarks / Instructions</span>
                  <span className="text-slate-700 font-medium">{order.remarks}</span>
                </div>
              )}
            </div>
          </div>

          {/* Customer PO Details */}
          <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3 shadow-2xs">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
              Customer Purchase Order (PO)
            </span>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block text-xs">Customer PO No</span>
                <span className="font-mono font-bold text-slate-900">
                  {order.customerPoNo || '— (No PO attached)'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-xs">Customer PO Date</span>
                <span className="font-semibold text-slate-900">
                  {order.customerPoDate || '—'}
                </span>
              </div>
              <div className="col-span-2 pt-1 border-t border-slate-100">
                <span className="text-slate-400 block text-xs mb-1.5">Customer PO Copy</span>
                {order.customerPoCopy ? (
                  <div className="p-2.5 bg-brand-50/60 border border-brand-200/70 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2 truncate">
                      <Paperclip className="w-4 h-4 text-brand-700 shrink-0" />
                      <span className="font-medium text-brand-900 truncate">
                        {order.customerPoCopy.fileName}
                      </span>
                      <span className="text-xs text-brand-700 shrink-0">
                        ({(order.customerPoCopy.fileSize / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                    {order.customerPoCopy.dataUrl && (
                      <a
                        href={order.customerPoCopy.dataUrl}
                        download={order.customerPoCopy.fileName}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-bold text-brand-700 hover:text-brand-900 underline shrink-0 cursor-pointer"
                      >
                        Download
                      </a>
                    )}
                  </div>
                ) : (
                  <span className="text-slate-400 italic">No document file attached</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs for Section 6.5 */}
        <div className="flex items-center gap-2 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('progress')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'progress'
                ? 'border-brand-700 text-brand-800'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Grade Progress ({order.items.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('batches')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'batches'
                ? 'border-brand-700 text-brand-800'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Factory className="w-4 h-4" />
            <span>Linked Batches ({order.linkedBatches.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dispatches')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'dispatches'
                ? 'border-brand-700 text-brand-800'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>Linked Dispatches ({order.linkedDispatches.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer ${
              activeTab === 'history'
                ? 'border-brand-700 text-brand-800'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <History className="w-4 h-4" />
            <span>History ({order.history.length})</span>
          </button>
        </div>

        {/* Tab 1: Grade Progress (Section 6.5 Example) */}
        {activeTab === 'progress' && (
          <div className="space-y-3">
            <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-3.5 py-2.5">Grade</th>
                    <th className="px-3.5 py-2.5 text-center">Active Recipe</th>
                    <th className="px-3.5 py-2.5 text-right">Ordered Qty</th>
                    <th className="px-3.5 py-2.5 text-right">Batch Qty</th>
                    <th className="px-3.5 py-2.5 text-right">Dispatched Qty</th>
                    <th className="px-3.5 py-2.5 text-right">Pending Qty</th>
                    <th className="px-3.5 py-2.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {order.items.map((it) => (
                    <tr key={it.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-3.5 py-2.5">
                        <span className="font-bold text-slate-900 block">{it.gradeName}</span>
                        <span className="text-xs text-slate-500 font-mono">{it.gradeCode}</span>
                        {it.lineDeliveryDate && (
                          <span className="text-xs text-slate-500 block">
                            Deliv: {it.lineDeliveryDate}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-mono font-bold ${
                            it.activeRecipeVersion !== 'Not Available'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {it.activeRecipeVersion}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                        {it.orderedQty.toLocaleString()} {it.unit}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-bold text-amber-700 tabular-nums">
                        {it.batchQty.toLocaleString()} {it.unit}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-bold text-purple-700 tabular-nums">
                        {it.dispatchedQty.toLocaleString()} {it.unit}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-bold tabular-nums">
                        <span
                          className={
                            it.pendingQty > 0
                              ? 'text-brand-800 font-extrabold'
                              : 'text-slate-400'
                          }
                        >
                          {it.pendingQty.toLocaleString()} {it.unit}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {PermissionService.canCreateBatchFromSalesOrder(currentUser.role) && !isCancelled && !isCompleted && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenCreateBatchModal(order, it.gradeId);
                              }}
                              className="px-2 py-1 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition cursor-pointer"
                              title="Create Batch"
                            >
                              + Batch
                            </button>
                          )}
                          {permissions.canCreateDispatch && !isCancelled && it.pendingQty > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenCreateDispatchModal(order, it.gradeId);
                              }}
                              className="px-2 py-1 text-xs font-bold text-purple-800 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg transition cursor-pointer"
                              title="Dispatch"
                            >
                              + Dispatch
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Linked Batches (Section 6.5) */}
        {activeTab === 'batches' && (
          <div className="space-y-3">
            {order.linkedBatches.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <Factory className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">No Linked Batches</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Production has not planned or produced any batches for this order yet.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5">Batch No</th>
                      <th className="px-3.5 py-2.5">Grade</th>
                      <th className="px-3.5 py-2.5">Batch Type</th>
                      <th className="px-3.5 py-2.5 text-center">Status</th>
                      <th className="px-3.5 py-2.5 text-right">Produced / Planned Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {order.linkedBatches.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-3.5 py-2.5 font-mono font-bold text-amber-800">
                          {b.batchNo}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span className="font-bold text-slate-900 block">{b.gradeName}</span>
                          <span className="text-xs text-slate-500 font-mono">{b.gradeCode}</span>
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700">{b.type}</td>
                        <td className="px-3.5 py-2.5 text-center">
                          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            {b.status}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                          {b.producedQty.toLocaleString()} {b.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Linked Dispatches (Section 6.5) */}
        {activeTab === 'dispatches' && (
          <div className="space-y-3">
            {order.linkedDispatches.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <Truck className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">No Dispatches Recorded</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  No shipments have been dispatched against this Sales Order.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5">Dispatch No</th>
                      <th className="px-3.5 py-2.5">Date</th>
                      <th className="px-3.5 py-2.5">Grade</th>
                      <th className="px-3.5 py-2.5">Type</th>
                      <th className="px-3.5 py-2.5 text-right">Quantity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {order.linkedDispatches.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-3.5 py-2.5 font-mono font-bold text-purple-800">
                          {d.dispatchNo}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600">{d.dispatchDate}</td>
                        <td className="px-3.5 py-2.5 font-bold text-slate-900">{d.gradeName}</td>
                        <td className="px-3.5 py-2.5 text-slate-700">{d.type}</td>
                        <td className="px-3.5 py-2.5 text-right font-bold text-purple-800 tabular-nums">
                          {d.quantity.toLocaleString()} {d.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: History (Section 6.5) */}
        {activeTab === 'history' && (
          <div className="space-y-3">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                Audit Trail & Status History
              </span>
              <div className="space-y-3">
                {order.history.map((h) => (
                  <div key={h.id} className="flex items-start gap-3 text-xs bg-white p-3 rounded-lg border border-slate-200">
                    <Clock className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800">{h.action}</span>
                        <span className="text-xs text-slate-400">
                          {new Date(h.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-0.5">{h.details}</p>
                      <span className="text-xs text-slate-400 mt-1 block">
                        By {h.changedBy} ({h.changedByRole})
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-200 text-xs text-slate-500">
          <span>Created: {new Date(order.createdAt).toLocaleDateString()}</span>
          <span>Last Updated: {new Date(order.lastUpdated).toLocaleString()}</span>
        </div>
      </div>
    </Modal>
  );
};
