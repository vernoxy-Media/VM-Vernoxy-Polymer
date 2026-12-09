import React from 'react';
import { Trash2 } from 'lucide-react';
import { CustomerContact, CustomerLocation } from '../../types';

// The "Additional Contacts" and "Additional Locations" rows, used by the Customer and the Supplier form.

export const ExtraContactRows: React.FC<{
  rows: CustomerContact[];
  onChange: React.Dispatch<React.SetStateAction<CustomerContact[]>>;
}> = ({ rows, onChange }) => {
  if (rows.length === 0) return null;
  return (
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <span className="block text-sm font-semibold text-slate-700">Additional Contacts</span>
              {rows.map((c, idx) => (
                <div key={c.id} className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr_1.2fr_1fr_auto] gap-2 items-end bg-white p-3 rounded-lg border border-slate-200">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Name *</label>
                    <input type="text" aria-label={`Additional contact ${idx + 1} name`} value={c.name}
                      onChange={(e) => onChange((prev) => prev.map((r) => (r.id === c.id ? { ...r, name: e.target.value } : r)))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Mobile *</label>
                    <input type="tel" maxLength={10} aria-label={`Additional contact ${idx + 1} mobile`} value={c.mobile}
                      onChange={(e) => onChange((prev) => prev.map((r) => (r.id === c.id ? { ...r, mobile: e.target.value.replace(/\D/g, '') } : r)))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20 font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
                    <input type="email" aria-label={`Additional contact ${idx + 1} email`} value={c.email || ''}
                      onChange={(e) => onChange((prev) => prev.map((r) => (r.id === c.id ? { ...r, email: e.target.value } : r)))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Designation</label>
                    <input type="text" aria-label={`Additional contact ${idx + 1} designation`} value={c.designation || ''}
                      onChange={(e) => onChange((prev) => prev.map((r) => (r.id === c.id ? { ...r, designation: e.target.value } : r)))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
                  </div>
                  <button type="button" title="Remove this contact"
                    onClick={() => onChange((prev) => prev.filter((r) => r.id !== c.id))}
                    className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              </div>
  );
};

export const ExtraLocationRows: React.FC<{
  rows: CustomerLocation[];
  onChange: React.Dispatch<React.SetStateAction<CustomerLocation[]>>;
}> = ({ rows, onChange }) => {
  if (rows.length === 0) return null;
  return (
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <span className="block text-sm font-semibold text-slate-700">Additional Locations</span>
              {rows.map((l, idx) => (
                <div key={l.id} className="space-y-2 bg-white p-3 rounded-lg border border-slate-200">
                  <div className="grid grid-cols-1 md:grid-cols-[1fr_2fr_auto] gap-2 items-end">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Location Name *</label>
                      <input type="text" aria-label={`Additional location ${idx + 1} name`} placeholder="e.g. Surat Factory" value={l.name}
                        onChange={(e) => onChange((prev) => prev.map((r) => (r.id === l.id ? { ...r, name: e.target.value } : r)))}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Address *</label>
                      <input type="text" aria-label={`Additional location ${idx + 1} address`} value={l.address}
                        onChange={(e) => onChange((prev) => prev.map((r) => (r.id === l.id ? { ...r, address: e.target.value } : r)))}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
                    </div>
                    <button type="button" title="Remove this location"
                      onClick={() => onChange((prev) => prev.filter((r) => r.id !== l.id))}
                      className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <input type="text" placeholder="City" aria-label={`Additional location ${idx + 1} city`} value={l.city || ''}
                      onChange={(e) => onChange((prev) => prev.map((r) => (r.id === l.id ? { ...r, city: e.target.value } : r)))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
                    <input type="text" placeholder="State" aria-label={`Additional location ${idx + 1} state`} value={l.state || ''}
                      onChange={(e) => onChange((prev) => prev.map((r) => (r.id === l.id ? { ...r, state: e.target.value } : r)))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
                    <input type="text" maxLength={6} placeholder="Pincode" aria-label={`Additional location ${idx + 1} pincode`} value={l.pincode || ''}
                      onChange={(e) => onChange((prev) => prev.map((r) => (r.id === l.id ? { ...r, pincode: e.target.value.replace(/\D/g, '') } : r)))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20 font-mono" />
                    <input type="text" maxLength={15} placeholder="GST Number" aria-label={`Additional location ${idx + 1} GST`} value={l.gstNumber || ''}
                      onChange={(e) => onChange((prev) => prev.map((r) => (r.id === l.id ? { ...r, gstNumber: e.target.value.toUpperCase() } : r)))}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20 font-mono uppercase" />
                  </div>
                </div>
              ))}
              </div>
  );
};
