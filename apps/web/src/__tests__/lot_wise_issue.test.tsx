import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, cleanup } from '@testing-library/react';
import { bootstrap, buildBrdWorld, rm } from './harness';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider, useErp } from '../context/ErpContext';
import { IssueMaterialModal } from '../features/batches/IssueMaterialModal';
import { productionRuns, runBalance, runRequirement, runStatus, nextRunNo } from '../lib/productionRuns';
import { lotStockOf, fifoAllocate } from '../lib/lotStock';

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

/** A Planned 1,000 KG batch at 300 KG (4 production batches: 300, 300, 300, 100) and two LLDPE lots of 100 KG. */
async function world() {
  const sys = bootstrap('Admin');
  const w = await buildBrdWorld(sys);
  const openingStock = rm(sys, w.lldpe.id).availableStock;
  for (const invoice of ['INV-1', 'INV-2']) {
    ok(
      await sys.call((c) =>
        c.createRawMaterialReceipt({ supplierName: 'ABC', supplierInvoiceNo: invoice, status: 'Approved', items: [{ rawMaterialId: w.lldpe.id, receivedQty: 100 }] })
      )
    );
  }
  ok(await sys.call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 1000, batchSize: 300, status: 'Planned' })));
  const batch = () => sys.erp().batches[0];
  const line = () => batch().rawMaterials.find((r) => r.rawMaterialId === w.lldpe.id)!;
  const lots = () => lotStockOf(rm(sys, w.lldpe.id), sys.erp().rawMaterialReceipts, sys.erp().batches);
  return { sys, w, batch, line, lots, openingStock };
}

