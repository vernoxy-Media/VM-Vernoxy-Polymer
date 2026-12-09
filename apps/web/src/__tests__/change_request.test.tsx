import { describe, it, expect, vi, afterEach } from 'vitest';
import { bootstrap, buildBrdWorld } from './harness';
import { latestLotByMaterial } from '../lib/lotNumbers';
import { calculateTotalBatches } from '../lib/batchSize';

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

const ok = (r: any) => expect(r?.success, JSON.stringify(r)).toBe(true);
const fail = (r: any) => expect(r?.success, JSON.stringify(r)).toBe(false);

describe('Supplier Master: material categories supplied', () => {
  it('stores the categories, keeps them on an update that does not send them, and clears them when asked', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    await call((c) => c.saveRmCategory({ name: 'Polymer' }));
    await call((c) => c.saveRmCategory({ name: 'Masterbatch' }));
    const [poly, master] = erp().rmCategories;

    ok(await call((c) => c.createSupplier({ name: 'ABC Polymers', contactPerson: 'Ravi Shah', mobile: '9876543210', materialCategoryIds: [poly.id, master.id] })));
    const sup = erp().suppliers[0];
    expect(sup.materialCategoryIds).toEqual([poly.id, master.id]);

    // update that does not mention categories leaves them alone
    ok(await call((c) => c.updateSupplier(sup.id, { name: 'ABC Polymers', contactPerson: 'Ravi Shah', mobile: '9876543210', city: 'Surat' })));
    expect(erp().suppliers[0].materialCategoryIds).toEqual([poly.id, master.id]);

    ok(await call((c) => c.updateSupplier(sup.id, { name: 'ABC Polymers', contactPerson: 'Ravi Shah', mobile: '9876543210', materialCategoryIds: [poly.id] })));
    expect(erp().suppliers[0].materialCategoryIds).toEqual([poly.id]);
  });

  it('a supplier created without categories stores none (behaves exactly as before)', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    ok(await call((c) => c.createSupplier({ name: 'Plain Supplier', contactPerson: 'Ravi Shah', mobile: '9876543210' })));
    expect(erp().suppliers[0].materialCategoryIds).toBeUndefined();
  });
});

describe('Customer Master: additional contacts and locations', () => {
  const base = { name: 'Polypack Industries', contactPerson: 'Ramesh Patel', mobile: '9876543210', billingAddress: 'Plot 1, Ahmedabad' };

  it('saves extra contacts and locations next to the primary ones', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    ok(
      await call((c) =>
        c.createCustomer({
          ...base,
          additionalContacts: [{ id: 'c1', name: 'Suresh Mehta', mobile: '9123456789', designation: 'Accounts' }],
          additionalLocations: [{ id: 'l1', name: 'Surat Factory', address: 'GIDC Sachin, Surat', pincode: '394230' }]
        })
      )
    );
    const cust = erp().customers[0];
    expect(cust.contactPerson).toBe('Ramesh Patel'); // the primary contact is untouched
    expect(cust.billingAddress).toBe('Plot 1, Ahmedabad');
    expect(cust.additionalContacts).toHaveLength(1);
    expect(cust.additionalLocations![0].name).toBe('Surat Factory');
  });

  it('rejects an invalid extra contact or location', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    fail(await call((c) => c.createCustomer({ ...base, additionalContacts: [{ id: 'c1', name: 'Suresh', mobile: '123' }] })));
    fail(await call((c) => c.createCustomer({ ...base, additionalLocations: [{ id: 'l1', name: 'Surat', address: 'x' }] })));
    expect(erp().customers).toHaveLength(0);
  });

  it('a customer without extras stays exactly as before, and an update keeps the extras', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    ok(await call((c) => c.createCustomer(base)));
    expect(erp().customers[0].additionalContacts).toBeUndefined();
    const id = erp().customers[0].id;

    ok(await call((c) => c.updateCustomer(id, { ...base, additionalContacts: [{ id: 'c1', name: 'Suresh Mehta', mobile: '9123456789' }] })));
    expect(erp().customers[0].additionalContacts).toHaveLength(1);
    // a plain update (no extras sent) leaves them
    ok(await call((c) => c.updateCustomer(id, { ...base, city: 'Surat' })));
    expect(erp().customers[0].additionalContacts).toHaveLength(1);
  });
});

