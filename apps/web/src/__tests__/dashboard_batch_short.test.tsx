// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import { bootstrap, buildBrdWorld } from './harness';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider } from '../context/ErpContext';
import { DashboardView } from '../features/dashboard/DashboardView';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const showDashboard = async () => {
  render(
    <ToastProvider>
      <AuthProvider>
        <ErpProvider>
          <DashboardView onNavigate={() => {}} />
        </ErpProvider>
      </AuthProvider>
    </ToastProvider>
  );
  await act(async () => {});
};

describe('Dashboard "short" uses the current stock', () => {
  it('counts a draft that became short later, and not the planned batch holding the reservation', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    const batch = { batchType: 'Main' as const, gradeId: w.grade.id };

    // enough stock when saved: its saved result stays "Sufficient"
    await sys.call((c) => c.createBatch({ ...batch, requiredQuantity: 1000, status: 'Draft' }));
    sys.hook.unmount();
    await showDashboard();
    expect(screen.getByText('0 planned, 0 short')).toBeTruthy();
    cleanup();

    // a planned batch then reserves most of the stock
    const later = bootstrap('Admin', { keepData: true });
    await later.call((c) => c.createBatch({ ...batch, requiredQuantity: 5000, status: 'Planned' }));
    expect(later.erp().batches.every((b) => b.rawMaterials.every((r) => r.result === 'Sufficient'))).toBe(true);
    later.hook.unmount();
    await showDashboard();
    expect(screen.getByText('1 planned, 1 short')).toBeTruthy();
  });
});
