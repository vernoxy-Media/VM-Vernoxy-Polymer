import React, { useState, useEffect, useMemo } from 'react';
import { useScrollToNewRow } from '../../../lib/useScrollToNewRow';
import { RawMaterialReceipt } from '../../../types';
import { materialsOfSupplier } from '../../../lib/supplierMaterials';
import { assignLotNos } from '../../../lib/lotNumbers';
import { useErp } from '../../../context/ErpContext';
import { useToast } from '../../../context/ToastContext';
import { Modal } from '../../../components/ui/Modal';
import { SearchableSelect } from '../../../components/ui/SearchableSelect';
import { formatQuantity, todayLocal } from '../../../lib/domainServices';
import { Plus, Trash2, CheckCircle2, PackageCheck, Lock } from 'lucide-react';

interface ReceiptDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  receiptToEdit?: RawMaterialReceipt | null;
  preselectedMaterialId?: string;
}

interface FormItem {
  categoryId: string; // narrows this row's material list; not saved with the item
  rawMaterialId: string;
  unitId: string;
  receivedQty: string;
  rejectedQty: string;
  supplierLotNo: string;
  remarks: string;
}

const emptyItem = (categoryId = ''): FormItem => ({
  categoryId,
  rawMaterialId: '',
  unitId: '',
  receivedQty: '',
  rejectedQty: '0',
  supplierLotNo: '',
  remarks: ''
});