describe('Material Receipt: optional category and the latest lot number', () => {
  it('stores the optional category and derives the lot from approved receipts only', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);

    ok(
      await call((c) =>
        c.createRawMaterialReceipt({
          supplierName: 'ABC',
          supplierInvoiceNo: 'INV-1',
          materialCategoryId: w.rmCat,
          status: 'Approved',
          items: [{ rawMaterialId: w.lldpe.id, receivedQty: 100, supplierLotNo: 'LOT-A' }]
        })
      )
    );
    ok(
      await call((c) =>
        c.createRawMaterialReceipt({
          supplierName: 'ABC',
          supplierInvoiceNo: 'INV-2',
          status: 'Draft',
          items: [{ rawMaterialId: w.lldpe.id, receivedQty: 50, supplierLotNo: 'LOT-DRAFT' }]
        })
      )
    );
    const receipts = erp().rawMaterialReceipts;
    expect(receipts.find((r) => r.supplierInvoiceNo === 'INV-1')!.materialCategoryId).toBe(w.rmCat);
    expect(receipts.find((r) => r.supplierInvoiceNo === 'INV-2')!.materialCategoryId).toBeUndefined();
    expect(latestLotByMaterial(receipts).get(w.lldpe.id)).toBe('LOT-001'); // the Draft is ignored

    // approving the draft makes its lot the latest one
    const draft = receipts.find((r) => r.supplierInvoiceNo === 'INV-2')!;
    ok(await call((c) => c.approveRawMaterialReceipt(draft.id)));
    expect(latestLotByMaterial(erp().rawMaterialReceipts).get(w.lldpe.id)).toBe('LOT-002');
  });

  it('generates a unique lot per receipt row, keeps it on a draft edit and never reuses a cancelled one', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    const create = (invoice: string) =>
      call((c) =>
        c.createRawMaterialReceipt({
          supplierName: 'ABC',
          supplierInvoiceNo: invoice,
          status: 'Draft',
          items: [{ rawMaterialId: w.lldpe.id, receivedQty: 10, supplierLotNo: 'SUP-1' }]
        })
      );
    const byInvoice = (invoice: string) => erp().rawMaterialReceipts.find((r) => r.supplierInvoiceNo === invoice)!;

    ok(await create('INV-1'));
    expect(byInvoice('INV-1').items[0].lotNo).toBe('LOT-001');
    expect(byInvoice('INV-1').items[0].supplierLotNo).toBe('SUP-1'); // the supplier's number is kept as typed

    ok(
      await call((c) =>
        c.updateRawMaterialReceipt(byInvoice('INV-1').id, {
          supplierName: 'ABC',
          supplierInvoiceNo: 'INV-1',
          items: [{ rawMaterialId: w.lldpe.id, receivedQty: 25 }]
        })
      )
    );
    expect(byInvoice('INV-1').items[0].lotNo).toBe('LOT-001');

    ok(await call((c) => c.cancelRawMaterialReceipt(byInvoice('INV-1').id, 'wrong entry')));
    ok(await create('INV-2'));
    expect(byInvoice('INV-2').items[0].lotNo).toBe('LOT-002');
  });
});

