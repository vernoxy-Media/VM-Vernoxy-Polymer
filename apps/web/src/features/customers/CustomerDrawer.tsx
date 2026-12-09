import React, { useState, useEffect } from 'react';
import { Customer, CustomerContact, CustomerLocation } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { ExtraContactRows, ExtraLocationRows } from '../../components/ui/ExtraContactsLocations';
import { useErp } from '../../context/ErpContext';
import { isValidGstNumber } from '../../lib/domainServices';
import {
  emptyContact,
  emptyLocation,
  cleanContacts,
  cleanLocations,
  validateContacts,
  validateLocations
} from '../../lib/customerExtras';
import {
  Plus,
  Building2,
  User,
  Phone,
  Mail,
  MapPin,
  FileText,
  Lock} from 'lucide-react';

interface CustomerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  customerToEdit: Customer | null;
  onSubmit: (formData: {
    code?: string;
    name: string;
    contactPerson: string;
    mobile: string;
    email?: string;
    billingAddress: string;
    deliveryAddress?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstNumber?: string;
    remarks?: string;
    additionalContacts?: CustomerContact[];
    additionalLocations?: CustomerLocation[];
    status?: 'Active' | 'Inactive';
  }) => { success: boolean; message: string };
}

export const CustomerDrawer: React.FC<CustomerDrawerProps> = ({
  isOpen,
  onClose,
  customerToEdit,
  onSubmit
}) => {
  const isEditing = Boolean(customerToEdit);
  const { customers } = useErp();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [sameAsBilling, setSameAsBilling] = useState(false);
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [remarks, setRemarks] = useState('');
  const [extraContacts, setExtraContacts] = useState<CustomerContact[]>([]);
  const [extraLocations, setExtraLocations] = useState<CustomerLocation[]>([]);
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Helper to compute next auto-generated code
  const getNextCustomerCode = () => {
    const existingNumeric = customers
      .map((c) => {
        const match = c.code.match(/^(?:CU(?:ST)?|CS)-?(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n) && n > 0);
    let nextNum = (existingNumeric.length > 0 ? Math.max(...existingNumeric) : 0) + 1;
    while (customers.some((c) => c.code.toLowerCase() === `cus-${nextNum.toString().padStart(3, '0')}`.toLowerCase())) {
      nextNum++;
    }
    return `CUS-${nextNum.toString().padStart(3, '0')}`;
  };

  useEffect(() => {
    if (customerToEdit) {
      setCode(customerToEdit.code);
      setName(customerToEdit.name);
      setContactPerson(customerToEdit.contactPerson);
      setMobile(customerToEdit.mobile);
      setEmail(customerToEdit.email || '');
      setBillingAddress(customerToEdit.billingAddress);
      setDeliveryAddress(customerToEdit.deliveryAddress || '');
      setSameAsBilling(
        Boolean(
          customerToEdit.deliveryAddress &&
          customerToEdit.deliveryAddress.trim() === customerToEdit.billingAddress.trim()
        )
      );
      setCity(customerToEdit.city || '');
      setState(customerToEdit.state || '');
      setPincode(customerToEdit.pincode || '');
      setGstNumber(customerToEdit.gstNumber || '');
      setRemarks(customerToEdit.remarks || '');
      setExtraContacts((customerToEdit.additionalContacts || []).map((c) => ({ ...c })));
      setExtraLocations((customerToEdit.additionalLocations || []).map((l) => ({ ...l })));
      setStatus(customerToEdit.status);
    } else {
      setCode(getNextCustomerCode());
      setName('');
      setContactPerson('');
      setMobile('');
      setEmail('');
      setBillingAddress('');
      setDeliveryAddress('');
      setSameAsBilling(false);
      setCity('');
      setState('');
      setPincode('');
      setGstNumber('');
      setRemarks('');
      setExtraContacts([]);
      setExtraLocations([]);
      setStatus('Active');
    }
    setErrors({});
  }, [customerToEdit, isOpen, customers]);

  // Handle "Same as Billing Address" checkbox toggle
  const handleSameAsBillingChange = (checked: boolean) => {
    setSameAsBilling(checked);
    if (checked) {
      setDeliveryAddress(billingAddress);
    }
  };

  // If billing address changes and sameAsBilling is true, keep delivery in sync
  const handleBillingAddressChange = (val: string) => {
    setBillingAddress(val);
    if (sameAsBilling) {
      setDeliveryAddress(val);
    }
  };


  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    // Mandatory Validations
    const trimmedName = name.trim();
    if (!trimmedName) {
      newErrors.name = 'Customer Name is mandatory';
    } else if (trimmedName.length < 2) {
      newErrors.name = 'Customer Name must be at least 2 characters';
    } else if (!/[a-zA-Z]/.test(trimmedName)) {
      newErrors.name = 'Customer Name must contain at least one letter';
    } else if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedName)) {
      newErrors.name = 'Customer Name cannot contain invalid special characters (@, #, $, %, etc.)';
    }

    const trimmedContact = contactPerson.trim();
    if (!trimmedContact) {
      newErrors.contactPerson = 'Contact Person is mandatory';
    } else if (trimmedContact.length < 2) {
      newErrors.contactPerson = 'Contact Person must be at least 2 characters';
    } else if (!/[a-zA-Z]/.test(trimmedContact)) {
      newErrors.contactPerson = 'Contact Person must contain at least one letter';
    } else if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedContact)) {
      newErrors.contactPerson = 'Contact Person cannot contain invalid special characters';
    }

    const cleanMobile = mobile.trim();
    if (!cleanMobile) {
      newErrors.mobile = 'Mobile Number is mandatory';
    } else if (!/^\d{10}$/.test(cleanMobile)) {
      newErrors.mobile = 'Mobile Number must be exactly 10 digits';
    }

    const trimmedBilling = billingAddress.trim();
    if (!trimmedBilling) {
      newErrors.billingAddress = 'Billing Address is mandatory';
    } else if (trimmedBilling.length < 3) {
      newErrors.billingAddress = 'Billing Address must be at least 3 characters';
    } else if (/[@$%^&*_+={}\[\]|\\<>]/.test(trimmedBilling)) {
      newErrors.billingAddress = 'Billing Address contains invalid special characters';
    }

    if (deliveryAddress.trim() && !sameAsBilling) {
      if (deliveryAddress.trim().length < 3) {
        newErrors.deliveryAddress = 'Delivery Address must be at least 3 characters';
      } else if (/[@$%^&*_+={}\[\]|\\<>]/.test(deliveryAddress.trim())) {
        newErrors.deliveryAddress = 'Delivery Address contains invalid special characters';
      }
    }

    if (city.trim()) {
      if (city.trim().length < 2) {
        newErrors.city = 'City must be at least 2 characters';
      } else if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(city.trim())) {
        newErrors.city = 'City contains invalid special characters';
      }
    }

    if (state.trim()) {
      if (state.trim().length < 2) {
        newErrors.state = 'State must be at least 2 characters';
      } else if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(state.trim())) {
        newErrors.state = 'State contains invalid special characters';
      }
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      newErrors.email = 'Please provide a valid email address';
    }

    if (pincode.trim() && !/^\d{6}$/.test(pincode.trim())) {
      newErrors.pincode = 'Pincode must be exactly 6 digits';
    }

    if (gstNumber.trim() && !isValidGstNumber(gstNumber)) {
      newErrors.gstNumber = 'GST Number must be a valid 15-character GSTIN (e.g. 24ABCDE1234F1Z5)';
    }

    const cleanedContacts = cleanContacts(extraContacts);
    const cleanedLocations = cleanLocations(extraLocations);
    const contactsError = validateContacts(cleanedContacts);
    if (contactsError) {
      newErrors.extraContacts = contactsError;
    }
    const locationsError = validateLocations(cleanedLocations);
    if (locationsError) {
      newErrors.extraLocations = locationsError;
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    // Only send the extra lists when this customer uses them (or already had them), so a plain save is unchanged
    const sendExtraContacts =
      cleanedContacts.length > 0 || customerToEdit?.additionalContacts !== undefined ? cleanedContacts : undefined;
    const sendExtraLocations =
      cleanedLocations.length > 0 || customerToEdit?.additionalLocations !== undefined ? cleanedLocations : undefined;

    const res = onSubmit({
      code: isEditing ? customerToEdit?.code : (code.trim() || undefined),
      name: name.trim(),
      contactPerson: contactPerson.trim(),
      mobile: cleanMobile,
      email: email.trim() || undefined,
      billingAddress: billingAddress.trim(),
      deliveryAddress: sameAsBilling ? billingAddress.trim() : (deliveryAddress.trim() || undefined),
      city: city.trim() || undefined,
      state: state.trim() || undefined,
      pincode: pincode.trim() || undefined,
      gstNumber: gstNumber.trim().toUpperCase() || undefined,
      remarks: remarks.trim() || undefined,
      additionalContacts: sendExtraContacts,
      additionalLocations: sendExtraLocations,
      status
    });

    if (res.success) {
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? `Edit Customer: ${customerToEdit?.code}` : 'Register New Customer'}
      subtitle={isEditing ? 'Modify customer details and contact records.' : 'Enter customer contact, billing, and GST compliance details.'}
      maxWidth="3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-5">

          {/* Section 1: COMPANY & IDENTITY (Fields 1 & 2) */}
          <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-4">
            <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <Building2 className="w-4 h-4 text-brand-700" />
              Company & Identity
            </h4>

            {/* 1. Customer Code * */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Customer Code <span className="text-rose-500">*</span>
                </label>
                <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-slate-400" /> Auto-generated (Read-only)
                </span>
              </div>
              <div className="relative">
                <input
                  type="text"
                  value={code}
                  readOnly
                  disabled
                  placeholder="Auto-generated (e.g. CUS-001)"
                  className="w-full px-3.5 py-2.5 pl-9 text-sm rounded-xl border bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed font-mono font-bold"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              </div>
              {errors.code && <p className="text-xs text-rose-500 mt-1 font-medium">{errors.code}</p>}
            </div>

            {/* 2. Customer Name * */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Customer Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="e.g. Apex Extrusions Pvt. Ltd."
                className={`w-full border bg-white px-3 py-2 text-sm rounded-lg focus:outline-none ${
                  errors.name
                    ? 'border-rose-400 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-300 focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500'
                }`}
              />
              {errors.name && <p className="text-xs text-rose-500 mt-1 font-medium">{errors.name}</p>}
            </div>
          </div>

          {/* Section 2: PRIMARY CONTACT (Fields 3, 4, 5) */}
          <div data-testid="customer-contacts" className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <User className="w-4 h-4 text-brand-700" />
                Primary Contact
              </h4>
              <button
                type="button"
                onClick={() => setExtraContacts((prev) => [...prev, emptyContact()])}
                className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 bg-white border border-brand-200 hover:bg-brand-50 px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Contact
              </button>
            </div>

            {/* 3. Contact Person * */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Contact Person <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => {
                  setContactPerson(e.target.value);
                  if (errors.contactPerson) setErrors((prev) => ({ ...prev, contactPerson: '' }));
                }}
                placeholder="e.g. Ramesh Patel"
                className={`w-full border bg-white px-3 py-2 text-sm rounded-lg focus:outline-none ${
                  errors.contactPerson
                    ? 'border-rose-400 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-300 focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500'
                }`}
              />
              {errors.contactPerson && (
                <p className="text-xs text-rose-500 mt-1 font-medium">{errors.contactPerson}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* 4. Mobile * */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  Mobile <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  maxLength={10}
                  value={mobile}
                  onChange={(e) => {
                    const onlyNums = e.target.value.replace(/\D/g, '');
                    setMobile(onlyNums);
                    if (errors.mobile) setErrors((prev) => ({ ...prev, mobile: '' }));
                  }}
                  placeholder="9876543210"
                  className={`w-full border bg-white tabular-nums px-3 py-2 text-sm rounded-lg focus:outline-none ${
                    errors.mobile
                      ? 'border-rose-400 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500'
                      : 'border-slate-300 focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500'
                  }`}
                />
                {errors.mobile && (
                  <p className="text-xs text-rose-500 mt-1 font-medium">{errors.mobile}</p>
                )}
              </div>

              {/* 5. Email */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                  }}
                  placeholder="purchasing@company.com"
                  className={`w-full border bg-white px-3 py-2 text-sm rounded-lg focus:outline-none ${
                    errors.email
                      ? 'border-rose-400 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500'
                      : 'border-slate-300 focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500'
                  }`}
                />
                {errors.email && (
                  <p className="text-xs text-rose-500 mt-1 font-medium">{errors.email}</p>
                )}
              </div>
            </div>

            {/* Additional Contacts */}
            <ExtraContactRows rows={extraContacts} onChange={setExtraContacts} />
            {errors.extraContacts && <p className="text-xs text-rose-600 font-medium">{errors.extraContacts}</p>}
          </div>

          {/* Section 3: ADDRESS & LOCATION (Fields 6, 7, 8) */}
          <div data-testid="customer-locations" className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <MapPin className="w-4 h-4 text-brand-700" />
                Address & Location
              </h4>
              <button
                type="button"
                onClick={() => setExtraLocations((prev) => [...prev, emptyLocation()])}
                className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 bg-white border border-brand-200 hover:bg-brand-50 px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Location
              </button>
            </div>

            {/* 6. Billing Address * */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Billing Address <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                value={billingAddress}
                onChange={(e) => {
                  handleBillingAddressChange(e.target.value);
                  if (errors.billingAddress) setErrors((prev) => ({ ...prev, billingAddress: '' }));
                }}
                placeholder="Plot No., Industrial Area, Street Name..."
                className={`w-full border bg-white resize-none px-3 py-2 text-sm rounded-lg focus:outline-none ${
                  errors.billingAddress
                    ? 'border-rose-400 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-300 focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500'
                }`}
              />
              {errors.billingAddress && (
                <p className="text-xs text-rose-500 mt-1 font-medium">{errors.billingAddress}</p>
              )}
            </div>

            {/* 7. Delivery Address with "Same as Billing Address" */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700">
                  Delivery Address
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="sameAsBilling"
                    checked={sameAsBilling}
                    onChange={(e) => handleSameAsBillingChange(e.target.checked)}
                    className="w-4 h-4 rounded text-brand-700 focus:ring-brand-500 border-slate-300 cursor-pointer"
                  />
                  <label
                    htmlFor="sameAsBilling"
                    className="text-xs font-bold text-slate-700 cursor-pointer select-none"
                  >
                    Same as Billing Address
                  </label>
                </div>
              </div>

              {!sameAsBilling && (
                <textarea
                  rows={2}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Factory Gate No., Unloading Dock..."
                  className="w-full bg-white resize-none px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              )}
            </div>

            {/* 8. City / State / Pincode */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Ahmedabad"
                  className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">State</label>
                <input
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="e.g. Gujarat"
                  className="w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Pincode
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => {
                    const onlyNums = e.target.value.replace(/\D/g, '');
                    setPincode(onlyNums);
                    if (errors.pincode) setErrors((prev) => ({ ...prev, pincode: '' }));
                  }}
                  placeholder="382445"
                  className={`w-full border bg-white tabular-nums px-3 py-2 text-sm rounded-lg focus:outline-none ${
                    errors.pincode
                      ? 'border-rose-400 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500'
                      : 'border-slate-300 focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500'
                  }`}
                />
                {errors.pincode && (
                  <p className="text-xs text-rose-500 mt-1 font-medium">{errors.pincode}</p>
                )}
              </div>
            </div>

            {/* Additional Locations */}
            <ExtraLocationRows rows={extraLocations} onChange={setExtraLocations} />
            {errors.extraLocations && <p className="text-xs text-rose-600 font-medium">{errors.extraLocations}</p>}
          </div>

          {/* Section 4: STATUTORY & NOTES (Fields 9, 10, 11) */}
          <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-4">
            <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand-700" />
              Statutory, Notes & Status
            </h4>

            {/* 9. GST Number */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                GST Number
              </label>
              <input
                type="text"
                maxLength={15}
                value={gstNumber}
                onChange={(e) => {
                  setGstNumber(e.target.value.toUpperCase());
                  if (errors.gstNumber) setErrors((prev) => ({ ...prev, gstNumber: '' }));
                }}
                placeholder="24AAACP1234A1Z5"
                className={`w-full border bg-white font-mono uppercase px-3 py-2 text-sm rounded-lg focus:outline-none ${
                  errors.gstNumber
                    ? 'border-rose-400 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-300 focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500'
                }`}
              />
              {errors.gstNumber && (
                <p className="text-xs text-rose-500 mt-1 font-medium">{errors.gstNumber}</p>
              )}
            </div>

            {/* 10. Remarks */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Remarks</label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Special delivery instructions, credit terms, polymer grade preferences..."
                className="w-full bg-white resize-none px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              />
            </div>

            {/* 11. Status (Active / Inactive, Active by default) */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Status <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setStatus('Active')}
                  className={`py-2 px-3 text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    status === 'Active'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Active
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('Inactive')}
                  className={`py-2 px-3 text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    status === 'Inactive'
                      ? 'bg-slate-200 text-slate-800 border-slate-300 shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                  Inactive
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition cursor-pointer items-center h-9 px-4 text-sm font-medium rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer flex items-center gap-2 h-9 px-4 text-sm font-medium rounded-lg"
          >
            {isEditing ? 'Save Changes' : 'Register Customer'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