export const ReceiptDrawer: React.FC<ReceiptDrawerProps> = ({
  isOpen,
  onClose,
  receiptToEdit,
  preselectedMaterialId
}) => {
  const {
    rawMaterials,
    rawMaterialReceipts,
    suppliers,
    rmCategories,
    units,
    unitsMap,
    storageLocations,
    createRawMaterialReceipt,
    updateRawMaterialReceipt
  } = useErp();
  const { showError } = useToast();

  const previewReceiptNo = useMemo(() => {
    if (receiptToEdit?.receiptNo) return receiptToEdit.receiptNo;
    let maxNum = 0;
    rawMaterialReceipts.forEach((r) => {
      const match = r.receiptNo?.match(/^MR-(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    return `MR-${String(maxNum + 1).padStart(3, '0')}`;
  }, [receiptToEdit, rawMaterialReceipts]);

  const [receiptDate, setReceiptDate] = useState(() => todayLocal());
  const [supplierName, setSupplierName] = useState('');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [storageLocation, setStorageLocation] = useState('');
  const [remarks, setRemarks] = useState('');

  // Each row picks its own Material Category. The choices come from the Supplier Master: the
  // categories the chosen supplier supplies.
  const categoriesOfSupplier = (name: string) =>
    suppliers.find((s) => s.name === name.trim())?.materialCategoryIds || [];
  const supplierCategoryIds = categoriesOfSupplier(supplierName);
  // with exactly one category there is nothing to choose, so rows start with it
  const onlyCategory = (name: string) => {
    const ids = categoriesOfSupplier(name);
    return ids.length === 1 ? ids[0] : '';
  };

  const categoryOptionsFor = (selectedId: string) =>
    rmCategories.filter((c) => supplierCategoryIds.includes(c.id) || c.id === selectedId);

  // Supplier first: only what Supplier Management says this supplier supplies,
  // narrowed by the row's category when one is chosen
  const materialsFor = (categoryId: string) => {
    const trimmed = supplierName.trim().toLowerCase();
    // Section 3.4: Materials whose Default Supplier is the selected supplier are shown first.
    return materialsOfSupplier(rawMaterials, suppliers, supplierName)
      .filter((m) => !categoryId || m.categoryId === categoryId)
      .sort((a, b) => {
        const aMatches = a.defaultSupplier && a.defaultSupplier.trim().toLowerCase() === trimmed;
        const bMatches = b.defaultSupplier && b.defaultSupplier.trim().toLowerCase() === trimmed;
        if (aMatches && !bMatches) return -1;
        if (!aMatches && bMatches) return 1;
        return a.name.localeCompare(b.name);
      });
  };

  const [items, setItems] = useState<FormItem[]>([emptyItem()]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Reset or initialize form
  useEffect(() => {
    if (isOpen) {
      if (receiptToEdit) {
        setReceiptDate(receiptToEdit.receiptDate);
        setSupplierName(receiptToEdit.supplierName);
        setSupplierInvoiceNo(receiptToEdit.supplierInvoiceNo);
        setVehicleNo(receiptToEdit.vehicleNo || '');
        setStorageLocation(receiptToEdit.storageLocation || '');
        setRemarks(receiptToEdit.remarks || '');
        setItems(
          receiptToEdit.items.map((i) => ({
            categoryId: rawMaterials.find((m) => m.id === i.rawMaterialId)?.categoryId || '',
            rawMaterialId: i.rawMaterialId,
            unitId: i.unitId,
            receivedQty: String(i.receivedQty),
            rejectedQty: String(i.rejectedQty || 0),
            supplierLotNo: i.supplierLotNo || '',
            remarks: i.remarks || ''
          }))
        );
      } else {
        const today = todayLocal();
        setReceiptDate(today);
        setSupplierName('');
        setSupplierInvoiceNo('');
        setVehicleNo('');
        setStorageLocation('');
        setRemarks('');

        const defaultMat = rawMaterials.find((m) => m.status === 'Active' && m.id === preselectedMaterialId);

        setItems([
          {
            categoryId: defaultMat ? defaultMat.categoryId : '',
            rawMaterialId: defaultMat ? defaultMat.id : '',
            unitId: defaultMat ? defaultMat.unitId : '',
            receivedQty: '',
            rejectedQty: '0',
            supplierLotNo: '',
            remarks: ''
          }
        ]);
      }
      setErrors({});
    }
  }, [isOpen, receiptToEdit, preselectedMaterialId]);

  // Shown in each row before saving; the same function gives the numbers when the receipt is saved
  const lotNos = assignLotNos(rawMaterialReceipts, items.map((i) => i.rawMaterialId), receiptToEdit?.items);

  // Handle adding an item row
  const rowList = useScrollToNewRow(items.length);

  const handleAddItem = () => {
    rowList.markAdded();
    setItems((prev) => [...prev, emptyItem(onlyCategory(supplierName))]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) {
      showError('Validation Error', 'A receipt must contain at least one raw material item.');
      return;
    }
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleItemChange = (index: number, field: keyof FormItem, value: string) => {
    setItems((prev) => {
      const next = [...prev];
      const current = { ...next[index], [field]: value };

      // If raw material changed, use its default unit
      if (field === 'rawMaterialId') {
        const mat = rawMaterials.find((m) => m.id === value);
        if (mat) {
          current.unitId = mat.unitId;
          current.categoryId = mat.categoryId; // category and material always match
        }
      }

      // A new row category that does not fit the chosen material empties this row only,
      // so a quantity can never move to another material
      if (field === 'categoryId' && value) {
        const mat = rawMaterials.find((m) => m.id === current.rawMaterialId);
        if (mat && mat.categoryId !== value) {
          next[index] = emptyItem(value);
          return next;
        }
      }

      next[index] = current;
      return next;
    });
  };

  // Validation
  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    const today = todayLocal();

    if (!receiptDate) {
      errs.receiptDate = 'Receipt date is required.';
    } else if (receiptDate > today) {
      errs.receiptDate = 'Receipt date cannot be in the future.';
    }

    if (!supplierName.trim()) {
      errs.supplierName = 'Supplier name is required.';
    }

    const trimmedInvoice = supplierInvoiceNo.trim();
    if (!trimmedInvoice) {
      errs.supplierInvoiceNo = 'Supplier invoice / challan number is required.';
    } else if (trimmedInvoice.length < 2) {
      errs.supplierInvoiceNo = 'Invoice / Challan No must be at least 2 characters.';
    } else if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedInvoice)) {
      errs.supplierInvoiceNo = 'Invoice / Challan No contains invalid special characters (@, #, $, %, etc.).';
    }

    if (vehicleNo.trim() && /[@#$%^&*()_+={}\[\]|\\<>]/.test(vehicleNo.trim())) {
      errs.vehicleNo = 'Vehicle No contains invalid special characters.';
    }

    // a saved location is always allowed; only other text is checked
    if (storageLocation.trim() && !storageLocations.some((l) => l.name === storageLocation.trim()) && /[@#$%^&*()_+={}\[\]|\\<>]/.test(storageLocation.trim())) {
      errs.storageLocation = 'Storage Location contains invalid special characters.';
    }

    if (items.length === 0) {
      errs.items = 'At least one raw material item is required.';
    }

    const seenMaterials = new Set<string>();
    items.forEach((item, idx) => {
      if (!item.rawMaterialId) {
        errs[`item_${idx}_material`] = 'Raw material selection is required.';
      } else if (seenMaterials.has(item.rawMaterialId)) {
        errs[`item_${idx}_material`] = 'Duplicate raw material. Consolidate into one row.';
      } else {
        seenMaterials.add(item.rawMaterialId);
      }

      const rec = parseFloat(item.receivedQty);
      if (isNaN(rec) || rec <= 0) {
        errs[`item_${idx}_received`] = 'Received quantity must be greater than 0.';
      }

      const rej = parseFloat(item.rejectedQty || '0');
      if (isNaN(rej) || rej < 0) {
        errs[`item_${idx}_rejected`] = 'Rejected quantity cannot be negative.';
      } else if (rej > rec) {
        errs[`item_${idx}_rejected`] = 'Rejected quantity cannot exceed received quantity.';
      }
    });

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = (targetStatus: 'Draft' | 'Approved') => {
    if (!validate()) {
      showError('Validation Failed', 'Please review the highlighted errors before saving.');
      return;
    }

    const payloadItems = items.map((i) => ({
      rawMaterialId: i.rawMaterialId,
      unitId: i.unitId || undefined,
      receivedQty: parseFloat(i.receivedQty),
      rejectedQty: parseFloat(i.rejectedQty || '0'),
      supplierLotNo: i.supplierLotNo.trim() || undefined,
      remarks: i.remarks.trim() || undefined
    }));

    const rowCategories = new Set(items.map((i) => rawMaterials.find((m) => m.id === i.rawMaterialId)?.categoryId));
    const receiptCategoryId = rowCategories.size === 1 ? [...rowCategories][0] : undefined;

    if (receiptToEdit) {
      const res = updateRawMaterialReceipt(receiptToEdit.id, {
        receiptDate,
        supplierName: supplierName.trim(),
        supplierInvoiceNo: supplierInvoiceNo.trim(),
        vehicleNo: vehicleNo.trim() || undefined,
        storageLocation: storageLocation.trim() || undefined,
        materialCategoryId: receiptCategoryId,
        remarks: remarks.trim() || undefined,
        items: payloadItems
      });

      if (res.success) {
        onClose();
      }
    } else {
      const res = createRawMaterialReceipt({
        receiptDate,
        supplierName: supplierName.trim(),
        supplierInvoiceNo: supplierInvoiceNo.trim(),
        vehicleNo: vehicleNo.trim() || undefined,
        storageLocation: storageLocation.trim() || undefined,
        materialCategoryId: receiptCategoryId,
        remarks: remarks.trim() || undefined,
        status: targetStatus,
        items: payloadItems
      });

      if (res.success) {
        onClose();
      }
    }
  };

  // Totals calculations
  const totalReceived = items.reduce((sum, i) => sum + (parseFloat(i.receivedQty) || 0), 0);
  const totalRejected = items.reduce((sum, i) => sum + (parseFloat(i.rejectedQty) || 0), 0);
  const totalApproved = Math.max(0, totalReceived - totalRejected);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={receiptToEdit ? `Edit RM Receipt: ${receiptToEdit.receiptNo}` : 'Record RM Receipt'}
      subtitle="The form has two parts: the receipt header and the list of raw materials."
      maxWidth="4xl"
    >
      <div className="space-y-6 pb-12">
        {/* Header Metadata Section */}
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <PackageCheck className="w-4 h-4 text-brand-600" />
              A. Receipt Header
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Receipt No */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Receipt No
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={previewReceiptNo}
                  disabled
                  readOnly
                  className="w-full h-[40px] px-3 py-2 pl-8 text-sm bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-mono font-bold cursor-not-allowed shadow-2xs"
                  title="System-generated unique identifier"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 top-3" />
              </div>
            </div>

            {/* 2. Receipt Date */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Receipt Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                max={todayLocal()}
                value={receiptDate}
                onChange={(e) => setReceiptDate(e.target.value)}
                className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                  errors.receiptDate ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
              />
              {errors.receiptDate && <p className="text-xs text-rose-500 mt-1">{errors.receiptDate}</p>}
            </div>

            {/* 3. Storage Location */}
            <div>
              <SearchableSelect
                label="Storage Location"
                allowCustom
                options={[
                  // a typed or no longer active location stays visible as the selected value
                  ...(storageLocation && !storageLocations.some((l) => l.status === 'Active' && l.name === storageLocation)
                    ? [{ value: storageLocation, label: storageLocation }]
                    : []),
                  ...storageLocations
                    .filter((l) => l.status === 'Active')
                    .map((l) => ({ value: l.name, label: l.name, sublabel: l.description || undefined }))
                ]}
                value={storageLocation}
                onChange={(val) => {
                  setStorageLocation(val);
                  if (errors.storageLocation) setErrors((prev) => ({ ...prev, storageLocation: '' }));
                }}
                placeholder="Select or enter location..."
                error={errors.storageLocation}
              />
            </div>

            {/* 4. Supplier (Spans 2 columns for ample space) */}
            <div className="md:col-span-2">
              <SearchableSelect
                label="Supplier"
                required
                options={suppliers
                  .filter((s) => s.status === 'Active')
                  .map((s) => ({
                    value: s.name,
                    label: s.name,
                    sublabel: [s.code, s.city].filter(Boolean).join(' • ')
                  }))}
                value={supplierName}
                onChange={(val) => {
                  setSupplierName(val);
                  if (errors.supplierName) setErrors((prev) => ({ ...prev, supplierName: '' }));
                  // Clearing the supplier keeps the rows. Picking one empties any row whose material
                  // it does not supply, so a quantity can never move to another material.
                  if (!val.trim()) return;
                  const allowed = new Set(materialsOfSupplier(rawMaterials, suppliers, val).map((m) => m.id));
                  const categories = categoriesOfSupplier(val);
                  const single = onlyCategory(val);
                  setItems((prev) =>
                    prev.map((i) => {
                      if (i.rawMaterialId) return allowed.has(i.rawMaterialId) ? i : emptyItem(single);
                      const keep = categories.includes(i.categoryId);
                      return { ...i, categoryId: single || (keep ? i.categoryId : '') };
                    })
                  );
                }}
                placeholder="Search or select supplier..."
                error={errors.supplierName}
              />
            </div>

            {/* 5. Supplier Invoice / Challan No (Spacious 1 column, no wrapping) */}
            <div className="md:col-span-1">
              <label className="block text-sm font-medium text-slate-700 mb-1.5 truncate" title="Supplier Invoice / Challan No">
                Supplier Invoice / Challan No <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. INV-2026-9921"
                value={supplierInvoiceNo}
                onChange={(e) => setSupplierInvoiceNo(e.target.value)}
                className={`w-full bg-white border text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                  errors.supplierInvoiceNo ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
              />
              {errors.supplierInvoiceNo && (
                <p className="text-xs text-rose-500 mt-1">{errors.supplierInvoiceNo}</p>
              )}
            </div>

            {/* 6. Vehicle No */}
            <div className="md:col-span-1">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Vehicle No
              </label>
              <input
                type="text"
                placeholder="e.g. GJ-06-XX-1234"
                value={vehicleNo}
                onChange={(e) => {
                  setVehicleNo(e.target.value);
                  if (errors.vehicleNo) setErrors((prev) => ({ ...prev, vehicleNo: '' }));
                }}
                className={`w-full bg-white border text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                  errors.vehicleNo ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
              />
              {errors.vehicleNo && <p className="text-xs text-rose-500 mt-1">{errors.vehicleNo}</p>}
            </div>

            {/* 7. Remarks */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Remarks
              </label>
              <input
                type="text"
                placeholder="Optional notes or remarks..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full h-[40px] bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>
          </div>
        </div>

        {/* Material Items Section */}
        <div className="space-y-3">
          <div ref={rowList.headRef} className="flex items-center justify-between gap-3">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              B. Raw Material List (one row per material)
            </h3>
            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-brand-700 bg-brand-50 border border-brand-200 rounded-lg hover:bg-brand-100 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Row
            </button>
          </div>

          <div ref={rowList.boxRef} className={`space-y-3${items.length > 2 ? ' max-h-[60vh] overflow-y-auto pr-1 slim-scroll' : ''}`}>
            {items.map((item, idx) => {
              const selectedMat = rawMaterials.find((m) => m.id === item.rawMaterialId);
              const rowMaterials = materialsFor(item.categoryId);
              const recVal = parseFloat(item.receivedQty) || 0;
              const rejVal = parseFloat(item.rejectedQty) || 0;
              const appVal = Math.max(0, recVal - rejVal);
              const unitObj = item.unitId ? unitsMap.get(item.unitId) : selectedMat ? unitsMap.get(selectedMat.unitId) : null;
              const unitCode = unitObj ? unitObj.shortCode : 'KG';

              // Filter compatible units for the selected material's unit family
              const compatibleUnits = selectedMat
                ? units.filter((u) => {
                    const matUnit = unitsMap.get(selectedMat.unitId);
                    return matUnit ? u.family === matUnit.family : true;
                  })
                : units;

              return (
                <div
                  key={idx}
                  className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-2xs hover:border-slate-300 transition space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-xs font-bold px-2 py-0.5 bg-slate-100 text-slate-700 rounded">
                      Row #{idx + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer"
                        title="Remove Item Row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                    {/* Lot No: first field, system generated */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Lot No <span className="text-xs font-normal text-slate-400">(Auto)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          aria-label={`Row ${idx + 1} Lot No`}
                          value={lotNos[idx]}
                          readOnly
                          disabled
                          title="Generated automatically by the system"
                          className="w-full h-[34px] px-2.5 pl-8 text-xs bg-brand-50 border border-brand-200 rounded-lg text-brand-800 font-mono font-bold cursor-not-allowed"
                        />
                        <Lock className="w-3.5 h-3.5 text-brand-600 absolute left-2.5 top-2.5" />
                      </div>
                    </div>

                    {/* Category Select (this row only) */}
                    <SearchableSelect
                      label="Material Category"
                      ariaLabel={`Row ${idx + 1} Category`}
                      options={categoryOptionsFor(item.categoryId).map((c) => ({ value: c.id, label: c.name }))}
                      value={item.categoryId}
                      disabled={!supplierName.trim()}
                      onChange={(val) => handleItemChange(idx, 'categoryId', val)}
                      placeholder={supplierName.trim() ? 'All categories' : 'Select a supplier first'}
                    />

                    {/* Material Select */}
                    <div className="sm:col-span-2">
                      <SearchableSelect
                        label="Raw Material"
                        required
                        ariaLabel={`Row ${idx + 1} Raw Material`}
                        options={(selectedMat && !rowMaterials.some((m) => m.id === selectedMat.id)
                          ? [selectedMat, ...rowMaterials]
                          : rowMaterials
                        ).map((m) => ({ value: m.id, label: `${m.code} - ${m.name}` }))}
                        value={item.rawMaterialId}
                        disabled={!supplierName.trim() && !selectedMat}
                        onChange={(val) => handleItemChange(idx, 'rawMaterialId', val)}
                        placeholder={supplierName.trim() ? 'Select Material...' : 'Select a supplier first'}
                        error={errors[`item_${idx}_material`]}
                      />
                      {supplierName.trim() && rowMaterials.length === 0 && (
                        <p className="text-xs text-amber-700 mt-0.5">
                          No materials set for this supplier{item.categoryId ? ' in this category' : ''}. Add them in Supplier Management.
                        </p>
                      )}
                    </div>

                    {/* Unit Select */}
                    <SearchableSelect
                      label="Unit"
                      ariaLabel={`Row ${idx + 1} Unit`}
                      clearable={false}
                      options={compatibleUnits.map((u) => ({ value: u.id, label: `${u.shortCode} (${u.name})` }))}
                      value={item.unitId}
                      onChange={(val) => handleItemChange(idx, 'unitId', val)}
                      placeholder="Select unit..."
                    />

                    {/* Received Qty */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Received Qty <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0.001"
                        placeholder="0.000"
                        value={item.receivedQty}
                        onChange={(e) => handleItemChange(idx, 'receivedQty', e.target.value)}
                        className={`w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg text-slate-900 font-mono focus:outline-none focus:ring-1 focus:ring-brand-500 ${
                          errors[`item_${idx}_received`] ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                        }`}
                      />
                      {errors[`item_${idx}_received`] && (
                        <p className="text-xs text-rose-500 mt-0.5">{errors[`item_${idx}_received`]}</p>
                      )}
                    </div>

                    {/* Rejected Qty */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Rejected Qty
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="0"
                        value={item.rejectedQty}
                        onChange={(e) => handleItemChange(idx, 'rejectedQty', e.target.value)}
                        className={`w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg text-slate-900 font-mono focus:outline-none focus:ring-1 focus:ring-brand-500 ${
                          errors[`item_${idx}_rejected`] ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                        }`}
                      />
                      {errors[`item_${idx}_rejected`] && (
                        <p className="text-xs text-rose-500 mt-0.5">{errors[`item_${idx}_rejected`]}</p>
                      )}
                    </div>

                    {/* Approved Qty (Calculated) */}
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Approved Qty
                      </label>
                      <div className="px-2.5 py-1.5 text-xs bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 font-bold font-mono">
                        {formatQuantity(appVal)} {unitCode}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2.5 border-t border-slate-100">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Supplier Lot / Batch No
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Lot number written on bag or drum..."
                        value={item.supplierLotNo}
                        onChange={(e) => handleItemChange(idx, 'supplierLotNo', e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 font-mono focus:outline-none focus:ring-1 focus:ring-brand-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Remarks
                      </label>
                      <input
                        type="text"
                        placeholder="Optional inspection or damage notes..."
                        value={item.remarks}
                        onChange={(e) => handleItemChange(idx, 'remarks', e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-brand-500"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Summary Card */}
        <div className="bg-slate-900 text-white p-4 rounded-xl flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Total Line Items</p>
            <p className="text-xl font-bold">{items.length} Materials</p>
          </div>
          <div className="flex items-center gap-6">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Received Total</p>
              <p className="text-base font-bold text-slate-200 font-mono">{formatQuantity(totalReceived)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Rejected Total</p>
              <p className="text-base font-bold text-rose-300 font-mono">{formatQuantity(totalRejected)}</p>
            </div>
            <div className="pl-4 border-l border-slate-700">
              <p className="text-xs text-emerald-400 uppercase tracking-wider font-bold">Approved To Add</p>
              <p className="text-xl font-extrabold text-emerald-400 font-mono">{formatQuantity(totalApproved)}</p>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
          >
            Cancel
          </button>

          {!receiptToEdit && (
            <button
              type="button"
              onClick={() => handleSave('Draft')}
              className="inline-flex text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer items-center h-9 px-4 text-sm font-medium rounded-lg"
            >
              Save as Draft
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSave(receiptToEdit ? 'Draft' : 'Approved')}
            className="inline-flex items-center gap-1.5 text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
          >
            <CheckCircle2 className="w-4 h-4" />
            {receiptToEdit ? 'Save Changes' : 'Save & Approve'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
