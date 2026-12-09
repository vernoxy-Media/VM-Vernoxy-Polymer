import { describe, it, expect, vi, afterEach } from 'vitest';
import { act } from '@testing-library/react';
import { bootstrap } from './harness';

// A database whose writes can be held back, to see what the app does while a save is still running
const h = vi.hoisted(() => {
  const calls: Array<{ op: string; table?: string; fn?: string }> = [];
  const gate = { held: false, release: () => {} };
  let waiting: Array<() => void> = [];
  gate.release = () => {
    gate.held = false;
    waiting.forEach((go) => go());
    waiting = [];
  };
  const wait = () => (gate.held ? new Promise<void>((go) => waiting.push(go)) : Promise.resolve());

  const makeBuilder = (table: string) => {
    const state: any = { op: 'select', payload: undefined, single: false, selected: false };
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
    ['eq', 'neq', 'in', 'order', 'limit', 'range', 'ilike', 'gte', 'lte'].forEach((m) => (b[m] = () => b));
    b.then = (resolve: any, reject: any) => {
      calls.push({ op: state.op, table });
      const go = state.op === 'select' ? Promise.resolve() : wait();
      let data: any = null;
      if (state.op === 'select') data = state.single ? null : [];
      else if (state.selected) data = state.single ? state.payload : Array.isArray(state.payload) ? state.payload : [state.payload];
      return go.then(() => ({ data, error: null, count: 0 })).then(resolve, reject);
    };
    return b;
  };
  const client = {
    from: (table: string) => makeBuilder(table),
    rpc: (fn: string) => {
      calls.push({ op: 'rpc', fn });
      return wait().then(() => ({ data: { success: true }, error: null }));
    }
  };
  return { calls, gate, client };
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
  h.gate.release();
  vi.useRealTimers();
});

const settle = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 25));
  });
};
const reloads = (from: number) => h.calls.slice(from).filter((c) => c.op === 'select' && c.table === 'batches').length;
const leavingIsBlocked = () => {
  const e = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
};

describe('database save queue', () => {
  it('warns before closing the tab only while a change is still being saved', async () => {
    const sys = bootstrap('Admin');
    await settle();
    expect(leavingIsBlocked()).toBe(false);

    h.gate.held = true;
    await sys.call((c) => c.saveUnit({ name: 'Kilogram', shortCode: 'KG', family: 'Weight', factorToBase: 1 }));
    await settle();
    expect(leavingIsBlocked()).toBe(true);

    h.gate.release();
    await settle();
    expect(leavingIsBlocked()).toBe(false);
    sys.hook.unmount();
  });

  it('successful saves do not reload the data (behaviour unchanged)', async () => {
    const sys = bootstrap('Admin');
    await settle();
    const mark = h.calls.length;
    await sys.call((c) => c.saveUnit({ name: 'Kilogram', shortCode: 'KG', family: 'Weight', factorToBase: 1 }));
    await sys.call((c) => c.saveRmCategory({ name: 'Polymer' }));
    await settle();
    expect(h.calls.slice(mark).some((c) => c.op !== 'select')).toBe(true);
    expect(reloads(mark)).toBe(0);
    expect(sys.erp().units.length).toBe(1); // still on screen
    sys.hook.unmount();
  });

  it('coming back to the tab reloads the data, but only when it is older than 2 minutes', async () => {
    const sys = bootstrap('Admin');
    await settle();
    const show = () => document.dispatchEvent(new Event('visibilitychange'));

    let mark = h.calls.length;
    vi.setSystemTime(new Date(Date.now() + 60_000)); // 1 minute later
    show();
    await settle();
    expect(reloads(mark)).toBe(0);

    mark = h.calls.length;
    vi.setSystemTime(new Date(Date.now() + 2 * 60_000)); // 3 minutes after the first load
    show();
    await settle();
    expect(reloads(mark)).toBe(1);
    sys.hook.unmount();
  });

  it('does not reload while a change is still being saved', async () => {
    const sys = bootstrap('Admin');
    await settle();
    h.gate.held = true;
    await sys.call((c) => c.saveUnit({ name: 'Kilogram', shortCode: 'KG', family: 'Weight', factorToBase: 1 }));
    const mark = h.calls.length;
    vi.setSystemTime(new Date(Date.now() + 5 * 60_000));
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(reloads(mark)).toBe(0);
    h.gate.release();
    await settle();
    expect(sys.erp().units.length).toBe(1); // the saved change is not hidden by a reload
    sys.hook.unmount();
  });
});
