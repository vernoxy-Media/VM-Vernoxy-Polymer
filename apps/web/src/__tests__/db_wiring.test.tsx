import { describe, it, expect, vi, afterEach } from 'vitest';
import { act } from '@testing-library/react';
import { bootstrap, buildBrdWorld, tick } from './harness';

const h = vi.hoisted(() => {
  const calls: Array<{ op: string; table?: string; payload?: any; filters?: any[]; fn?: string; args?: any }> = [];
  const failRpc: Record<string, string> = {};

  const makeBuilder = (table: string) => {
    const state: any = { op: 'select', payload: undefined, filters: [], single: false, selected: false };
    const b: any = {};
    const setOp = (op: string) => (p?: any) => {
      state.op = op;
      state.payload = p;
      return b;
    };
    b.insert = setOp('insert');
    b.update = setOp('update');
    b.upsert = setOp('upsert');
    b.delete = setOp('delete');
    b.select = () => {
      state.selected = true;
      return b;
    };
    b.single = () => {
      state.single = true;
      return b;
    };
    b.maybeSingle = b.single;
    ['eq', 'neq', 'in', 'order', 'limit', 'range', 'ilike', 'gt', 'gte', 'lte'].forEach((m) => {
      b[m] = (...args: any[]) => {
        state.filters.push([m, ...args]);
        return b;
      };
    });
    b.then = (resolve: any, reject: any) => {
      calls.push({ op: state.op, table, payload: state.payload, filters: state.filters });
      let data: any = null;
      if (state.op === 'select') data = state.single ? null : [];
      else if (state.selected) data = state.single ? state.payload : Array.isArray(state.payload) ? state.payload : [state.payload];
      return Promise.resolve({ data, error: null, count: 0 }).then(resolve, reject);
    };
    return b;
  };

  const client = {
    from: (table: string) => makeBuilder(table),
    rpc: (fn: string, args: any) => {
      calls.push({ op: 'rpc', fn, args });
      if (failRpc[fn]) return Promise.resolve({ data: null, error: { message: failRpc[fn] } });
      // the database function returns the saved batch row
      if (fn === 'create_batch_with_details') return Promise.resolve({ data: args.p_batch, error: null });
      return Promise.resolve({ data: { success: true, message: 'ok', new_balance: 0 }, error: null });
    }
  };
  return { calls, failRpc, client };
});

vi.mock('../lib/database', () => ({
  isDatabaseConfigured: () => true,
  isSupabaseConfigured: () => true,
  dbClient: h.client,
  supabase: h.client
}));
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
  Object.keys(h.failRpc).forEach((k) => delete h.failRpc[k]);
});

/** wait for the serialized database write queue to drain */
const settle = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 25));
  });
};

const since = (mark: number) => h.calls.slice(mark).filter((c) => c.table !== 'audit_logs');
const names = (list: typeof h.calls) =>
  list
    .filter((c) => c.table !== 'audit_logs') // audit rows are written alongside, not part of the ordered business queue
    .map((c) => (c.op === 'rpc' ? `rpc:${c.fn}` : `${c.op}:${c.table}`));