describe('Production batches inside a Batch No', () => {
  it('splits the batch by Batch Size and the material shares add up exactly', async () => {
    const { batch, line } = await world();
    expect(productionRuns(batch()).map((r) => r.size)).toEqual([300, 300, 300, 100]);
    const shares = [1, 2, 3, 4].map((n) => runRequirement(batch(), line(), n));
    expect(Math.round(shares.reduce((s, v) => s + v, 0) * 1000) / 1000).toBe(line().finalRequiredQty);
    // rounding: three equal runs of an amount that does not divide by 3 still add up
    const odd = { ...batch(), requiredQuantity: 3, batchSize: 1 };
    const oddLine = { ...line(), finalRequiredQty: 10 };
    expect([1, 2, 3].map((n) => runRequirement(odd, oddLine, n))).toEqual([3.333, 3.334, 3.333]);
    expect(productionRuns({ ...batch(), batchSize: undefined })).toEqual([]);
  });

  it('issues to one production batch from chosen lots and keeps the trace', async () => {
    const { sys, w, batch, line, lots, openingStock } = await world();
    expect(lots().map((l) => [l.lotNo, l.available])).toEqual([
      [null, openingStock],
      ['LOT-001', 100],
      ['LOT-002', 100]
    ]);
    const need = runRequirement(batch(), line(), 1); // 267 KG

    ok(
      await sys.call((c) =>
        c.issueMaterialToBatch(batch().id, w.lldpe.id, need, undefined, undefined, {
          batchRunNo: 1,
          lots: [
            { lotNo: 'LOT-002', quantity: 100 },
            { lotNo: null, quantity: need - 100 }
          ]
        })
      )
    );
    expect(batch().materialIssues.map((i) => [i.lotNo, i.batchRunNo, i.issueQty]).sort()).toEqual(
      [
        ['LOT-002', 1, 100],
        [undefined, 1, need - 100]
      ].sort()
    );
    expect(line().issuedQty).toBe(need);
    expect(runBalance(batch(), line(), 1)).toBe(0);
    expect(runStatus(batch(), 1)).toBe('Partially Issued'); // the other materials of run 1 are still open
    expect(nextRunNo(batch(), w.lldpe.id)).toBe(2);
    expect(lots().find((l) => l.lotNo === 'LOT-002')).toBeUndefined(); // used up
    expect(lots().find((l) => l.lotNo === 'LOT-001')!.available).toBe(100);
  });

  it('refuses more than the run needs, more than a lot has, and a lot total that does not match', async () => {
    const { sys, w, batch, line } = await world();
    const need = runRequirement(batch(), line(), 1);
    const issue = (quantity: number, batchRunNo: number, lots: { lotNo: string | null; quantity: number }[]) =>
      sys.call((c) => c.issueMaterialToBatch(batch().id, w.lldpe.id, quantity, undefined, undefined, { batchRunNo, lots }));

    fail(await issue(need + 1, 1, [{ lotNo: null, quantity: need + 1 }]));
    fail(await issue(150, 1, [{ lotNo: 'LOT-001', quantity: 150 }]));
    fail(await issue(50, 1, [{ lotNo: 'LOT-001', quantity: 40 }]));
    fail(await issue(50, 9, [{ lotNo: 'LOT-001', quantity: 50 }]));
    fail(await issue(20, 1, [{ lotNo: 'LOT-001', quantity: 10 }, { lotNo: 'LOT-001', quantity: 10 }]));
    expect(batch().materialIssues).toHaveLength(0);
    expect(batch().status).toBe('Planned');
  });

  it('issues all materials to a production batch, and a used lot receipt cannot be cancelled', async () => {
    const { sys, w, batch, lots } = await world();
    const lines = batch().rawMaterials.map((r) => ({
      rawMaterialId: r.rawMaterialId,
      quantity: runBalance(batch(), r, 4),
      ...(r.rawMaterialId === w.lldpe.id ? { lots: [{ lotNo: 'LOT-001', quantity: runBalance(batch(), r, 4) }] } : {})
    }));
    ok(await sys.call((c) => c.issueAllMaterialsToBatch(batch().id, lines, undefined, undefined, 4)));
    expect(runStatus(batch(), 4)).toBe('Issued');
    expect(runStatus(batch(), 1)).toBe('Pending');
    expect(lots().find((l) => l.lotNo === 'LOT-001')!.available).toBe(100 - lines.find((l) => l.rawMaterialId === w.lldpe.id)!.quantity);

    const receipt = (invoice: string) => sys.erp().rawMaterialReceipts.find((r) => r.supplierInvoiceNo === invoice)!;
    fail(await sys.call((c) => c.cancelRawMaterialReceipt(receipt('INV-1').id, 'wrong')));
    ok(await sys.call((c) => c.cancelRawMaterialReceipt(receipt('INV-2').id, 'wrong'))); // its lot was never used
  });

  it('issues all production batches together and still records each batch and lot', async () => {
    const { sys, w, batch, line, lots } = await world();
    // one batch is already partly issued: "All" only issues what is left
    ok(await sys.call((c) => c.issueMaterialToBatch(batch().id, w.lldpe.id, 100, undefined, undefined, { batchRunNo: 1 })));
    const left = line().balanceToIssue;
    const lines = batch().rawMaterials.map((r) => ({
      rawMaterialId: r.rawMaterialId,
      quantity: r.balanceToIssue,
      ...(r.rawMaterialId === w.lldpe.id
        ? { lots: [{ lotNo: 'LOT-001', quantity: 100 }, { lotNo: 'LOT-002', quantity: 100 }, { lotNo: null, quantity: left - 200 }] }
        : {})
    }));
    ok(await sys.call((c) => c.issueAllMaterialsToBatch(batch().id, lines, undefined, undefined, 'all')));

    expect(batch().rawMaterials.every((r) => r.balanceToIssue === 0)).toBe(true);
    expect([1, 2, 3, 4].map((n) => runStatus(batch(), n))).toEqual(['Issued', 'Issued', 'Issued', 'Issued']);
    // every run got exactly its own share of every material
    for (const r of batch().rawMaterials) {
      for (const n of [1, 2, 3, 4]) {
        const got = batch()
          .materialIssues.filter((i) => i.rawMaterialId === r.rawMaterialId && i.batchRunNo === n)
          .reduce((s, i) => s + i.issueQty, 0);
        expect(Math.round(got * 1000) / 1000, `${r.rawMaterialName} batch ${n}`).toBe(runRequirement(batch(), r, n));
      }
    }
    for (const lotNo of ['LOT-001', 'LOT-002']) {
      expect(batch().materialIssues.filter((i) => i.lotNo === lotNo).reduce((s, i) => s + i.issueQty, 0)).toBe(100);
    }
    expect(lots().some((l) => l.lotNo)).toBe(false);
  });

  it('never offers more from lots than the material has in stock', async () => {
    const { sys, w, lots, openingStock } = await world();
    // a downward adjustment uses up the stock without a lot first, then the oldest lot
    await sys.call((c) => c.recordStockAdjustment({ rawMaterialId: w.lldpe.id, adjustmentDelta: -(openingStock + 30), reason: 'count' }));
    expect(lots().map((l) => [l.lotNo, l.available])).toEqual([
      ['LOT-001', 70],
      ['LOT-002', 100]
    ]);
    expect(fifoAllocate(lots(), 90)).toEqual([
      { lotNo: 'LOT-001', quantity: 70 },
      { lotNo: 'LOT-002', quantity: 20 }
    ]);
  });
});