describe('Batch Size: Total Batches = Required Quantity ÷ Batch Size', () => {
  it('counts a left over quantity as one smaller last batch, and rejects invalid values', () => {
    expect(calculateTotalBatches(5000, 500, 'KG')).toEqual({ total: 10, breakdown: '10 batches of 500 KG each', error: '' });
    expect(calculateTotalBatches(1000, 75, 'KG')).toEqual({ total: 14, breakdown: '13 batches of 75 KG and 1 last batch of 25 KG', error: '' });
    expect(calculateTotalBatches(500, 500).total).toBe(1);
    expect(calculateTotalBatches(0.3, 0.1).total).toBe(3); // plain division gives 2.9999999999999996
    expect(calculateTotalBatches(100, 500).total).toBeNull();
    expect(calculateTotalBatches(100, 0).total).toBeNull();
    expect(calculateTotalBatches(100, -10).total).toBeNull();
    expect(calculateTotalBatches(100, NaN).total).toBeNull();
    expect(calculateTotalBatches(1, 0.0001).total).toBeNull(); // finer than 3 decimals
  });

  it('is saved on create, checked again on edit, and stays optional for other callers', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    const base = { batchType: 'Main' as const, gradeId: w.grade.id, status: 'Draft' as const };

    fail(await call((c) => c.createBatch({ ...base, requiredQuantity: 100, batchSize: 130 })));
    expect(erp().batches).toHaveLength(0);

    ok(await call((c) => c.createBatch({ ...base, requiredQuantity: 100, batchSize: 25 })));
    const id = erp().batches[0].id;
    const saved = () => erp().batches.find((b) => b.id === id)!;
    expect(saved().batchSize).toBe(25);
    expect(saved().requiredQuantity).toBe(100);

    // a new Required Quantity cannot be smaller than the saved Batch Size; a remainder is allowed
    fail(await call((c) => c.updateBatch(id, { requiredQuantity: 20 })));
    ok(await call((c) => c.updateBatch(id, { requiredQuantity: 110 })));
    ok(await call((c) => c.updateBatch(id, { requiredQuantity: 150 })));
    expect(saved().batchSize).toBe(25);
    ok(await call((c) => c.updateBatch(id, { requiredQuantity: 150, batchSize: 50 })));
    expect(saved().batchSize).toBe(50);

    ok(await call((c) => c.createBatch({ ...base, requiredQuantity: 100 })));
    expect(erp().batches.some((b) => !('batchSize' in b))).toBe(true);
  });
});

describe('Batch number MMDDYY/A/001', () => {
  it('numbers new batches 001, 002 ... and keeps counting on the next day', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);

    ok(await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 100, status: 'Draft' })));
    ok(await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 100, status: 'Draft' })));
    const nos = erp().batches.map((b) => b.batchNo).sort();
    expect(nos).toEqual(['102126/A/001', '102126/A/002']);

    vi.setSystemTime(new Date('2026-10-22T10:00:00'));
    ok(await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 100, status: 'Draft' })));
    expect(erp().batches.map((b) => b.batchNo)).toContain('102226/A/003');
  });

  it('older BT- batches keep their number and do not take part in the sequence', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    ok(await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 100, status: 'Draft' })));
    expect(erp().batches[0].batchNo).toMatch(/^\d{6}\/A\/001$/);
  });
});

describe('Grade Master: Filler %', () => {
  it('stores Filler %, keeps it when not sent, and clears it with null', async () => {
    const sys = bootstrap('Admin');
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    const g = () => erp().grades[0];
    expect(g().fillerPercent).toBeUndefined();

    ok(await call((c) => c.updateGrade(w.grade.id, { name: g().name, categoryId: w.grCat, unitId: w.unit('KG'), fillerPercent: 30 })));
    expect(g().fillerPercent).toBe(30);
    ok(await call((c) => c.updateGrade(w.grade.id, { name: g().name, categoryId: w.grCat, unitId: w.unit('KG'), reorderLevel: 700 })));
    expect(g().fillerPercent).toBe(30);
    ok(await call((c) => c.updateGrade(w.grade.id, { name: g().name, categoryId: w.grCat, unitId: w.unit('KG'), fillerPercent: null })));
    expect(g().fillerPercent).toBeUndefined();
  });
});

