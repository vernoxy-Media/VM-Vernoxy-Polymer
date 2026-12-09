import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { bootstrap, buildBrdWorld } from './harness';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider, useErp } from '../context/ErpContext';
import { ProductionEntryModal } from '../features/batches/ProductionEntryModal';
import { WasteByLotTable } from '../features/batches/WasteByLotTable';
import { wasteLotSources } from '../lib/wasteLots';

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

/** An In Progress batch with LLDPE issued from a numbered lot (60 KG) and from stock without a lot (40 KG). */
async function world() {
  const sys = bootstrap('Admin');
  const w = await buildBrdWorld(sys);
  ok(
    await sys.call((c) =>
      c.createRawMaterialReceipt({ supplierName: 'ABC', supplierInvoiceNo: 'INV-1', status: 'Approved', items: [{ rawMaterialId: w.lldpe.id, receivedQty: 100 }] })
    )
  );
  ok(await sys.call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 1000, status: 'Planned' })));
  ok(
    await sys.call((c) =>
      c.issueMaterialToBatch(sys.erp().batches[0].id, w.lldpe.id, 100, undefined, undefined, {
        lots: [
          { lotNo: 'LOT-001', quantity: 60 },
          { lotNo: null, quantity: 40 }
        ]
      })
    )
  );
  const batch = () => sys.erp().batches[0];
  const line = (lotNo: string | null, quantity: number) => ({
    rawMaterialId: w.lldpe.id,
    rawMaterialCode: w.lldpe.code,
    rawMaterialName: w.lldpe.name,
    lotNo,
    quantity
  });
  const sources = () => wasteLotSources(batch(), sys.erp().wasteRecords, sys.erp().units);
  return { sys, w, batch, line, sources };
}

describe('Lot-wise production waste', () => {
  it('offers exactly the lots issued to the batch', async () => {
    const { sources } = await world();
    expect(sources().map((s) => [s.lotNo, s.issued, s.remaining])).toEqual([
      [null, 40, 40],
      ['LOT-001', 60, 60]
    ]);
  });

  it('saves the lots with the waste record and counts them against the lot', async () => {
    const { sys, batch, line, sources } = await world();
    const stock = JSON.stringify(sys.erp().rawMaterials.map((m) => [m.id, m.availableStock]));
    ok(
      await sys.call((c) =>
        c.recordProductionForBatch(batch().id, { producedQty: 50, wasteQty: 15, wasteReason: 'Spillage / Loss in Process', wasteLots: [line('LOT-001', 10), line(null, 5)] })
      )
    );
    const waste = sys.erp().wasteRecords[0];
    expect(waste.wasteQuantity).toBe(15);
    expect(waste.lotDetails!.map((l) => [l.lotNo, l.quantity])).toEqual([['LOT-001', 10], [null, 5]]);
    expect(sources().map((s) => s.remaining)).toEqual([35, 50]);
    expect(JSON.stringify(sys.erp().rawMaterials.map((m) => [m.id, m.availableStock]))).toBe(stock); // waste moves no stock

    // a cancelled waste record frees its lots again
    ok(await sys.call((c) => c.cancelGradeWaste(waste.id, 'entered twice')));
    expect(sources().map((s) => s.remaining)).toEqual([40, 60]);
  });

  it('refuses a wrong total, too much of a lot and a lot that was not issued; nothing is recorded', async () => {
    const { sys, batch, line } = await world();
    const record = (wasteQty: number, wasteLots: ReturnType<typeof line>[]) =>
      sys.call((c) => c.recordProductionForBatch(batch().id, { producedQty: 50, wasteQty, wasteReason: 'Spillage / Loss in Process', wasteLots }));
    fail(await record(15, [line('LOT-001', 10)]));
    fail(await record(61, [line('LOT-001', 61)]));
    fail(await record(5, [line('LOT-999', 5)]));
    fail(await record(10, [line('LOT-001', 5), line('LOT-001', 5)]));
    expect(sys.erp().wasteRecords).toHaveLength(0);
    expect(batch().producedQty).toBe(0);
  });

  it('keeps a production entry without waste, and one without lot details, as before', async () => {
    const { sys, batch } = await world();
    ok(await sys.call((c) => c.recordProductionForBatch(batch().id, { producedQty: 10 })));
    ok(await sys.call((c) => c.recordProductionForBatch(batch().id, { producedQty: 10, wasteQty: 2, wasteReason: 'Spillage / Loss in Process' })));
    expect(sys.erp().wasteRecords).toHaveLength(1);
    expect('lotDetails' in sys.erp().wasteRecords[0]).toBe(false);
  });

  it('asks for the lots on the Production Entry screen and shows them on the batch', async () => {
    const made = await world();
    made.sys.hook.unmount();
    let latest!: ReturnType<typeof useErp>;
    const Screens = () => {
      latest = useErp();
      const batch = latest.batches[0] || null;
      return (
        <>
          <ProductionEntryModal isOpen onClose={() => {}} batch={batch} />
          {batch && <WasteByLotTable batch={batch} />}
        </>
      );
    };
    render(
      <ToastProvider>
        <AuthProvider>
          <ErpProvider>
            <Screens />
          </ErpProvider>
        </AuthProvider>
      </ToastProvider>
    );
    await act(async () => {});

    expect(screen.queryByText(/Waste by Lot/)).toBeNull(); // no waste yet
    const wasteQty = screen.getAllByRole('spinbutton')[1];
    fireEvent.change(wasteQty, { target: { value: '12' } });
    expect(screen.getByTestId('waste-lot-total').textContent).toContain('Entered 0 of 12');

    fireEvent.click(screen.getByRole('button', { name: /Record Production/ }));
    await act(async () => {});
    expect(screen.getByText(/Lot-wise waste adds up to 0/)).toBeTruthy();
    expect(latest.wasteRecords).toHaveLength(0);

    fireEvent.change(screen.getByLabelText(/Waste of .* LOT-001/), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: /Record Production/ }));
    await act(async () => {});
    expect(latest.wasteRecords[0].lotDetails!.map((l) => [l.lotNo, l.quantity])).toEqual([['LOT-001', 12]]);
    expect(screen.getByTestId('waste-by-lot').textContent).toContain('LOT-001');
  });
});