describe('database persistence wiring', () => {
  it('loads every collection on start (including receipts), regardless of the browser flush flag', async () => {
    const sys = bootstrap('Admin'); // bootstrap flushes => flag "flushed" is set
    await settle();
    const tables = h.calls.filter((c) => c.op === 'select').map((c) => c.table);
    for (const t of ['units_of_measurement', 'raw_materials', 'grades', 'grade_recipes', 'customers', 'enquiries', 'sales_orders', 'batches', 'grade_stock_ledger', 'waste_records', 'dispatches', 'raw_material_receipts']) {
      expect(tables, `no read of ${t}`).toContain(t);
    }
    expect(sys.erp()).toBeTruthy();
  });

  it('every business action reaches the database, in the order the user did it, with matching ids', async () => {
    h.calls.length = 0;
    const sys = bootstrap('Admin');
    await settle();
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    await settle();

    // master data and documents were written (this was missing for most of them)
    const written = (t: string) => h.calls.some((c) => c.table === t && (c.op === 'insert' || c.op === 'upsert'));
    for (const t of ['units_of_measurement', 'raw_material_categories', 'grade_categories', 'waste_reasons', 'raw_materials', 'stock_ledger', 'grades', 'grade_recipes', 'grade_recipe_items', 'customers', 'sales_orders', 'sales_order_grade_items', 'sales_order_history']) {
      expect(written(t), `nothing written to ${t}`).toBe(true);
    }
    // the opening stock ledger row of a new material is now stored too
    expect(h.calls.filter((c) => c.table === 'stock_ledger' && c.op === 'insert').length).toBe(4);
    // activating the recipe also stored the grade's active version
    expect(h.calls.some((c) => c.table === 'grades' && c.op === 'update' && c.payload?.active_recipe_version === 'V1')).toBe(true);

    // ---- Receipt (Approved): header + items, then one stock movement per item with the right type
    let mark = h.calls.length;
    await call((c) => c.createRawMaterialReceipt({ supplierName: 'S', supplierInvoiceNo: 'I-1', status: 'Approved', items: [{ rawMaterialId: w.lldpe.id, receivedQty: 5100, rejectedQty: 100 }] }));
    await settle();
    expect(names(since(mark))).toEqual(['insert:raw_material_receipts', 'insert:raw_material_receipt_items', 'rpc:record_stock_movement']);
    const mv = since(mark)[2].args;
    expect(mv).toMatchObject({ p_raw_material_id: w.lldpe.id, p_delta: 5000, p_movement_type: 'Material Receipt', p_reference_id: 'MR-001' });

    // ---- Batch, Planned: batch + raw materials + history in ONE database call, then the reservations
    mark = h.calls.length;
    await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, customerId: w.customer.id, salesOrderId: w.so.id, requiredQuantity: 5000, status: 'Planned' }));
    await settle();
    const seq = names(since(mark));
    expect(seq[0]).toBe('rpc:create_batch_with_details');
    expect(seq.filter((n) => n === 'rpc:adjust_reserved_qty').length).toBe(4);
    expect(seq.indexOf('rpc:adjust_reserved_qty')).toBeGreaterThan(0);
    const batch = erp().batches[0];
    const saved = since(mark)[0].args;
    expect(saved.p_batch.id).toBe(batch.id);
    expect(saved.p_raw_materials.length).toBe(4);
    expect(saved.p_raw_materials.every((r: any) => r.batch_id === batch.id)).toBe(true);
    expect(saved.p_history.length).toBeGreaterThan(0);
    // Batch numbers are MMDDYY/A/001 now (Change Request Nov 2026); the first one is sequence 001
    expect(saved.p_batch.batch_no).toMatch(/^\d{6}\/A\/001$/);
    expect(saved.p_batch.batch_no).toBe(batch.batchNo);
    const reserve = since(mark).filter((c) => c.fn === 'adjust_reserved_qty').map((c) => [c.args.p_raw_material_id, c.args.p_delta]);
    expect(reserve).toContainEqual([w.lldpe.id, 4450]);
    // the SO status change that follows is persisted as well
    expect(h.calls.some((c) => c.table === 'sales_orders' && c.op === 'update' && c.payload?.status === 'In Production')).toBe(true);

    // ---- Issue material: the batch row exists in the DB before the RPC runs
    mark = h.calls.length;
    await call((c) => c.issueMaterialToBatch(batch.id, w.lldpe.id, 4450));
    await settle();
    expect(names(since(mark))).toEqual(['rpc:issue_material_to_batch']);
    expect(since(mark)[0].args).toMatchObject({ p_batch_id: batch.id, p_raw_material_id: w.lldpe.id, p_quantity: 4450 });
    for (const [id, q] of [[w.master.id, 300], [w.caco3.id, 200], [w.anti.id, 50]] as Array<[string, number]>) {
      await call((c) => c.issueMaterialToBatch(batch.id, id, q));
    }

    // ---- Production with waste: the DB uses the SAME waste id / number as the screen
    mark = h.calls.length;
    await call((c) => c.recordProductionForBatch(batch.id, { producedQty: 4950, wasteQty: 50, wasteReason: 'Spillage / Loss in Process' }));
    await settle();
    expect(names(since(mark))).toEqual(['rpc:record_production_for_batch']);
    const waste = erp().wasteRecords[0];
    expect(since(mark)[0].args).toMatchObject({ p_batch_id: batch.id, p_produced_qty: 4950, p_waste_qty: 50, p_waste_id: waste.id, p_waste_no: waste.wasteNo });

    await call((c) => c.completeBatch(batch.id));
    await settle();
    expect(h.calls.some((c) => c.table === 'batches' && c.op === 'update' && c.payload?.status === 'Completed')).toBe(true);

    // ---- Dispatch "Save & Dispatch": stored as Draft first, then executed by the DB function
    mark = h.calls.length;
    await call((c) => c.createDispatch({ customerId: w.customer.id, salesOrderId: w.so.id, dispatchType: 'Partial Dispatch', status: 'Dispatched', items: [{ gradeId: w.grade.id, dispatchQty: 3000 }] }));
    await settle();
    expect(names(since(mark))).toEqual(['insert:dispatches', 'insert:dispatch_grade_items', 'rpc:execute_dispatch']);
    const dsp = erp().dispatches[0];
    expect(since(mark)[0].payload).toMatchObject({ id: dsp.id, dispatch_no: 'DSP-001', status: 'Draft' });
    expect(since(mark)[2].args).toMatchObject({ p_dispatch_id: dsp.id });

    // ---- Cancel dispatch: the DB function restores stock and the order (it only flipped a status before)
    mark = h.calls.length;
    await call((c) => c.cancelDispatch(dsp.id, 'wrong truck'));
    await settle();
    expect(names(since(mark))).toEqual(['rpc:cancel_dispatch']);
    expect(since(mark)[0].args).toMatchObject({ p_dispatch_id: dsp.id, p_reason: 'wrong truck', p_user_role: 'Admin' });

    // ---- waste cancel uses the same id the DB stored
    mark = h.calls.length;
    await call((c) => c.recordGradeStockAdjustment({ gradeId: w.grade.id, customerName: w.customer.name, adjustmentDelta: 100, reason: 'recount' }));
    await call((c) => c.recordGradeWaste({ wasteType: 'Stock Waste', gradeId: w.grade.id, customerName: w.customer.name, wasteQuantity: 5, wasteReason: 'Damaged in Storage' }));
    await settle();
    const stockWaste = erp().wasteRecords.find((x) => x.wasteType === 'Stock Waste')!;
    const wasteCall = since(mark).find((c) => c.fn === 'record_grade_waste')!;
    expect(wasteCall.args).toMatchObject({ p_waste_id: stockWaste.id, p_waste_no: stockWaste.wasteNo });
    await call((c) => c.cancelGradeWaste(stockWaste.id, 'entered by mistake'));
    await settle();
    expect(since(mark).find((c) => c.fn === 'cancel_grade_waste')!.args.p_waste_id).toBe(stockWaste.id);

    // ---- Customer rename cascades in the database
    mark = h.calls.length;
    await call((c) => c.updateCustomer(w.customer.id, { name: 'ABC Packaging Industries', contactPerson: 'A', mobile: '9876543210', billingAddress: 'x' }));
    await settle();
    expect(names(since(mark))).toEqual(['update:customers', 'rpc:cascade_customer_rename']);
    expect(since(mark)[1].args).toEqual({ p_old_name: 'ABC Packaging Pvt. Ltd.', p_new_name: 'ABC Packaging Industries' });

    // nothing the user did was written out of order: queue indexes are strictly the action order
    tick();
  });

  it('a database without migration 26 still saves a new batch the old way', async () => {
    h.calls.length = 0;
    const sys = bootstrap('Admin');
    await settle();
    const w = await buildBrdWorld(sys);
    await settle();
    h.failRpc['create_batch_with_details'] = 'Could not find the function public.create_batch_with_details(p_batch, p_history, p_raw_materials) in the schema cache';
    const mark = h.calls.length;
    await sys.call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 5000, status: 'Planned' }));
    await settle();
    const seq = names(since(mark));
    expect(seq.slice(0, 4)).toEqual(['rpc:create_batch_with_details', 'insert:batches', 'insert:batch_raw_materials', 'insert:batch_history']);
    expect(since(mark)[1].payload.id).toBe(sys.erp().batches[0].id);
  });

  it('a real error from the batch function is reported and not retried another way', async () => {
    h.calls.length = 0;
    const errors: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a: any[]) => {
      errors.push(String(a[0]));
    });
    const sys = bootstrap('Admin');
    await settle();
    const w = await buildBrdWorld(sys);
    await settle();
    h.failRpc['create_batch_with_details'] = 'duplicate key value violates unique constraint "batches_batch_no_key"';
    const mark = h.calls.length;
    await sys.call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 5000, status: 'Planned' }));
    await settle();
    expect(names(since(mark))).not.toContain('insert:batches');
    expect(errors.some((e) => e.startsWith('Database sync failed (Create batch'))).toBe(true);
    spy.mockRestore();
  });

  it('a failed database write is reported (not silent) and does not block later writes', async () => {
    h.calls.length = 0;
    const errors: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a: any[]) => {
      errors.push(String(a[0]));
    });
    const sys = bootstrap('Admin');
    await settle();
    const { call, erp } = sys;
    const w = await buildBrdWorld(sys);
    await call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 5000, status: 'Planned' }));
    const batch = erp().batches[0];
    await settle();

    h.failRpc['issue_material_to_batch'] = 'Insufficient stock for RM-001';
    const mark = h.calls.length;
    // queued together, before the first one fails (the refresh after a failure would otherwise load this
    // mock's empty tables and remove the grade from the screen)
    await call((c) => {
      c.issueMaterialToBatch(batch.id, w.lldpe.id, 100);
      c.issueMaterialToBatch(batch.id, w.master.id, 10); // also fails, but must still be attempted
      c.recordGradeStockAdjustment({ gradeId: w.grade.id, customerName: 'General Stock', adjustmentDelta: 5, reason: 'later write' });
    });
    await settle();
    delete h.failRpc['issue_material_to_batch'];

    expect(errors.some((e) => e.includes(`Database sync failed (Issue material to ${batch.batchNo})`))).toBe(true);
    // the later, unrelated write still went through the queue
    const after = since(mark);
    expect(after.filter((c) => c.fn === 'issue_material_to_batch').length).toBe(2);
    expect(after.some((c) => c.fn === 'record_grade_stock_adjustment')).toBe(true);
    // once the queue is empty, the screen is refreshed from the database (after the writes, not before)
    const lastWrite = after.findIndex((c) => c.fn === 'record_grade_stock_adjustment');
    const reload = after.findIndex((c, i) => i > lastWrite && c.op === 'select' && c.table === 'batches');
    expect(reload).toBeGreaterThan(lastWrite);
    spy.mockRestore();
  });
});

