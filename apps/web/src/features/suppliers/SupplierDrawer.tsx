import React, { useState, useEffect, useMemo } from 'react';
import { Supplier, CustomerContact, CustomerLocation } from '../../types';
import { Modal } from '../../components/ui/Modal';
import { MultiSelectDropdown } from '../../components/ui/MultiSelectDropdown';
import { useErp } from '../../context/ErpContext';
import { isValidGstNumber } from '../../lib/domainServices';
import { ExtraContactRows, ExtraLocationRows } from '../../components/ui/ExtraContactsLocations';
import {
  emptyContact,
  emptyLocation,
  cleanContacts,
  cleanLocations,
  validateContacts,
  validateLocations
} from '../../lib/customerExtras';
import {
  Boxes,
  Building2,
  User,
  Phone,
  Mail,
  MapPin,
  FileText,
  Lock,
  Clock,
  Plus
} from 'lucide-react';

interface SupplierDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  supplierToEdit: Supplier | null;
  onSubmit: (formData: {
    code?: string;
    name: string;
    contactPerson: string;
    mobile: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstNumber?: string;
    paymentTerms?: string;
    remarks?: string;
    materialCategoryIds?: string[];
    materialIds?: string[];
    additionalContacts?: CustomerContact[];
    additionalLocations?: CustomerLocation[];
    status?: 'Active' | 'Inactive';
  }) => { success: boolean; message: string };
}

