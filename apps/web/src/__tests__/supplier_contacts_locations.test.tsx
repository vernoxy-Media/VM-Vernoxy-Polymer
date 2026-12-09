import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, cleanup } from '@testing-library/react';
import { bootstrap } from './harness';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider } from '../context/ErpContext';
import { SupplierDrawer } from '../features/suppliers/SupplierDrawer';
import { mapSupplierFromDb, mapSupplierToDb } from '../services/api/mappers';

vi.mock('../services/api/usersApi', () => ({
  usersApi: {
    seedUsersIfEmpty: async () => {},
    getUsers: async () => [],
    authenticate: async () => ({ success: false }),
    createUser: async () => null
  }
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const ok = (r: any) => expect(r?.success, JSON.stringify(r)).toBe(true);
const fail = (r: any) => expect(r?.success, JSON.stringify(r)).toBe(false);
const base = { name: 'ABC Polymers', contactPerson: 'Ravi Shah', mobile: '9876543210' };
const contact = { id: 'c1', name: 'Suresh Mehta', mobile: '9123456789', designation: 'Accounts' };
const location = { id: 'l1', name: 'Surat Godown', address: 'GIDC Sachin, Surat', pincode: '394230' };

describe('Supplier: additional contacts and locations', () => {
  it('saves them next to the primary ones, keeps them on a plain update and can remove them', async () => {
    const sys = bootstrap('Admin');
    ok(await sys.call((c) => c.createSupplier({ ...base, additionalContacts: [contact], additionalLocations: [location] })));
    const saved = () => sys.erp().suppliers[0];
    expect(saved().contactPerson).toBe('Ravi Shah');
    expect(saved().additionalContacts!.map((c) => c.name)).toEqual(['Suresh Mehta']);
    expect(saved().additionalLocations!.map((l) => l.name)).toEqual(['Surat Godown']);

    ok(await sys.call((c) => c.updateSupplier(saved().id, { ...base, city: 'Surat' })));
    expect(saved().additionalContacts).toHaveLength(1);

    ok(await sys.call((c) => c.updateSupplier(saved().id, { ...base, additionalContacts: [], additionalLocations: [] })));
    expect(saved().additionalContacts).toEqual([]);
    expect(saved().additionalLocations).toEqual([]);
  });

  it('rejects an invalid row, and a supplier without extras is stored as before', async () => {
    const sys = bootstrap('Admin');
    fail(await sys.call((c) => c.createSupplier({ ...base, additionalContacts: [{ ...contact, mobile: '123' }] })));
    fail(await sys.call((c) => c.createSupplier({ ...base, additionalLocations: [{ ...location, address: 'x' }] })));
    expect(sys.erp().suppliers).toHaveLength(0);

    ok(await sys.call((c) => c.createSupplier(base)));
    const plain = sys.erp().suppliers[0];
    expect('additionalContacts' in plain).toBe(false);
    expect('additional_contacts' in mapSupplierToDb(plain)).toBe(false); // nothing new is sent to the database
    const row = { id: 's', code: 'SUP-001', name: 'x', contact_person: 'y', mobile: '1', status: 'Active', additional_contacts: [], additional_locations: [location] };
    expect('additionalContacts' in mapSupplierFromDb(row)).toBe(false);
    expect(mapSupplierFromDb(row).additionalLocations).toEqual([location]);
  });

  it('has Add Contact and Add Location on the supplier form and submits the rows', async () => {
    const sys = bootstrap('Admin');
    sys.hook.unmount();
    const onSubmit = vi.fn(() => ({ success: true, message: 'ok' }));
    render(
      <ToastProvider>
        <AuthProvider>
          <ErpProvider>
            <SupplierDrawer isOpen onClose={() => {}} supplierToEdit={null} onSubmit={onSubmit} />
          </ErpProvider>
        </AuthProvider>
      </ToastProvider>
    );
    await act(async () => {});

    fireEvent.change(screen.getByPlaceholderText('e.g. Reliance Industries Ltd'), { target: { value: 'ABC Polymers' } });
    fireEvent.change(screen.getByPlaceholderText('e.g. Rajesh Varma'), { target: { value: 'Ravi Shah' } });
    fireEvent.change(screen.getByPlaceholderText('10-digit mobile'), { target: { value: '9876543210' } });

    const contacts = screen.getByTestId('supplier-contacts');
    fireEvent.click(within(contacts).getByRole('button', { name: /Add Contact/ }));
    fireEvent.change(within(contacts).getByLabelText('Additional contact 1 name'), { target: { value: 'Suresh Mehta' } });
    fireEvent.change(within(contacts).getByLabelText('Additional contact 1 mobile'), { target: { value: '9123456789' } });

    const locations = screen.getByTestId('supplier-locations');
    fireEvent.click(within(locations).getByRole('button', { name: /Add Location/ }));
    fireEvent.change(within(locations).getByLabelText('Additional location 1 name'), { target: { value: 'Surat Godown' } });

    // the address is still missing: the form says so and does not save
    fireEvent.click(screen.getByRole('button', { name: /Save Supplier/ }));
    expect(screen.getByText(/Additional location 1: Address is mandatory/)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(within(locations).getByLabelText('Additional location 1 address'), { target: { value: 'GIDC Sachin' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Supplier/ }));
    const sent = (onSubmit.mock.calls[0] as any[])[0];
    expect(sent.additionalContacts.map((c: any) => c.name)).toEqual(['Suresh Mehta']);
    expect(sent.additionalLocations.map((l: any) => l.address)).toEqual(['GIDC Sachin']);
  });
});
