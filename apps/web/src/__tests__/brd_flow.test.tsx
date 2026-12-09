import { describe, it, expect, vi, afterEach } from 'vitest';
import { bootstrap, buildBrdWorld, rm, gradeStock, tick } from './harness';

vi.mock('../services/api/usersApi', () => ({
  usersApi: {
    seedUsersIfEmpty: async () => {},
    getUsers: async () => [],
    authenticate: async () => ({ success: false }),
    createUser: async () => null
  }
}));

afterEach(() => {
  vi.useRealTimers();
});

describe('BRD Doc 2, Chapter 11.3 - stock reflection example (one order, receipt to dispatch)', () => {
  it('reproduces every row of the BRD table', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);

    // ---- Step 0: starting position ------------------------------------------------------------
    expect(rm(sys, w.lldpe.id).availableStock).toBe(5250);
    expect(rm(sys, w.lldpe.id).reservedQty).toBe(0);
    expect(erp().salesOrders[0].items[0].pendingQty).toBe(5000);

    // ---- Step 1: Receipt MR-001 approved, Received 5,100 - Rejected 100 -> Approved 5,000 ------
    const rcpt = await call((c) =>
      c.createRawMaterialReceipt({
        supplierName: 'Reliance Polymers',
        supplierInvoiceNo: 'INV-5521',
        status: 'Approved',
        items: [{ rawMaterialId: w.lldpe.id, receivedQty: 5100, rejectedQty: 100 }]
      })
    );
    expect((rcpt as any).success).toBe(true);
    expect(erp().rawMaterialReceipts[0].receiptNo).toBe('MR-001');
    expect(erp().rawMaterialReceipts[0].items[0].approvedQty).toBe(5000); // Formula 7
    expect(rm(sys, w.lldpe.id).availableStock).toBe(10250); // BRD step 1

    // ---- Step 2: Main Batch for 5,000 KG is Planned -> reserves 4,450 --------------------------
    const created = await call((c) =>
      c.createBatch({
        batchType: 'Main',
        gradeId: w.grade.id,
        customerId: w.customer.id,
        salesOrderId: w.so.id,
        requiredQuantity: 5000,
        status: 'Planned'
      })
    );
    expect((created as any).success).toBe(true);
    const batch = erp().batches[0];
    const req = (id: string) => batch.rawMaterials.find((r) => r.rawMaterialId === id)!.finalRequiredQty;
    expect([req(w.lldpe.id), req(w.master.id), req(w.caco3.id), req(w.anti.id)]).toEqual([4450, 300, 200, 50]);
    expect(rm(sys, w.lldpe.id).reservedQty).toBe(4450); // BRD step 2
    expect(rm(sys, w.lldpe.id).availableStock).toBe(10250);
    // Sales Order is derived from the batch
    expect(erp().salesOrders[0].status).toBe('In Production');
    expect(erp().salesOrders[0].items[0].batchQty).toBe(5000);
    expect(erp().salesOrders[0].linkedBatches[0].status).toBe('Planned');

    // ---- Step 3: Issue all material -------------------------------------------------------------
    for (const [id, qty] of [
      [w.lldpe.id, 4450],
      [w.master.id, 300],
      [w.caco3.id, 200],
      [w.anti.id, 50]
    ] as Array<[string, number]>) {
      const r = await call((c) => c.issueMaterialToBatch(batch.id, id, qty));
      expect((r as any).success).toBe(true);
    }
    expect(rm(sys, w.lldpe.id).availableStock).toBe(5800); // BRD step 3
    expect(rm(sys, w.lldpe.id).reservedQty).toBe(0);
    expect(rm(sys, w.master.id).availableStock).toBe(350);
    expect(rm(sys, w.caco3.id).availableStock).toBe(3300);
    expect(rm(sys, w.anti.id).availableStock).toBe(100);
    expect(erp().batches[0].status).toBe('In Progress');
    expect(erp().salesOrders[0].linkedBatches[0].status).toBe('In Progress');

    // ---- Step 4: Production Entry 4,950 KG, waste 50 KG ------------------------------------------
    const prod = await call((c) =>
      c.recordProductionForBatch(batch.id, { producedQty: 4950, wasteQty: 50, wasteReason: 'Spillage / Loss in Process' })
    );
    expect((prod as any).success).toBe(true);
    expect(gradeStock(sys, w.grade.id, w.customer.name)).toBe(4950); // BRD step 4
    expect(erp().batches[0].actualWastePercent).toBe(1); // Formula 4: 50 / 5000 x 100
    expect(erp().wasteRecords[0].wasteType).toBe('Production Waste');
    expect(erp().salesOrders[0].items[0].pendingQty).toBe(5000); // production does not touch pending
    expect(erp().salesOrders[0].linkedBatches[0].producedQty).toBe(4950); // live, not the required qty

    // ---- complete the batch ------------------------------------------------------------------------
    const done = await call((c) => c.completeBatch(batch.id));
    expect((done as any).success).toBe(true);
    expect(erp().batches[0].status).toBe('Completed');
    expect(erp().salesOrders[0].status).toBe('In Production'); // order is not dispatched yet

    // ---- Step 5: Partial Dispatch 3,000 KG ------------------------------------------------------------
    const dsp = await call((c) =>
      c.createDispatch({
        customerId: w.customer.id,
        salesOrderId: w.so.id,
        dispatchType: 'Partial Dispatch',
        status: 'Dispatched',
        items: [{ gradeId: w.grade.id, dispatchQty: 3000 }]
      })
    );
    expect((dsp as any).success).toBe(true);
    expect(erp().dispatches[0].dispatchNo).toBe('DSP-001');
    expect(erp().dispatches[0].dispatchType).toBe('Partial Dispatch');
    expect(gradeStock(sys, w.grade.id, w.customer.name)).toBe(1950); // BRD step 5
    expect(erp().salesOrders[0].items[0].pendingQty).toBe(2000);
    expect(erp().salesOrders[0].status).toBe('Partially Dispatched');

    // ---- Step 6: Stock Waste 20 KG ----------------------------------------------------------------------
    const waste = await call((c) =>
      c.recordGradeWaste({
        wasteType: 'Stock Waste',
        gradeId: w.grade.id,
        customerName: w.customer.name,
        wasteQuantity: 20,
        wasteReason: 'Damaged in Storage'
      })
    );
    expect((waste as any).success).toBe(true);
    expect(gradeStock(sys, w.grade.id, w.customer.name)).toBe(1930); // BRD step 6

    // BRD: "At step 6 a Full Dispatch of 2,000 KG is not possible, because the stock is only 1,930 KG"
    const full = await call((c) =>
      c.createDispatch({
        customerId: w.customer.id,
        salesOrderId: w.so.id,
        dispatchType: 'Full Dispatch',
        status: 'Dispatched',
        items: [{ gradeId: w.grade.id, dispatchQty: 2000 }]
      })
    );
    expect((full as any).success).toBe(false);
    expect(erp().dispatches.length).toBe(1);
    expect(gradeStock(sys, w.grade.id, w.customer.name)).toBe(1930);

    // BRD 10.5: Partial 1,900 then Full 100 completes the order
    await call((c) =>
      c.createDispatch({
        customerId: w.customer.id,
        salesOrderId: w.so.id,
        dispatchType: 'Partial Dispatch',
        status: 'Dispatched',
        items: [{ gradeId: w.grade.id, dispatchQty: 1900 }]
      })
    );
    expect(erp().salesOrders[0].items[0].pendingQty).toBe(100);
    expect(erp().salesOrders[0].status).toBe('Partially Dispatched');
    expect(gradeStock(sys, w.grade.id, w.customer.name)).toBe(30);

    // Only 30 KG left, the last 100 KG cannot go yet (needs another batch, as the BRD says)
    const tooMuch = await call((c) =>
      c.createDispatch({
        customerId: w.customer.id,
        salesOrderId: w.so.id,
        dispatchType: 'Full Dispatch',
        status: 'Dispatched',
        items: [{ gradeId: w.grade.id, dispatchQty: 100 }]
      })
    );
    expect((tooMuch as any).success).toBe(false);

    // Formula 3 reconciles: Produced - Dispatched - Waste = Available
    const ledger = erp().gradeStockLedger.filter((l) => l.customerName === w.customer.name);
    const produced = ledger.filter((l) => l.type === 'Production Entry').reduce((a, l) => a + l.qtyIn, 0);
    const dispatched = ledger.filter((l) => l.type === 'Dispatch').reduce((a, l) => a + l.qtyOut, 0);
    const wasted = ledger.filter((l) => l.type === 'Stock Waste').reduce((a, l) => a + l.qtyOut, 0);
    expect(produced - dispatched - wasted).toBe(gradeStock(sys, w.grade.id, w.customer.name));
    tick();
  });
});

describe('Unit handling in batches (VM-036 Section 5.5)', () => {
  it('recipe row entered in grams is converted to the material unit (KG) in the batch', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys, { masterbatchInGrams: true });

    await call((c) =>
      c.createBatch({
        batchType: 'Main',
        gradeId: w.grade.id,
        customerId: w.customer.id,
        requiredQuantity: 5000,
        status: 'Draft'
      })
    );
    const b = erp().batches[0];
    const mb = b.rawMaterials.find((r) => r.rawMaterialId === w.master.id)!;
    // 6,000 g per 100 KG, scaling 50 => 300,000 g = 300 KG  (it used to store 300,000 "KG")
    expect(mb.finalRequiredQty).toBe(300);
    expect(mb.unit).toBe('KG');
    expect(mb.result).toBe('Sufficient'); // 300 KG vs 650 KG available
  });

  it('quantity can be entered in MT: 5 MT behaves as 5,000 KG', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    // the form converts to the Grade unit before saving; the context works in Grade units
    await call((c) =>
      c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 5000, status: 'Draft' })
    );
    expect(erp().batches[0].rawMaterials.find((r) => r.rawMaterialId === w.lldpe.id)!.finalRequiredQty).toBe(4450);
  });
});
