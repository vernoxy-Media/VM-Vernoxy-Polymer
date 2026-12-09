import React, { useState } from 'react';
import { Supplier } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useErp } from '../../context/ErpContext';
import { formatQuantity, formatDate } from '../../lib/domainServices';
import {
  Building2,
  Phone,
  MapPin,
  FileText,
  Pencil,
  Boxes,
  PackageCheck,
  Info,
  Power} from 'lucide-react';

interface SupplierDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  supplier: Supplier | null;
  onOpenEdit?: (supplier: Supplier) => void;
  onToggleStatus?: (supplier: Supplier) => void;
  canEdit?: boolean;
}

type TabType = 'basic' | 'materials' | 'receipts';

export const SupplierDetailModal: React.FC<SupplierDetailModalProps> = ({
  isOpen,
  onClose,
  supplier,
  onOpenEdit,
  onToggleStatus,
  canEdit = true
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('basic');
  const { getSupplierMaterialsSupplied, getSupplierReceiptHistory, rmCategories, rawMaterials } = useErp();

  if (!supplier) return null;

  const materials = getSupplierMaterialsSupplied(supplier.name);
  const receipts = getSupplierReceiptHistory(supplier.name);

  const tabs: { id: TabType; label: string; count?: number; icon: React.FC<{ className?: string }> }[] = [
    { id: 'basic', label: 'Basic Details', icon: Info },
    { id: 'materials', label: 'Materials Supplied', count: materials.length, icon: Boxes },
    { id: 'receipts', label: 'Receipt History', count: receipts.length, icon: PackageCheck }
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Supplier: ${supplier.name}`}
      subtitle={`Code: ${supplier.code} | Registered Vendor Profile & History`}
      maxWidth="2xl"
    >
      <div className="space-y-5">
        {/* Header Summary Banner */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-brand-700 text-white flex items-center justify-center font-bold text-lg shadow-2xs shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 font-mono text-xs font-bold rounded bg-slate-200 text-slate-800">
                  {supplier.code}
                </span>
                <h3 className="font-bold text-base text-slate-900">{supplier.name}</h3>
                <StatusBadge status={supplier.status} />
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-500 mt-1 font-medium">
                <span className="flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  {supplier.contactPerson} ({supplier.mobile})
                </span>
                {supplier.city && (
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {supplier.city}{supplier.state ? `, ${supplier.state}` : ''}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canEdit && onToggleStatus && (
              <button
                type="button"
                onClick={() => onToggleStatus(supplier)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition flex items-center gap-1.5 cursor-pointer ${
                  supplier.status === 'Active'
                    ? 'border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100'
                    : 'border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100'
                }`}
                title={supplier.status === 'Active' ? 'Deactivate this supplier' : 'Activate this supplier'}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{supplier.status === 'Active' ? 'Deactivate' : 'Activate'}</span>
              </button>
            )}
            {canEdit && onOpenEdit && (
              <button
                type="button"
                onClick={() => onOpenEdit(supplier)}
                className="bg-brand-700 text-white hover:bg-brand-800 transition flex items-center gap-1.5 cursor-pointer h-8 px-3 text-xs font-medium rounded-lg"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center border-b border-slate-200 gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold transition border-b-2 cursor-pointer ${
                  isActive
                    ? 'border-brand-700 text-brand-800 bg-brand-50/40 rounded-t-lg'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`ml-1 px-1.5 py-0.5 rounded-full text-xs font-bold ${
                      isActive ? 'bg-brand-700 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Basic Details */}
        {activeTab === 'basic' && (
          <div className="space-y-4 animate-in fade-in duration-150">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Card 1: Contact & Registration */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider pb-2 border-b border-slate-100">
                  <Building2 className="w-4 h-4 text-brand-700" />
                  <span>Company &amp; Contact</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400 block font-medium">Supplier Code</span>
                    <span className="font-mono font-bold text-slate-900">{supplier.code}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Status</span>
                    <StatusBadge status={supplier.status} />
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Contact Person</span>
                    <span className="font-semibold text-slate-800">{supplier.contactPerson}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Mobile Number</span>
                    <span className="font-mono font-semibold text-slate-800">{supplier.mobile}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-400 block font-medium">Email</span>
                    <span className="text-slate-800">{supplier.email || '—'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Payment Terms</span>
                    <span className="font-medium text-slate-800">{supplier.paymentTerms || '—'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">GST Number</span>
                    <span className="font-mono font-bold text-slate-800">{supplier.gstNumber || '—'}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-400 block font-medium">Material Categories Supplied</span>
                    <span className="font-medium text-slate-800" data-testid="supplier-detail-categories">
                      {(supplier.materialCategoryIds || [])
                        .map((id) => rmCategories.find((c) => c.id === id)?.name)
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-400 block font-medium">Material Names Supplied</span>
                    <span className="font-medium text-slate-800" data-testid="supplier-detail-materials">
                      {(supplier.materialIds || [])
                        .map((id) => rawMaterials.find((m) => m.id === id)?.name)
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 2: Address Information */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider pb-2 border-b border-slate-100">
                  <MapPin className="w-4 h-4 text-brand-700" />
                  <span>Address &amp; Location</span>
                </div>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-slate-400 block font-medium mb-0.5">Full Address</span>
                    <p className="text-slate-800 leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                      {supplier.address || 'No specific address recorded.'}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div>
                      <span className="text-slate-400 block font-medium">City</span>
                      <span className="font-semibold text-slate-800">{supplier.city || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-medium">State</span>
                      <span className="font-semibold text-slate-800">{supplier.state || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block font-medium">Pincode</span>
                      <span className="font-mono font-semibold text-slate-800">{supplier.pincode || '—'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {((supplier.additionalContacts?.length || 0) > 0 || (supplier.additionalLocations?.length || 0) > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="supplier-detail-extras">
                {(supplier.additionalContacts?.length || 0) > 0 && (
                  <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-2">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">Additional Contacts</span>
                    {supplier.additionalContacts!.map((c) => (
                      <div key={c.id} className="text-xs text-slate-800 border-t border-slate-100 pt-2 first:border-t-0 first:pt-0">
                        <span className="font-semibold">{c.name}</span>
                        {c.designation ? <span className="text-slate-500"> · {c.designation}</span> : null}
                        <div className="font-mono">{c.mobile}</div>
                        {c.email ? <div className="text-slate-600">{c.email}</div> : null}
                      </div>
                    ))}
                  </div>
                )}
                {(supplier.additionalLocations?.length || 0) > 0 && (
                  <div className="p-4 bg-white rounded-xl border border-slate-200 space-y-2">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">Additional Locations</span>
                    {supplier.additionalLocations!.map((l) => (
                      <div key={l.id} className="text-xs text-slate-800 border-t border-slate-100 pt-2 first:border-t-0 first:pt-0">
                        <span className="font-semibold">{l.name}</span>
                        <div>{[l.address, l.city, l.state, l.pincode].filter(Boolean).join(', ')}</div>
                        {l.gstNumber ? <div className="font-mono text-slate-600">GST: {l.gstNumber}</div> : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Remarks & System Meta */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider pb-2 border-b border-slate-100">
                <FileText className="w-4 h-4 text-brand-700" />
                <span>Remarks &amp; Audit Timestamps</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="md:col-span-2">
                  <span className="text-slate-400 block font-medium mb-0.5">Remarks / Procurement Notes</span>
                  <p className="text-slate-800 italic bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                    {supplier.remarks || 'No remarks recorded.'}
                  </p>
                </div>
                <div className="space-y-2">
                  <div>
                    <span className="text-slate-400 block font-medium">Created On</span>
                    <span className="text-slate-700">{formatDate(supplier.createdAt, true)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Last Updated</span>
                    <span className="text-slate-700">{formatDate(supplier.lastUpdated, true)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Materials Supplied (VM-036 Doc 2, Section 2.4) */}
        {activeTab === 'materials' && (
          <div className="space-y-3 animate-in fade-in duration-150">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <p>
                Raw Materials selected under <strong>Materials Supplied</strong> for <strong>{supplier.name}</strong>.
              </p>
              <span className="font-semibold text-slate-700">Total: {materials.length} material(s)</span>
            </div>

            {materials.length === 0 ? (
              <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-sm">
                <Boxes className="w-8 h-8 text-slate-400 mx-auto mb-2 opacity-50" />
                <p className="font-semibold">No raw materials assigned yet</p>
                <p className="text-xs text-slate-400 mt-1">
                  Edit this supplier and select its materials under Materials Supplied.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Material Code</th>
                      <th className="py-2.5 px-3">Material Name</th>
                      <th className="py-2.5 px-3 text-right">Available Stock</th>
                      <th className="py-2.5 px-3">Unit</th>
                      <th className="py-2.5 px-3 text-center">Stock Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {materials.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-2.5 px-3 font-mono font-bold text-brand-800">{m.code}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{m.name}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                          {formatQuantity(m.availableStock)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{m.unit}</td>
                        <td className="py-2.5 px-3 text-center">
                          <StatusBadge status={m.stockStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Receipt History (VM-036 Doc 2, Section 2.4) */}
        {activeTab === 'receipts' && (
          <div className="space-y-3 animate-in fade-in duration-150">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <p>
                All Raw Material Receipts recorded for <strong>{supplier.name}</strong>.
              </p>
              <span className="font-semibold text-slate-700">Total: {receipts.length} receipt line(s)</span>
            </div>

            {receipts.length === 0 ? (
              <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-slate-500 text-sm">
                <PackageCheck className="w-8 h-8 text-slate-400 mx-auto mb-2 opacity-50" />
                <p className="font-semibold">No receipt history recorded</p>
                <p className="text-xs text-slate-400 mt-1">
                  When material arrives from this supplier, receipts will be listed here automatically.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Receipt No</th>
                      <th className="py-2.5 px-3">Receipt Date</th>
                      <th className="py-2.5 px-3">Material</th>
                      <th className="py-2.5 px-3 text-right">Approved Qty</th>
                      <th className="py-2.5 px-3">Unit</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {receipts.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-2.5 px-3 font-mono font-bold text-brand-800">{r.receiptNo}</td>
                        <td className="py-2.5 px-3 text-slate-700">{formatDate(r.receiptDate)}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{r.rawMaterialName}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                          {formatQuantity(r.approvedQty)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{r.unit}</td>
                        <td className="py-2.5 px-3 text-center">
                          <StatusBadge status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};
