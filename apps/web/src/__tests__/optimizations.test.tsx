import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react';
import { nextSequenceCode, nextRecipeId } from '../lib/sequenceCode';

// ---- a database with a few rows per table, that also measures how many queries run at once
const h = vi.hoisted(() => {
  const tables: Record<string, any[]> = {};
  const failTable: { name: string | null } = { name: null };
  const stats = { inFlight: 0, maxInFlight: 0 };
  const makeBuilder = (table: string) => {
    const rows = () => tables[table] || [];
    const filters: Array<(r: any) => boolean> = [];
    const b: any = {
      select: () => b,
      order: () => b,
      limit: () => b,
      gt: (col: string, val: any) => {
        filters.push((r) => r[col] > val);
        return b;
      },
      in: (col: string, vals: any[]) => {
        filters.push((r) => vals.includes(r[col]));
        return b;
      },
      then: (resolve: any, reject: any) => {
        stats.inFlight++;
        stats.maxInFlight = Math.max(stats.maxInFlight, stats.inFlight);
        return new Promise((r) => setTimeout(r, 5))
          .then(() => {
            stats.inFlight--;
            if (failTable.name === table) return { data: null, error: { message: `${table} failed` } };
            return { data: rows().filter((r) => filters.every((f) => f(r))), error: null };
          })
          .then(resolve, reject);
      }
    };
    return b;
  };
  const client = { from: (t: string) => makeBuilder(t), rpc: async () => ({ data: null, error: null }) };
  return { tables, failTable, stats, client };
});

vi.mock('../lib/database', () => ({
  isDatabaseConfigured: () => false,
  isSupabaseConfigured: () => false,
  dbClient: h.client,
  supabase: h.client
}));

import { batchesApi } from '../services/api/batchesApi';
import { salesOrdersApi } from '../services/api/salesOrdersApi';
import { enquiriesApi } from '../services/api/enquiriesApi';
import { ToastProvider, useToast } from '../context/ToastContext';

afterEach(() => {
  cleanup();
  h.failTable.name = null;
  for (const k of Object.keys(h.tables)) delete h.tables[k];
});