describe('raw material saves never put stock at risk', () => {
  const setup = async () => {
    const sys = bootstrap('Admin');
    await settle();
    const w = await buildBrdWorld(sys);
    await sys.call((c) =>
      c.createRawMaterials({ categoryId: w.rmCat, unitId: w.unit('KG'), reorderLevel: 100, names: ['Safety Item'] })
    );
    await settle();
    const material = () => sys.erp().rawMaterials.find((m) => m.name === 'Safety Item')!;
    const details = () => ({
      name: material().name,
      categoryId: material().categoryId,
      unitId: material().unitId,
      reorderLevel: material().reorderLevel,
      remarks: 'checked'
    });
    return { sys, material, details };
  };

  it('editing details or status never sends stock figures', async () => {
    const { sys, material, details } = await setup();
    const mark = h.calls.length;
    await sys.call((c) => c.updateRawMaterial(material().id, details()));
    await sys.call((c) => c.toggleRawMaterialStatus(material().id));
    await settle();
    const updates = since(mark).filter((c) => c.table === 'raw_materials' && c.op === 'update');
    expect(updates.length).toBe(2);
    for (const u of updates) {
      expect(u.payload.available_stock).toBeUndefined();
      expect(u.payload.reserved_qty).toBeUndefined();
    }
  });

  it('opening stock is saved with the details in one database call', async () => {
    const { sys, material, details } = await setup();
    const mark = h.calls.length;
    await sys.call((c) => c.updateRawMaterial(material().id, { ...details(), openingStock: 250 }));
    await settle();
    expect(names(since(mark))).toEqual(['rpc:set_opening_stock']);
    expect(since(mark)[0].args).toMatchObject({ p_raw_material_id: material().id, p_quantity: 250, p_remarks: 'checked' });
  });
});
