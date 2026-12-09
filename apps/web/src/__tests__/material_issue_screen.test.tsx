import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, cleanup } from '@testing-library/react';
import { bootstrap, buildBrdWorld } from './harness';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider, useErp } from '../context/ErpContext';
import { MaterialIssueView } from '../features/batches/MaterialIssueView';
import { TotalsSummary } from '../features/batches/TotalsSummary';
import App from '../App';
import { StorageService } from '../lib/storage';
import { PermissionService } from '../lib/permissions';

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
  window.history.replaceState(null, '', '/');
  vi.useRealTimers();
});

const ok = (r: any) => expect(r?.success, JSON.stringify(r)).toBe(true);

/** A Planned 1,000 KG batch at 300 KG with two LLDPE lots of 100 KG. */
async function world(stdOutputKgHr?: number) {
  const sys = bootstrap('Admin');
  const w = await buildBrdWorld(sys);
  for (const invoice of ['INV-1', 'INV-2']) {
    ok(
      await sys.call((c) =>
        c.createRawMaterialReceipt({ supplierName: 'ABC', supplierInvoiceNo: invoice, status: 'Approved', items: [{ rawMaterialId: w.lldpe.id, receivedQty: 100 }] })
      )
    );
  }
  ok(
    await sys.call((c) =>
      c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 1000, batchSize: 300, status: 'Planned', ...(stdOutputKgHr ? { stdOutputKgHr } : {}) })
    )
  );
  return { sys, w, batchId: sys.erp().batches[0].id };
}

const providers = (child: React.ReactNode) => (
  <ToastProvider>
    <AuthProvider>
      <ErpProvider>{child}</ErpProvider>
    </AuthProvider>
  </ToastProvider>
);

