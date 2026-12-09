import React, { useState } from 'react';
import { Modal } from '../../components/ui/Modal';
import { useErp } from '../../context/ErpContext';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { Save, Lock } from 'lucide-react';
import { todayLocal } from '../../lib/domainServices';

interface RecordWasteModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedGradeId?: string;
  preselectedCustomerName?: string;
}

export const RecordWasteModal: React.FC<RecordWasteModalProps> = ({
  isOpen,
  onClose,
  preselectedGradeId,
  preselectedCustomerName
}) => {
  const { grades, customers, batches, wasteReasons, gradeStockLedger, units, wasteRecords, recordGradeWaste } = useErp();

  const [wasteDate, setWasteDate] = useState<string>(todayLocal());
  const [wasteType, setWasteType] = useState<'Stock Waste' | 'Production Waste'>('Stock Waste');
  const [gradeId, setGradeId] = useState<string>(preselectedGradeId || '');
  const [customerName, setCustomerName] = useState<string>(preselectedCustomerName || 'General Stock');
  const [batchNo, setBatchNo] = useState<string>('');
  const [wasteQuantity, setWasteQuantity] = useState<string>('');
  const [wasteReason, setWasteReason] = useState<string>('Off-Specification');
  const [remarks, setRemarks] = useState<string>('');
  const [error, setError] = useState<string>('');

  // Auto-generate next preview Waste No (e.g. WST-001)
  const nextWasteNo = React.useMemo(() => {
    let maxNum = 0;
    wasteRecords.forEach((w) => {
      const match = w.wasteNo?.match(/^WST-(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    return `WST-${String(maxNum + 1).padStart(3, '0')}`;
  }, [wasteRecords]);

  React.useEffect(() => {
    if (isOpen) {
      setWasteDate(todayLocal());
      setWasteType('Stock Waste');
      setGradeId(preselectedGradeId || (grades.length > 0 ? grades[0].id : ''));
      setCustomerName(preselectedCustomerName || 'General Stock');
      setBatchNo('');
      setWasteQuantity('');
      setWasteReason(wasteReasons.length > 0 ? wasteReasons[0].reasonName : 'Off-Specification');
      setRemarks('');
      setError('');
    }
  }, [isOpen, preselectedGradeId, preselectedCustomerName, grades, wasteReasons]);

  const selectedGrade = grades.find((g) => g.id === gradeId);

  // Available stock calculation for this Grade and Customer
  const customerLedger = gradeStockLedger.filter(
    (l) => l.gradeId === gradeId && l.customerName === customerName
  );
  const currentAvailable = customerLedger.length > 0 ? customerLedger[0].balanceAfter : 0;

  const gradeOptions = grades.map((g) => ({
    value: g.id,
    label: `${g.name} (${g.code})`
  }));

  const customerOptions = [
    { value: 'General Stock', label: 'General Stock' },
    ...customers.map((c) => ({
      value: c.name,
      label: c.name
    }))
  ];

  const batchOptions = [
    { value: '', label: wasteType === 'Production Waste' ? 'Select a batch...' : 'None / Not Linked to Batch' },
    ...batches
      .filter((b) => b.gradeId === gradeId && (wasteType !== 'Production Waste' || b.batchType === 'Main'))
      .map((b) => ({
        value: b.batchNo,
        label: `${b.batchNo} (${b.batchType} - ${b.customerName})`
      }))
  ];

  const wasteReasonOptions = wasteReasons
    .filter((r) => r.status === 'Active' || r.reasonName === wasteReason)
    .map((r) => ({
      value: r.reasonName,
      label: r.reasonName,
      sublabel: r.description || undefined
    }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!gradeId) {
      setError('Please select a Grade.');
      return;
    }

    const qty = parseFloat(wasteQuantity);
    if (isNaN(qty) || qty <= 0) {
      setError('Waste quantity must be greater than zero.');
      return;
    }

    if (wasteType === 'Stock Waste' && qty > currentAvailable) {
      setError(
        `Waste quantity (${qty}) exceeds Available Stock (${currentAvailable}) for ${customerName}.`
      );
      return;
    }

    if (!wasteReason) {
      setError('Please select a Waste Reason.');
      return;
    }

    // VM-036 Section 9.7: Batch No is required for Production Waste
    if (wasteType === 'Production Waste' && !batchNo) {
      setError('Batch No is required for Production Waste.');
      return;
    }

    if (wasteReason === 'Other' && (!remarks || !remarks.trim())) {
      setError('Remarks are mandatory when reason is "Other".');
      return;
    }

    const res = recordGradeWaste({
      wasteDate,
      wasteType,
      gradeId,
      customerName,
      batchNo: batchNo || undefined,
      wasteQuantity: qty,
      wasteReason,
      remarks: remarks.trim() || undefined
    });

    if (res.success) {
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setError('');
        onClose();
      }}
      title="Record Finished Grade Waste"
      subtitle="Record damaged, off-spec, or rejected grade stock"
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Top Header Grid: Waste No & Waste Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Waste No (Auto-generated) */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Waste No
            </label>
            <div className="relative">
              <input
                type="text"
                value={nextWasteNo}
                disabled
                readOnly
                className="w-full text-sm p-2.5 pl-8 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 font-mono font-bold cursor-not-allowed"
              />
              <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 top-3" />
            </div>
          </div>

          {/* Waste Date */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Waste Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={wasteDate}
              onChange={(e) => setWasteDate(e.target.value)}
              className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>
        </div>

        {/* Waste Type Switcher */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Waste Type <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setWasteType('Stock Waste')}
              className={`p-2.5 rounded-xl border text-xs font-bold transition cursor-pointer text-center ${
                wasteType === 'Stock Waste'
                  ? 'bg-rose-50 text-rose-950 border-rose-500 ring-2 ring-rose-500/20 shadow-2xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Stock Waste (Reduces Stock)
            </button>

            <button
              type="button"
              onClick={() => setWasteType('Production Waste')}
              className={`p-2.5 rounded-xl border text-xs font-bold transition cursor-pointer text-center ${
                wasteType === 'Production Waste'
                  ? 'bg-amber-50 text-amber-950 border-amber-500 ring-2 ring-amber-500/20 shadow-2xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Production Waste (Audit Only)
            </button>
          </div>
        </div>

        {/* Grade & Customer Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Grade Selection */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Grade <span className="text-rose-500">*</span>
            </label>
            <SearchableSelect
              options={gradeOptions}
              value={gradeId}
              onChange={(id) => {
                setGradeId(id);
                setError('');
              }}
              placeholder="Search and select Grade..."
            />
          </div>

          {/* Customer Selection */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Customer <span className="text-rose-500">*</span>
            </label>
            <SearchableSelect
              options={customerOptions}
              value={customerName}
              onChange={setCustomerName}
              placeholder="Select customer inventory or General Stock..."
            />
          </div>
        </div>

        {/* Batch No */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Batch No {wasteType === 'Production Waste' ? <span className="text-rose-500">*</span> : '(Optional)'}
          </label>
          <SearchableSelect
            options={batchOptions}
            value={batchNo}
            onChange={setBatchNo}
            placeholder={wasteType === 'Production Waste' ? 'Select Batch No (Required)...' : 'Select Batch No (Optional)...'}
          />
        </div>

        {/* Quantity, Unit & Live Stock Balance */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Waste Quantity <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type="number"
                step="0.001"
                min="0.001"
                value={wasteQuantity}
                onChange={(e) => {
                  setWasteQuantity(e.target.value);
                  setError('');
                }}
                placeholder="Enter waste quantity..."
                className="w-full font-semibold pr-16 bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
              <span className="absolute right-3 top-2.5 text-xs font-mono font-bold text-slate-500 uppercase">
                {units.find((u) => u.id === selectedGrade?.unitId)?.shortCode || 'KG'}
              </span>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Unit
            </label>
            <input
              type="text"
              value={units.find((u) => u.id === selectedGrade?.unitId)?.shortCode || 'KG'}
              disabled
              readOnly
              className="w-full text-sm p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-mono font-bold text-center cursor-not-allowed"
            />
          </div>
        </div>

        {/* Stock Balance Indicator Card */}
        {wasteType === 'Stock Waste' && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
            <span className="font-bold text-slate-600">Current Available Stock:</span>
            <span className="font-mono font-black text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
              {currentAvailable} {units.find((u) => u.id === selectedGrade?.unitId)?.shortCode || 'KG'}
            </span>
          </div>
        )}

        {/* Waste Reason */}
        <SearchableSelect
          label="Waste Reason"
          options={wasteReasonOptions}
          value={wasteReason}
          onChange={(val) => {
            setWasteReason(val);
            setError('');
          }}
          placeholder="Search and select waste reason..."
          required
        />

        {/* Remarks */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Remarks {wasteReason === 'Other' ? <span className="text-rose-500">*</span> : '(Optional)'}
          </label>
          <textarea
            rows={2}
            value={remarks}
            onChange={(e) => {
              setRemarks(e.target.value);
              setError('');
            }}
            placeholder={wasteReason === 'Other' ? 'Mandatory reason details for "Other"...' : 'Optional remarks...'}
            className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>

        {error && <p className="text-xs text-rose-600 font-bold">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="text-white bg-rose-700 hover:bg-rose-800 transition cursor-pointer flex items-center gap-1.5 h-9 px-4 text-sm font-medium rounded-lg"
          >
            <Save className="w-4 h-4" />
            Record Waste
          </button>
        </div>
      </form>
    </Modal>
  );
};
