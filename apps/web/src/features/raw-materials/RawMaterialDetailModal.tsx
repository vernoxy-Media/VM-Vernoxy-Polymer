import React from 'react';
import { RawMaterial, RawMaterialCategory, UnitOfMeasurement } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { StockStatusService, formatQuantity } from '../../lib/domainServices';
import { Boxes, History, Pencil, MapPin, Building2, Calendar } from 'lucide-react';

interface RawMaterialDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  material: RawMaterial | null;
  category?: RawMaterialCategory;
  unit?: UnitOfMeasurement;
  onOpenLedger: (material: RawMaterial) => void;
  onOpenEdit?: (material: RawMaterial) => void;
  canEdit?: boolean;
}

export const RawMaterialDetailModal: React.FC<RawMaterialDetailModalProps> = ({
  isOpen,
  onClose,
  material,
  category,
  unit,
  onOpenLedger,
  onOpenEdit,
  canEdit
}) => {
  if (!material) return null;

  const stockStatus = StockStatusService.getStatus(material.availableStock, material.reorderLevel);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Raw Material Specifications: ${material.code}`}
      subtitle={material.name}
      maxWidth="xl"
    >
      <div className="space-y-5">
        {/* Top Header Card */}
        <div className="flex flex-col sm:flex-row gap-4 items-start bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div className="w-16 h-16 rounded-xl bg-brand-100/70 border border-brand-200 flex items-center justify-center text-brand-800 font-extrabold text-xl shrink-0">
            <Boxes className="w-8 h-8 text-brand-700" />
          </div>

          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-bold text-base text-brand-900">{material.code}</span>
              <StatusBadge status={stockStatus} size="sm" />
              <StatusBadge status={material.status} size="sm" />
            </div>
            <h4 className="text-base font-extrabold text-slate-900">{material.name}</h4>
            {material.remarks && (
              <p className="text-xs text-slate-600 leading-relaxed">{material.remarks}</p>
            )}
          </div>
        </div>

        {/* Specifications Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div className="p-3 bg-white rounded-xl border border-slate-200">
            <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">Category</span>
            <span className="text-sm font-bold text-slate-900 mt-0.5 block">{category?.name || 'Unassigned'}</span>
          </div>

          <div className="p-3 bg-white rounded-xl border border-slate-200">
            <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">Stocking Unit (UoM)</span>
            <span className="text-sm font-bold text-slate-900 mt-0.5 block">
              {unit?.name} ({unit?.shortCode})
            </span>
          </div>

          <div className="p-3 bg-white rounded-xl border border-slate-200">
            <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">Reorder Level</span>
            <span className="text-base font-bold text-slate-700 mt-0.5 block font-mono">
              {formatQuantity(material.reorderLevel)} {unit?.shortCode}
            </span>
          </div>

          <div className="p-3 bg-brand-50/60 rounded-xl border border-brand-200">
            <span className="text-xs font-extrabold text-brand-800 uppercase tracking-wider block">Available Stock</span>
            <span className="text-base font-extrabold text-brand-950 mt-0.5 block font-mono">
              {formatQuantity(material.availableStock)} {unit?.shortCode}
            </span>
          </div>

          <div className="p-3 bg-white rounded-xl border border-slate-200">
            <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">Reserved Qty</span>
            <span className="text-base font-bold text-slate-700 mt-0.5 block font-mono">
              {formatQuantity(material.reservedQty)} {unit?.shortCode}
            </span>
          </div>
        </div>

        {/* Procurement & Storage Info */}
        <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200 space-y-2.5 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Default Supplier: <strong className="text-slate-800">{material.defaultSupplier || 'Not Specified'}</strong></span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Storage Location / Bin: <strong className="text-slate-800">{material.storageLocation || 'Central Warehouse'}</strong></span>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Last Stock Movement: <strong className="text-slate-800">{new Date(material.lastUpdated).toLocaleString()}</strong></span>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenLedger(material);
            }}
            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer"
          >
            <History className="w-4 h-4 text-slate-500" />
            <span>View Stock Movement Ledger</span>
          </button>

          <div className="flex items-center gap-2">
            {canEdit && onOpenEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEdit(material);
                }}
                className="bg-brand-700 hover:bg-brand-800 text-white transition flex items-center gap-2 cursor-pointer h-9 px-4 text-sm font-medium rounded-lg"
              >
                <Pencil className="w-4 h-4" />
                <span>Edit Material</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 transition cursor-pointer items-center h-9 px-4 text-sm font-medium rounded-lg"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
