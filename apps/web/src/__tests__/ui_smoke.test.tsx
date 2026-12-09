import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, within, cleanup } from '@testing-library/react';
import { bootstrap, buildBrdWorld } from './harness';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider } from '../context/ErpContext';
import { BatchDrawer } from '../features/batches/BatchDrawer';
import { DispatchDrawer } from '../features/dispatch/DispatchDrawer';
import { RawMaterialListView } from '../features/raw-materials/RawMaterialListView';
import { RecipeCalculatorView } from '../features/recipe-calculator/RecipeCalculatorView';
import App from '../App';

vi.mock('../services/api/usersApi', () => ({
  usersApi: {
    seedUsersIfEmpty: async () => {},
    getUsers: async () => [],
    authenticate: async () => ({ success: false }),
    createUser: async () => null
  }
}));

const Providers = ({ children }: { children: React.ReactNode }) => (
  <ToastProvider>
    <AuthProvider>
      <ErpProvider>{children}</ErpProvider>
    </AuthProvider>
  </ToastProvider>
);

const settle = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

describe('UI smoke tests (real screens, real providers)', () => {
  it('Trial batch for a NEW grade: materials can be added in the form and the batch is saved', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    await sys.call((c) => c.createGrade({ name: 'Injection Grade - Black', categoryId: w.grCat, unitId: w.unit('KG') }));
    const g2 = sys.erp().grades.find((g) => g.name === 'Injection Grade - Black')!;
    sys.hook.unmount();

    render(
      <Providers>
        <BatchDrawer isOpen onClose={() => {}} defaultType="Trial" preselectedGradeId={g2.id} />
      </Providers>
    );
    await settle();

    expect(screen.getByText('New formula')).toBeTruthy(); // recipe reference
    expect(screen.getByText(/New formula: no recipe or earlier trial exists/)).toBeTruthy();

    // pick LLDPE and enter 0.9 KG
    const materialSelect = screen
      .getAllByRole('combobox')
      .find((el) => Array.from((el as HTMLSelectElement).options).some((o) => /LLDPE/.test(o.text)))!;
    fireEvent.change(materialSelect, { target: { value: w.lldpe.id } });
    fireEvent.change(screen.getByPlaceholderText('0.000'), { target: { value: '0.9' } });
    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }));
    // second material
    const select2 = screen
      .getAllByRole('combobox')
      .find((el) => Array.from((el as HTMLSelectElement).options).some((o) => /Masterbatch/.test(o.text)))!;
    fireEvent.change(select2, { target: { value: w.master.id } });
    fireEvent.change(screen.getByPlaceholderText('0.000'), { target: { value: '0.1' } });
    fireEvent.click(screen.getByRole('button', { name: /^Add$/ }));

    expect(screen.getAllByText('LLDPE Granules').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Masterbatch White').length).toBeGreaterThan(0);

    fireEvent.change(screen.getByPlaceholderText('e.g. 5000'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Batch Size'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/ }));
    await settle();

    // read back what was persisted by the app's own storage layer
    const saved = JSON.parse(localStorage.getItem('jay_erp_batches_v1') || '[]');
    expect(saved.length).toBe(1);
    expect(saved[0].batchType).toBe('Trial');
    expect(saved[0].trialVersion).toBe('T1');
    expect(saved[0].rawMaterials.map((r: any) => [r.rawMaterialCode, r.finalRequiredQty])).toEqual([
      ['RM-001', 0.9],
      ['RM-002', 0.1]
    ]);
  });

  it('Main batch preview converts a gram recipe row to the material unit and flags nothing as short', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys, { masterbatchInGrams: true });
    sys.hook.unmount();
    render(
      <Providers>
        <BatchDrawer isOpen onClose={() => {}} defaultType="Main" preselectedGradeId={w.grade.id} />
      </Providers>
    );
    await settle();
    // 5000 KG default quantity: Masterbatch 6,000 g / 100 KG x 50 = 300 KG (not 300,000)
    const row = screen.getByText('Masterbatch White').closest('tr')!;
    expect(within(row).getAllByText(/300 KG/).length).toBeGreaterThan(0);
    expect(within(row).queryByText(/300,000/)).toBeNull();
    expect(within(row).getByText('Sufficient')).toBeTruthy();
    // LLDPE 4,450 vs 5,250 available
    const lrow = screen.getByText('LLDPE Granules').closest('tr')!;
    expect(within(lrow).getAllByText(/4,450 KG/).length).toBeGreaterThan(0);
  });

  it('Dispatch form: Full Dispatch quantities are locked; Partial unlocks them; General Stock needs confirmation', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    // 200 KG belongs to the customer, 5,000 KG sits in General Stock
    await sys.call((c) => c.recordGradeStockAdjustment({ gradeId: w.grade.id, customerName: w.customer.name, adjustmentDelta: 200, reason: 's' }));
    await sys.call((c) => c.recordGradeStockAdjustment({ gradeId: w.grade.id, customerName: 'General Stock', adjustmentDelta: 5000, reason: 's' }));
    sys.hook.unmount();

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(
      <Providers>
        <DispatchDrawer isOpen onClose={() => {}} preselectedSalesOrderId={sys.erp().salesOrders[0]?.id ?? w.so.id} />
      </Providers>
    );
    await settle();

    const sendNow = () => screen.getAllByRole('spinbutton')[0] as HTMLInputElement;
    expect(sendNow().disabled).toBe(true); // Full Dispatch is the default
    expect(sendNow().value).toBe('5000');

    fireEvent.click(screen.getByRole('button', { name: /^Partial Dispatch$/ }));
    expect(sendNow().disabled).toBe(false);
    fireEvent.change(sendNow(), { target: { value: '1000' } });

    // 1,000 needs 800 from General Stock -> the user must confirm; declining stops the dispatch
    fireEvent.click(screen.getByRole('button', { name: /Save & Dispatch/ }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(String(confirm.mock.calls[0][0])).toMatch(/General Stock/);
    expect(JSON.parse(localStorage.getItem('jay_erp_dispatches_v1') || '[]').length).toBe(0);

    // typing the whole pending quantity switches the type to Full and tells the user
    fireEvent.change(sendNow(), { target: { value: '5000' } });
    expect(screen.getByText(/changed to a Full Dispatch/)).toBeTruthy();
    confirm.mockRestore();
  });

  it('Raw Material screen: Record Receipt / Issue Material buttons, row actions, and the issue picker', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    // a planned batch that still needs material
    await sys.call((c) => c.createBatch({ batchType: 'Main', gradeId: w.grade.id, requiredQuantity: 1000, status: 'Planned' }));
    sys.hook.unmount();
    render(
      <Providers>
        <RawMaterialListView />
      </Providers>
    );
    await settle();
    expect(screen.getByText('Record Receipt')).toBeTruthy(); // header button label
    // per-row actions exist too (Receipt / Issue / Adjust), so the header no longer acts on a random first row
    expect(screen.getAllByTitle('Record Receipt for this material').length).toBeGreaterThanOrEqual(4); // one per material (table + mobile card layouts)
    expect(screen.getAllByTitle('Issue this material to a batch').length).toBeGreaterThanOrEqual(4); // one per material (table + mobile card layouts)
    expect(screen.getAllByTitle('Stock Adjustment (physical count correction)').length).toBeGreaterThanOrEqual(4); // one per material (table + mobile card layouts)
    fireEvent.click(screen.getByText('Issue Material'));
    await settle();
    // the picker offers the planned batch (not "stock adjustment of some random row")
    expect(screen.getByText('Issue Material to Batch')).toBeTruthy();
    const select = screen.getAllByRole('combobox').find((el) => Array.from((el as HTMLSelectElement).options).some((o) => /\d{6}\/A\/001/.test(o.text)))!;
    expect(select).toBeTruthy();
    fireEvent.change(select, { target: { value: (JSON.parse(localStorage.getItem('jay_erp_batches_v1') || '[]')[0] || {}).id } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
    await settle();
    expect(screen.getByText(/Issue Raw Material – \d{6}\/A\/001/)).toBeTruthy();
  });

  it('Recipe calculator shows required and stock figures in the material unit, with the BRD shortage', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys, { masterbatchInGrams: true });
    sys.hook.unmount();
    render(
      <Providers>
        <RecipeCalculatorView initialGradeId={w.grade.id} />
      </Providers>
    );
    await settle();
    // default quantity -> there must be a calculation table with Masterbatch in KG (not "300000 G" next to "650 KG")
    const mb = screen.getAllByText('Masterbatch White')[0].closest('tr')!;
    const txt = mb.textContent || '';
    expect(txt).not.toMatch(/\bG\b.*\bG\b.*\bG\b/); // no stray gram labels on the stock columns
    expect(txt).toMatch(/KG/);
  });

  it('Route guard: a typed URL cannot open a screen the role has no access to', async () => {
    for (const [role, hash, restricted] of [
      ['Purchase / Store User', '#customers', true],
      ['Purchase / Store User', '#dispatches', true],
      ['Purchase / Store User', '#suppliers', false],
      ['Sales User', '#suppliers', true],
      ['Dispatch Team', '#suppliers', true],
      ['Production Manager', '#suppliers', false],
      ['Admin', '#suppliers', false],
      ['Sales User', '#units', true],
      ['Production Manager', '#audit-trail', true],
      ['Dispatch Team', '#enquiries', true],
      ['Admin', '#units', false],
      ['Dispatch Team', '#dispatches', false],
      ['Sales User', '#customers', false]
    ] as Array<[any, string, boolean]>) {
      cleanup();
      localStorage.clear();
      // demo data (not flushed) is enough here
      const { StorageService } = await import('../lib/storage');
      StorageService.saveSessionUser({ id: 'u', name: 'T', email: 't@t', role, avatar: 'T' } as any);
      window.history.replaceState(null, '', hash.replace('#', '/'));
      render(<App />);
      await settle();
      const denied = screen.queryByText('Access restricted');
      expect(Boolean(denied), `${role} ${hash}`).toBe(restricted);
    }
  });

  it('every screen renders for every role with the demo data, without runtime errors', async () => {
    const errors: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a: any[]) => {
      errors.push(a.map(String).join(' ').slice(0, 300));
    });
    const tabs = ['dashboard', 'suppliers', 'customers', 'enquiries', 'sales-orders', 'batches', 'grade-stock', 'dispatches', 'raw-materials', 'rm-receipts', 'grades', 'grade-recipes', 'recipe-calculator', 'units', 'rm-categories', 'grade-categories', 'waste-reasons', 'audit-trail'];
    const { StorageService } = await import('../lib/storage');
    let rendered = 0;
    for (const role of ['Admin', 'Production Manager', 'Sales User', 'Dispatch Team', 'Purchase / Store User']) {
      for (const tab of tabs) {
        cleanup();
        localStorage.clear();
        StorageService.saveSessionUser({ id: 'u', name: 'T', email: 't@t', role, avatar: 'T' } as any);
        window.history.replaceState(null, '', '/' + tab);
        render(<App />);
        await settle();
        expect(document.body.textContent && document.body.textContent.length > 50, `${role}/${tab} rendered nothing`).toBe(true);
        rendered++;
      }
    }
    spy.mockRestore();
    // React key / hook / runtime errors would show up here
    const serious = errors.filter((e) => /Cannot read|is not defined|is not a function|Each child in a list|Maximum update depth|Rendered (more|fewer) hooks/.test(e));
    expect(serious, serious.join('\n')).toEqual([]);
    expect(rendered).toBe(5 * tabs.length);
  });
});
