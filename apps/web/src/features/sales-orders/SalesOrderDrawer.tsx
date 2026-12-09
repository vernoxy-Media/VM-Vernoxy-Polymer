import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useScrollToNewRow } from '../../lib/useScrollToNewRow';
import { Modal } from '../../components/ui/Modal';
import { SalesOrder } from '../../types';
import { useErp } from '../../context/ErpContext';
import {
  Plus,
  Trash2,
  Building2,
  FileText,
  AlertCircle,
  Paperclip,
  CheckCircle2,
  X,
  FileCheck,
  Lock
} from 'lucide-react';
import { localDateString, todayLocal } from '../../lib/domainServices';

interface SalesOrderDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  orderToEdit?: SalesOrder | null;
  initialCustomerId?: string;
  initialEnquiryId?: string;
}

interface ItemRow {
  id?: string;
  gradeId: string;
  orderedQty: number | string;
  lineDeliveryDate?: string;
  remarks?: string;
}

export const SalesOrderDrawer: React.FC<SalesOrderDrawerProps> = ({
  isOpen,
  onClose,
  orderToEdit,
  initialCustomerId,
  initialEnquiryId
}) => {
  const { salesOrders, customers, enquiries, grades, recipes, unitsMap, createSalesOrder, updateSalesOrder } = useErp();

  const isEditing = Boolean(orderToEdit);
  const previewSalesOrderNo = orderToEdit
    ? orderToEdit.salesOrderNo
    : `SO-${String(salesOrders.length + 1).padStart(3, '0')}`;

  // Header State
  const [customerId, setCustomerId] = useState('');
  const [salesOrderDate, setSalesOrderDate] = useState('');
  const [enquiryId, setEnquiryId] = useState('');
  const [customerPoNo, setCustomerPoNo] = useState('');
  const [customerPoDate, setCustomerPoDate] = useState('');
  const [customerPoCopy, setCustomerPoCopy] = useState<{
    fileName: string;
    fileSize: number;
    fileType: string;
    dataUrl?: string;
  } | undefined>(undefined);
  const [deliveryDate, setDeliveryDate] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [remarks, setRemarks] = useState('');

  // Items State
  const [items, setItems] = useState<ItemRow[]>([
    { gradeId: '', orderedQty: '', lineDeliveryDate: '', remarks: '' }
  ]);

  // Errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Check if anything has actually changed during edit
  const hasChanges = useMemo(() => {
    if (!isEditing || !orderToEdit) return true;

    const trimmedPoNo = customerPoNo.trim();
    const origPoNo = (orderToEdit.customerPoNo || '').trim();
    if (trimmedPoNo !== origPoNo) return true;

    const origPoDate = orderToEdit.customerPoDate || '';
    if (customerPoDate !== origPoDate) return true;

    const origCopyName = orderToEdit.customerPoCopy?.fileName || '';
    const newCopyName = customerPoCopy?.fileName || '';
    if (newCopyName !== origCopyName) return true;

    const origDelivDate = orderToEdit.deliveryDate || '';
    if (deliveryDate !== origDelivDate) return true;

    const trimmedDelivAddr = deliveryAddress.trim();
    const origDelivAddr = (orderToEdit.deliveryAddress || '').trim();
    if (trimmedDelivAddr !== origDelivAddr) return true;

    const trimmedRemarks = remarks.trim();
    const origRemarks = (orderToEdit.remarks || '').trim();
    if (trimmedRemarks !== origRemarks) return true;

    // Check items changes
    if (items.length !== orderToEdit.items.length) return true;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const orig = orderToEdit.items[i];
      if (!orig) return true;
      if (it.gradeId !== orig.gradeId) return true;
      if (parseFloat(String(it.orderedQty || 0)) !== orig.orderedQty) return true;
      if ((it.lineDeliveryDate || deliveryDate) !== (orig.lineDeliveryDate || orderToEdit.deliveryDate)) return true;
      if ((it.remarks || '').trim() !== (orig.remarks || '').trim()) return true;
    }

    return false;
  }, [
    isEditing,
    orderToEdit,
    customerPoNo,
    customerPoDate,
    customerPoCopy,
    deliveryDate,
    deliveryAddress,
    remarks,
    items
  ]);

  // Active Customers & Active Grades (Rule 6.7)
  const activeCustomers = customers.filter((c) => c.status === 'Active');
  const activeGrades = grades.filter((g) => g.status === 'Active');

  // Won enquiries for selected customer (Section 6.4 A)
  const customerWonEnquiries = enquiries.filter(
    (e) => e.customerId === customerId && e.stage === 'Won'
  );

  useEffect(() => {
    if (isOpen) {
      if (orderToEdit) {
        setCustomerId(orderToEdit.customerId);
        setSalesOrderDate(orderToEdit.salesOrderDate);
        setEnquiryId(orderToEdit.enquiryId || '');
        setCustomerPoNo(orderToEdit.customerPoNo || '');
        setCustomerPoDate(orderToEdit.customerPoDate || '');
        setCustomerPoCopy(orderToEdit.customerPoCopy);
        setDeliveryDate(orderToEdit.deliveryDate);
        setDeliveryAddress(orderToEdit.deliveryAddress || '');
        setRemarks(orderToEdit.remarks || '');
        setItems(
          orderToEdit.items.map((it) => ({
            id: it.id,
            gradeId: it.gradeId,
            orderedQty: it.orderedQty,
            lineDeliveryDate: it.lineDeliveryDate || '',
            remarks: it.remarks || ''
          }))
        );
      } else {
        const today = todayLocal();
        const defaultDeliv = localDateString(new Date(Date.now() + 86400000 * 7));
        const selectedCustId = initialCustomerId || '';
        const selectedCust = customers.find((c) => c.id === selectedCustId);

        setCustomerId(selectedCustId);
        setSalesOrderDate(today);
        setEnquiryId(initialEnquiryId || '');
        setCustomerPoNo('');
        setCustomerPoDate('');
        setCustomerPoCopy(undefined);
        setDeliveryDate(defaultDeliv);
        setDeliveryAddress(selectedCust ? (selectedCust.deliveryAddress || selectedCust.billingAddress) : '');
        setRemarks('');

        // If initial enquiry was passed, prefill from it
        if (initialEnquiryId) {
          const enq = enquiries.find((e) => e.id === initialEnquiryId);
          if (enq && enq.items.length > 0) {
            setItems(
              enq.items.map((it) => ({
                gradeId: it.gradeId,
                orderedQty: it.requiredQuantity,
                lineDeliveryDate: enq.expectedDeliveryDate || defaultDeliv,
                remarks: it.specialRequirement || ''
              }))
            );
            if (enq.expectedDeliveryDate) setDeliveryDate(enq.expectedDeliveryDate);
          } else {
            setItems([{ gradeId: '', orderedQty: '', lineDeliveryDate: defaultDeliv, remarks: '' }]);
          }
        } else {
          setItems([{ gradeId: '', orderedQty: '', lineDeliveryDate: defaultDeliv, remarks: '' }]);
        }
      }
      setErrors({});
    }
  }, [isOpen, orderToEdit, initialCustomerId, initialEnquiryId, customers, enquiries]);

  // When customer changes, update delivery address automatically (Section 6.4 A)
  const handleCustomerChange = (newCustId: string) => {
    setCustomerId(newCustId);
    setEnquiryId('');
    const cust = customers.find((c) => c.id === newCustId);
    if (cust) {
      setDeliveryAddress(cust.deliveryAddress || cust.billingAddress || '');
    }
  };

  // When Enquiry is selected from Won enquiries dropdown (Section 6.2 & 6.4 A)
  const handleEnquirySelect = (selectedEnqId: string) => {
    setEnquiryId(selectedEnqId);
    if (!selectedEnqId) return;

    const enq = enquiries.find((e) => e.id === selectedEnqId);
    if (enq) {
      if (enq.expectedDeliveryDate) {
        setDeliveryDate(enq.expectedDeliveryDate);
      }
      if (enq.items && enq.items.length > 0) {
        setItems(
          enq.items.map((it) => ({
            gradeId: it.gradeId,
            orderedQty: it.requiredQuantity,
            lineDeliveryDate: enq.expectedDeliveryDate || deliveryDate,
            remarks: it.specialRequirement || ''
          }))
        );
      }
    }
  };

  // Drag and drop state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  // File upload handler for Customer PO Copy (PDF, JPG, JPEG, PNG <= 5MB)
  const processSelectedFile = (file: File) => {
    // Check size <= 5 MB (5 * 1024 * 1024)
    if (file.size > 5 * 1024 * 1024) {
      setErrors((prev) => ({
        ...prev,
        customerPoCopy: 'File size exceeds maximum allowed limit of 5 MB.'
      }));
      return;
    }

    // Check type
    const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    const validExtensions = ['.pdf', '.jpg', '.jpeg', '.png'];
    const extension = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!validTypes.includes(file.type) && !validExtensions.includes(extension)) {
      setErrors((prev) => ({
        ...prev,
        customerPoCopy: 'Invalid file format. Only PDF, JPG, JPEG, or PNG are allowed.'
      }));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setCustomerPoCopy({
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type || 'application/octet-stream',
        dataUrl: reader.result as string
      });
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy.customerPoCopy;
        return copy;
      });
    };
    reader.readAsDataURL(file);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processSelectedFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  // Row manipulations
  const rowList = useScrollToNewRow(items.length);
  const handleAddItemRow = () => {
    rowList.markAdded();
    setItems((prev) => [
      ...prev,
      { gradeId: '', orderedQty: '', lineDeliveryDate: deliveryDate, remarks: '' }
    ]);
  };

  const handleRemoveItemRow = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: keyof ItemRow, value: any) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    if (!customerId) {
      errs.customerId = 'Customer is required.';
    }

    if (!deliveryDate) {
      errs.deliveryDate = 'Delivery Date is required.';
    } else if (deliveryDate < salesOrderDate) {
      errs.deliveryDate = 'Delivery Date cannot be before Sales Order Date.';
    }

    // Customer PO Date validation
    if (customerPoDate) {
      const today = todayLocal();
      if (customerPoDate > today) {
        errs.customerPoDate = 'Customer PO Date cannot be a future date.';
      }
    }

    if (items.length === 0) {
      errs.items = 'At least one Grade row is required.';
    } else {
      const selectedGradeIds = items.map((it) => it.gradeId).filter(Boolean);
      if (selectedGradeIds.length !== items.length) {
        errs.items = 'Please select a valid Grade for every row.';
      } else if (new Set(selectedGradeIds).size !== selectedGradeIds.length) {
        errs.items = 'The same Grade cannot be added twice in one Sales Order.';
      }

      for (let i = 0; i < items.length; i++) {
        const qty = parseFloat(String(items[i].orderedQty));
        if (isNaN(qty) || qty <= 0) {
          errs[`item_qty_${i}`] = 'Quantity must be > 0.';
        }
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    // BRD 6.7: warn when the same Customer PO No already exists for the same customer
    const poNo = customerPoNo.trim();
    if (poNo) {
      const duplicate = salesOrders.find(
        (so) =>
          so.customerId === customerId &&
          so.id !== orderToEdit?.id &&
          so.status !== 'Cancelled' &&
          (so.customerPoNo || '').trim().toLowerCase() === poNo.toLowerCase()
      );
      if (
        duplicate &&
        !window.confirm(
          `Customer PO No "${poNo}" already exists for this customer on ${duplicate.salesOrderNo}. Do you still want to save?`
        )
      ) {
        return;
      }
    }

    const payloadItems = items.map((it) => ({
      id: it.id,
      gradeId: it.gradeId,
      orderedQty: parseFloat(String(it.orderedQty)),
      lineDeliveryDate: it.lineDeliveryDate || deliveryDate,
      remarks: it.remarks?.trim() || undefined
    }));

    if (isEditing && orderToEdit) {
      if (!hasChanges) {
        onClose();
        return;
      }
      const res = updateSalesOrder(orderToEdit.id, {
        customerPoNo: customerPoNo.trim() || undefined,
        customerPoDate: customerPoDate || undefined,
        customerPoCopy,
        deliveryDate,
        deliveryAddress: deliveryAddress.trim() || undefined,
        remarks: remarks.trim() || undefined,
        items: payloadItems
      });
      if (res.success) onClose();
    } else {
      const res = createSalesOrder({
        salesOrderDate,
        customerId,
        enquiryId: enquiryId || undefined,
        customerPoNo: customerPoNo.trim() || undefined,
        customerPoDate: customerPoDate || undefined,
        customerPoCopy,
        deliveryDate,
        deliveryAddress: deliveryAddress.trim() || undefined,
        remarks: remarks.trim() || undefined,
        items: payloadItems
      });
      if (res.success) onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? `Edit Sales Order – ${orderToEdit?.salesOrderNo}` : 'Add Sales Order'}
      subtitle={isEditing ? 'Update delivery schedule, customer PO, or order items' : 'Create a confirmed order with or without customer PO'}
      maxWidth="4xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* A. Sales Order Header (Section 6.4 A) */}
        <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2.5">
            <Building2 className="w-4 h-4 text-brand-700" />
            <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              A. Sales Order Header
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Sales Order No (Auto-generated, Read-only per Section 6.4 A) */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Sales Order No
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={previewSalesOrderNo}
                  disabled
                  readOnly
                  className="w-full text-sm px-3.5 py-2.5 pl-8 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 font-mono font-bold cursor-not-allowed shadow-2xs"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 top-3" />
              </div>
            </div>

            {/* Sales Order Date */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Sales Order Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={salesOrderDate}
                onChange={(e) => setSalesOrderDate(e.target.value)}
                disabled={isEditing}
                className="w-full bg-white disabled:bg-slate-100 disabled:text-slate-500 px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            {/* Customer Dropdown */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Customer <span className="text-rose-500">*</span>
              </label>
              <select
                value={customerId}
                onChange={(e) => handleCustomerChange(e.target.value)}
                disabled={isEditing}
                className={`w-full border px-3 py-2 text-sm rounded-lg focus:outline-none ${
                  errors.customerId ? 'border-rose-400' : 'border-slate-300'
                } focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 bg-white disabled:bg-slate-100 disabled:text-slate-500 shadow-2xs font-medium`}
              >
                <option value="">Select Active Customer...</option>
                {activeCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
              {errors.customerId && <p className="text-xs text-rose-600 mt-1">{errors.customerId}</p>}
            </div>

            {/* Enquiry No */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Enquiry No
              </label>
              <select
                value={enquiryId}
                onChange={(e) => handleEnquirySelect(e.target.value)}
                disabled={isEditing || !customerId}
                className="w-full bg-white disabled:bg-slate-100 disabled:text-slate-500 px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              >
                <option value="">None / Direct Sales Order</option>
                {customerWonEnquiries.map((enq) => (
                  <option key={enq.id} value={enq.id}>
                    {enq.enquiryNo} ({enq.items.map((i) => i.gradeCode).join(', ')})
                  </option>
                ))}
              </select>
            </div>

            {/* Delivery Date */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Delivery Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className={`w-full border px-3 py-2 text-sm rounded-lg focus:outline-none ${
                  errors.deliveryDate ? 'border-rose-400' : 'border-slate-300'
                } focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 bg-white shadow-2xs font-medium`}
              />
              {errors.deliveryDate && <p className="text-xs text-rose-600 mt-1">{errors.deliveryDate}</p>}
            </div>

            {/* Customer PO No */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Customer PO No
              </label>
              <input
                type="text"
                value={customerPoNo}
                onChange={(e) => setCustomerPoNo(e.target.value)}
                placeholder="e.g. PO-89211"
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            {/* Customer PO Date */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Customer PO Date
              </label>
              <input
                type="date"
                max={todayLocal()}
                value={customerPoDate}
                onChange={(e) => setCustomerPoDate(e.target.value)}
                className={`w-full border px-3 py-2 text-sm rounded-lg focus:outline-none ${
                  errors.customerPoDate ? 'border-rose-400' : 'border-slate-300'
                } focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 bg-white shadow-2xs font-medium`}
              />
              {errors.customerPoDate && <p className="text-xs text-rose-600 mt-1">{errors.customerPoDate}</p>}
            </div>
          </div>

          {/* Customer PO Copy Attachment & Delivery Address */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {/* Customer PO Copy */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Customer PO Copy
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/jpeg,image/png"
                onChange={handleFileUpload}
                className="hidden"
              />

              {customerPoCopy ? (
                <div className="flex items-center justify-between p-2.5 bg-brand-50 border border-brand-200 rounded-xl transition shadow-2xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-1.5 bg-brand-100 text-brand-800 rounded-lg shrink-0">
                      <FileCheck className="w-4 h-4" />
                    </div>
                    <div className="truncate">
                      <span className="text-xs font-bold text-brand-950 truncate block">
                        {customerPoCopy.fileName}
                      </span>
                      <span className="text-xs text-brand-700 font-medium">
                        {(customerPoCopy.fileSize / 1024).toFixed(1)} KB • Attached
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 ml-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 text-xs font-semibold text-brand-800 bg-brand-100/70 hover:bg-brand-200/80 rounded-lg transition cursor-pointer"
                    >
                      Change
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerPoCopy(undefined);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      title="Remove file"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex items-center justify-center gap-2.5 p-3 rounded-xl border border-dashed cursor-pointer transition text-center select-none ${
                    isDragging
                      ? 'border-brand-500 bg-brand-50 text-brand-900 ring-2 ring-brand-400/50'
                      : 'border-slate-300 hover:border-brand-500 bg-white hover:bg-brand-50/20 text-slate-600'
                  }`}
                >
                  <Paperclip className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-xs font-medium">
                    {isDragging ? 'Drop PO document here...' : 'Choose file (up to 5 MB)'}
                  </span>
                </div>
              )}
              {errors.customerPoCopy && (
                <p className="text-xs text-rose-600 mt-1">{errors.customerPoCopy}</p>
              )}
            </div>

            {/* Delivery Address */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Delivery Address
              </label>
              <input
                type="text"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Specific delivery site or warehouse..."
                className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>
          </div>

          {/* Remarks */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Remarks
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Packaging requirements, delivery schedule notes, etc."
              className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>
        </div>

        {/* B. Grade List (Section 6.4 B) */}
        <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div ref={rowList.headRef} className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand-700" />
              <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                B. Grade List (One row per Grade)
              </h4>
            </div>
            <button
              type="button"
              onClick={handleAddItemRow}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 text-xs font-bold rounded-lg transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Row
            </button>
          </div>

          {errors.items && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errors.items}</span>
            </div>
          )}

          {/* Table of Rows */}
          <div ref={rowList.boxRef} className={`space-y-3.5${items.length > 2 ? ' max-h-[60vh] overflow-y-auto pr-1 slim-scroll' : ''}`}>
            {items.map((row, index) => {
              const selectedGrade = grades.find((g) => g.id === row.gradeId);
              const activeRecipe = selectedGrade
                ? recipes.find((r) => r.gradeId === selectedGrade.id && r.status === 'Active')
                : undefined;
              const unit = selectedGrade
                ? unitsMap.get(selectedGrade.unitId)?.shortCode || 'KG'
                : 'KG';

              return (
                <div
                  key={index}
                  className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs space-y-3.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-center">
                    {/* Grade Searchable Dropdown */}
                    <div className="sm:col-span-4">
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Grade <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={row.gradeId}
                        onChange={(e) => handleItemChange(index, 'gradeId', e.target.value)}
                        className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                      >
                        <option value="">Select Grade...</option>
                        {activeGrades.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name} ({g.code})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Active Recipe (Read-only) */}
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Active Recipe
                      </label>
                      <div className="text-sm px-3 py-2.5 bg-slate-100 rounded-xl font-mono text-slate-700 border border-slate-200 text-center truncate">
                        {activeRecipe ? (
                          <span className="text-emerald-700 font-bold">{activeRecipe.version}</span>
                        ) : (
                          <span className="text-amber-700 font-medium">Not Available</span>
                        )}
                      </div>
                    </div>

                    {/* Ordered Quantity */}
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Ordered Quantity <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        value={row.orderedQty}
                        onChange={(e) => {
                          handleItemChange(index, 'orderedQty', e.target.value);
                          if (errors[`item_qty_${index}`]) {
                            setErrors((prev) => {
                              const copy = { ...prev };
                              delete copy[`item_qty_${index}`];
                              return copy;
                            });
                          }
                        }}
                        placeholder="0.00"
                        className={`w-full border px-3 py-2 text-sm rounded-lg focus:outline-none ${
                          errors[`item_qty_${index}`] ? 'border-rose-400 bg-rose-50/30' : 'border-slate-300'
                        } focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 bg-white font-mono font-bold shadow-2xs`}
                      />
                      {errors[`item_qty_${index}`] && (
                        <p className="text-xs font-semibold text-rose-600 mt-1">
                          {errors[`item_qty_${index}`]}
                        </p>
                      )}
                    </div>

                    {/* Unit * (Read-only) */}
                    <div className="sm:col-span-1">
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Unit <span className="text-rose-500">*</span>
                      </label>
                      <div className="text-sm px-2 py-2.5 bg-slate-100 rounded-xl font-bold font-mono text-slate-700 border border-slate-200 text-center uppercase">
                        {unit}
                      </div>
                    </div>

                    {/* Line Delivery Date */}
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Line Delivery Date
                      </label>
                      <input
                        type="date"
                        value={row.lineDeliveryDate || deliveryDate}
                        onChange={(e) => handleItemChange(index, 'lineDeliveryDate', e.target.value)}
                        className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                      />
                    </div>

                    {/* Delete Row */}
                    <div className="sm:col-span-1 flex justify-end pt-5">
                      <button
                        type="button"
                        onClick={() => handleRemoveItemRow(index)}
                        disabled={items.length <= 1}
                        className="p-2 text-slate-400 hover:text-rose-600 disabled:opacity-30 disabled:cursor-not-allowed rounded-lg hover:bg-rose-50 transition cursor-pointer"
                        title="Remove row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Line Item Remarks */}
                  <div>
                    <input
                      type="text"
                      value={row.remarks || ''}
                      onChange={(e) => handleItemChange(index, 'remarks', e.target.value)}
                      placeholder="Line remark (optional): packaging spec, test certificate requirements..."
                      className="w-full bg-white text-slate-700 px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Rule Callout Note */}
          <div className="p-3 bg-brand-50/70 border border-brand-200/80 rounded-xl text-xs text-brand-900 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" />
            <p>
              <strong>Note:</strong> A Sales Order can be saved even if the Grade has no Active recipe. The Main Batch cannot be created until the recipe is Active.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-sm font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isEditing && !hasChanges}
            title={isEditing && !hasChanges ? 'No changes made to this order' : undefined}
            className={`px-5 py-2.5 text-sm font-bold text-white rounded-xl shadow-sm transition ${
              isEditing && !hasChanges
                ? 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-60'
                : 'bg-brand-700 hover:bg-brand-800 cursor-pointer'
            }`}
          >
            {isEditing ? 'Save Changes' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