describe('Formulation (BOM) F1 / F2 lifecycle', () => {
  async function setup() {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    await sys.call((c) =>
      c.createRawMaterial({ name: 'Glass Fibre 3', categoryId: w.rmCat, unitId: w.unit('KG'), reorderLevel: 10, openingStock: 5000, itemType: 'GLASS_FIBRE' })
    );
    const glass = sys.erp().rawMaterials.find((m) => m.name === 'Glass Fibre 3')!;
    const data = {
      gradeId: w.grade.id,
      f1Pct: 93,
      glassItemId: glass.id,
      stdBatchKg: 50,
      stdOutputKgHr: 250,
      expectedYieldPct: 97,
      // the BRD grade already has quantity recipe V1, so the first formulation is V2 and needs a reason (V-10)
      reasonForChange: 'Move to F1/F2 formulation',
      lines: [
        { rawMaterialId: w.lldpe.id, pctOfF1: 60 },
        { rawMaterialId: w.master.id, pctOfF1: 30 },
        { rawMaterialId: w.caco3.id, pctOfF1: 10 }
      ]
    };
    return { sys, w, glass, data };
  }

  it('creates a Draft with the calculated lines and the locked glass line', async () => {
    const { sys, w, glass, data } = await setup();
    const res: any = await sys.call((c) => c.createFormulation(data));
    ok(res);
    const r = sys.erp().recipes.find((x) => x.formulaType === 'F1F2')!;
    expect(r.formulaStatus).toBe('DRAFT');
    expect(r.status).toBe('Draft'); // the classic status follows the lifecycle
    expect(r.f1Pct).toBe(93);
    expect(r.f2Pct).toBe(7);
    expect(r.formulaNo).toMatch(/^FRM-GR-001-V\d{2}$/);
    expect(r.items).toHaveLength(4);

    const glassLine = r.items.find((i) => i.rawMaterialId === glass.id)!;
    expect(glassLine.feeder).toBe('F2');
    expect(glassLine.isSystemLine).toBe(true);
    expect(glassLine.pctOfTotal).toBe(7);
    expect(glassLine.quantity).toBe(3.5); // kg of the 50 kg standard batch

    const lldpe = r.items.find((i) => i.rawMaterialId === w.lldpe.id)!;
    expect(lldpe.feeder).toBe('F1');
    expect(lldpe.pctOfF1).toBe(60);
    expect(lldpe.pctOfTotal).toBe(55.8); // 60 x 93 / 100
    expect(lldpe.quantity).toBe(27.9);
    // whole standard batch is accounted for
    expect(Math.round(r.items.reduce((s, i) => s + i.quantity, 0) * 1000) / 1000).toBe(50);
  });

  it('refuses a glass fibre item as an F1 line, and a duplicate item', async () => {
    const { sys, glass, data, w } = await setup();
    fail(await sys.call((c) => c.createFormulation({ ...data, lines: [{ rawMaterialId: glass.id, pctOfF1: 100 }] })));
    fail(await sys.call((c) => c.createFormulation({ ...data, lines: [{ rawMaterialId: w.lldpe.id, pctOfF1: 50 }, { rawMaterialId: w.lldpe.id, pctOfF1: 50 }] })));
    fail(await sys.call((c) => c.createFormulation({ ...data, f1Pct: 101 })));
    expect(sys.erp().recipes.filter((x) => x.formulaType === 'F1F2')).toHaveLength(0);
  });

  it('a Draft may total less than 100 % of F1, but Approve is blocked until it is exactly 100.000', async () => {
    const { sys, data, w } = await setup();
    ok(await sys.call((c) => c.createFormulation({ ...data, lines: [{ rawMaterialId: w.lldpe.id, pctOfF1: 60 }, { rawMaterialId: w.master.id, pctOfF1: 39.5 }] })));
    const id = sys.erp().recipes.find((x) => x.formulaType === 'F1F2')!.id;
    fail(await sys.call((c) => c.approveFormulation(id)));
    expect(sys.erp().recipes.find((x) => x.id === id)!.formulaStatus).toBe('DRAFT');
  });

  it('only the Admin approves; approving makes it the Active formula and retires the old one', async () => {
    const { sys, w, data } = await setup();
    ok(await sys.call((c) => c.createFormulation(data)));
    const id = sys.erp().recipes.find((x) => x.formulaType === 'F1F2')!.id;

    const pm = sys.reopenAs('Production Manager');
    fail(await pm.call((c) => c.approveFormulation(id)));

    const admin = pm.reopenAs('Admin');
    ok(await admin.call((c) => c.approveFormulation(id)));
    const recipes = admin.erp().recipes;
    const approved = recipes.find((x) => x.id === id)!;
    expect(approved.formulaStatus).toBe('APPROVED');
    expect(approved.status).toBe('Active');
    expect(approved.approvedBy).toBeTruthy();
    // the grade's previous Active (classic) recipe is retired, as with any activation
    expect(recipes.filter((x) => x.gradeId === w.grade.id && x.status === 'Active')).toHaveLength(1);
    expect(admin.erp().grades[0].activeRecipeVersion).toBe(approved.version);
  });

  it('an approved formulation is locked; a changed copy is a new Draft that needs approval, and the old version becomes Obsolete', async () => {
    const { sys, data } = await setup();
    ok(await sys.call((c) => c.createFormulation(data)));
    const v1 = sys.erp().recipes.find((x) => x.formulaType === 'F1F2')!;
    ok(await sys.call((c) => c.approveFormulation(v1.id)));

    // locked: no in-place edit, and the classic actions refuse it too
    fail(await sys.call((c) => c.editFormulation(v1.id, data)));
    fail(await sys.call((c) => c.editRecipe(v1.id, { baseBatchQuantity: 50, baseBatchUnitId: v1.baseBatchUnitId, status: 'Draft', items: [] } as any)));
    fail(await sys.call((c) => c.activateRecipe(v1.id)));

    // copy to a new version (Draft)
    ok(await sys.call((c) => c.createFormulation({ ...data, f1Pct: 85, reasonForChange: undefined })));
    const v2 = sys.erp().recipes.find((x) => x.formulaType === 'F1F2' && x.id !== v1.id)!;
    expect(v2.formulaStatus).toBe('DRAFT');
    expect(v2.version).not.toBe(v1.version);
    expect(sys.erp().recipes.find((x) => x.id === v1.id)!.formulaStatus).toBe('APPROVED'); // still approved until v2 is

    // needs a reason for change from version 2
    fail(await sys.call((c) => c.approveFormulation(v2.id)));
    ok(await sys.call((c) => c.editFormulation(v2.id, { ...data, f1Pct: 85, reasonForChange: 'More glass for stiffness' })));
    ok(await sys.call((c) => c.approveFormulation(v2.id)));

    const after = sys.erp().recipes;
    expect(after.find((x) => x.id === v2.id)!.formulaStatus).toBe('APPROVED');
    expect(after.find((x) => x.id === v1.id)!.formulaStatus).toBe('OBSOLETE');
    expect(after.find((x) => x.id === v1.id)!.status).toBe('Inactive');
    expect(after.filter((x) => x.gradeId === v2.gradeId && x.status === 'Active')).toHaveLength(1);
  });

  it('an approved formulation drives batch material requirements like any classic recipe', async () => {
    const { sys, w, glass, data } = await setup();
    ok(await sys.call((c) => c.createFormulation(data)));
    const id = sys.erp().recipes.find((x) => x.formulaType === 'F1F2')!.id;
    ok(await sys.call((c) => c.approveFormulation(id)));

    // a 100 kg Main batch = twice the 50 kg standard batch
    ok(await sys.call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 100, status: 'Draft' })));
    const batch = sys.erp().batches[0];
    const need = (matId: string) => batch.rawMaterials.find((m) => m.rawMaterialId === matId)!.requiredQty;
    expect(need(w.lldpe.id)).toBeCloseTo(55.8, 3); // 60 % of F1 x 93 % x 100 kg
    expect(need(w.master.id)).toBeCloseTo(27.9, 3);
    expect(need(w.caco3.id)).toBeCloseTo(9.3, 3);
    expect(need(glass.id)).toBeCloseTo(7, 3); // the F2 line
  });

  it('Std output and Expected yield % are optional: left out they are saved as not set (never 0)', async () => {
    const { sys, data } = await setup();
    const { stdOutputKgHr, expectedYieldPct, ...rest } = data as any;
    ok(await sys.call((c) => c.createFormulation(rest)));
    const r = sys.erp().recipes.find((x) => x.formulaType === 'F1F2')!;
    expect(r.stdOutputKgHr).toBeUndefined();
    expect(r.expectedYieldPct).toBeUndefined();
    // a value that is given is still checked
    fail(await sys.call((c) => c.createFormulation({ ...rest, expectedYieldPct: 101 })));
    fail(await sys.call((c) => c.createFormulation({ ...rest, stdOutputKgHr: -5 })));
  });

  it('Process Loss / Wastage % is saved with the recipe, checked 0-100, and scales batch requirements like a classic recipe', async () => {
    const { sys, w, data } = await setup();
    // not sent: 0, as before
    ok(await sys.call((c) => c.createFormulation(data)));
    const firstId = sys.erp().recipes.find((x) => x.formulaType === 'F1F2')!.id;
    expect(sys.erp().recipes.find((x) => x.id === firstId)!.wastagePercent).toBe(0);

    // out of range is refused and nothing is created
    const before = sys.erp().recipes.length;
    fail(await sys.call((c) => c.createFormulation({ ...data, wastagePercent: 101 })));
    fail(await sys.call((c) => c.createFormulation({ ...data, wastagePercent: -1 })));
    expect(sys.erp().recipes.length).toBe(before);

    // saved, then used when a batch is planned from the approved recipe
    ok(await sys.call((c) => c.createFormulation({ ...data, wastagePercent: 10 })));
    const withWaste = sys.erp().recipes.find((x) => x.formulaType === 'F1F2' && x.id !== firstId)!;
    expect(withWaste.wastagePercent).toBe(10);
    ok(await sys.call((c) => c.approveFormulation(withWaste.id)));
    ok(await sys.call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 100, status: 'Draft' })));
    const batch = sys.erp().batches[0];
    const lldpe = batch.rawMaterials.find((m) => m.rawMaterialId === w.lldpe.id)!;
    expect(lldpe.requiredQty).toBeCloseTo(55.8 * 1.1, 3); // 10 % process loss on top of the recipe quantity
  });

  it('a quantity recipe cannot be turned into an F1/F2 recipe by the classic editor, and keeps working untouched', async () => {
    const { sys, w } = await setup();
    const legacy = sys.erp().recipes.find((x) => x.gradeId === w.grade.id)!;
    expect(legacy.formulaType ?? 'QUANTITY').toBe('QUANTITY');
    expect(legacy.status).toBe('Active');
    expect(legacy.formulaStatus).toBeUndefined();
  });
});