export const SupplierDrawer: React.FC<SupplierDrawerProps> = ({
  isOpen,
  onClose,
  supplierToEdit,
  onSubmit
}) => {
  const isEditing = Boolean(supplierToEdit);
  const { suppliers, rmCategories, rawMaterials } = useErp();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [remarks, setRemarks] = useState('');
  const [materialCategoryIds, setMaterialCategoryIds] = useState<string[]>([]);
  const [materialIds, setMaterialIds] = useState<string[]>([]);
  const [extraContacts, setExtraContacts] = useState<CustomerContact[]>([]);
  const [extraLocations, setExtraLocations] = useState<CustomerLocation[]>([]);
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Check if anything has actually changed during edit, or if mandatory fields are entered during creation
  const hasChanges = useMemo(() => {
    if (isEditing && supplierToEdit) {
      return (
        name.trim() !== (supplierToEdit.name || '').trim() ||
        contactPerson.trim() !== (supplierToEdit.contactPerson || '').trim() ||
        mobile.trim() !== (supplierToEdit.mobile || '').trim() ||
        email.trim() !== (supplierToEdit.email || '').trim() ||
        address.trim() !== (supplierToEdit.address || '').trim() ||
        city.trim() !== (supplierToEdit.city || '').trim() ||
        state.trim() !== (supplierToEdit.state || '').trim() ||
        pincode.trim() !== (supplierToEdit.pincode || '').trim() ||
        gstNumber.trim() !== (supplierToEdit.gstNumber || '').trim() ||
        paymentTerms.trim() !== (supplierToEdit.paymentTerms || '').trim() ||
        remarks.trim() !== (supplierToEdit.remarks || '').trim() ||
        [...materialCategoryIds].sort().join(',') !== [...(supplierToEdit.materialCategoryIds || [])].sort().join(',') ||
        [...materialIds].sort().join(',') !== [...(supplierToEdit.materialIds || [])].sort().join(',') ||
        status !== supplierToEdit.status ||
        JSON.stringify(cleanContacts(extraContacts)) !== JSON.stringify(cleanContacts(supplierToEdit.additionalContacts)) ||
        JSON.stringify(cleanLocations(extraLocations)) !== JSON.stringify(cleanLocations(supplierToEdit.additionalLocations))
      );
    }
    // When creating new supplier: require at least one data field to be entered
    return Boolean(
      name.trim() ||
      contactPerson.trim() ||
      mobile.trim() ||
      email.trim() ||
      address.trim() ||
      city.trim() ||
      state.trim() ||
      pincode.trim() ||
      gstNumber.trim() ||
      paymentTerms.trim() ||
      remarks.trim() ||
      materialCategoryIds.length > 0 ||
      cleanContacts(extraContacts).length > 0 ||
      cleanLocations(extraLocations).length > 0
    );
  }, [
    isEditing,
    supplierToEdit,
    name,
    contactPerson,
    mobile,
    email,
    address,
    city,
    state,
    pincode,
    gstNumber,
    paymentTerms,
    remarks,
    materialCategoryIds,
    materialIds,
    extraContacts,
    extraLocations,
    status
  ]);

  // Helper to compute next auto-generated code
  const getNextSupplierCode = () => {
    const existingNumeric = suppliers
      .map((s) => {
        const match = s.code.match(/^SUP-(\d+)$/i);
        return match ? parseInt(match[1], 10) : 0;
      })
      .filter((n) => !isNaN(n));
    const nextNum = (existingNumeric.length > 0 ? Math.max(...existingNumeric) : 0) + 1;
    return `SUP-${nextNum.toString().padStart(3, '0')}`;
  };

  useEffect(() => {
    if (supplierToEdit) {
      setCode(supplierToEdit.code);
      setName(supplierToEdit.name);
      setContactPerson(supplierToEdit.contactPerson);
      setMobile(supplierToEdit.mobile);
      setEmail(supplierToEdit.email || '');
      setAddress(supplierToEdit.address || '');
      setCity(supplierToEdit.city || '');
      setState(supplierToEdit.state || '');
      setPincode(supplierToEdit.pincode || '');
      setGstNumber(supplierToEdit.gstNumber || '');
      setPaymentTerms(supplierToEdit.paymentTerms || '');
      setRemarks(supplierToEdit.remarks || '');
      setMaterialCategoryIds(supplierToEdit.materialCategoryIds || []);
      setMaterialIds(supplierToEdit.materialIds || []);
      setExtraContacts((supplierToEdit.additionalContacts || []).map((c) => ({ ...c })));
      setExtraLocations((supplierToEdit.additionalLocations || []).map((l) => ({ ...l })));
      setStatus(supplierToEdit.status);
    } else {
      setCode(getNextSupplierCode());
      setName('');
      setContactPerson('');
      setMobile('');
      setEmail('');
      setAddress('');
      setCity('');
      setState('');
      setPincode('');
      setGstNumber('');
      setPaymentTerms('');
      setRemarks('');
      setMaterialCategoryIds([]);
      setMaterialIds([]);
      setExtraContacts([]);
      setExtraLocations([]);
      setStatus('Active');
    }
    setErrors({});
  }, [supplierToEdit, isOpen, suppliers]);

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    // 1. Supplier Name (mandatory, minimum 2 characters, must contain at least one letter, no malicious symbols)
    const trimmedName = name.trim();
    if (!trimmedName) {
      newErrors.name = 'Supplier Name is mandatory.';
    } else if (trimmedName.length < 2) {
      newErrors.name = 'Supplier Name must be at least 2 characters.';
    } else if (!/[a-zA-Z]/.test(trimmedName)) {
      newErrors.name = 'Supplier Name must contain at least one alphabet letter.';
    } else if (/[@#$%^&*()_+={}\[\]|\\<>]/.test(trimmedName)) {
      newErrors.name = 'Supplier Name contains invalid special characters.';
    } else {
      const duplicateName = suppliers.find(
        (s) =>
          s.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
          (!isEditing || s.id !== supplierToEdit?.id)
      );
      if (duplicateName) {
        newErrors.name = `Supplier with name "${trimmedName}" already exists.`;
      }
    }

    if (!isEditing) {
      if (code.trim()) {
        const duplicateCode = suppliers.find(
          (s) => s.code.toUpperCase() === code.trim().toUpperCase()
        );
        if (duplicateCode) {
          newErrors.code = `Supplier code "${code.trim().toUpperCase()}" is already taken.`;
        }
      }
    }

    // 2. Contact Person (mandatory, minimum 2 characters, alphabetic)
    const trimmedPerson = contactPerson.trim();
    if (!trimmedPerson) {
      newErrors.contactPerson = 'Contact Person is mandatory.';
    } else if (trimmedPerson.length < 2) {
      newErrors.contactPerson = 'Contact Person must be at least 2 characters.';
    } else if (!/[a-zA-Z]/.test(trimmedPerson)) {
      newErrors.contactPerson = 'Contact Person must contain alphabet characters.';
    }

    // 3. Address (optional, but if entered must be at least 3 characters)
    const trimmedAddress = address.trim();
    if (trimmedAddress && trimmedAddress.length < 3) {
      newErrors.address = 'Address must be at least 3 characters.';
    }

    // 4. City (optional, but if entered must be at least 2 characters)
    const trimmedCity = city.trim();
    if (trimmedCity && trimmedCity.length < 2) {
      newErrors.city = 'City must be at least 2 characters.';
    } else if (trimmedCity && !/[a-zA-Z]/.test(trimmedCity)) {
      newErrors.city = 'City must contain valid letters.';
    }

    // 5. State (optional, but if entered must be at least 2 characters)
    const trimmedState = state.trim();
    if (trimmedState && trimmedState.length < 2) {
      newErrors.state = 'State must be at least 2 characters.';
    } else if (trimmedState && !/[a-zA-Z]/.test(trimmedState)) {
      newErrors.state = 'State must contain valid letters.';
    }

    // 6. Remarks (optional, but if entered must be at least 2 characters)
    const trimmedRemarks = remarks.trim();
    if (trimmedRemarks && trimmedRemarks.length < 2) {
      newErrors.remarks = 'Remarks must be at least 2 characters.';
    }

    if (!mobile.trim()) {
      newErrors.mobile = 'Mobile number is mandatory.';
    } else if (!/^\d{10}$/.test(mobile.trim())) {
      newErrors.mobile = 'Mobile number must be exactly 10 digits.';
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      newErrors.email = 'Please enter a valid email address.';
    }

    if (pincode.trim() && !/^\d{6}$/.test(pincode.trim())) {
      newErrors.pincode = 'Pincode must be exactly 6 digits.';
    }

    if (gstNumber.trim() && !isValidGstNumber(gstNumber)) {
      newErrors.gstNumber = 'Invalid GST format. Must be 15 alphanumeric characters (e.g. 24AAACP1234A1Z5).';
    }

    const contactsError = validateContacts(cleanContacts(extraContacts));
    if (contactsError) newErrors.extraContacts = contactsError;
    const locationsError = validateLocations(cleanLocations(extraLocations));
    if (locationsError) newErrors.extraLocations = locationsError;

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    // Only send the extra lists when this supplier uses them (or already had them), so a plain save is unchanged
    const contacts = cleanContacts(extraContacts);
    const locations = cleanLocations(extraLocations);

    const res = onSubmit({
      additionalContacts: contacts.length > 0 || supplierToEdit?.additionalContacts !== undefined ? contacts : undefined,
      additionalLocations: locations.length > 0 || supplierToEdit?.additionalLocations !== undefined ? locations : undefined,
      code: !isEditing && code.trim() ? code.trim().toUpperCase() : undefined,
      name: name.trim(),
      contactPerson: contactPerson.trim(),
      mobile: mobile.trim(),
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      city: city.trim() || undefined,
      state: state.trim() || undefined,
      pincode: pincode.trim() || undefined,
      gstNumber: gstNumber.trim().toUpperCase() || undefined,
      paymentTerms: paymentTerms.trim() || undefined,
      remarks: remarks.trim() || undefined,
      materialCategoryIds,
      materialIds,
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
      title={isEditing ? `Edit Supplier: ${supplierToEdit?.code}` : 'Add New Supplier'}
      subtitle={
        isEditing
          ? 'Modify supplier company and contact details. Supplier Code is immutable.'
          : 'Register a raw material supplier in Vernoxy Polymers ERP. Fill in vendor profile.'
      }
      maxWidth="3xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Section 1: Identification & Basic Info */}
        <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-200 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <Building2 className="w-4 h-4 text-brand-700" />
            <span>Supplier Profile</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Supplier Code */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Supplier Code <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  disabled
                  readOnly
                  value={code}
                  placeholder="Auto-generated (e.g. SUP-001)"
                  className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-200 rounded-lg text-slate-600 font-mono font-bold cursor-not-allowed pl-8"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
              {errors.code && <p className="text-xs text-rose-500 mt-1">{errors.code}</p>}
            </div>

            {/* Supplier Name */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Supplier Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="e.g. Reliance Industries Ltd"
                className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                  errors.name ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
              />
              {errors.name && <p className="text-xs text-rose-500 mt-1">{errors.name}</p>}
            </div>
          </div>
        </div>

        {/* Section 2: Contact Information */}
        <div data-testid="supplier-contacts" className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
              <User className="w-4 h-4 text-brand-700" />
              <span>Contact Details</span>
            </div>
            <button
              type="button"
              onClick={() => setExtraContacts((prev) => [...prev, emptyContact()])}
              className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 bg-white border border-brand-200 hover:bg-brand-50 px-3 py-1.5 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Contact
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Contact Person <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={contactPerson}
                  onChange={(e) => {
                    setContactPerson(e.target.value);
                    if (errors.contactPerson) setErrors((prev) => ({ ...prev, contactPerson: '' }));
                  }}
                  placeholder="e.g. Rajesh Varma"
                  className={`w-full pl-8 pr-3 bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                    errors.contactPerson ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                  }`}
                />
                <User className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
              {errors.contactPerson && <p className="text-xs text-rose-500 mt-1">{errors.contactPerson}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Mobile Number <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="tel"
                  maxLength={10}
                  value={mobile}
                  onChange={(e) => {
                    setMobile(e.target.value.replace(/\D/g, ''));
                    if (errors.mobile) setErrors((prev) => ({ ...prev, mobile: '' }));
                  }}
                  placeholder="10-digit mobile"
                  className={`w-full pl-8 pr-3 bg-white border text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                    errors.mobile ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                  }`}
                />
                <Phone className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
              {errors.mobile && <p className="text-xs text-rose-500 mt-1">{errors.mobile}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                  }}
                  placeholder="vendor@company.com"
                  className={`w-full pl-8 pr-3 bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                    errors.email ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                  }`}
                />
                <Mail className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
              {errors.email && <p className="text-xs text-rose-500 mt-1">{errors.email}</p>}
            </div>
          </div>

          <ExtraContactRows rows={extraContacts} onChange={setExtraContacts} />
          {errors.extraContacts && <p className="text-xs text-rose-600 font-medium">{errors.extraContacts}</p>}
        </div>

        {/* Section 3: Address & Location */}
        <div data-testid="supplier-locations" className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
              <MapPin className="w-4 h-4 text-brand-700" />
              <span>Address &amp; Location</span>
            </div>
            <button
              type="button"
              onClick={() => setExtraLocations((prev) => [...prev, emptyLocation()])}
              className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 bg-white border border-brand-200 hover:bg-brand-50 px-3 py-1.5 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Location
            </button>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Address
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                if (errors.address) setErrors((prev) => ({ ...prev, address: '' }));
              }}
              placeholder="Full address of the supplier premise / corporate office"
              className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                errors.address ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
              }`}
            />
            {errors.address && <p className="text-xs text-rose-500 mt-1">{errors.address}</p>}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  if (errors.city) setErrors((prev) => ({ ...prev, city: '' }));
                }}
                placeholder="e.g. Mumbai, Vadodara"
                className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                  errors.city ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
              />
              {errors.city && <p className="text-xs text-rose-500 mt-1">{errors.city}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                State
              </label>
              <input
                type="text"
                value={state}
                onChange={(e) => {
                  setState(e.target.value);
                  if (errors.state) setErrors((prev) => ({ ...prev, state: '' }));
                }}
                placeholder="e.g. Gujarat, Maharashtra"
                className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                  errors.state ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
              />
              {errors.state && <p className="text-xs text-rose-500 mt-1">{errors.state}</p>}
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
                  setPincode(e.target.value.replace(/\D/g, ''));
                  if (errors.pincode) setErrors((prev) => ({ ...prev, pincode: '' }));
                }}
                placeholder="6-digit pincode"
                className={`w-full bg-white border text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                  errors.pincode ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
              />
              {errors.pincode && <p className="text-xs text-rose-500 mt-1">{errors.pincode}</p>}
            </div>
          </div>

          <ExtraLocationRows rows={extraLocations} onChange={setExtraLocations} />
          {errors.extraLocations && <p className="text-xs text-rose-600 font-medium">{errors.extraLocations}</p>}
        </div>

        {/* Section 4: What this supplier can supply, both lists from Master Data (Material Receipt picks its category from here) */}
        <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-200 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <Boxes className="w-4 h-4 text-brand-700" />
            <span>Materials Supplied</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div data-testid="supplier-material-categories">
              <MultiSelectDropdown
                label="Material Categories Supplied"
                options={rmCategories
                  .filter((c) => c.status === 'Active' || materialCategoryIds.includes(c.id))
                  .map((c) => ({ value: c.id, label: c.name }))}
                values={materialCategoryIds}
                onChange={(ids) => {
                  setMaterialCategoryIds(ids);
                  // a material cannot stay selected once its category is removed
                  setMaterialIds((prev) =>
                    prev.filter((id) => ids.includes(rawMaterials.find((m) => m.id === id)?.categoryId || ''))
                  );
                }}
                placeholder="Select material categories..."
              />
            </div>

            <div data-testid="supplier-materials">
              <MultiSelectDropdown
                label="Material Names Supplied"
                disabled={materialCategoryIds.length === 0}
                options={rawMaterials
                  .filter(
                    (m) => materialCategoryIds.includes(m.categoryId) && (m.status === 'Active' || materialIds.includes(m.id))
                  )
                  .map((m) => ({
                    value: m.id,
                    label: m.name,
                    sublabel: rmCategories.find((c) => c.id === m.categoryId)?.name
                  }))}
                values={materialIds}
                onChange={setMaterialIds}
                placeholder={materialCategoryIds.length === 0 ? 'Select a material category first' : 'Select material names...'}
                emptyText="No materials in the selected categories. Add them in Master Data → Raw Material."
              />
            </div>
          </div>
        </div>

        {/* Section 5: Commercial, Statutory & Status */}
        <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-200 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <FileText className="w-4 h-4 text-brand-700" />
            <span>Commercial &amp; System Configuration</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                placeholder="15-character GSTIN"
                className={`w-full bg-white border text-slate-900 font-mono uppercase focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                  errors.gstNumber ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                }`}
              />
              {errors.gstNumber && <p className="text-xs text-rose-500 mt-1">{errors.gstNumber}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Payment Terms
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder="e.g. 30 days, Advance"
                  className="w-full pl-8 pr-3 bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
                <Clock className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
                className="w-full bg-white font-semibold px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Remarks
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => {
                setRemarks(e.target.value);
                if (errors.remarks) setErrors((prev) => ({ ...prev, remarks: '' }));
              }}
              placeholder="Internal operational notes or procurement remarks..."
              className={`w-full bg-white border text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 px-3 py-2 text-sm rounded-lg ${
                errors.remarks ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
              }`}
            />
            {errors.remarks && <p className="text-xs text-rose-500 mt-1">{errors.remarks}</p>}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition cursor-pointer items-center h-9 px-4 text-sm font-medium rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!hasChanges}
            className={`px-5 py-2 text-sm font-semibold text-white rounded-lg transition shadow-sm ${
              hasChanges
                ? 'bg-brand-700 hover:bg-brand-800 cursor-pointer'
                : 'bg-slate-300 cursor-not-allowed opacity-60'
            }`}
          >
            {isEditing ? 'Save Changes' : 'Save Supplier'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
