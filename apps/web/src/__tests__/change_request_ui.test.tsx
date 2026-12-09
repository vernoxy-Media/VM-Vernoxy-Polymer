import { BatchDrawer } from '../features/batches/BatchDrawer';
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react';
import { bootstrap, buildBrdWorld } from './harness';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider } from '../context/ErpContext';
import { FormulationEditorModal } from '../features/grade-recipes/FormulationEditorModal';
import { RawMaterialListView } from '../features/raw-materials/RawMaterialListView';
import { SupplierDrawer } from '../features/suppliers/SupplierDrawer';
import { CustomerDrawer } from '../features/customers/CustomerDrawer';
import { ReceiptDrawer } from '../features/raw-materials/receipts/ReceiptDrawer';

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

describe('Formulation editor (F1 / F2) on screen', () => {
  // The line item dropdown is searchable; its list is drawn at the end of the page
  const withItems = <R,>(line: number, run: (items: HTMLButtonElement[]) => R): R => {
    fireEvent.focus(screen.getByLabelText(`Line ${line} item`));
    const list = document.body.querySelector(':scope > [data-select-list]') as HTMLElement;
    const result = run(Array.from(list.querySelectorAll('button')));
    fireEvent.mouseDown(document.body);
    return result;
  };
  const itemText = (m: { code: string; name: string }) => `${m.code} – ${m.name}`;
  const listedItems = (line: number) => withItems(line, (items) => items.map((b) => b.textContent!));
  const chooseItem = (line: number, text: string) =>
    withItems(line, (items) => fireEvent.click(items.find((b) => b.textContent === text)!));

  async function openEditor() {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    await sys.call((c) =>
      c.createRawMaterial({ name: 'Glass Fibre 3', categoryId: w.rmCat, unitId: w.unit('KG'), reorderLevel: 10, openingStock: 100, itemType: 'GLASS_FIBRE' })
    );
    await sys.call((c) => c.updateGrade(w.grade.id, { name: w.grade.name, categoryId: w.grCat, unitId: w.unit('KG'), fillerPercent: 30 }));
    const glass = sys.erp().rawMaterials.find((m) => m.name === 'Glass Fibre 3')!;
    sys.hook.unmount();
    render(
      <Providers>
        <FormulationEditorModal isOpen onClose={() => {}} recipe={null} />
      </Providers>
    );
    await settle();
    return { w, glass };
  }

  it('defaults F1 from the grade filler, calculates F2 and every line, and keeps F2 read-only', async () => {
    const { w, glass } = await openEditor();

    // grade filler 30 % -> default F1 = 70, F2 = 30
    const f1 = screen.getByLabelText('F1 %') as HTMLInputElement;
    const f2 = screen.getByLabelText('F2 %') as HTMLInputElement;
    expect(f1.value).toBe('70');
    expect(f2.value).toBe('30');
    expect(f2.readOnly || f2.disabled).toBe(true); // F2 can never be typed

    // glass fibre dropdown lists only glass fibre items
    const glassSelect = screen.getByLabelText('Glass fibre item') as HTMLSelectElement;
    expect(Array.from(glassSelect.options).map((o) => o.value).filter(Boolean)).toEqual([glass.id]);
    fireEvent.change(glassSelect, { target: { value: glass.id } });

    // one raw material line with 100 % of F1; the glass fibre item is not offered as an F1 line
    expect(listedItems(1)).not.toContain(itemText(glass));
    chooseItem(1, itemText(w.lldpe));
    fireEvent.change(screen.getByLabelText('Line 1 % of F1'), { target: { value: '100' } });

    expect((screen.getByTestId('line-0-total') as HTMLInputElement).value).toBe('70.000');
    expect(screen.getByTestId('glass-total').textContent).toBe('30.000');
    expect(screen.getByTestId('bar-total').textContent).toBe('100.000');

    // changing F1 recalculates everything immediately (no save needed)
    fireEvent.change(f1, { target: { value: '93' } });
    expect((screen.getByLabelText('F2 %') as HTMLInputElement).value).toBe('7');
    expect((screen.getByTestId('line-0-total') as HTMLInputElement).value).toBe('93.000');
    expect(screen.getByTestId('glass-total').textContent).toBe('7.000');
    expect(screen.getByTestId('bar-f1-of-f1').textContent).toBe('100.000');

    // the glass line is fixed: no delete button on it
    const glassRow = screen.getByTestId('glass-line');
    expect(within(glassRow).queryByTitle('Remove this line')).toBeNull();
  });

  it('Percentage of Batch can be typed (it becomes the line % of F1) and Recipe Quantity follows', async () => {
    const { w, glass } = await openEditor();
    fireEvent.change(screen.getByLabelText('Base Batch Quantity'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Glass fibre item'), { target: { value: glass.id } });
    chooseItem(1, itemText(w.lldpe));
    const pctBatch = screen.getByLabelText('Line 1 Percentage of Batch') as HTMLInputElement;

    // F1 = 70 (grade filler 30): typing 35 % of the batch means 50 % of F1
    fireEvent.change(pctBatch, { target: { value: '35' } });
    expect((screen.getByLabelText('Line 1 % of F1') as HTMLInputElement).value).toBe('50');
    expect(screen.getByTestId('bar-f1-of-f1').textContent).toBe('50.000');
    // Recipe Quantity (kg per 50 kg batch) = 35 % x 50 = 17.5
    const row = screen.getByTestId('formulation-lines').querySelectorAll('tbody tr')[0];
    expect(row.textContent).toContain('17.500');

    // typing % of F1 still works, and the Percentage of Batch follows
    fireEvent.change(screen.getByLabelText('Line 1 % of F1'), { target: { value: '100' } });
    expect((screen.getByTestId('line-0-total') as HTMLInputElement).value).toBe('70.000');

    // with no F1 % there is nothing to work back from, so the box is locked
    fireEvent.change(screen.getByLabelText('F1 %'), { target: { value: '' } });
    expect((screen.getByLabelText('Line 1 Percentage of Batch') as HTMLInputElement).disabled).toBe(true);
  });

  it('a typed Percentage of Batch stays as typed after leaving the box (0.2 does not become 0.201)', async () => {
    const { w, glass } = await openEditor();
    fireEvent.change(screen.getByLabelText('Base Batch Quantity'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Glass fibre item'), { target: { value: glass.id } });
    fireEvent.change(screen.getByLabelText('F1 %'), { target: { value: '95' } });
    chooseItem(1, itemText(w.lldpe));
    const pctBatch = screen.getByLabelText('Line 1 Percentage of Batch') as HTMLInputElement;
    fireEvent.change(pctBatch, { target: { value: '0.2' } });
    fireEvent.blur(pctBatch);
    fireEvent.focus(screen.getByLabelText('Line 1 % of F1'));
    expect(pctBatch.value).toBe('0.2');

    // changing % of F1 (or F1 %) goes back to the calculated value
    fireEvent.change(screen.getByLabelText('Line 1 % of F1'), { target: { value: '10' } });
    expect(pctBatch.value).toBe('9.500');
  });

  it('a line can be put on F2: that material becomes the glass and takes the whole F2 %', async () => {
    const { w } = await openEditor();
    fireEvent.change(screen.getByLabelText('Base Batch Quantity'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Glass fibre item'), { target: { value: '' } });
    chooseItem(1, itemText(w.lldpe));
    fireEvent.change(screen.getByLabelText('Line 1 % of F1'), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: /add row/i }));

    // a material that is NOT ticked as Glass Fibre can be put on F2
    const otherText = listedItems(2).find((text) => text !== itemText(w.lldpe))!;
    chooseItem(2, otherText);
    fireEvent.change(screen.getByLabelText('Line 2 Feeder'), { target: { value: 'F2' } });

    expect((screen.getByLabelText('Line 2 Feeder') as HTMLSelectElement).value).toBe('F2');
    expect((screen.getByLabelText('Line 2 % of F1') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId('line-1-total') as HTMLInputElement).value).toBe('30.000'); // F1 = 70, so F2 = 30
    const glassField = screen.getByLabelText('Glass fibre item') as HTMLSelectElement;
    expect(glassField.selectedOptions[0].textContent).toBe(otherText);
    expect(screen.queryByTestId('glass-line')).toBeNull(); // not shown twice
    // only one line can be on F2
    const first = screen.getByLabelText('Line 1 Feeder') as HTMLSelectElement;
    expect(Array.from(first.options).find((o) => o.value === 'F2')!.disabled).toBe(true);
    expect(screen.queryByText(/not marked as a Glass Fibre item/i)).toBeNull();
    expect(screen.queryByText(/select the glass fibre item for f2/i)).toBeNull();
    expect(screen.getByTestId('bar-f1-of-f1').textContent).toBe('100.000');

    // back to F1 returns the separate glass line
    fireEvent.change(screen.getByLabelText('Line 2 Feeder'), { target: { value: 'F1' } });
    expect(screen.getByTestId('glass-line')).toBeTruthy();
    expect((screen.getByLabelText('Glass fibre item') as HTMLSelectElement).value).toBe('');
  });

  it('a new line starts empty (no 0.000) and the mouse wheel does not change a number box', async () => {
    const { w } = await openEditor();
    chooseItem(1, itemText(w.lldpe));
    expect((screen.getByLabelText('Line 1 Percentage of Batch') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Line 1 % of F1') as HTMLInputElement).value).toBe('');

    const f1Box = screen.getByLabelText('Line 1 % of F1') as HTMLInputElement;
    f1Box.focus();
    expect(document.activeElement).toBe(f1Box);
    fireEvent.wheel(f1Box, { deltaY: 100 });
    expect(document.activeElement).not.toBe(f1Box); // the wheel takes focus away, so the browser cannot change the number
    expect(f1Box.value).toBe('');
  });

  it('Base Batch Quantity starts empty and is required; Std output and Expected yield are not on the recipe form', async () => {
    const { w, glass } = await openEditor();
    expect((screen.getByLabelText('Base Batch Quantity') as HTMLInputElement).value).toBe('');
    expect(screen.queryByLabelText('Std output')).toBeNull();
    expect(screen.queryByLabelText('Expected yield %')).toBeNull();

    // a complete recipe except the batch quantity cannot be saved, and says why
    fireEvent.change(screen.getByLabelText('Glass fibre item'), { target: { value: glass.id } });
    chooseItem(1, itemText(w.lldpe));
    fireEvent.change(screen.getByLabelText('Line 1 % of F1'), { target: { value: '100' } });
    expect(screen.getByTestId('formulation-errors').textContent).toMatch(/Enter the Base Batch Quantity/);
    expect((screen.getByRole('button', { name: /Save as Draft/ }) as HTMLButtonElement).disabled).toBe(true);
    // no kg is shown until a batch size exists
    expect(screen.getByTestId('formulation-lines').querySelectorAll('tbody tr')[0].textContent).not.toMatch(/d+.d{3}s*KG/);

    // Std output and Expected yield stay optional: with only the batch quantity the Save button works
    fireEvent.change(screen.getByLabelText('Base Batch Quantity'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Reason for change'), { target: { value: 'First formulation' } });
    expect((screen.getByRole('button', { name: /Save as Draft/ }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('F1 = 100 shows "No glass in this grade" and a zero glass line; F1 outside 0..100 blocks saving', async () => {
    await openEditor();
    const f1 = screen.getByLabelText('F1 %');
    fireEvent.change(f1, { target: { value: '100' } });
    expect(screen.getByTestId('no-glass-note').textContent).toMatch(/No glass in this grade/);
    expect(screen.getByTestId('bar-f2-total').textContent).toBe('0.000');

    fireEvent.change(f1, { target: { value: '101' } });
    expect(screen.getByTestId('formulation-errors').textContent).toMatch(/F1 % must be between 0 and 100/);
    expect((screen.getByRole('button', { name: /Save as Draft/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the V-03 error while % of F1 does not add up to 100.000 and saves a Draft', async () => {
    const { w, glass } = await openEditor();
    fireEvent.change(screen.getByLabelText('Base Batch Quantity'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Glass fibre item'), { target: { value: glass.id } });
    chooseItem(1, itemText(w.lldpe));
    fireEvent.change(screen.getByLabelText('Line 1 % of F1'), { target: { value: '99.5' } });
    expect(screen.getByTestId('formulation-errors').textContent).toMatch(/RM % of F1 totals 99.5. It must be 100.000./);
    // a Draft can still be saved with this warning
    fireEvent.change(screen.getByLabelText('Reason for change'), { target: { value: 'Move to F1/F2' } });
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/ }));
    await settle();
    expect(screen.getAllByText(/saved as Draft/i).length).toBeGreaterThan(0);
  });
});

describe('Raw Materials list: Lot No', () => {
  it('shows one row per lot: a new receipt adds a row and keeps the older lot', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    for (const [invoice, receivedQty] of [['INV-1', 100], ['INV-2', 40]] as const) {
      await sys.call((c) =>
        c.createRawMaterialReceipt({ supplierName: 'ABC', supplierInvoiceNo: invoice, status: 'Approved', items: [{ rawMaterialId: w.lldpe.id, receivedQty }] })
      );
    }
    sys.hook.unmount();
    render(
      <Providers>
        <RawMaterialListView />
      </Providers>
    );
    await settle();
    fireEvent.change(screen.getByPlaceholderText('Search material name or RM code...'), { target: { value: w.lldpe.code } });
    const rowOf = (lot: string) => screen.getByText(lot).closest('tr')!.textContent;
    expect(rowOf('Without Lot')).toContain(w.lldpe.code); // the opening stock
    expect(rowOf('LOT-001')).toContain('100');
    expect(rowOf('LOT-002')).toContain('40');
    // newest lot first, the stock without a lot last
    const shownLots = screen.getAllByText(/^(LOT-\d+|Without Lot)$/).map((cell) => cell.textContent);
    expect(shownLots).toEqual(['LOT-002', 'LOT-001', 'Without Lot']);
  });

  it('shows the lot of a receipt (the system Lot No)', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    await sys.call((c) =>
      c.createRawMaterialReceipt({
        supplierName: 'ABC',
        supplierInvoiceNo: 'INV-1',
        status: 'Approved',
        items: [{ rawMaterialId: w.lldpe.id, receivedQty: 100, supplierLotNo: 'LOT-777' }]
      })
    );
    sys.hook.unmount();
    render(
      <Providers>
        <RawMaterialListView />
      </Providers>
    );
    await settle();
    expect(screen.getAllByText('Lot No').length).toBeGreaterThan(0);
    expect(screen.getAllByText('LOT-001').length).toBeGreaterThan(0); // the system Lot No, not the supplier's
  });
});

describe('Supplier drawer: Material Categories Supplied', () => {
  it('picks categories, then their materials, from Master Data and submits both', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    await sys.call((c) => c.saveRmCategory({ name: 'Masterbatch' }));
    const mbCat = sys.erp().rmCategories.find((c) => c.name === 'Masterbatch')!;
    await sys.call((c) => c.createRawMaterials({ categoryId: mbCat.id, unitId: w.unit('KG'), reorderLevel: 10, names: ['Blue MB'] }));
    sys.hook.unmount();
    const onSubmit = vi.fn(() => ({ success: true, message: 'ok' }));
    render(
      <Providers>
        <SupplierDrawer isOpen onClose={() => {}} supplierToEdit={null} onSubmit={onSubmit} />
      </Providers>
    );
    await settle();
    const names = () => screen.getByLabelText('Material Names Supplied') as HTMLInputElement;
    const categories = screen.getByLabelText('Material Categories Supplied');
    expect(names().disabled).toBe(true);

    fireEvent.focus(categories);
    fireEvent.click(screen.getByRole('option', { name: 'Masterbatch' }));
    fireEvent.mouseDown(document.body);
    expect(names().disabled).toBe(false);

    // only the materials of the chosen category are offered
    fireEvent.focus(names());
    expect(screen.getAllByRole('option').filter((o) => o.closest('[data-testid="supplier-materials"]'))).toHaveLength(1);
    fireEvent.click(screen.getByRole('option', { name: /Blue MB/ }));

    fireEvent.change(screen.getByPlaceholderText('e.g. Reliance Industries Ltd'), { target: { value: 'ABC Polymers' } });
    fireEvent.change(screen.getByPlaceholderText('e.g. Rajesh Varma'), { target: { value: 'Ravi Shah' } });
    fireEvent.change(screen.getByPlaceholderText('10-digit mobile'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Supplier/ }));
    const sent = (onSubmit.mock.calls[0] as any)[0];
    expect(sent.materialCategoryIds).toEqual([mbCat.id]);
    expect(sent.materialIds).toHaveLength(1);

    // removing the category also removes its material
    fireEvent.click(screen.getByRole('button', { name: 'Remove Masterbatch' }));
    fireEvent.click(screen.getByRole('button', { name: /Save Supplier/ }));
    expect((onSubmit.mock.calls[1] as any)[0].materialIds).toEqual([]);
  });
});

describe('Customer drawer: additional contacts and locations', () => {
  it('adds and removes extra contact / location rows', async () => {
    const sys = bootstrap('Admin');
    sys.hook.unmount();
    render(
      <Providers>
        <CustomerDrawer isOpen onClose={() => {}} customerToEdit={null} onSubmit={() => ({ success: true, message: 'ok' })} />
      </Providers>
    );
    await settle();
    // each button sits in its own section, and its rows open there
    const contacts = screen.getByTestId('customer-contacts');
    const locations = screen.getByTestId('customer-locations');
    expect(contacts.textContent).toMatch(/Primary Contact/);
    expect(locations.textContent).toMatch(/Address & Location/);
    expect(screen.getAllByRole('button', { name: /Add Contact/ })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Add Location/ })).toHaveLength(1);
    fireEvent.click(within(contacts).getByRole('button', { name: /Add Contact/ }));
    fireEvent.click(within(locations).getByRole('button', { name: /Add Location/ }));
    expect(within(contacts).getByLabelText('Additional contact 1 name')).toBeTruthy();
    expect(within(locations).getByLabelText('Additional location 1 name')).toBeTruthy();
    fireEvent.click(within(contacts).getByTitle('Remove this contact'));
    expect(within(contacts).queryByLabelText('Additional contact 1 name')).toBeNull();
    expect(within(locations).getByLabelText('Additional location 1 name')).toBeTruthy();
  });
});

describe('Receipt drawer: materials come from Supplier Management', () => {
  const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
  const rowSelect = (n = 1) => field(`Row ${n} Raw Material`);
  const rootOf = (el: HTMLElement) => el.closest('[data-searchable-select]') as HTMLElement;
  // opens a dropdown, reads or clicks its option buttons, then closes it again
  const withList = <R,>(el: HTMLInputElement, run: (items: HTMLButtonElement[]) => R): R => {
    fireEvent.focus(el);
    const list = rootOf(el).querySelector('.touch-scroll') as HTMLElement;
    const result = run(Array.from(list.querySelectorAll('button')));
    fireEvent.mouseDown(document.body);
    return result;
  };
  const listed = (el: HTMLInputElement) => withList(el, (items) => items.map((b) => b.textContent!));
  const choose = (el: HTMLInputElement, text: string) =>
    withList(el, (items) => fireEvent.click(items.find((b) => b.textContent === text)!));
  const clear = (el: HTMLInputElement) => fireEvent.click(within(rootOf(el)).getByTitle('Clear selection'));
  const supplierField = () =>
    screen.getByPlaceholderText(/Search or select supplier|ABC Names|DEF Both|XYZ Categories|Open Vendor/) as HTMLInputElement;
  const offered = (n = 1) =>
    listed(rowSelect(n))
      .map((text) => text.split(' - ').slice(1).join(' - '))
      .sort();
  const pickSupplier = (name: string) => {
    fireEvent.focus(screen.getByPlaceholderText(/Search or select supplier|ABC Names|DEF Both|XYZ Categories|Open Vendor/));
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent!.startsWith(name))!);
  };

  it('each row has its own category; it never disagrees with the row material', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    await sys.call((c) => c.saveRmCategory({ name: 'Masterbatch' }));
    const mbCat = sys.erp().rmCategories.find((c) => c.name === 'Masterbatch')!;
    await sys.call((c) => c.createRawMaterials({ categoryId: mbCat.id, unitId: w.unit('KG'), reorderLevel: 10, names: ['Blue MB'] }));
    const blue = sys.erp().rawMaterials.find((m) => m.name === 'Blue MB')!;
    await sys.call((c) =>
      c.createSupplier({
        contactPerson: 'Ravi Shah', mobile: '9876543210', name: 'ABC Names',
        materialCategoryIds: [w.rmCat, mbCat.id], materialIds: [blue.id, w.lldpe.id]
      })
    );
    sys.hook.unmount();
    render(
      <Providers>
        <ReceiptDrawer isOpen onClose={() => {}} />
      </Providers>
    );
    await settle();

    const category = (n: number) => field(`Row ${n} Category`);
    const mat = (m: { code: string; name: string }) => `${m.code} - ${m.name}`;
    const rmCatName = sys.erp().rmCategories.find((c) => c.id === w.rmCat)!.name;
    const qty = () => document.querySelectorAll('input[placeholder="0.000"]') as NodeListOf<HTMLInputElement>;
    expect(screen.queryByLabelText('Material Category')).toBeNull(); // no header category any more
    expect(category(1).disabled).toBe(true);
    pickSupplier('ABC Names');

    // choosing a material first fills the category of that row
    choose(rowSelect(1), mat(blue));
    expect(category(1).value).toBe(mbCat.name);
    fireEvent.change(qty()[0], { target: { value: '90' } });

    // a second row picks another category without touching the first
    fireEvent.click(screen.getByRole('button', { name: /Add Row/ }));
    choose(category(2), rmCatName);
    expect(offered(2)).not.toContain('Blue MB');
    expect(rowSelect(1).value).toBe(mat(blue));
    choose(rowSelect(2), mat(w.lldpe));
    fireEvent.change(qty()[1], { target: { value: '500' } });

    // "All categories" keeps the material; another category empties that row only
    clear(category(1));
    expect(rowSelect(1).value).toBe(mat(blue));
    choose(category(1), rmCatName);
    expect(rowSelect(1).value).toBe('');
    expect(qty()[0].value).toBe('');
    expect(rowSelect(2).value).toBe(mat(w.lldpe));
    expect(qty()[1].value).toBe('500');
  });

  it('offers nothing before a supplier, then only what that supplier supplies', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    await sys.call((c) => c.saveRmCategory({ name: 'Masterbatch' }));
    const mbCat = sys.erp().rmCategories.find((c) => c.name === 'Masterbatch')!;
    await sys.call((c) =>
      c.createRawMaterials({ categoryId: mbCat.id, unitId: w.unit('KG'), reorderLevel: 10, names: ['Blue MB', 'Red MB'] })
    );
    const blue = sys.erp().rawMaterials.find((m) => m.name === 'Blue MB')!;
    const vendor = { contactPerson: 'Ravi Shah', mobile: '9876543210' };
    await sys.call((c) => c.createSupplier({ ...vendor, name: 'ABC Names', materialCategoryIds: [mbCat.id], materialIds: [blue.id] }));
    await sys.call((c) => c.createSupplier({ ...vendor, name: 'XYZ Categories', materialCategoryIds: [mbCat.id] }));
    await sys.call((c) => c.createSupplier({ ...vendor, name: 'Open Vendor' }));
    const red = sys.erp().rawMaterials.find((m) => m.name === 'Red MB')!;
    await sys.call((c) => c.createSupplier({ ...vendor, name: 'DEF Both', materialCategoryIds: [mbCat.id], materialIds: [blue.id, red.id] }));
    sys.hook.unmount();
    render(
      <Providers>
        <ReceiptDrawer isOpen onClose={() => {}} />
      </Providers>
    );
    await settle();

    // nothing is chosen or offered before the supplier
    expect(rowSelect().disabled).toBe(true);
    expect(rowSelect().value).toBe('');

    // material names set on the supplier: only those
    pickSupplier('ABC Names');
    expect(rowSelect().disabled).toBe(false);
    expect(offered()).toEqual(['Blue MB']);
    const blueText = `${blue.code} - ${blue.name}`;
    choose(rowSelect(), blueText);
    expect(rowSelect().value).toBe(blueText);

    // a new row starts empty
    fireEvent.click(screen.getByRole('button', { name: /Add Row/ }));
    expect(rowSelect(2).value).toBe('');

    // a material the next supplier also supplies stays chosen
    clear(supplierField());
    expect(rowSelect().value).toBe(blueText);
    pickSupplier('DEF Both');
    expect(offered()).toEqual(['Blue MB', 'Red MB']);
    expect(rowSelect().value).toBe(blueText);

    // only categories set, no material names: nothing is offered and the row is emptied
    clear(supplierField());
    pickSupplier('XYZ Categories');
    expect(offered()).toEqual([]);
    expect(rowSelect().value).toBe('');
    expect(screen.getAllByText(/No materials set for this supplier/).length).toBeGreaterThan(0);

    // nothing set at all: no materials and no categories
    clear(supplierField());
    pickSupplier('Open Vendor');
    expect(offered()).toEqual([]);
    expect(listed(field('Row 1 Category'))).toEqual([]);
  });
});

describe('Batch form: Totals Summary under the raw material list', () => {
  it('shows F1 / F2 output from the typed Std output, using the formulation percentages', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    await sys.call((c) =>
      c.createRawMaterial({ name: 'Glass Fibre T', categoryId: w.rmCat, unitId: w.unit('KG'), reorderLevel: 1, openingStock: 1000, itemType: 'GLASS_FIBRE' })
    );
    const glass = sys.erp().rawMaterials.find((m) => m.name === 'Glass Fibre T')!;
    await sys.call((c) =>
      c.createFormulation({
        gradeId: w.grade.id, f1Pct: 93, glassItemId: glass.id, stdBatchKg: 1, reasonForChange: 'test',
        lines: [{ rawMaterialId: w.lldpe.id, pctOfF1: 100 }]
      })
    );
    const draft = sys.erp().recipes.find((r) => r.formulaType === 'F1F2')!;
    await sys.call((c) => c.approveFormulation(draft.id));
    sys.hook.unmount();
    render(
      <Providers>
        <BatchDrawer isOpen onClose={() => {}} batch={null} preselectedGradeId={w.grade.id} />
      </Providers>
    );
    await settle();
    fireEvent.change(screen.getByPlaceholderText('e.g. 5000'), { target: { value: '50' } });
    // a new batch starts with Std output 250 and Batch Size 50
    expect((screen.getByLabelText('Std output (kg/hr)') as HTMLInputElement).value).toBe('250');
    expect((screen.getByLabelText('Batch Size') as HTMLInputElement).value).toBe('50');
    fireEvent.change(screen.getByLabelText('Std output (kg/hr)'), { target: { value: '' } });
    expect(screen.getByTestId('batch-totals').textContent).toMatch(/Enter Std output/);
    fireEvent.change(screen.getByLabelText('Std output (kg/hr)'), { target: { value: '250' } });
    expect(screen.getByTestId('batch-total-F1').textContent).toContain('232.5 kg/hr');
    expect(screen.getByTestId('batch-total-F2').textContent).toContain('17.5 kg/hr');
    expect(screen.getByTestId('batch-total-all').textContent).toContain('250 kg/hr');
    expect(screen.getByTestId('batch-total-F1').textContent).toContain('3.875 kg/min');
    expect(screen.getByTestId('batch-total-F2').textContent).toContain('0.292 kg/min');
    expect(screen.getByTestId('batch-total-all').textContent).toContain('4.167 kg/min');
  });
});

describe('Batch form: F1 % comes from the recipe and can be changed', () => {
  async function setup() {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    await sys.call((c) =>
      c.createRawMaterial({ name: 'Glass Fibre B', categoryId: w.rmCat, unitId: w.unit('KG'), reorderLevel: 1, openingStock: 100000, itemType: 'GLASS_FIBRE' })
    );
    const glass = sys.erp().rawMaterials.find((m) => m.name === 'Glass Fibre B')!;
    await sys.call((c) =>
      c.createFormulation({
        gradeId: w.grade.id, f1Pct: 93, glassItemId: glass.id, stdBatchKg: 1, reasonForChange: 'test',
        lines: [{ rawMaterialId: w.lldpe.id, pctOfF1: 100 }]
      })
    );
    const draft = sys.erp().recipes.find((r) => r.formulaType === 'F1F2')!;
    await sys.call((c) => c.approveFormulation(draft.id));
    return { sys, w, glass, recipeId: draft.id };
  }

  it('recalculates F2, the material quantities and the totals when F1 is changed', async () => {
    const { sys, w } = await setup();
    sys.hook.unmount();
    render(
      <Providers>
        <BatchDrawer isOpen onClose={() => {}} batch={null} preselectedGradeId={w.grade.id} />
      </Providers>
    );
    await settle();
    fireEvent.change(screen.getByPlaceholderText('e.g. 5000'), { target: { value: '100' } });
    const f1 = screen.getByLabelText('Batch F1 %') as HTMLInputElement;
    const f2 = screen.getByLabelText('Batch F2 %') as HTMLInputElement;
    expect([f1.value, f2.value]).toEqual(['93', '7']);
    expect(screen.getByTestId('batch-total-F1').textContent).toContain('93 KG');

    fireEvent.change(f1, { target: { value: '90' } });
    expect(f2.value).toBe('10');
    expect(screen.getByTestId('batch-total-F1').textContent).toContain('90 KG');
    expect(screen.getByTestId('batch-total-F2').textContent).toContain('10 KG');

    fireEvent.change(f1, { target: { value: '120' } });
    expect(screen.getAllByText('F1 % must be between 0 and 100.').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('batch-totals')).toBeNull(); // no quantities for an unusable F1 %
  });

  it('saves the batch with the changed F1 %, and leaves the recipe and unchanged batches as before', async () => {
    const { sys, w, glass, recipeId } = await setup();
    const base = { batchType: 'Main' as const, gradeId: w.grade.id, requiredQuantity: 100, status: 'Draft' as const };
    await sys.call((c) => c.createBatch({ ...base }));
    const plain = sys.erp().batches[0];
    expect('f1Pct' in plain).toBe(false);
    expect(plain.rawMaterials.find((r) => r.rawMaterialId === glass.id)!.finalRequiredQty).toBe(7);

    await sys.call((c) => c.createBatch({ ...base, f1Pct: 90 }));
    const changed = sys.erp().batches.find((b) => b.id !== plain.id)!;
    expect(changed.f1Pct).toBe(90);
    expect(changed.rawMaterials.find((r) => r.rawMaterialId === glass.id)!.finalRequiredQty).toBe(10);
    expect(changed.rawMaterials.find((r) => r.rawMaterialId === w.lldpe.id)!.finalRequiredQty).toBe(90);
    expect(sys.erp().recipes.find((r) => r.id === recipeId)!.f1Pct).toBe(93);
  });
});
