import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { useErp } from '../../context/ErpContext';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { DispatchRecord, DispatchType } from '../../types';
import { todayLocal } from '../../lib/domainServices';
import { Truck, AlertCircle, Info, Save, Lock } from 'lucide-react';

interface DispatchDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  dispatchToEdit?: DispatchRecord | null;
  preselectedSalesOrderId?: string;
  preselectedCustomerId?: string;
}

export const DispatchDrawer: React.FC<DispatchDrawerProps> = ({
  isOpen,
  onClose,
  dispatchToEdit,
  preselectedSalesOrderId,
  preselectedCustomerId
}) => {
  const { customers, salesOrders, gradeStockLedger, dispatches, createDispatch, updateDispatch } = useErp();

  const isEditing = Boolean(dispatchToEdit && dispatchToEdit.status === 'Draft');

  const [dispatchDate, setDispatchDate] = useState<string>(todayLocal());
  const [customerId, setCustomerId] = useState<string>(preselectedCustomerId || '');
  const [salesOrderId, setSalesOrderId] = useState<string>(preselectedSalesOrderId || '');
  const [dispatchType, setDispatchType] = useState<DispatchType>('Full Dispatch');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [vehicleNo, setVehicleNo] = useState<string>('');
  const [driverName, setDriverName] = useState<string>('');
  const [driverMobile, setDriverMobile] = useState<string>('');
  const [lrChallanNo, setLrChallanNo] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');

  // Auto-generate preview Dispatch No (e.g. DSP-001)
  const nextDispatchNo = React.useMemo(() => {
    if (dispatchToEdit?.dispatchNo) return dispatchToEdit.dispatchNo;
    let maxNum = 0;
    dispatches.forEach((d) => {
      const match = d.dispatchNo?.match(/^DSP-(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    return `DSP-${String(maxNum + 1).padStart(3, '0')}`;
  }, [dispatches, dispatchToEdit]);

  // Per-grade dispatch quantity state
  const [dispatchQuantities, setDispatchQuantities] = useState<Record<string, number>>({});
  const [error, setError] = useState<string>('');
  const [notice, setNotice] = useState<string>('');

  const selectedSO = salesOrders.find((s) => s.id === salesOrderId);
  const selectedCustomer = customers.find((c) => c.id === customerId);

  // When sales order changes, fill customer, address, and initialize quantities
  const handleSelectSalesOrder = (soId: string) => {
    setSalesOrderId(soId);
    if (!soId) {
      setDispatchQuantities({});
      return;
    }

    const so = salesOrders.find((s) => s.id === soId);
    if (so) {
      setCustomerId(so.customerId);
      setDeliveryAddress(so.deliveryAddress || '');

      const initQtys: Record<string, number> = {};
      so.items.forEach((item) => {
        initQtys[item.gradeId] = item.pendingQty;
      });
      setDispatchQuantities(initQtys);
    }
  };

  React.useEffect(() => {
    if (isOpen) {
      setError('');
      setNotice('');

      if (dispatchToEdit) {
        setDispatchDate(dispatchToEdit.dispatchDate);
        setCustomerId(dispatchToEdit.customerId);
        setSalesOrderId(dispatchToEdit.salesOrderId);
        setDispatchType(dispatchToEdit.dispatchType);
        setDeliveryAddress(dispatchToEdit.deliveryAddress || '');
        setVehicleNo(dispatchToEdit.vehicleNo || '');
        setDriverName(dispatchToEdit.driverName || '');
        setDriverMobile(dispatchToEdit.driverMobile || '');
        setLrChallanNo(dispatchToEdit.lrChallanNo || '');
        setRemarks(dispatchToEdit.remarks || '');

        const initQtys: Record<string, number> = {};
        dispatchToEdit.items.forEach((item) => {
          initQtys[item.gradeId] = item.dispatchQty;
        });
        setDispatchQuantities(initQtys);
      } else {
        setDispatchDate(todayLocal());
        setVehicleNo('');
        setDriverName('');
        setDriverMobile('');
        setLrChallanNo('');
        setRemarks('');

        if (preselectedSalesOrderId) {
          handleSelectSalesOrder(preselectedSalesOrderId);
        } else {
          setSalesOrderId('');
          setCustomerId(preselectedCustomerId || '');
          setDispatchQuantities({});
        }
      }
    }
  }, [isOpen, dispatchToEdit, preselectedSalesOrderId, preselectedCustomerId]);

  // Dropdown options
  const customerOptions = customers
    .filter((c) => c.status === 'Active')
    .map((c) => ({
      value: c.id,
      label: c.name,
      sublabel: `Code: ${c.code}`
    }));

  const salesOrderOptions = salesOrders
    .filter((s) => {
      if (s.status === 'Completed' || s.status === 'Cancelled') return false;
      if (customerId && s.customerId !== customerId) return false;
      return true;
    })
    .map((s) => ({
      value: s.id,
      label: `${s.salesOrderNo} (${s.customerName})`,
      sublabel: `Delivery: ${s.deliveryDate} | Status: ${s.status}`
    }));

  // Build Grade rows for the selected Sales Order
  const gradeRows = (selectedSO?.items || []).map((item) => {
    const custName = selectedCustomer?.name || selectedSO?.customerName || '';

    // Customer Stock
    const custLedgers = gradeStockLedger.filter(
      (l) => l.gradeId === item.gradeId && l.customerName === custName
    );
    const customerStock = custLedgers.length > 0 ? custLedgers[0].balanceAfter : 0;

    // General Stock
    const genLedgers = gradeStockLedger.filter(
      (l) => l.gradeId === item.gradeId && l.customerName === 'General Stock'
    );
    const generalStock = genLedgers.length > 0 ? genLedgers[0].balanceAfter : 0;

    const currentDispatchQty = dispatchQuantities[item.gradeId] ?? (dispatchType === 'Full Dispatch' ? item.pendingQty : 0);

    const fromCust = Math.min(currentDispatchQty, customerStock);
    const remaining = currentDispatchQty - fromCust;
    const fromGen = remaining > 0 ? Math.min(remaining, generalStock) : 0;
    const shortage = currentDispatchQty - (fromCust + fromGen);

    return {
      gradeId: item.gradeId,
      gradeCode: item.gradeCode,
      gradeName: item.gradeName,
      unit: item.unit,
      orderedQty: item.orderedQty,
      dispatchedQty: item.dispatchedQty || 0,
      pendingQty: item.pendingQty,
      customerStock,
      generalStock,
      currentDispatchQty,
      fromCust,
      fromGen,
      shortage,
      isStockSufficient: shortage <= 0
    };
  });

  const handleQtyChange = (gradeId: string, val: number) => {
    const updated = { ...dispatchQuantities, [gradeId]: val };
    setDispatchQuantities(updated);

    // Section 10.5 Rule: If Partial Dispatch Qty equals the whole Pending Qty, change type to Full Dispatch
    if (selectedSO) {
      const allEqualPending = selectedSO.items.every((it) => {
        const q = updated[it.gradeId] ?? 0;
        return q === it.pendingQty;
      });
      if (allEqualPending) {
        if (dispatchType !== 'Full Dispatch') {
          // VM-036 Section 10.5: a Partial Dispatch that equals the whole Pending Qty becomes a Full Dispatch
          setNotice('The quantities equal the whole Pending Qty, so this dispatch has been changed to a Full Dispatch.');
        }
        setDispatchType('Full Dispatch');
      } else {
        setDispatchType('Partial Dispatch');
        setNotice('');
      }
    }
  };

  const handleSubmit = (actionStatus: 'Draft' | 'Dispatched') => {
    setError('');

    if (!salesOrderId) {
      setError('Please select an active Sales Order.');
      return;
    }

    if (!selectedSO) {
      setError('Selected sales order not found.');
      return;
    }

    if (dispatchDate < selectedSO.salesOrderDate) {
      setError(`Dispatch Date (${dispatchDate}) cannot be earlier than Sales Order Date (${selectedSO.salesOrderDate}).`);
      return;
    }

    const itemsPayload = gradeRows.map((r) => ({
      gradeId: r.gradeId,
      dispatchQty: r.currentDispatchQty
    }));

    const hasAnyQty = itemsPayload.some((i) => i.dispatchQty > 0);
    if (!hasAnyQty) {
      setError('Dispatch quantity must be greater than zero for at least one Grade.');
      return;
    }

    // Availability validation
    for (const r of gradeRows) {
      if (r.currentDispatchQty > r.pendingQty) {
        setError(`Dispatch quantity (${r.currentDispatchQty}) exceeds Pending Quantity (${r.pendingQty}) for ${r.gradeName}.`);
        return;
      }
      if (r.shortage > 0) {
        setError(
          dispatchType === 'Full Dispatch'
            ? 'Stock is not enough for Full Dispatch. Use Partial Dispatch.'
            : `Stock is not enough for ${r.gradeName}. Available total is ${r.customerStock + r.generalStock} ${r.unit}, needed ${r.currentDispatchQty} ${r.unit}.`
        );
        return;
      }
    }

    // VM-036 Section 10.4: if Customer Stock is not enough, the user confirms taking the balance from General Stock
    const generalStockLines = gradeRows.filter((r) => r.currentDispatchQty > 0 && r.fromGen > 0);
    if (generalStockLines.length > 0) {
      const detail = generalStockLines.map((r) => `${r.fromGen} ${r.unit} of ${r.gradeName}`).join(', ');
      if (!window.confirm(`Customer Stock is not enough. Take ${detail} from General Stock?`)) {
        return;
      }
    }

    if (isEditing && dispatchToEdit) {
      const res = updateDispatch(dispatchToEdit.id, {
        dispatchDate,
        dispatchType,
        deliveryAddress: deliveryAddress.trim() || undefined,
        vehicleNo: vehicleNo.trim() || undefined,
        driverName: driverName.trim() || undefined,
        driverMobile: driverMobile.trim() || undefined,
        lrChallanNo: lrChallanNo.trim() || undefined,
        remarks: remarks.trim() || undefined,
        items: itemsPayload
      });
      if (res.success) {
        onClose();
      }
      return;
    }

    const res = createDispatch({
      dispatchDate,
      customerId: selectedSO.customerId,
      salesOrderId,
      dispatchType,
      deliveryAddress,
      vehicleNo: vehicleNo.trim() || undefined,
      driverName: driverName.trim() || undefined,
      driverMobile: driverMobile.trim() || undefined,
      lrChallanNo: lrChallanNo.trim() || undefined,
      remarks: remarks.trim() || undefined,
      status: actionStatus,
      items: itemsPayload
    });

    if (res.success) {
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? `Edit Draft Dispatch: ${dispatchToEdit?.dispatchNo}` : 'Create Outward Dispatch'}
      subtitle={isEditing ? 'Modify draft consignment details, quantities, or transport info' : 'Dispatch finished grades against open sales order'}
      maxWidth="3xl"
    >
      <div className="space-y-6 pb-6">
        {/* Section A: Dispatch Header */}
        <div className="space-y-4">
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-1.5">
            A. Dispatch Header
          </h4>

          {/* Row 1: Dispatch No & Dispatch Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Dispatch No
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={nextDispatchNo}
                  disabled
                  readOnly
                  className="w-full text-sm p-2.5 pl-8 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 font-mono font-bold cursor-not-allowed"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 top-3" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Dispatch Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={dispatchDate}
                onChange={(e) => setDispatchDate(e.target.value)}
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>
          </div>

          {/* Row 2: Customer & Sales Order */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Customer <span className="text-rose-500">*</span>
              </label>
              <SearchableSelect
                options={customerOptions}
                value={customerId}
                onChange={(cId) => {
                  setCustomerId(cId);
                  setSalesOrderId('');
                  setDispatchQuantities({});
                }}
                placeholder="Searchable dropdown of Active Customers..."
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Sales Order <span className="text-rose-500">*</span>
              </label>
              <SearchableSelect
                options={salesOrderOptions}
                value={salesOrderId}
                onChange={handleSelectSalesOrder}
                placeholder="Searchable dropdown of Customer's Sales Orders..."
              />
            </div>
          </div>

          {/* Row 3: Dispatch Type */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Dispatch Type <span className="text-rose-500">*</span>
            </label>
            <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl max-w-md">
              <button
                type="button"
                onClick={() => {
                  setDispatchType('Full Dispatch');
                  if (selectedSO) {
                    const all: Record<string, number> = {};
                    selectedSO.items.forEach((it) => {
                      all[it.gradeId] = it.pendingQty;
                    });
                    setDispatchQuantities(all);
                  }
                }}
                className={`flex-1 py-1.5 text-xs font-black rounded-lg transition ${
                  dispatchType === 'Full Dispatch'
                    ? 'bg-white text-brand-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Full Dispatch
              </button>
              <button
                type="button"
                onClick={() => setDispatchType('Partial Dispatch')}
                className={`flex-1 py-1.5 text-xs font-black rounded-lg transition ${
                  dispatchType === 'Partial Dispatch'
                    ? 'bg-white text-brand-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Partial Dispatch
              </button>
            </div>
          </div>

          {/* Row 4: Delivery Address */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Delivery Address
            </label>
            <textarea
              rows={2}
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Filled from the Sales Order. Can be changed for this dispatch."
              className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>

          {/* Row 5: Transporter / Vehicle No & LR / Challan No */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Transporter / Vehicle No (Optional)
              </label>
              <input
                type="text"
                value={vehicleNo}
                onChange={(e) => setVehicleNo(e.target.value)}
                placeholder="e.g. GJ-01-AB-1234"
                className="w-full uppercase bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                LR / Challan No (Optional)
              </label>
              <input
                type="text"
                value={lrChallanNo}
                onChange={(e) => setLrChallanNo(e.target.value)}
                placeholder="e.g. LR-98765"
                className="w-full uppercase bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>
          </div>

          {/* Row 6: Driver Name / Mobile */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Driver Name (Optional)
              </label>
              <input
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="Driver full name"
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Driver Mobile (Optional)
              </label>
              <input
                type="tel"
                maxLength={10}
                value={driverMobile}
                onChange={(e) => setDriverMobile(e.target.value)}
                placeholder="e.g. 9876543210 (10 digits)"
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>
          </div>

          {/* Row 7: Remarks */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Remarks (Optional)
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Handle pallets with forklift"
              className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>
        </div>

        {/* Section B: Grade List (filled from the Sales Order) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-900">
              B. Grade List (filled from the Sales Order)
            </h4>
            <span className="text-xs text-slate-500 font-medium">
              Stock rule: Customer Stock taken first; balance from General Stock.
            </span>
          </div>

          {!selectedSO ? (
            <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
              Please select a Sales Order above to view pending order items and stock balances.
            </div>
          ) : (
            <div className="space-y-3">
              {gradeRows.map((r) => (
                <div
                  key={r.gradeId}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h5 className="font-extrabold text-sm text-slate-900">{r.gradeName}</h5>
                      <p className="text-xs text-slate-500 font-mono">
                        {r.gradeCode} | Ordered: {r.orderedQty} {r.unit} | Dispatched: {r.dispatchedQty} {r.unit} | Pending: {r.pendingQty} {r.unit}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-xs font-bold text-slate-700 whitespace-nowrap">
                        Dispatch Qty <span className="text-rose-500">*</span>:
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        max={r.pendingQty}
                        value={r.currentDispatchQty}
                        disabled={dispatchType === 'Full Dispatch'}
                        title={
                          dispatchType === 'Full Dispatch'
                            ? 'A Full Dispatch sends the whole Pending Qty. Choose Partial Dispatch to change it.'
                            : undefined
                        }
                        onChange={(e) =>
                          handleQtyChange(r.gradeId, parseFloat(e.target.value) || 0)
                        }
                        className="w-28 text-right text-xs p-1.5 font-mono font-black rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                      />
                      <span className="text-xs font-bold text-slate-600">{r.unit}</span>
                    </div>
                  </div>

                  {/* Stock Sourcing breakdown card */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-white p-2.5 rounded-lg border border-slate-200 font-medium">
                    <div>
                      <span className="text-slate-400 block text-xs uppercase font-bold">Customer Stock:</span>
                      <strong className="text-slate-800 font-mono">{r.customerStock} {r.unit}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-xs uppercase font-bold">General Stock:</span>
                      <strong className="text-brand-800 font-mono">{r.generalStock} {r.unit}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-xs uppercase font-bold">Allocation (Cust / Gen):</span>
                      <span className="text-indigo-800 font-bold font-mono">
                        {r.fromCust} / {r.fromGen} {r.unit}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-xs uppercase font-bold">Stock Check:</span>
                      {r.isStockSufficient ? (
                        <span className="text-emerald-700 font-black">Sufficient</span>
                      ) : (
                        <span className="text-rose-700 font-black">Short by {r.shortage} {r.unit}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {notice && (
          <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl flex items-center gap-2 text-xs text-sky-900 font-bold">
            <Info className="w-4 h-4 text-sky-600 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800 font-bold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>

          {isEditing ? (
            <button
              type="button"
              onClick={() => handleSubmit('Draft')}
              className="text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer flex items-center gap-1.5 h-9 px-4 text-sm font-medium rounded-lg"
            >
              <Save className="w-4 h-4" />
              Update Draft
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleSubmit('Draft')}
                className="text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer flex items-center gap-1.5 h-9 px-4 text-sm font-medium rounded-lg"
              >
                <Save className="w-4 h-4 text-slate-500" />
                Save as Draft
              </button>

              <button
                type="button"
                onClick={() => handleSubmit('Dispatched')}
                className="text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer flex items-center gap-1.5 h-9 px-4 text-sm font-medium rounded-lg"
              >
                <Truck className="w-4 h-4" />
                Save & Dispatch
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
};
