import { CustomerContact, CustomerLocation } from '../types';
import { isValidGstNumber } from './domainServices';

// Additional contacts / locations of a customer (Change Request Nov 2026).
// The customer's own contact and address fields are the Primary Contact and Primary Address & Location;
// everything here is on top of them.

export const emptyContact = (): CustomerContact => ({
  id: `cc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
  name: '',
  mobile: '',
  email: '',
  designation: ''
});

export const emptyLocation = (): CustomerLocation => ({
  id: `cl-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
  name: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  gstNumber: ''
});

const clean = (v?: string) => (v ?? '').trim();

/** A row the user added but left completely blank is dropped instead of reported as an error. */
export const cleanContacts = (rows: CustomerContact[] = []): CustomerContact[] =>
  rows
    .map((c) => ({
      id: c.id,
      name: clean(c.name),
      mobile: clean(c.mobile),
      ...(clean(c.email) ? { email: clean(c.email) } : {}),
      ...(clean(c.designation) ? { designation: clean(c.designation) } : {})
    }))
    .filter((c) => c.name || c.mobile || c.email || c.designation);

export const cleanLocations = (rows: CustomerLocation[] = []): CustomerLocation[] =>
  rows
    .map((l) => ({
      id: l.id,
      name: clean(l.name),
      address: clean(l.address),
      ...(clean(l.city) ? { city: clean(l.city) } : {}),
      ...(clean(l.state) ? { state: clean(l.state) } : {}),
      ...(clean(l.pincode) ? { pincode: clean(l.pincode) } : {}),
      ...(clean(l.gstNumber) ? { gstNumber: clean(l.gstNumber).toUpperCase() } : {})
    }))
    .filter((l) => l.name || l.address || l.city || l.state || l.pincode || l.gstNumber);

/** Returns an error message for the first problem found, or null when every row is valid. */
export const validateContacts = (rows: CustomerContact[]): string | null => {
  for (let i = 0; i < rows.length; i++) {
    const c = rows[i];
    const label = `Additional contact ${i + 1}`;
    if (c.name.length < 2) return `${label}: Name is mandatory (at least 2 characters).`;
    if (!/^\d{10}$/.test(c.mobile)) return `${label}: a valid 10-digit Mobile Number is mandatory.`;
    if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) return `${label}: please provide a valid Email address.`;
  }
  return null;
};

export const validateLocations = (rows: CustomerLocation[]): string | null => {
  for (let i = 0; i < rows.length; i++) {
    const l = rows[i];
    const label = `Additional location ${i + 1}`;
    if (l.name.length < 2) return `${label}: Location Name is mandatory (at least 2 characters).`;
    if (l.address.length < 3) return `${label}: Address is mandatory (at least 3 characters).`;
    if (l.pincode && !/^\d{6}$/.test(l.pincode)) return `${label}: Pincode must be exactly 6 digits.`;
    if (l.gstNumber && !isValidGstNumber(l.gstNumber)) return `${label}: Invalid GST Number.`;
  }
  return null;
};