describe('Material Issue screen (separate screen, lot-wise)', () => {
  const Screen: React.FC<{ batchId: string; onReady: (erp: ReturnType<typeof useErp>) => void }> = ({ batchId, onReady }) => {
    onReady(useErp());
    return <MaterialIssueView batchId={batchId} onSelectBatch={() => {}} onBack={() => {}} />;
  };

  const mount = async (stdOutput?: number) => {
    const made = await world(stdOutput);
    made.sys.hook.unmount();
    let latest!: ReturnType<typeof useErp>;
    render(providers(<Screen batchId={made.batchId} onReady={(e) => (latest = e)} />));
    await act(async () => {});
    return { ...made, erp: () => latest };
  };

  it('is a page, not a popup, with one row per lot and the Totals Summary', async () => {
    const { w } = await mount(250);
    expect(screen.queryByRole('dialog')).toBeNull();
    const code = w.lldpe.code;
    for (const lot of ['Without Lot', 'LOT-001', 'LOT-002']) expect(screen.getByTestId(`lot-row-${code}-${lot}`)).toBeTruthy();
    // only the Lot No is shown, no receipt / supplier line under it
    expect(screen.queryByText(/MR-d|Opening stock, adjustments/)).toBeNull();

    const summary = screen.getByTestId('totals-summary');
    for (const heading of ['Totals Summary', 'Percentage', 'Final Required Qty', 'Output (kg/hr)', 'Output (kg/min)']) {
      expect(within(summary).getByText(heading)).toBeTruthy();
    }
    const total = screen.getByTestId('totals-all').textContent!;
    expect(total).toContain('100%');
    expect(total).toContain('250 kg/hr');
    expect(total).toContain('4.167 kg/min');
  });

  it('issues from the lots chosen on the screen and records them', async () => {
    const { w, erp } = await mount();
    const lldpe = () => erp().batches[0].rawMaterials.find((r) => r.rawMaterialId === w.lldpe.id)!;
    const need = lldpe().finalRequiredQty;
    const field = (lot: string) => screen.getByLabelText(new RegExp(`Quantity from ${lot} for LLDPE`));
    fireEvent.change(field('Without Lot'), { target: { value: String(need - 200) } });
    fireEvent.change(field('LOT-001'), { target: { value: '100' } });
    fireEvent.change(field('LOT-002'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: /issue all materials/i }));
    await act(async () => {});

    expect(lldpe().balanceToIssue).toBe(0);
    for (const lotNo of ['LOT-001', 'LOT-002']) {
      expect(erp().batches[0].materialIssues.filter((i) => i.lotNo === lotNo).reduce((s, i) => s + i.issueQty, 0)).toBe(100);
    }
    expect(screen.getAllByText(/Fully issued/).length).toBeGreaterThan(0); // the screen stays open and refreshes
  });

  it('lists what was issued in the history, Batch Wise and Sales Order Wise', async () => {
    const { w, erp } = await mount();
    const history = () => within(screen.getByTestId('material-issue-history'));
    expect(history().getByText('No material has been issued yet.')).toBeTruthy();

    const need = erp().batches[0].rawMaterials.find((r) => r.rawMaterialId === w.lldpe.id)!.finalRequiredQty;
    const field = (lot: string) => screen.getByLabelText(new RegExp(`Quantity from ${lot} for LLDPE`));
    fireEvent.change(field('Without Lot'), { target: { value: String(need - 200) } });
    fireEvent.change(field('LOT-001'), { target: { value: '100' } });
    fireEvent.change(field('LOT-002'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: /issue all materials/i }));
    await act(async () => {});
    expect(erp().batches[0].materialIssues.length).toBeGreaterThan(0);

    const batchNo = erp().batches[0].batchNo;
    // the entries open in a popup
    fireEvent.click(history().getByRole('button', { name: `View issue entries of ${batchNo}` }));
    const popup = () => within(screen.getByRole('dialog'));
    expect(popup().getByText('LOT-001')).toBeTruthy();
    expect(popup().getAllByText(w.lldpe.name).length).toBeGreaterThan(0);
    fireEvent.click(popup().getByRole('button', { name: 'Close dialog' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    // this batch has no Sales Order, so it is grouped under "Without Sales Order"
    fireEvent.click(history().getByRole('tab', { name: 'Sales Order Wise' }));
    fireEvent.click(history().getByRole('button', { name: 'Without Sales Order' }));
    expect(popup().getAllByText(batchNo).length).toBeGreaterThan(0);

    // the batches are a drop-down: All Batches first, then each batch
    const dropdown = popup().getByLabelText('Batches') as HTMLSelectElement;
    expect(Array.from(dropdown.options).map((o) => o.text)).toEqual(['All Batches', batchNo]);
    const entries = () => popup().getAllByRole('row').length - 1; // minus the header row
    const all = entries();
    fireEvent.change(dropdown, { target: { value: erp().batches[0].id } });
    expect(entries()).toBe(all);
    fireEvent.click(popup().getByRole('button', { name: 'Close dialog' }));

    fireEvent.change(history().getByLabelText('Search issue history'), { target: { value: 'nothing-like-this' } });
    expect(history().getByText('No issue history matches your search.')).toBeTruthy();
  });

  it('shows a dash for the output when no Std output is set', async () => {
    await mount();
    expect(screen.getByTestId('totals-all').textContent).toContain('—');
    expect(screen.getByText(/Output is shown once Std output/)).toBeTruthy();
  });

  it('has its own link, and only roles that may issue material can open it', async () => {
    const { sys, batchId } = await world();
    sys.hook.unmount();
    StorageService.saveSessionUser({ id: 'u', name: 'T', email: 't@t', role: 'Admin', avatar: 'T' } as any);
    window.history.replaceState(null, '', `/material-issue/${batchId}`);
    render(<App />);
    await act(async () => {});
    expect(screen.getByRole('heading', { name: 'Material Issue' })).toBeTruthy();
    expect(screen.getByTestId('totals-summary')).toBeTruthy();
    expect(PermissionService.canAccessTab('Sales User', 'material-issue')).toBe(false);
    expect(PermissionService.canAccessTab('Production Manager', 'material-issue')).toBe(true);
  });
});

describe('Totals Summary of a saved batch', () => {
  it('adds the materials up to the batch quantity', async () => {
    const { sys } = await world();
    sys.hook.unmount();
    const Summary = () => {
      const { batches } = useErp();
      return batches[0] ? <TotalsSummary batch={batches[0]} /> : null;
    };
    render(providers(<Summary />));
    await act(async () => {});
    expect(screen.getByTestId('totals-all').textContent).toContain('KG');
  });
});
