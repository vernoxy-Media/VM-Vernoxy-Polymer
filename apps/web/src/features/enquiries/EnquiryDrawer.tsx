import React, { useState, useEffect, useMemo } from 'react';
import { useScrollToNewRow } from '../../lib/useScrollToNewRow';
import { Modal } from '../../components/ui/Modal';
import { Enquiry, EnquirySource, EnquiryStage } from '../../types';
import { useErp } from '../../context/ErpContext';
import { todayLocal } from '../../lib/domainServices';
import { SearchableSelect, SelectOption } from '../../components/ui/SearchableSelect';
import {
  Plus,
  Trash2,
  AlertCircle,
  Layers,
  FileText,
  Info,
  Lock
} from 'lucide-react';

interface EnquiryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  enquiryToEdit?: Enquiry | null;
}

interface ItemRow {
  gradeId: string;
  requiredQuantity: number | string;
  specialRequirement: string;
}

const ENQUIRY_SOURCES: EnquirySource[] = ['Phone', 'Email', 'Visit', 'Reference', 'Other'];

export const EnquiryDrawer: React.FC<EnquiryDrawerProps> = ({
  isOpen,
  onClose,
  enquiryToEdit
}) => {
  const { enquiries, customers, grades, recipes, unitsMap, createEnquiry, updateEnquiry } = useErp();
  const isEditing = Boolean(enquiryToEdit);
  const isClosed = Boolean(enquiryToEdit && (enquiryToEdit.stage === 'Won' || enquiryToEdit.stage === 'Lost'));
  // BRD: A Won or Lost enquiry is finalized/closed. Stage and details cannot be changed in this form.
  // Re-opening must be performed by an Administrator with a mandatory reason via the Stage workflow.
  const onlyRemarksEditable = Boolean(isEditing && isClosed);

  const previewEnquiryNo = useMemo(() => {
    if (enquiryToEdit?.enquiryNo) return enquiryToEdit.enquiryNo;
    const existingEnquiryNums = enquiries
      .map((e) => {
        const match = e.enquiryNo.match(/^ENQ-(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n));
    const nextCount = (existingEnquiryNums.length > 0 ? Math.max(...existingEnquiryNums) : 0) + 1;
    return `ENQ-${String(nextCount).padStart(3, '0')}`;
  }, [enquiryToEdit, enquiries]);

  // Header State
  const [customerId, setCustomerId] = useState('');
  const [enquiryDate, setEnquiryDate] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [enquirySource, setEnquirySource] = useState<EnquirySource | ''>('');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [stage, setStage] = useState<EnquiryStage>('New');
  const [followUpDate, setFollowUpDate] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [remarks, setRemarks] = useState('');

  // Grade Items State
  const [items, setItems] = useState<ItemRow[]>([
    { gradeId: '', requiredQuantity: '', specialRequirement: '' }
  ]);

  // Validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Check if anything has actually changed during edit
  const hasChanges = useMemo(() => {
    if (!isEditing || !enquiryToEdit) return true;

    if (onlyRemarksEditable) {
      return (remarks || '').trim() !== (enquiryToEdit.remarks || '').trim();
    }

    if ((contactPerson || '').trim() !== (enquiryToEdit.contactPerson || '').trim()) return true;
    if ((enquirySource || '') !== (enquiryToEdit.enquirySource || '')) return true;
    if ((expectedDeliveryDate || '') !== (enquiryToEdit.expectedDeliveryDate || '')) return true;
    if (stage !== enquiryToEdit.stage) return true;
    if ((followUpDate || '') !== (enquiryToEdit.followUpDate || '')) return true;
    if (stage === 'Lost' && (lostReason || '').trim() !== (enquiryToEdit.lostReason || '').trim()) return true;
    if ((remarks || '').trim() !== (enquiryToEdit.remarks || '').trim()) return true;

    // Check items changes
    if (items.length !== enquiryToEdit.items.length) return true;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const orig = enquiryToEdit.items[i];
      if (!orig) return true;
      if (it.gradeId !== orig.gradeId) return true;
      if (Number(it.requiredQuantity || 0) !== orig.requiredQuantity) return true;
      if ((it.specialRequirement || '').trim() !== (orig.specialRequirement || '').trim()) return true;
    }

    return false;
  }, [
    isEditing,
    enquiryToEdit,
    onlyRemarksEditable,
    contactPerson,
    enquirySource,
    expectedDeliveryDate,
    stage,
    followUpDate,
    lostReason,
    remarks,
    items
  ]);

  // Active customers only (Rule 5.7)
  const activeCustomers = customers.filter((c) => c.status === 'Active');
  // Active grades only (Rule 5.7)
  const activeGrades = grades.filter((g) => g.status === 'Active');

  const customerOptions: SelectOption[] = useMemo(
    () =>
      activeCustomers.map((c) => ({
        value: c.id,
        label: `${c.name} (${c.code})`,
        sublabel: c.contactPerson ? `Contact: ${c.contactPerson} • ${c.mobile}` : `Code: ${c.code}`
      })),
    [activeCustomers]
  );

  const gradeOptions: SelectOption[] = useMemo(
    () =>
      activeGrades.map((g) => ({
        value: g.id,
        label: `${g.name} (${g.code})`,
        sublabel: g.specifications || `Code: ${g.code}`
      })),
    [activeGrades]
  );

  useEffect(() => {
    if (isOpen) {
      if (enquiryToEdit) {
        setCustomerId(enquiryToEdit.customerId);
        setEnquiryDate(enquiryToEdit.enquiryDate);
        setContactPerson(enquiryToEdit.contactPerson || '');
        setEnquirySource(enquiryToEdit.enquirySource || '');
        setExpectedDeliveryDate(enquiryToEdit.expectedDeliveryDate || '');
        setStage(enquiryToEdit.stage);
        setFollowUpDate(enquiryToEdit.followUpDate || '');
        setLostReason(enquiryToEdit.lostReason || '');
        setRemarks(enquiryToEdit.remarks || '');
        setItems(
          enquiryToEdit.items.map((it) => ({
            gradeId: it.gradeId,
            requiredQuantity: it.requiredQuantity,
            specialRequirement: it.specialRequirement || ''
          }))
        );
      } else {
        const today = todayLocal();
        setCustomerId('');
        setEnquiryDate(today);
        setContactPerson('');
        setEnquirySource('');
        setExpectedDeliveryDate('');
        setStage('New');
        setFollowUpDate('');
        setLostReason('');
        setRemarks('');
        setItems([{ gradeId: '', requiredQuantity: '', specialRequirement: '' }]);
      }
      setErrors({});
    }
  }, [isOpen, enquiryToEdit]);

  // Auto-fill contact person when customer changes
  const handleCustomerChange = (newCustId: string) => {
    setCustomerId(newCustId);
    if (!newCustId) {
      setContactPerson('');
      return;
    }
    const cust = customers.find((c) => c.id === newCustId);
    if (cust && (!contactPerson || !isEditing)) {
      setContactPerson(cust.contactPerson || '');
    }
  };

  const rowList = useScrollToNewRow(items.length);
  const handleAddItemRow = () => {
    rowList.markAdded();
    setItems((prev) => [...prev, { gradeId: '', requiredQuantity: '', specialRequirement: '' }]);
  };

  const handleRemoveItemRow = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleItemChange = (index: number, field: keyof ItemRow, value: any) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  // Helper to fetch unit and active recipe for a grade
  const getGradeMeta = (gradeId: string) => {
    const grade = grades.find((g) => g.id === gradeId);
    if (!grade) return { unit: '—', recipe: '—' };
    const unitObj = unitsMap.get(grade.unitId);
    const unit = unitObj?.shortCode || 'KG';
    const activeRecipe = recipes.find((r) => r.gradeId === grade.id && r.status === 'Active');
    const recipe = activeRecipe ? activeRecipe.version : 'Not Available';
    return { unit, recipe };
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    if (!isEditing || !onlyRemarksEditable) {
      if (!customerId) {
        errs.customerId = 'Customer is required (must be an Active Customer).';
      }

      if (contactPerson && contactPerson.trim()) {
        const trimmedContact = contactPerson.trim();
        if (trimmedContact.length < 2) {
          errs.contactPerson = 'Contact Person must be at least 2 characters.';
        } else if (!/[a-zA-Z]/.test(trimmedContact)) {
          errs.contactPerson = 'Contact Person must contain at least one letter.';
        } else if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedContact)) {
          errs.contactPerson = 'Contact Person contains invalid special characters.';
        }
      }

      if (remarks && remarks.trim()) {
        const trimmedRemarks = remarks.trim();
        if (!/[a-zA-Z0-9]/.test(trimmedRemarks)) {
          errs.remarks = 'Remarks cannot consist solely of special symbols.';
        } else if (/[@$%^&*_+={}\[\]|\\<>]/.test(trimmedRemarks)) {
          errs.remarks = 'Remarks contains invalid special characters (@, $, %, etc.).';
        }
      }

      if (!items || items.length === 0) {
        errs.items = 'At least one Grade must be added to the enquiry.';
      } else {
        const selectedGrades = items.map((it) => it.gradeId).filter(Boolean);
        if (selectedGrades.length < items.length) {
          errs.items = 'Please select a Grade for every row.';
        }
        // Duplicate Grade check (Rule 5.4)
        const uniqueSet = new Set(selectedGrades);
        if (uniqueSet.size !== selectedGrades.length) {
          errs.items = 'The same Grade cannot be added twice in one enquiry.';
        }

        // Validate quantity and special requirements
        items.forEach((it, idx) => {
          const qty = Number(it.requiredQuantity);
          if (!it.requiredQuantity || isNaN(qty) || qty <= 0) {
            errs[`qty_${idx}`] = 'Quantity must be greater than zero.';
          }

          if (it.specialRequirement && it.specialRequirement.trim()) {
            const trimmedReq = it.specialRequirement.trim();
            if (trimmedReq.length < 2) {
              errs[`req_${idx}`] = 'Special Requirement must be at least 2 characters.';
            } else if (!/[a-zA-Z0-9]/.test(trimmedReq)) {
              errs[`req_${idx}`] = 'Special Requirement cannot consist solely of special symbols.';
            } else if (/[@$%^&*_+={}\[\]|\\<>]/.test(trimmedReq)) {
              errs[`req_${idx}`] = 'Special Requirement contains invalid special characters (@, $, %, etc.).';
            }
          }
        });
      }
    }

    if (!isEditing || !onlyRemarksEditable) {
      if (stage === 'Lost') {
        const trimmedLost = lostReason.trim();
        if (!trimmedLost) {
          errs.lostReason = 'Lost Reason is mandatory when Stage is set to Lost.';
        } else if (trimmedLost.length < 2) {
          errs.lostReason = 'Lost Reason must be at least 2 characters.';
        } else if (!/[a-zA-Z0-9]/.test(trimmedLost)) {
          errs.lostReason = 'Lost Reason cannot consist solely of special symbols.';
        }
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    if (isEditing && enquiryToEdit) {
      if (!hasChanges) {
        onClose();
        return;
      }
      const result = updateEnquiry(enquiryToEdit.id, {
        contactPerson,
        enquirySource: enquirySource ? (enquirySource as EnquirySource) : undefined,
        expectedDeliveryDate: expectedDeliveryDate || undefined,
        stage,
        followUpDate: followUpDate || undefined,
        lostReason: stage === 'Lost' ? lostReason : undefined,
        remarks: remarks || undefined,
        items: !onlyRemarksEditable
          ? items.map((it) => ({
              gradeId: it.gradeId,
              requiredQuantity: Number(it.requiredQuantity),
              specialRequirement: it.specialRequirement
            }))
          : undefined
      });
      if (result.success) {
        onClose();
      }
    } else {
      const result = createEnquiry({
        enquiryDate,
        customerId,
        contactPerson,
        enquirySource: enquirySource ? (enquirySource as EnquirySource) : undefined,
        expectedDeliveryDate: expectedDeliveryDate || undefined,
        stage,
        followUpDate: followUpDate || undefined,
        remarks: remarks || undefined,
        items: items.map((it) => ({
          gradeId: it.gradeId,
          requiredQuantity: Number(it.requiredQuantity),
          specialRequirement: it.specialRequirement
        }))
      });
      if (result.success) {
        onClose();
      }
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? `Edit Enquiry: ${enquiryToEdit?.enquiryNo}` : 'Add New Commercial Enquiry'}
      subtitle="Record customer requirement for grades, delivery dates, and follow-up timeline"
      maxWidth="3xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="space-y-5">
          {onlyRemarksEditable && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
              <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Enquiry is Closed ({enquiryToEdit?.stage}):</span> A Won or Lost enquiry cannot be edited except for Remarks. Only an Administrator can re-open it.
              </div>
            </div>
          )}

          {/* Section A: Enquiry Header */}
          <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-4">
            <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand-700" />
              A. Enquiry Header
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Row 1: Enquiry No & Enquiry Date */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Enquiry No
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={previewEnquiryNo}
                    disabled
                    readOnly
                    className="w-full text-sm px-3.5 py-2.5 pl-8 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 font-mono font-bold cursor-not-allowed shadow-2xs"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 top-3" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Enquiry Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  disabled={onlyRemarksEditable || isEditing}
                  value={enquiryDate}
                  onChange={(e) => setEnquiryDate(e.target.value)}
                  className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  required
                />
              </div>

              {/* Row 2: Customer & Contact Person */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Customer <span className="text-rose-500">*</span>
                </label>
                {onlyRemarksEditable || isEditing ? (
                  <input
                    type="text"
                    disabled
                    value={activeCustomers.find((c) => c.id === customerId)?.name || 'Selected Customer'}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-100 border border-slate-200 rounded-xl text-slate-700 font-medium cursor-not-allowed shadow-2xs"
                  />
                ) : (
                  <SearchableSelect
                    options={customerOptions}
                    value={customerId}
                    onChange={(val) => {
                      handleCustomerChange(val);
                      if (errors.customerId) {
                        setErrors((prev) => {
                          const n = { ...prev };
                          delete n.customerId;
                          return n;
                        });
                      }
                    }}
                    placeholder="Search active customer by name or code..."
                    error={errors.customerId}
                  />
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Contact Person
                </label>
                <input
                  type="text"
                  disabled={onlyRemarksEditable}
                  value={contactPerson}
                  onChange={(e) => {
                    setContactPerson(e.target.value);
                    if (errors.contactPerson) {
                      setErrors((prev) => {
                        const n = { ...prev };
                        delete n.contactPerson;
                        return n;
                      });
                    }
                  }}
                  placeholder="Pre-filled from Customer"
                  className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 px-3 py-2 text-sm rounded-lg ${
                    errors.contactPerson ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500' : 'border-slate-300 focus:ring-brand-500/20 focus:border-brand-600'
                  }`}
                />
                {errors.contactPerson && (
                  <p className="text-xs text-rose-500 font-medium mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {errors.contactPerson}
                  </p>
                )}
              </div>

              {/* Row 3: Enquiry Source & Stage */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Enquiry Source
                </label>
                <select
                  disabled={onlyRemarksEditable}
                  value={enquirySource}
                  onChange={(e) => setEnquirySource(e.target.value as EnquirySource)}
                  className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                >
                  <option value="">Select source...</option>
                  {ENQUIRY_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Stage <span className="text-rose-500">*</span>
                </label>
                <select
                  disabled={onlyRemarksEditable}
                  value={stage}
                  onChange={(e) => setStage(e.target.value as EnquiryStage)}
                  className={`w-full font-bold focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 px-3 py-2 text-sm rounded-lg ${
                    onlyRemarksEditable
                      ? 'bg-slate-100 text-slate-500 border border-slate-200 cursor-not-allowed'
                      : 'bg-white border border-slate-300 text-slate-900'
                  }`}
                  required
                >
                  <option value="New">New</option>
                  <option value="In Discussion">In Discussion</option>
                  <option value="Quotation Sent">Quotation Sent</option>
                  <option value="On Hold">On Hold</option>
                  <option value="Won">Won</option>
                  <option value="Lost">Lost</option>
                </select>
                {onlyRemarksEditable && (
                  <p className="text-xs text-amber-700 mt-1 font-medium">
                    Closed enquiry stage cannot be edited directly. Use Re-open from the list view.
                  </p>
                )}
              </div>

              {/* Row 4: Expected Delivery Date & Follow-up Date */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Expected Delivery Date
                </label>
                <input
                  type="date"
                  disabled={onlyRemarksEditable}
                  value={expectedDeliveryDate}
                  onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                  className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Follow-up Date
                </label>
                <input
                  type="date"
                  disabled={onlyRemarksEditable}
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>

              {/* Row 5: Lost Reason - Shown only when Stage = Lost */}
              {stage === 'Lost' && (
                <div className="sm:col-span-2 p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-1.5">
                  <label className="block text-xs font-bold text-rose-900">
                    Lost Reason <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    rows={2}
                    disabled={onlyRemarksEditable}
                    value={lostReason}
                    onChange={(e) => setLostReason(e.target.value)}
                    placeholder="Reason why customer did not confirm (competitor, price, specifications, timeline...)"
                    className="w-full bg-white border-rose-300 resize-none px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                    required
                  />
                  {errors.lostReason && (
                    <p className="text-xs text-rose-600 font-medium mt-1">
                      {errors.lostReason}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Remarks */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Remarks
              </label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => {
                  setRemarks(e.target.value);
                  if (errors.remarks) {
                    setErrors((prev) => {
                      const n = { ...prev };
                      delete n.remarks;
                      return n;
                    });
                  }
                }}
                placeholder="Optional customer instructions, packing, payment or quality requirements..."
                className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 resize-none px-3 py-2 text-sm rounded-lg ${
                  errors.remarks ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500' : 'border-slate-300 focus:ring-brand-500/20 focus:border-brand-600'
                }`}
              />
              {errors.remarks && (
                <p className="text-xs text-rose-500 font-medium mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {errors.remarks}
                </p>
              )}
            </div>
          </div>

          {/* Section B: Grade List (One row per Grade) */}
          <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-4">
            <div ref={rowList.headRef} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div>
                <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-brand-700" />
                  B. Grade List ({items.length})
                </h4>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                  At least one active grade is required. Each grade can only be added once per enquiry.
                </p>
              </div>

              {!onlyRemarksEditable && (
                <button
                  type="button"
                  onClick={handleAddItemRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 text-xs font-bold rounded-lg transition cursor-pointer self-start sm:self-auto shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Row
                </button>
              )}
            </div>

            {errors.items && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                {errors.items}
              </div>
            )}

            <div ref={rowList.boxRef} className={`space-y-3.5${items.length > 2 ? ' max-h-[60vh] overflow-y-auto pr-1 slim-scroll' : ''}`}>
              {items.map((row, idx) => {
                const meta = getGradeMeta(row.gradeId);
                const hasRecipe = meta.recipe !== 'Not Available' && meta.recipe !== '—';

                return (
                  <div
                    key={idx}
                    className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs space-y-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wider bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        Item #{idx + 1}
                      </span>
                      {items.length > 1 && !onlyRemarksEditable && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(idx)}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded-md hover:bg-rose-50 transition cursor-pointer"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="space-y-3.5">
                      {/* Row 1: Grade Selection */}
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1.5">
                          Grade <span className="text-rose-500">*</span>
                        </label>
                        {onlyRemarksEditable ? (
                          <input
                            type="text"
                            disabled
                            value={activeGrades.find((g) => g.id === row.gradeId)?.name || 'Selected Grade'}
                            className="w-full px-3.5 py-2.5 text-sm bg-slate-100 border border-slate-200 rounded-xl text-slate-700 font-medium cursor-not-allowed shadow-2xs"
                          />
                        ) : (
                          <SearchableSelect
                            options={gradeOptions}
                            value={row.gradeId}
                            onChange={(val) => {
                              handleItemChange(idx, 'gradeId', val);
                              if (errors.items) {
                                setErrors((prev) => {
                                  const n = { ...prev };
                                  delete n.items;
                                  return n;
                                });
                              }
                            }}
                            placeholder="Search active grade by name or code..."
                          />
                        )}
                      </div>

                      {/* Row 2: Required Quantity, Unit & Active Recipe */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
                        <div className="sm:col-span-1">
                          <label className="block text-sm font-medium text-slate-700 mb-1.5">
                            Required Quantity <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            disabled={onlyRemarksEditable}
                            value={row.requiredQuantity}
                            onChange={(e) => handleItemChange(idx, 'requiredQuantity', e.target.value)}
                            placeholder="e.g. 1000"
                            className="w-full bg-white font-mono font-bold transition px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                            required
                          />
                          {errors[`qty_${idx}`] && (
                            <span className="text-xs text-rose-600 font-medium mt-1 block">
                              {errors[`qty_${idx}`]}
                            </span>
                          )}
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-1.5">
                            Unit <span className="text-rose-500">*</span>
                          </label>
                          <div className="w-full px-3.5 py-2.5 text-sm bg-slate-100 border border-slate-200 rounded-xl text-slate-700 font-bold text-center">
                            {meta.unit}
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-1.5">
                            Active Recipe
                          </label>
                          <div
                            className={`w-full font-bold border text-center px-3 py-2 text-sm rounded-lg focus:outline-none ${
                              hasRecipe
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 shadow-2xs'
                                : 'bg-amber-50 text-amber-800 border-amber-200 shadow-2xs'
                            }`}
                            title={
                              hasRecipe
                                ? `Active Recipe Version: ${meta.recipe}`
                                : 'No active recipe found. A trial may be needed.'
                            }
                          >
                            {meta.recipe}
                          </div>
                        </div>
                      </div>

                      {/* Row 3: Special Requirement */}
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1.5">
                          Special Requirement
                        </label>
                        <input
                          type="text"
                          disabled={onlyRemarksEditable}
                          value={row.specialRequirement}
                          onChange={(e) => {
                            handleItemChange(idx, 'specialRequirement', e.target.value);
                            if (errors[`req_${idx}`]) {
                              setErrors((prev) => {
                                const n = { ...prev };
                                delete n[`req_${idx}`];
                                return n;
                              });
                            }
                          }}
                          placeholder="e.g. Color shade, melt index, packing, UV stabilizer load..."
                          className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 px-3 py-2 text-sm rounded-lg ${
                            errors[`req_${idx}`] ? 'border-rose-400 focus:ring-rose-500/20 focus:border-rose-500' : 'border-slate-300 focus:ring-brand-500/20 focus:border-brand-600'
                          }`}
                        />
                        {errors[`req_${idx}`] && (
                          <p className="text-xs text-rose-500 font-medium mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            {errors[`req_${idx}`]}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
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
            title={isEditing && !hasChanges ? 'No changes made to this enquiry' : undefined}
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
