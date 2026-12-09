import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { DispatchRecord } from '../../types';
import { useErp } from '../../context/ErpContext';
import { StatusBadge } from '../../components/ui/StatusBadge';
import {
  Truck,
  Printer} from 'lucide-react';
import { formatDate } from '../../lib/domainServices';

interface DispatchDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  dispatch: DispatchRecord | null;
}

export const DispatchDetailModal: React.FC<DispatchDetailModalProps> = ({
  isOpen,
  onClose,
  dispatch
}) => {
  const { executeDispatch, cancelDispatch, customers, salesOrders } = useErp();
  const [cancelReason, setCancelReason] = useState<string>('');
  const [isCancelling, setIsCancelling] = useState(false);

  if (!dispatch) return null;

  const isDraft = dispatch.status === 'Draft';
  const isCancelled = dispatch.status === 'Cancelled';

  const totalDispatchQty = dispatch.items.reduce((acc, curr) => acc + curr.dispatchQty, 0);

  const matchedCustomer = customers.find((c) => c.id === dispatch.customerId || c.name === dispatch.customerName);
  const matchedSO = salesOrders.find((s) => s.id === dispatch.salesOrderId || s.salesOrderNo === dispatch.salesOrderNo);

  const handlePrintChallan = () => {
    const esc = (v: unknown) =>
      String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

    const totalQty = dispatch.items.reduce((sum, it) => sum + (Number(it.dispatchQty) || 0), 0);
    const unit = dispatch.items[0]?.unit || 'KG';

    const rows = dispatch.items
      .map(
        (it, i) =>
          `<tr>
            <td style="text-align:center;font-weight:600;color:#64748b;">${i + 1}</td>
            <td>
              <div style="font-weight:700;color:#0f172a;">${esc(it.gradeName)}</div>
              <div style="font-size:11px;color:#64748b;font-family:'Plus Jakarta Sans',sans-serif;">Item Code: ${esc(it.gradeCode)}</div>
            </td>
            <td style="text-align:center;font-size:12px;color:#475569;">${esc(it.unit || 'KG')}</td>
            <td style="text-align:right;font-weight:800;font-size:14px;color:#0f172a;font-family:'Plus Jakarta Sans',sans-serif;">${esc(Number(it.dispatchQty).toLocaleString())}</td>
          </tr>`
      )
      .join('');

    const w = window.open('', '_blank', 'width=900,height=960');
    if (!w) {
      alert('Please allow pop-ups to print the challan.');
      return;
    }

    w.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <title>Delivery Challan - ${esc(dispatch.dispatchNo)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm 15mm;
    }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      font-family: 'Plus Jakarta Sans', sans-serif;
      margin: 0;
      padding: 24px;
      color: #0f172a;
      background: #ffffff;
      font-size: 13px;
      line-height: 1.4;
    }
    .challan-card {
      border: 1.5px solid #cbd5e1;
      border-radius: 12px;
      padding: 24px;
      max-width: 820px;
      margin: 0 auto;
      background: #fff;
    }
    .header-table {
      width: 100%;
      border-collapse: collapse;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .company-title {
      font-size: 24px;
      font-weight: 900;
      color: #1e3a8a;
      letter-spacing: -0.5px;
      margin: 0;
      text-transform: uppercase;
    }
    .company-sub {
      font-size: 11px;
      color: #475569;
      margin-top: 3px;
      font-weight: 500;
    }
    .doc-badge {
      display: inline-block;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      color: #0f172a;
      font-weight: 800;
      font-size: 16px;
      letter-spacing: 1px;
      padding: 6px 16px;
      border-radius: 8px;
      text-transform: uppercase;
    }
    .doc-status {
      font-size: 11px;
      font-weight: 700;
      color: #334155;
      margin-top: 4px;
      text-align: right;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .meta-grid {
      display: table;
      width: 100%;
      margin-bottom: 20px;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow: hidden;
    }
    .meta-row {
      display: table-row;
    }
    .meta-col {
      display: table-cell;
      width: 50%;
      padding: 12px 16px;
      vertical-align: top;
      border-bottom: 1px solid #e2e8f0;
    }
    .meta-col:first-child {
      border-right: 1px solid #e2e8f0;
      background: #f8fafc;
    }
    .meta-col:last-child {
      background: #ffffff;
    }
    .section-label {
      font-size: 10px;
      font-weight: 800;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      margin-bottom: 6px;
    }
    .info-line {
      margin-bottom: 4px;
      font-size: 12.5px;
    }
    .info-line b {
      color: #0f172a;
      font-weight: 700;
    }
    .info-label {
      display: inline-block;
      width: 120px;
      color: #64748b;
      font-size: 11.5px;
      font-weight: 500;
    }
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid #cbd5e1;
    }
    .items-table th {
      background: #0f172a;
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      padding: 10px 12px;
      border: none;
    }
    .items-table td {
      padding: 12px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 12.5px;
      vertical-align: middle;
    }
    .items-table tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    .items-table tfoot td {
      background: #f1f5f9;
      font-weight: 800;
      padding: 12px;
      border-top: 2px solid #cbd5e1;
      font-size: 13px;
    }
    .sig-section {
      margin-top: 60px;
      display: table;
      width: 100%;
      page-break-inside: avoid;
    }
    .sig-col {
      display: table-cell;
      width: 33.33%;
      text-align: center;
      padding: 0 12px;
      vertical-align: bottom;
    }
    .sig-line {
      border-top: 1.5px solid #0f172a;
      padding-top: 6px;
      font-size: 11px;
      font-weight: 700;
      color: #334155;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .sig-role {
      font-size: 9.5px;
      color: #64748b;
      margin-top: 2px;
    }
    @media print {
      body { padding: 0 !important; }
      .challan-card { border: none !important; padding: 0 !important; }
    }
  </style>
</head>
<body>
  <div class="challan-card">
    <table class="header-table">
      <tr>
        <td style="vertical-align:top;">
          <h1 class="company-title">Jay Polymers &amp; Machinery</h1>
          <div class="company-sub">Manufacturers of Premium Quality Polymer Grades &amp; Compounds</div>
          <div class="company-sub" style="color:#64748b;">Factory &amp; Regd. Office: Plot No. 42-A, GIDC Industrial Estate, Gujarat, India</div>
        </td>
        <td style="text-align:right;vertical-align:top;">
          <div class="doc-badge">Delivery Challan</div>
          <div class="doc-status">${esc(dispatch.status)} • ${esc(dispatch.dispatchType || 'Consignment')}</div>
        </td>
      </tr>
    </table>

    <div class="meta-grid">
      <div class="meta-row">
        <!-- Customer & Destination Details -->
        <div class="meta-col">
          <div class="section-label">Billed &amp; Shipped To (Consignee)</div>
          <div class="info-line" style="font-size:15px;color:#1e3a8a;"><b>${esc(dispatch.customerName)}</b></div>
          ${matchedCustomer?.code ? `<div class="info-line"><span class="info-label">Customer Code:</span><b>${esc(matchedCustomer.code)}</b></div>` : ''}
          ${matchedCustomer?.gstNumber ? `<div class="info-line"><span class="info-label">GSTIN / Tax ID:</span><b style="font-family:'Plus Jakarta Sans',sans-serif;">${esc(matchedCustomer.gstNumber)}</b></div>` : ''}
          <div class="info-line" style="margin-top:6px;">
            <span class="info-label">Delivery Address:</span>
            <div style="font-weight:600;color:#334155;margin-top:2px;line-height:1.4;">${esc(dispatch.deliveryAddress || matchedCustomer?.deliveryAddress || matchedCustomer?.billingAddress || 'Customer Standard Delivery Destination')}</div>
          </div>
        </div>

        <!-- Dispatch & Transport Details -->
        <div class="meta-col">
          <div class="section-label">Dispatch &amp; Transport Logistics</div>
          <div class="info-line"><span class="info-label">Challan / DSP No:</span><b style="font-family:'Plus Jakarta Sans',sans-serif;font-size:14px;color:#1e3a8a;">${esc(dispatch.dispatchNo)}</b></div>
          <div class="info-line"><span class="info-label">Dispatch Date:</span><b>${esc(formatDate(dispatch.dispatchDate))}</b></div>
          <div class="info-line"><span class="info-label">Sales Order No:</span><b style="font-family:'Plus Jakarta Sans',sans-serif;">${esc(dispatch.salesOrderNo)}</b></div>
          ${matchedSO?.customerPoNo ? `<div class="info-line"><span class="info-label">Customer PO Ref:</span><b>${esc(matchedSO.customerPoNo)}</b></div>` : ''}
          <div class="info-line" style="margin-top:8px;padding-top:6px;border-top:1px dashed #e2e8f0;">
            <span class="info-label">Vehicle No:</span><b style="font-family:'Plus Jakarta Sans',sans-serif;">${esc(dispatch.vehicleNo || 'Not Assigned')}</b>
          </div>
          <div class="info-line"><span class="info-label">LR / Docket No:</span><b>${esc(dispatch.lrChallanNo || '–')}</b></div>
          <div class="info-line">
            <span class="info-label">Driver Details:</span>
            <span>${esc(dispatch.driverName || '–')} ${dispatch.driverMobile ? `(${esc(dispatch.driverMobile)})` : ''}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Items Table -->
    <table class="items-table">
      <thead>
        <tr>
          <th style="width:45px;text-align:center;">#</th>
          <th>Description of Polymer Grade / Goods</th>
          <th style="width:90px;text-align:center;">UOM</th>
          <th style="width:140px;text-align:right;">Quantity</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="2" style="text-align:left;color:#475569;">Total Items: <b>${dispatch.items.length}</b></td>
          <td style="text-align:center;color:#475569;">Total Qty:</td>
          <td style="text-align:right;font-size:15px;color:#1e3a8a;font-family:'Plus Jakarta Sans',sans-serif;">${esc(totalQty.toLocaleString())} ${esc(unit)}</td>
        </tr>
      </tfoot>
    </table>

    <!-- Signature Section -->
    <div class="sig-section">
      <div class="sig-col">
        <div style="height:48px;"></div>
        <div class="sig-line">Prepared &amp; Dispatched By</div>
        <div class="sig-role">Authorized Store Executive</div>
      </div>
      <div class="sig-col">
        <div style="height:48px;"></div>
        <div class="sig-line">Transporter / Driver</div>
        <div class="sig-role">Carrier Confirmation</div>
      </div>
      <div class="sig-col">
        <div style="height:48px;"></div>
        <div class="sig-line">Received By (Customer)</div>
        <div class="sig-role">Stamp &amp; Signature with Date</div>
      </div>
    </div>
  </div>

  <script>
    window.onload = function() {
      // Allow slight delay for layout rendering before triggering print
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`);
    w.document.close();
  };

  const handleCancelSubmit = () => {
    if (!cancelReason.trim()) {
      alert('A cancellation reason is required.');
      return;
    }
    cancelDispatch(dispatch.id, cancelReason.trim());
    setIsCancelling(false);
    setCancelReason('');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Dispatch Consignment – ${dispatch.dispatchNo}`}
      subtitle={`Customer: ${dispatch.customerName} | Sales Order: ${dispatch.salesOrderNo}`}
      maxWidth="4xl"
    >
      <div className="space-y-6">
        {/* Top Summary Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="flex items-center gap-2.5">
            <StatusBadge status={dispatch.status} />
            <span className="text-xs font-black uppercase tracking-wider text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
              {dispatch.dispatchType}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs font-bold text-slate-600">
            <div>
              Date: <strong className="text-slate-900">{dispatch.dispatchDate}</strong>
            </div>
            <div>
              Total Quantity: <strong className="text-brand-800 text-sm font-black">{totalDispatchQty} {dispatch.items[0]?.unit || ''}</strong>
            </div>
          </div>
        </div>

        {/* Header Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <p className="text-xs font-extrabold uppercase text-slate-400">Sales Order No</p>
            <p className="text-sm font-black text-slate-900 mt-0.5">{dispatch.salesOrderNo}</p>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <p className="text-xs font-extrabold uppercase text-slate-400">Transporter / Vehicle</p>
            <p className="text-sm font-black text-slate-900 mt-0.5">{dispatch.vehicleNo || 'Not assigned'}</p>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <p className="text-xs font-extrabold uppercase text-slate-400">LR / Challan No</p>
            <p className="text-sm font-black text-slate-900 mt-0.5">{dispatch.lrChallanNo || '–'}</p>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <p className="text-xs font-extrabold uppercase text-slate-400">Driver Contact</p>
            <p className="text-sm font-bold text-slate-800 mt-0.5">
              {dispatch.driverName ? `${dispatch.driverName} (${dispatch.driverMobile || 'No mobile'})` : '–'}
            </p>
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl md:col-span-2">
            <p className="text-xs font-extrabold uppercase text-slate-400">Delivery Destination</p>
            <p className="text-xs font-semibold text-slate-700 mt-0.5 truncate">
              {dispatch.deliveryAddress || 'Standard customer shipping address'}
            </p>
          </div>
        </div>

        {/* Section: Grade Items Dispatched */}
        <div className="space-y-3">
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-1.5">
            Dispatched Finished Grade Lines
          </h4>

          <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 border-b border-slate-200 font-extrabold uppercase text-slate-700">
                <tr>
                  <th className="py-3 px-4">Grade Item</th>
                  <th className="py-3 px-3 text-right">Order Total</th>
                  <th className="py-3 px-3 text-right">Pending Pre-Dispatch</th>
                  <th className="py-3 px-4 text-right">Dispatched Qty</th>
                  <th className="py-3 px-3 text-right">Pending Post-Dispatch</th>
                  <th className="py-3 px-3">Stock Sourced From</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {dispatch.items.map((item) => {
                  const pendingAfter = Math.max(0, item.pendingQty - item.dispatchQty);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{item.gradeName}</p>
                        <p className="text-xs text-slate-400 font-mono">{item.gradeCode}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600">
                        {item.orderedQty} {item.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600">
                        {item.pendingQty} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-brand-800">
                        {item.dispatchQty} {item.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                        {pendingAfter} {item.unit}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        <span className="font-bold text-slate-800">
                          {item.takenFromCustomerStock} {item.unit}
                        </span>{' '}
                        (Cust){' '}
                        {item.takenFromGeneralStock > 0 && (
                          <span className="text-brand-800 font-bold">
                            + {item.takenFromGeneralStock} {item.unit} (Gen)
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cancellation Notice */}
        {isCancelled && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900">
            <p className="font-extrabold uppercase">Consignment Cancelled</p>
            <p className="mt-0.5">
              Reason: <strong>{dispatch.cancelledReason}</strong> (Cancelled by {dispatch.cancelledBy} on {formatDate(dispatch.cancelledAt)})
            </p>
          </div>
        )}

        {/* Cancel Confirmation Prompt */}
        {isCancelling && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3">
            <p className="text-xs font-bold text-amber-950">
              Provide cancellation reason. If already dispatched, warehouse stock and sales order pending quantities will be restored automatically:
            </p>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Truck breakdown / Wrong delivery address"
              className="w-full text-xs p-2.5 rounded-lg border border-slate-300 bg-white"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancelSubmit}
                className="px-3.5 py-1.5 bg-rose-700 text-white font-bold text-xs rounded-lg"
              >
                Confirm Cancellation
              </button>
              <button
                type="button"
                onClick={() => setIsCancelling(false)}
                className="px-3 py-1.5 bg-slate-200 text-slate-700 font-bold text-xs rounded-lg"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-slate-200">
          <div className="flex items-center gap-2">
            {!isCancelled && (
              <button
                type="button"
                onClick={handlePrintChallan}
                className="inline-flex items-center gap-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
              >
                <Printer className="w-4 h-4 text-slate-500" />
                Print Delivery Challan
              </button>
            )}

            {isDraft && (
              <button
                type="button"
                onClick={() => executeDispatch(dispatch.id)}
                className="inline-flex items-center gap-1.5 text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
              >
                <Truck className="w-4 h-4" />
                Execute & Mark Dispatched
              </button>
            )}

            {!isCancelled && !isCancelling && (
              <button
                type="button"
                onClick={() => setIsCancelling(true)}
                className="px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl transition cursor-pointer"
              >
                Cancel Dispatch
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};
