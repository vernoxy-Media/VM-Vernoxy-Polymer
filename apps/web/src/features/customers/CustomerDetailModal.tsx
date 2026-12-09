import React, { useState } from 'react';
import { Customer } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useErp } from '../../context/ErpContext';
import { formatQuantity } from '../../lib/domainServices';
import {
  Building2,
  Pencil,
  FileQuestion,
  ShoppingCart,
  Boxes,
  Truck,
  Info,
  Power
} from 'lucide-react';

interface CustomerDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: Customer | null;
  onOpenEdit?: (customer: Customer) => void;
  onToggleStatus?: (customer: Customer) => void;
  canEdit?: boolean;
}

type TabType = 'basic' | 'enquiries' | 'orders' | 'stock' | 'dispatches';

export const CustomerDetailModal: React.FC<CustomerDetailModalProps> = ({
  isOpen,
  onClose,
  customer,
  onOpenEdit,
  onToggleStatus,
  canEdit = true
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('basic');
  const {
    getCustomerEnquiries,
    getCustomerSalesOrders,
    getCustomerGradeStock,
    getCustomerDispatches
  } = useErp();

  if (!customer) return null;

  const enquiries = getCustomerEnquiries(customer.id);
  const salesOrders = getCustomerSalesOrders(customer.id);
  const gradeStocks = getCustomerGradeStock(customer.id);
  const dispatches = getCustomerDispatches(customer.id);

  const tabs: { id: TabType; label: string; count?: number; icon: React.FC<{ className?: string }> }[] = [
    { id: 'basic', label: 'Basic Details', icon: Info },
    { id: 'enquiries', label: 'Enquiries', count: enquiries.length, icon: FileQuestion },
    { id: 'orders', label: 'Sales Orders', count: salesOrders.length, icon: ShoppingCart },
    { id: 'stock', label: 'Grade Stock', count: gradeStocks.length, icon: Boxes },
    { id: 'dispatches', label: 'Dispatch History', count: dispatches.length, icon: Truck }
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Customer: ${customer.code}`}
      subtitle={customer.name}
      maxWidth="4xl"
    >
      <div className="space-y-5">
        {/* Top Header Card */}
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-brand-100/70 border border-brand-200 flex items-center justify-center text-brand-800 font-extrabold text-lg shrink-0">
              <Building2 className="w-6 h-6 text-brand-700" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-sm text-brand-900 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-200/60">
                  {customer.code}
                </span>
                <StatusBadge status={customer.status} size="sm" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900 truncate mt-0.5">
                {customer.name}
              </h3>
              <p className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                <span>Contact: <strong className="text-slate-700">{customer.contactPerson}</strong></span>
                {customer.city && (
                  <>
                    <span>•</span>
                    <span>City: <strong className="text-slate-700">{customer.city}</strong></span>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200">
            {canEdit && onOpenEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEdit(customer);
                }}
                className="px-3 py-1.5 text-xs font-bold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            {canEdit && onToggleStatus && (
              <button
                type="button"
                onClick={() => onToggleStatus(customer)}
                className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-2xs border ${
                  customer.status === 'Active'
                    ? 'text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-200'
                    : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                }`}
                title={customer.status === 'Active' ? 'Deactivate customer' : 'Activate customer'}
              >
                <Power className="w-3.5 h-3.5" />
                {customer.status === 'Active' ? 'Deactivate' : 'Activate'}
              </button>
            )}
          </div>
        </div>

        {/* 5-Tab Navigation Bar */}
        <div className="flex items-center gap-1.5 border-b border-slate-200 overflow-x-auto no-scrollbar touch-scroll pb-0.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 text-xs font-bold rounded-t-xl transition-all flex items-center gap-2 cursor-pointer border-b-2 whitespace-nowrap ${
                  isActive
                    ? 'border-brand-700 text-brand-800 bg-brand-50/50'
                    : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-brand-700' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`px-1.5 py-0.2 text-xs font-bold rounded-full ${
                      isActive ? 'bg-brand-700 text-white' : 'bg-slate-200 text-slate-600'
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
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">
                  Customer Code
                </span>
                <span className="text-sm font-bold text-slate-900 font-mono mt-0.5 block">
                  {customer.code}
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">
                  Contact Person
                </span>
                <span className="text-sm font-bold text-slate-900 mt-0.5 block">
                  {customer.contactPerson}
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">
                  Mobile Number
                </span>
                <span className="text-sm font-bold text-slate-900 mt-0.5 block tabular-nums">
                  {customer.mobile}
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">
                  Email Address
                </span>
                <span className="text-sm font-bold text-slate-900 mt-0.5 block truncate">
                  {customer.email || '—'}
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">
                  GST Number
                </span>
                <span className="text-sm font-bold text-slate-900 font-mono mt-0.5 block">
                  {customer.gstNumber || 'Not Registered / Unspecified'}
                </span>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider block">
                  City / State / PIN
                </span>
                <span className="text-sm font-bold text-slate-900 mt-0.5 block">
                  {[customer.city, customer.state, customer.pincode].filter(Boolean).join(', ') || '—'}
                </span>
              </div>
            </div>

            {/* Addresses */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block mb-1">
                  Billing Address
                </span>
                <p className="text-xs text-slate-800 leading-relaxed font-medium">
                  {customer.billingAddress}
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block mb-1">
                  Delivery Address
                </span>
                <p className="text-xs text-slate-800 leading-relaxed font-medium">
                  {customer.deliveryAddress || customer.billingAddress}
                </p>
              </div>
            </div>

            {((customer.additionalContacts?.length || 0) > 0 || (customer.additionalLocations?.length || 0) > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="customer-detail-extras">
                {(customer.additionalContacts?.length || 0) > 0 && (
                  <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">Additional Contacts</span>
                    {customer.additionalContacts!.map((c) => (
                      <div key={c.id} className="text-xs text-slate-800 border-t border-slate-100 pt-2 first:border-t-0 first:pt-0">
                        <span className="font-semibold">{c.name}</span>
                        {c.designation ? <span className="text-slate-500"> · {c.designation}</span> : null}
                        <div className="font-mono">{c.mobile}</div>
                        {c.email ? <div className="text-slate-600">{c.email}</div> : null}
                      </div>
                    ))}
                  </div>
                )}
                {(customer.additionalLocations?.length || 0) > 0 && (
                  <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">Additional Locations</span>
                    {customer.additionalLocations!.map((l) => (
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

            {customer.remarks && (
              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/70">
                <span className="text-xs font-bold text-amber-900 block mb-0.5">Remarks / Notes:</span>
                <p className="text-xs text-amber-800 leading-relaxed">{customer.remarks}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
              <span>Registered: {new Date(customer.createdAt).toLocaleDateString()}</span>
              <span>Last Updated: {new Date(customer.lastUpdated).toLocaleString()}</span>
            </div>
          </div>
        )}

        {/* Tab 2: Enquiries (Enquiry No, Date, Grade, Qty, Stage) */}
        {activeTab === 'enquiries' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
              <span>Customer Enquiries ({enquiries.length})</span>
            </div>

            {enquiries.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <FileQuestion className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">No Enquiries Logged</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  There are no recorded commercial enquiries for this customer.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5">Enquiry No</th>
                      <th className="px-3.5 py-2.5">Date</th>
                      <th className="px-3.5 py-2.5">Grade</th>
                      <th className="px-3.5 py-2.5 text-right">Quantity</th>
                      <th className="px-3.5 py-2.5 text-center">Stage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {enquiries.map((enq) => (
                      <tr key={enq.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-3.5 py-2.5 font-mono font-bold text-brand-800">
                          {enq.enquiryNo}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600">{enq.date}</td>
                        <td className="px-3.5 py-2.5">
                          <span className="font-bold text-slate-900 block">{enq.gradeName}</span>
                          <span className="text-xs text-slate-500 font-mono">{enq.gradeCode}</span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                          {formatQuantity(enq.quantity)} {enq.unit}
                        </td>
                        <td className="px-3.5 py-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
                              enq.stage === 'Won'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : enq.stage === 'In Progress'
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : enq.stage === 'Quoted'
                                ? 'bg-purple-50 text-purple-800 border-purple-200'
                                : enq.stage === 'Lost'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {enq.stage}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Sales Orders (Order No, Order Date, Delivery Date, Grade, Qty, Status) */}
        {activeTab === 'orders' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
              <span>Sales Orders ({salesOrders.length})</span>
            </div>

            {salesOrders.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <ShoppingCart className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">No Sales Orders Placed</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  This customer does not currently have any confirmed sales orders.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5">Order No</th>
                      <th className="px-3.5 py-2.5">Order Date</th>
                      <th className="px-3.5 py-2.5">Delivery Date</th>
                      <th className="px-3.5 py-2.5">Grade</th>
                      <th className="px-3.5 py-2.5 text-right">Quantity</th>
                      <th className="px-3.5 py-2.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {salesOrders.map((so) => (
                      <tr key={so.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-3.5 py-2.5 font-mono font-bold text-brand-800">
                          {so.orderNo}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600">{so.orderDate}</td>
                        <td className="px-3.5 py-2.5 text-slate-600 font-semibold">{so.deliveryDate}</td>
                        <td className="px-3.5 py-2.5">
                          <span className="font-bold text-slate-900 block">{so.gradeName}</span>
                          <span className="text-xs text-slate-500 font-mono">{so.gradeCode}</span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                          {formatQuantity(so.quantity)} {so.unit}
                        </td>
                        <td className="px-3.5 py-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
                              so.status === 'Ready for Dispatch'
                                ? 'bg-brand-50 text-brand-800 border-brand-200'
                                : so.status === 'In Production'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : so.status === 'Confirmed'
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : so.status === 'Completed'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {so.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Grade Stock (Grade Code/Name, Allocated Stock, Unit, Warehouse Location, Last Updated) */}
        {activeTab === 'stock' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
              <span>Customer-Allocated Grade Stock ({gradeStocks.length})</span>
            </div>

            {gradeStocks.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <Boxes className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">No Allocated Grade Stock</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  No finished polymer stock is currently earmarked or reserved for this customer.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5">Grade</th>
                      <th className="px-3.5 py-2.5 text-right">Allocated Stock</th>
                      <th className="px-3.5 py-2.5">Warehouse Location</th>
                      <th className="px-3.5 py-2.5 text-right">Last Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gradeStocks.map((stk) => (
                      <tr key={stk.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-3.5 py-2.5">
                          <span className="font-bold text-slate-900 block">{stk.gradeName}</span>
                          <span className="text-xs text-slate-500 font-mono">{stk.gradeCode}</span>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-extrabold text-brand-800 tabular-nums">
                          {formatQuantity(stk.allocatedStock)} {stk.unit}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700 font-medium">
                          {stk.warehouseLocation}
                        </td>
                        <td className="px-3.5 py-2.5 text-right text-slate-500">
                          {stk.lastUpdated}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 5: Dispatch History (Dispatch No, Date, Grade, Qty, Transporter, Vehicle No, Status) */}
        {activeTab === 'dispatches' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
              <span>Historical Dispatches ({dispatches.length})</span>
            </div>

            {dispatches.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <Truck className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">No Dispatches Recorded</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  No shipments or dispatches have been registered yet for this customer.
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
                      <th className="px-3.5 py-2.5 text-right">Quantity</th>
                      <th className="px-3.5 py-2.5">Transporter & Vehicle</th>
                      <th className="px-3.5 py-2.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dispatches.map((dsp) => (
                      <tr key={dsp.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-3.5 py-2.5 font-mono font-bold text-brand-800">
                          {dsp.dispatchNo}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600">{dsp.dispatchDate}</td>
                        <td className="px-3.5 py-2.5 font-bold text-slate-900">{dsp.gradeName}</td>
                        <td className="px-3.5 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                          {formatQuantity(dsp.dispatchedQuantity)} {dsp.unit}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span className="font-semibold text-slate-900 block">{dsp.transporterName}</span>
                          <span className="text-xs text-slate-500 font-mono">{dsp.vehicleNo}</span>
                        </td>
                        <td className="px-3.5 py-2.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
                              dsp.status === 'Delivered'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-blue-50 text-blue-800 border-blue-200'
                            }`}
                          >
                            {dsp.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Modal Footer */}
        <div className="pt-4 border-t border-slate-200 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
};