/** The formula that was copied four times in ErpContext, kept here to prove the helper gives the same ids */
const oldRecipeId = (ids: string[]) => {
  const nums = ids
    .map((id) => {
      const match = id.match(/^REC-(\d+)$/i);
      return match ? parseInt(match[1], 10) : 0;
    })
    .filter((n) => !isNaN(n));
  return `REC-${String((nums.length > 0 ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
};

describe('recipe id helper gives exactly the ids the old code gave', () => {
  it('for empty, normal, unpadded, lowercase, large and foreign ids', () => {
    const cases = [[], ['REC-001'], ['REC-009', 'REC-002'], ['REC-010'], ['rec-5'], ['REC-999'], ['REC-1000', 'REC-7'], ['X-1', 'recipe-local', 'REC-ABC'], ['REC-004', 'REC-4']];
    for (const ids of cases) {
      expect(nextRecipeId(ids.map((id) => ({ id }))), JSON.stringify(ids)).toBe(oldRecipeId(ids));
    }
    expect(nextSequenceCode('SUP', ['SUP-002'])).toBe('SUP-003');
  });
});

describe('loading from the database: child tables are fetched together, with the same result', () => {
  it('batches get their raw materials, issues, production entries and history', async () => {
    Object.assign(h.tables, {
      batches: [{ id: 'b1', batch_no: '112826/A/001', batch_type: 'Main', status: 'Planned', required_quantity: 10, unit: 'KG' }, { id: 'b2', batch_no: '112826/A/002', batch_type: 'Main', status: 'Draft', required_quantity: 5, unit: 'KG' }],
      batch_raw_materials: [{ id: 'r1', batch_id: 'b1', raw_material_id: 'm1', final_required_qty: 10, unit: 'KG' }],
      batch_material_issues: [{ id: 'i1', batch_id: 'b1', raw_material_id: 'm1', issue_qty: 4 }],
      batch_production_entries: [{ id: 'p1', batch_id: 'b2', produced_qty: 5 }],
      batch_history: [{ id: 'h1', batch_id: 'b2', action: 'Created' }, { id: 'h2', batch_id: 'b1', action: 'Created' }]
    });
    h.stats.maxInFlight = 0;
    const out = await batchesApi.getBatches();
    const b1 = out.find((b) => b.id === 'b1')!;
    const b2 = out.find((b) => b.id === 'b2')!;
    expect([b1.rawMaterials.length, b1.materialIssues.length, b1.productionEntries.length, b1.history.length]).toEqual([1, 1, 0, 1]);
    expect([b2.rawMaterials.length, b2.materialIssues.length, b2.productionEntries.length, b2.history.length]).toEqual([0, 0, 1, 1]);
    expect(h.stats.maxInFlight).toBe(4); // the four child tables were fetched at the same time
  });

  it('a failing child table still fails the whole load, as before', async () => {
    h.tables.batches = [{ id: 'b1', batch_no: 'x', batch_type: 'Main' }];
    h.failTable.name = 'batch_history';
    await expect(batchesApi.getBatches()).rejects.toMatchObject({ message: 'batch_history failed' });
  });

  it('sales orders get items, history, linked batches and dispatches; a failing linked list stays empty', async () => {
    Object.assign(h.tables, {
      sales_orders: [{ id: 's1', sales_order_no: 'SO-001', status: 'Open' }],
      sales_order_grade_items: [{ id: 'si1', sales_order_id: 's1', grade_id: 'g1', ordered_qty: 100 }],
      sales_order_history: [{ id: 'sh1', sales_order_id: 's1', action: 'Created' }],
      batches: [{ id: 'b1', batch_no: 'B-1', batch_type: 'Main', status: 'Planned', sales_order_id: 's1' }],
      dispatches: [{ id: 'd1', dispatch_no: 'DSP-001', sales_order_id: 's1' }]
    });
    h.stats.maxInFlight = 0;
    const [so] = await salesOrdersApi.getSalesOrders();
    expect(so.items.length).toBe(1);
    expect(so.history.length).toBe(1);
    expect(so.linkedBatches.map((b: any) => b.batchNo)).toEqual(['B-1']);
    expect(so.linkedDispatches.map((d: any) => d.dispatchNo)).toEqual(['DSP-001']);
    expect(h.stats.maxInFlight).toBe(4);

    h.failTable.name = 'dispatches';
    const [again] = await salesOrdersApi.getSalesOrders();
    expect(again.linkedDispatches).toEqual([]);
    expect(again.items.length).toBe(1);
  });

  it('enquiries get their items and stage history', async () => {
    Object.assign(h.tables, {
      enquiries: [{ id: 'e1', enquiry_no: 'ENQ-001', stage: 'New' }],
      enquiry_grade_items: [{ id: 'ei1', enquiry_id: 'e1', grade_id: 'g1', quantity: 5 }],
      enquiry_stage_history: [{ id: 'eh1', enquiry_id: 'e1', stage: 'New' }]
    });
    h.stats.maxInFlight = 0;
    const [e] = await enquiriesApi.getEnquiries();
    expect(e.items.length).toBe(1);
    expect(e.stageHistory.length).toBe(1);
    expect(h.stats.maxInFlight).toBe(2);
  });
});

describe('toasts', () => {
  it('showing and hiding a toast no longer re-renders the screens, and the toast is still shown', async () => {
    let renders = 0;
    const Screen = () => {
      const { showSuccess } = useToast();
      renders++;
      return <button onClick={() => showSuccess('Saved', 'Batch saved')}>save</button>;
    };
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Screen />
      </ToastProvider>
    );
    const before = renders;
    fireEvent.click(screen.getByText('save'));
    expect(screen.getByText('Batch saved')).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(4600); // the toast hides itself
    });
    expect(screen.queryByText('Batch saved')).toBeNull();
    expect(renders).toBe(before);
    vi.useRealTimers();
  });
});