describe('Material Issue screen with lots', () => {
  const Harness: React.FC<{ rawMaterialId?: string; onReady: (erp: ReturnType<typeof useErp>) => void }> = ({ rawMaterialId, onReady }) => {
    const erp = useErp();
    onReady(erp);
    return <IssueMaterialModal isOpen onClose={() => {}} batch={erp.batches[0] || null} rawMaterialId={rawMaterialId} />;
  };

  const mount = async (single: boolean) => {
    const made = await world();
    made.sys.hook.unmount();
    let latest!: ReturnType<typeof useErp>;
    render(
      <ToastProvider>
        <AuthProvider>
          <ErpProvider>
            <Harness rawMaterialId={single ? made.w.lldpe.id : undefined} onReady={(e) => (latest = e)} />
          </ErpProvider>
        </AuthProvider>
      </ToastProvider>
    );
    await act(async () => {});
    return { ...made, erp: () => latest, dialog: await screen.findByRole('dialog') };
  };

  it('shows the lots, lets the user choose one and saves it on the production batch', async () => {
    const { w, erp, dialog } = await mount(true);
    expect(within(dialog).getByText('LOT-001')).toBeTruthy();
    expect(within(dialog).getByText('LOT-002')).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText(/Production Batch/), { target: { value: '2' } });
    fireEvent.change(within(dialog).getByLabelText(/Quantity from Without Lot/), { target: { value: '0' } });
    fireEvent.change(within(dialog).getByLabelText(/Quantity from LOT-002/), { target: { value: '60' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /issue to batch/i }));
    await act(async () => {});

    expect(erp().batches[0].materialIssues.map((i) => [i.rawMaterialId, i.lotNo, i.batchRunNo, i.issueQty])).toEqual([
      [w.lldpe.id, 'LOT-002', 2, 60]
    ]);
  });

  it('has no production batch choice and issues every production batch with one click', async () => {
    const { erp, dialog } = await mount(false);
    expect(within(dialog).queryByLabelText(/Production Batch/)).toBeNull();
    expect(within(dialog).getByTestId('issue-batch-summary').textContent).toBe('Required Quantity1,000 KGBatch Size300 KGTotal Batches4');
    fireEvent.click(within(dialog).getByRole('button', { name: /issue all materials/i }));
    await act(async () => {});
    const batch = erp().batches[0];
    expect(batch.rawMaterials.every((r) => r.balanceToIssue === 0)).toBe(true);
    expect([1, 2, 3, 4].every((n) => runStatus(batch, n) === 'Issued')).toBe(true);
    expect(batch.materialIssues.every((i) => i.batchRunNo !== undefined)).toBe(true);
  });
});
