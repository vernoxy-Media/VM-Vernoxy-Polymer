// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react';
import { bootstrap, buildBrdWorld } from './harness';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider } from '../context/ErpContext';
import { SupplierListView } from '../features/suppliers/SupplierListView';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Deactivate Supplier warning', () => {
  it('lists the materials picked on the supplier form, and still allows deactivation', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    await sys.call((c) =>
      c.createSupplier({ name: 'Picked Vendor', contactPerson: 'Ravi Shah', mobile: '9876543210', materialCategoryIds: [w.rmCat], materialIds: [w.lldpe.id] })
    );
    sys.hook.unmount();

    render(
      <ToastProvider>
        <AuthProvider>
          <ErpProvider>
            <SupplierListView />
          </ErpProvider>
        </AuthProvider>
      </ToastProvider>
    );
    await act(async () => {});
    const row = screen.getByText('Picked Vendor').closest('tr')!;
    fireEvent.click(row.querySelector('button[title="Deactivate Supplier"]')!);
    expect(screen.getByText(/selected under Materials Supplied of "Picked Vendor"/).textContent).toContain(w.lldpe.code);

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    await act(async () => {});
    expect(screen.getByText('Picked Vendor').closest('tr')!.textContent).toContain('Inactive');
  });
});
