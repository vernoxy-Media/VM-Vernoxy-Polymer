import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, cleanup } from '@testing-library/react';
import { bootstrap, buildBrdWorld, rm } from './harness';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider, useErp } from '../context/ErpContext';
import { IssueMaterialModal } from '../features/batches/IssueMaterialModal';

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

/** A Planned Main batch of 5,000 KG with four materials: LLDPE 4450, Masterbatch 300, CaCO3 200, Anti-block 50. */
async function plannedBatch() {
  const sys = bootstrap('Admin');
  const w = await buildBrdWorld(sys);
  ok(
    await sys.call((c) =>
      c.createBatch({ batchType: 'Main', gradeId: w.grade.id, customerId: w.customer.id, salesOrderId: w.so.id, requiredQuantity: 5000, status: 'Planned' })
    )
  );
  const batch = sys.erp().batches[0];
  const full = batch.rawMaterials.map((r) => ({ rawMaterialId: r.rawMaterialId, quantity: r.balanceToIssue }));
  return { sys, w, batch, full };
}

describe('Issue all materials of a batch in one step', () => {
  it('issues every one of the 4 materials at once', async () => {
    const { sys, w, batch, full } = await plannedBatch();
    expect(batch.rawMaterials.length).toBe(4);
    const before = Object.fromEntries([w.lldpe, w.master, w.caco3, w.anti].map((m) => [m.id, rm(sys, m.id).availableStock]));

    ok(await sys.call((c) => c.issueAllMaterialsToBatch(batch.id, full, 'Lot A')));

    const after = sys.erp().batches[0];
    expect(after.status).toBe('In Progress'); // first issue starts the batch
    for (const line of after.rawMaterials) {
      expect(line.balanceToIssue, line.rawMaterialName).toBe(0);
      expect(line.issuedQty).toBe(line.finalRequiredQty);
    }
    // stock down and reservation released for every material
    for (const [m, qty] of [[w.lldpe, 4450], [w.master, 300], [w.caco3, 200], [w.anti, 50]] as const) {
      expect(rm(sys, m.id).availableStock).toBe(before[m.id] - qty);
      expect(rm(sys, m.id).reservedQty).toBe(0);
    }
    // one issue record and one stock ledger entry per material
    expect(after.materialIssues.length).toBe(4);
    expect(after.materialIssues.every((i) => i.remarks === 'Lot A')).toBe(true);
    const issued = sys.erp().stockLedger.filter((l) => l.movementType === 'Issue to Batch' && l.referenceId === batch.batchNo);
    expect(issued.length).toBe(4);
  });

  it('is all-or-nothing: one material short of stock means nothing is issued', async () => {
    const { sys, w, batch, full } = await plannedBatch();
    // take the masterbatch stock below what the batch needs (300)
    await sys.call((c) => c.recordStockAdjustment({ rawMaterialId: w.master.id, adjustmentDelta: -(rm(sys, w.master.id).availableStock - 100), reason: "test" }));
    expect(rm(sys, w.master.id).availableStock).toBe(100);
    const snapshot = JSON.stringify(sys.erp().rawMaterials.map((m) => [m.id, m.availableStock, m.reservedQty]));

    const res: any = await sys.call((c) => c.issueAllMaterialsToBatch(batch.id, full));
    fail(res);
    expect(res.problems.length).toBe(1);
    expect(res.problems[0].message).toMatch(/not enough stock/i);

    // nothing moved
    expect(JSON.stringify(sys.erp().rawMaterials.map((m) => [m.id, m.availableStock, m.reservedQty]))).toBe(snapshot);
    const b = sys.erp().batches[0];
    expect(b.status).toBe('Planned');
    expect(b.materialIssues.length).toBe(0);
    expect(b.rawMaterials.every((r) => r.issuedQty === 0)).toBe(true);
  });

  it('lets the Store issue less than the full balance, and the rest stays as balance', async () => {
    const { sys, batch, full } = await plannedBatch();
    const half = full.map((l) => ({ ...l, quantity: l.quantity / 2 }));
    ok(await sys.call((c) => c.issueAllMaterialsToBatch(batch.id, half)));
    for (const line of sys.erp().batches[0].rawMaterials) {
      expect(line.issuedQty).toBeCloseTo(line.finalRequiredQty / 2, 6);
      expect(line.balanceToIssue).toBeCloseTo(line.finalRequiredQty / 2, 6);
    }
    // the remainder can then be issued in a second step
    const rest = sys.erp().batches[0].rawMaterials.map((r) => ({ rawMaterialId: r.rawMaterialId, quantity: r.balanceToIssue }));
    ok(await sys.call((c) => c.issueAllMaterialsToBatch(batch.id, rest)));
    expect(sys.erp().batches[0].rawMaterials.every((r) => r.balanceToIssue === 0)).toBe(true);
  });

  it('skips materials with no quantity (already fully issued) and refuses an empty request', async () => {
    const { sys, w, batch, full } = await plannedBatch();
    ok(await sys.call((c) => c.issueMaterialToBatch(batch.id, w.lldpe.id, 4450))); // one done the old way
    const withZero = full.map((l) => (l.rawMaterialId === w.lldpe.id ? { ...l, quantity: 0 } : l));
    ok(await sys.call((c) => c.issueAllMaterialsToBatch(batch.id, withZero)));
    expect(sys.erp().batches[0].rawMaterials.every((r) => r.balanceToIssue === 0)).toBe(true);
    expect(sys.erp().batches[0].materialIssues.length).toBe(4); // 1 earlier + 3 now
    fail(await sys.call((c) => c.issueAllMaterialsToBatch(batch.id, [])));
  });

  it('refuses more than the balance, unknown materials, and batches that are not Planned / In Progress', async () => {
    const { sys, w, batch, full } = await plannedBatch();
    const tooMuch = full.map((l) => (l.rawMaterialId === w.anti.id ? { ...l, quantity: l.quantity + 1 } : l));
    const r1: any = await sys.call((c) => c.issueAllMaterialsToBatch(batch.id, tooMuch));
    fail(r1);
    expect(r1.problems[0].message).toMatch(/more than the balance/i);
    fail(await sys.call((c) => c.issueAllMaterialsToBatch(batch.id, [{ rawMaterialId: 'nope', quantity: 1 }])));
    expect(sys.erp().batches[0].materialIssues.length).toBe(0);

    ok(await sys.call((c) => c.cancelBatch(batch.id, 'test')));
    fail(await sys.call((c) => c.issueAllMaterialsToBatch(batch.id, full)));
  });

  it('the existing single-material issue is unchanged', async () => {
    const { sys, w, batch } = await plannedBatch();
    ok(await sys.call((c) => c.issueMaterialToBatch(batch.id, w.lldpe.id, 2000)));
    expect(sys.erp().batches[0].rawMaterials.find((r) => r.rawMaterialId === w.lldpe.id)!.balanceToIssue).toBe(2450);
    expect(rm(sys, w.lldpe.id).reservedQty).toBe(2450);
  });
});