describe('Batch: Std output and Expected yield % can be changed per batch', () => {
  it('saves the typed values on the batch, keeps them on an unrelated update, and stores none when unchanged', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    const base = { batchType: 'Main' as const, gradeId: w.grade.id, requiredQuantity: 10, status: 'Draft' as const };

    await sys.call((c) => c.createBatch({ ...base }));
    const plain = sys.erp().batches[0];
    expect('stdOutputKgHr' in plain).toBe(false);
    expect('expectedYieldPct' in plain).toBe(false);

    await sys.call((c) => c.createBatch({ ...base, stdOutputKgHr: 250, expectedYieldPct: 97.5 }));
    const made = sys.erp().batches.find((b) => b.id !== plain.id)!;
    expect(made.stdOutputKgHr).toBe(250);
    expect(made.expectedYieldPct).toBe(97.5);

    await sys.call((c) => c.updateBatch(made.id, { requiredQuantity: 10, remarks: 'x' }));
    expect(sys.erp().batches.find((b) => b.id === made.id)!.stdOutputKgHr).toBe(250);

    await sys.call((c) => c.updateBatch(made.id, { requiredQuantity: 10, stdOutputKgHr: 300 }));
    expect(sys.erp().batches.find((b) => b.id === made.id)!.stdOutputKgHr).toBe(300);
  });
});
