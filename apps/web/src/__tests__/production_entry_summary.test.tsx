// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import { bootstrap, buildBrdWorld } from './harness';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider } from '../context/ErpContext';
import { ProductionEntryModal } from '../features/batches/ProductionEntryModal';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Production Entry popup shows the figures of the batch', () => {
  it('a Production Manager sees Required Quantity, Produced Qty, Batch Size and Required Batches', async () => {
    const admin = bootstrap('Admin');
    const w = await buildBrdWorld(admin);
    await admin.call((c) =>
      c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 1000, batchSize: 300, status: 'Planned' })
    );
    const batch = admin.erp().batches[0];
    const manager = admin.reopenAs('Production Manager');
    manager.hook.unmount();

    render(
      <ToastProvider>
        <AuthProvider>
          <ErpProvider>
            <ProductionEntryModal isOpen onClose={() => {}} batch={batch} />
          </ErpProvider>
        </AuthProvider>
      </ToastProvider>
    );
    await act(async () => {});

    const text = screen.getByTestId('production-batch-summary').textContent;
    expect(text).toMatch(/Required Quantity1,?000 KG/);
    expect(text).toContain('Produced Qty0 KG');
    expect(text).toContain('Batch Size300 KG');
    expect(text).toContain('Required Batches4');
    expect(text).toContain('3 batches of 300 KG and 1 last batch of 100 KG');
  });
});