describe('Issue Material screen', () => {
  // Renders the real modal for the first batch, inside the real providers
  const Harness: React.FC<{ rawMaterialId?: string; onReady: (erp: ReturnType<typeof useErp>) => void }> = ({ rawMaterialId, onReady }) => {
    const erp = useErp();
    onReady(erp);
    return <IssueMaterialModal isOpen onClose={() => {}} batch={erp.batches[0] || null} rawMaterialId={rawMaterialId} />;
  };

  const mount = async (rawMaterialId?: (w: any) => string | undefined) => {
    const { sys, w } = await plannedBatch();
    sys.hook.unmount();
    let latest!: ReturnType<typeof useErp>;
    render(
      <ToastProvider>
        <AuthProvider>
          <ErpProvider>
            <Harness rawMaterialId={rawMaterialId?.(w)} onReady={(e) => (latest = e)} />
          </ErpProvider>
        </AuthProvider>
      </ToastProvider>
    );
    await act(async () => {});
    return { w, erp: () => latest };
  };

  it('lists all four materials with the full balance pre-filled and issues them with one click', async () => {
    const { erp } = await mount();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText(/4 materials/).length).toBeGreaterThan(0);
    const inputs = within(dialog).getAllByRole('spinbutton') as HTMLInputElement[];
    expect(inputs.map((i) => i.value).sort()).toEqual(['200', '300', '4450', '50'].sort());

    fireEvent.click(within(dialog).getByRole('button', { name: /issue all materials/i }));
    await act(async () => {});
    expect(erp().batches[0].rawMaterials.every((r) => r.balanceToIssue === 0)).toBe(true);
    expect(erp().batches[0].status).toBe('In Progress');
  });

  it('shows the short material in red and blocks the button until it is fixed', async () => {
    const { w, erp } = await mount();
    await act(async () => {
      erp().recordStockAdjustment({ rawMaterialId: w.master.id, adjustmentDelta: -(erp().rawMaterials.find((m) => m.id === w.master.id)!.availableStock - 100), reason: 'test' });
    });
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Short stock/i)).toBeTruthy();
    expect(within(dialog).getByText(/Nothing can be issued yet/i)).toBeTruthy();
    const button = within(dialog).getByRole('button', { name: /issue all materials/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);

    // lower the quantity of the short material to what is in stock: the block goes away
    const input = within(dialog).getByLabelText(/Quantity to issue for .*(master|Master)/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '100' } });
    expect((within(dialog).getByRole('button', { name: /issue all materials/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps the one-material screen when a specific material is chosen', async () => {
    const { erp } = await mount((w) => w.lldpe.id);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Issue Raw Material/i)).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /issue all materials/i })).toBeNull();
    expect(erp().batches[0].materialIssues.length).toBe(0);
  });
});
