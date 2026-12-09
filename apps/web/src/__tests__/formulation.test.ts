import { feederOutput } from '../lib/formulation';
import { recipeFromText, feederOf, shownValue } from '../lib/formulation';
import { describe, it, expect } from 'vitest';
import {
  calculateFormulation,
  validateFormulation,
  convertLegacyToF1F2,
  defaultF1Pct,
  f1PrefillText,
  formulaNoFor,
  legacyStatusOf,
  FormulationMaterialInfo
} from '../lib/formulation';
import { nextBatchNo, formatBatchNo, batchDatePart } from '../lib/batchNumber';
import { latestLotByMaterial } from '../lib/lotNumbers';
import { cleanContacts, cleanLocations, validateContacts, validateLocations } from '../lib/customerExtras';
import type { RawMaterialReceipt } from '../types';

// 3PRF3B, 50 kg batch (CR section 4.1)
const RF3B = [
  { itemId: '3006', pctOfF1: 17.849 },
  { itemId: '1126', pctOfF1: 27.957 },
  { itemId: '500', pctOfF1: 12.688 },
  { itemId: '1400', pctOfF1: 35.484 },
  { itemId: 'AB-1', pctOfF1: 3.011 },
  { itemId: 'CN-1', pctOfF1: 0.645 },
  { itemId: 'BKMB', pctOfF1: 2.151 },
  { itemId: 'MS', pctOfF1: 0.215 }
];
const line = (c: ReturnType<typeof calculateFormulation>, id: string) => c.lines.find((l) => l.itemId === id)!;

describe('Formulation F1/F2 calculation (CR tests T-01 .. T-11)', () => {
  it('T-01: F1 = 93 gives F2 = 7 and the document figures', () => {
    const c = calculateFormulation(RF3B, 93, 50, 'GLASS');
    expect(c.f2Pct).toBe(7);
    expect(c.sumPctOfF1).toBe(100);
    expect(line(c, '3006').pctOfTotal.toFixed(3)).toBe('16.600');
    expect(line(c, '3006').qtyPerKg.toFixed(4)).toBe('0.1660');
    expect(line(c, '3006').kgPerBatch).toBe(8.3);
    expect(line(c, '1126').kgPerBatch).toBe(13);
    expect(line(c, '1400').kgPerBatch).toBe(16.5);
    expect(line(c, 'GLASS').pctOfTotal).toBe(7);
    expect(line(c, 'GLASS').qtyPerKg).toBe(0.07);
    expect(line(c, 'GLASS').kgPerBatch).toBe(3.5);
    expect(c.totalKgPerBatch).toBe(50);
  });

  it('T-02: F1 = 85 gives F2 = 15, glass 7.500 kg, 3006 = 7.586 kg and an exact 50.000 kg', () => {
    const c = calculateFormulation(RF3B, 85, 50, 'GLASS');
    expect(c.f2Pct).toBe(15);
    expect(line(c, 'GLASS').kgPerBatch).toBe(7.5);
    expect(line(c, '3006').kgPerBatch).toBe(7.586);
    expect(line(c, '1126').kgPerBatch).toBe(11.882);
    expect(c.totalKgPerBatch).toBe(50);
  });

  it('T-03: F1 = 100 gives F2 = 0 and a glass line of 0', () => {
    const c = calculateFormulation(RF3B, 100, 50, 'GLASS');
    expect(c.f2Pct).toBe(0);
    expect(c.noGlass).toBe(true);
    expect(line(c, 'GLASS').pctOfTotal).toBe(0);
    expect(line(c, 'GLASS').kgPerBatch).toBe(0);
    expect(c.totalKgPerBatch).toBe(50);
  });

  it('T-11: 3PPC03, F1 = 70 gives F2 = 30 and base resin 69.10% / 0.6910', () => {
    const c = calculateFormulation(
      [
        { itemId: 'RESIN', pctOfF1: 98.716 },
        { itemId: 'CA-1', pctOfF1: 1.141 },
        { itemId: '168', pctOfF1: 0.143 }
      ],
      70,
      50,
      'GLASS'
    );
    expect(c.f2Pct).toBe(30);
    expect(line(c, 'RESIN').pctOfTotal.toFixed(2)).toBe('69.10');
    expect(line(c, 'RESIN').qtyPerKg.toFixed(4)).toBe('0.6910');
    expect(line(c, 'GLASS').qtyPerKg).toBe(0.3);
  });

  it('keeps the glass line out when no glass item is chosen', () => {
    const c = calculateFormulation(RF3B, 93, 50);
    expect(c.lines.some((l) => l.feeder === 'F2')).toBe(false);
  });

  it('recalculates when F1 changes and the stored 50 kg basis scales with the batch size', () => {
    const a = calculateFormulation(RF3B, 93, 100, 'GLASS');
    expect(line(a, '3006').kgPerBatch).toBe(16.6);
    expect(a.totalKgPerBatch).toBe(100);
  });
});

describe('Formulation validation (CR section 5)', () => {
  const mats = new Map<string, FormulationMaterialInfo>([
    ['rm1', { name: 'RM-1', status: 'Active' }],
    ['rm2', { name: 'RM-2', status: 'Active' }],
    ['old', { name: 'RM-OLD', status: 'Inactive' }],
    ['glass', { name: 'Glass 3', status: 'Active', itemType: 'GLASS_FIBRE' }],
    ['plain', { name: 'Plain', status: 'Active' }]
  ]);
  const ok = {
    f1Pct: 93,
    glassItemId: 'glass',
    lines: [
      { rawMaterialId: 'rm1', pctOfF1: 60 },
      { rawMaterialId: 'rm2', pctOfF1: 40 }
    ],
    versionNo: 1
  };

  it('accepts a complete formulation', () => {
    const v = validateFormulation(ok, mats);
    expect(v.inputErrors).toEqual([]);
    expect(v.submitErrors).toEqual([]);
  });

  it('T-04 / V-01: F1 outside 0..100 is an input error', () => {
    expect(validateFormulation({ ...ok, f1Pct: 101 }, mats).inputErrors).toContain('F1 % must be between 0 and 100.');
    expect(validateFormulation({ ...ok, f1Pct: -1 }, mats).inputErrors).toContain('F1 % must be between 0 and 100.');
  });

  it('V-02: more than 3 decimals is rejected', () => {
    expect(validateFormulation({ ...ok, f1Pct: 93.1234 }, mats).inputErrors).toContain('Use up to 3 decimals.');
  });

  it('T-05 / V-03: % of F1 totalling 99.5 blocks Submit but not a Draft', () => {
    const v = validateFormulation({ ...ok, lines: [{ rawMaterialId: 'rm1', pctOfF1: 60 }, { rawMaterialId: 'rm2', pctOfF1: 39.5 }] }, mats);
    expect(v.submitErrors).toContain('RM % of F1 totals 99.5. It must be 100.000.');
    expect(v.inputErrors).toEqual([]);
  });

  it('V-03 tolerance: 100.0005 passes', () => {
    const v = validateFormulation({ ...ok, lines: [{ rawMaterialId: 'rm1', pctOfF1: 60.0005 }, { rawMaterialId: 'rm2', pctOfF1: 40 }] }, mats);
    expect(v.submitErrors.some((e) => e.startsWith('RM % of F1 totals'))).toBe(false);
  });

  it('T-07 / V-07: a glass fibre item cannot be an F1 line', () => {
    const v = validateFormulation({ ...ok, lines: [{ rawMaterialId: 'glass', pctOfF1: 100 }] }, mats);
    expect(v.inputErrors).toContain('Glass fibre can only be fed through F2.');
  });

  it('V-05: duplicate item is an input error', () => {
    const v = validateFormulation({ ...ok, lines: [{ rawMaterialId: 'rm1', pctOfF1: 50 }, { rawMaterialId: 'rm1', pctOfF1: 50 }] }, mats);
    expect(v.inputErrors).toContain('RM-1 is already in this recipe.');
  });

  it('V-04: a line needs an item and % of F1 > 0', () => {
    const v = validateFormulation({ ...ok, lines: [{ rawMaterialId: '', pctOfF1: 100 }] }, mats);
    expect(v.submitErrors).toContain('Line 1: select an item and enter % of F1.');
  });

  it('V-06: glass item is required when F2 > 0, but not when F1 = 100', () => {
    expect(validateFormulation({ ...ok, glassItemId: undefined }, mats).submitErrors).toContain('Select the glass fibre item for F2.');
    expect(validateFormulation({ ...ok, f1Pct: 100, glassItemId: undefined }, mats).submitErrors).not.toContain('Select the glass fibre item for F2.');
  });

  it('a material chosen as F2 does not need the Glass Fibre tick (choosing F2 makes it the glass)', () => {
    expect(validateFormulation({ ...ok, glassItemId: 'plain' }, mats).submitErrors.join(' ')).not.toMatch(/Glass Fibre item/);
  });

  it('V-08: an inactive item blocks Submit', () => {
    const v = validateFormulation({ ...ok, lines: [{ rawMaterialId: 'old', pctOfF1: 100 }] }, mats);
    expect(v.submitErrors).toContain('RM-OLD is inactive.');
  });

  it('V-10: reason for change is required from version 2', () => {
    expect(validateFormulation({ ...ok, versionNo: 2 }, mats).submitErrors).toContain('Enter the reason for change.');
    expect(validateFormulation({ ...ok, versionNo: 2, reasonForChange: 'Glass trim' }, mats).submitErrors).not.toContain('Enter the reason for change.');
  });

  it('V-11: F2 differing from the grade filler is only a warning', () => {
    const v = validateFormulation({ ...ok, fillerPercent: 30 }, mats);
    expect(v.warnings).toEqual(['Glass 7% differs from grade filler 30%.']);
    expect(v.submitErrors).toEqual([]);
    expect(validateFormulation({ ...ok, fillerPercent: 7 }, mats).warnings).toEqual([]);
  });
});

describe('Formulation helpers', () => {
  it('default F1 % = 100 - filler %, 100 when the grade has no filler', () => {
    expect(defaultF1Pct(30)).toBe(70);
    expect(defaultF1Pct(7)).toBe(93);
    expect(defaultF1Pct(undefined)).toBe(100);
    // the form pre-fills F1 % only when the grade has a Filler %; otherwise it stays blank for the user to type
    expect(f1PrefillText(30)).toBe('70');
    expect(f1PrefillText(0)).toBe('100');
    expect(f1PrefillText(undefined)).toBe('');
  });

  it('formula number and legacy status mapping', () => {
    expect(formulaNoFor('GR-001', 2)).toBe('FRM-GR-001-V02');
    expect(legacyStatusOf('DRAFT')).toBe('Draft');
    expect(legacyStatusOf('TRIAL')).toBe('Draft');
    expect(legacyStatusOf('APPROVED')).toBe('Active');
    expect(legacyStatusOf('OBSOLETE')).toBe('Inactive');
  });

  it('converts an existing recipe (% of batch) to % of F1 that adds up to exactly 100.000', () => {
    // CR 4.1: % of total 16.6 ... of a 93% recipe -> ÷ 93 × 100
    const conv = convertLegacyToF1F2([
      { rawMaterialId: 'a', percentOfBatch: 16.6 },
      { rawMaterialId: 'b', percentOfBatch: 26 },
      { rawMaterialId: 'c', percentOfBatch: 50.4 }
    ]);
    expect(conv.f1Pct).toBe(93);
    expect(conv.lines[0].pctOfF1).toBe(17.849);
    expect(conv.lines.reduce((s, l) => s + l.pctOfF1, 0)).toBeCloseTo(100, 6);
    // a full 100% recipe keeps F1 = 100 (no glass)
    expect(convertLegacyToF1F2([{ rawMaterialId: 'a', percentOfBatch: 60 }, { rawMaterialId: 'b', percentOfBatch: 40 }]).f1Pct).toBe(100);
  });
});

describe('Batch number MMDDYY/A/001', () => {
  it('formats the date part as MMDDYY', () => {
    expect(batchDatePart('2026-11-24')).toBe('112426');
    expect(batchDatePart('2026-01-05')).toBe('010526');
    expect(formatBatchNo('2026-11-24', 1)).toBe('112426/A/001');
  });

  it('starts at 001 and ignores the old BT- batches', () => {
    expect(nextBatchNo([], '2026-11-24')).toBe('112426/A/001');
    expect(nextBatchNo(['BT-001', 'BT-002'], '2026-11-24')).toBe('112426/A/001');
  });

  it('keeps counting across days (never resets daily)', () => {
    expect(nextBatchNo(['112426/A/001', '112426/A/002'], '2026-11-25')).toBe('112526/A/003');
  });

  it('continues after 999', () => {
    expect(nextBatchNo(['112426/A/999'], '2026-11-24')).toBe('112426/A/1000');
  });
});

describe('Latest lot number per material', () => {
  const rcpt = (no: string, status: RawMaterialReceipt['status'], at: string, lot?: string): RawMaterialReceipt => ({
    id: no,
    receiptNo: no,
    receiptDate: at.slice(0, 10),
    supplierName: 'S',
    supplierInvoiceNo: 'I',
    status,
    approvedAt: status === 'Approved' ? at : undefined,
    items: [{ id: no + 'i', rawMaterialId: 'rm1', rawMaterialCode: 'RM-001', rawMaterialName: 'x', unitId: 'u', unit: 'KG', receivedQty: 1, rejectedQty: 0, approvedQty: 1, supplierLotNo: lot }],
    createdBy: 'u',
    createdAt: at,
    lastUpdated: at
  });

  it('takes the lot of the newest approved receipt', () => {
    const m = latestLotByMaterial([rcpt('MR-1', 'Approved', '2026-11-01T10:00:00Z', 'LOT-A'), rcpt('MR-2', 'Approved', '2026-11-05T10:00:00Z', 'LOT-C')]);
    expect(m.get('rm1')).toBe('LOT-C');
  });

  it('ignores Draft and Cancelled receipts and rows without a lot', () => {
    const m = latestLotByMaterial([
      rcpt('MR-1', 'Approved', '2026-11-01T10:00:00Z', 'LOT-A'),
      rcpt('MR-2', 'Draft', '2026-11-05T10:00:00Z', 'LOT-D'),
      rcpt('MR-3', 'Cancelled', '2026-11-06T10:00:00Z', 'LOT-X'),
      rcpt('MR-4', 'Approved', '2026-11-07T10:00:00Z', undefined)
    ]);
    expect(m.get('rm1')).toBe('LOT-A');
    expect(latestLotByMaterial([]).size).toBe(0);
  });
});

describe('Customer additional contacts / locations', () => {
  it('drops blank rows and trims', () => {
    expect(cleanContacts([{ id: '1', name: '  ', mobile: '' }])).toEqual([]);
    expect(cleanContacts([{ id: '1', name: ' Ramesh ', mobile: '9876543210', email: '' }])).toEqual([{ id: '1', name: 'Ramesh', mobile: '9876543210' }]);
    expect(cleanLocations([{ id: '1', name: '', address: '' }])).toEqual([]);
  });

  it('validates contacts and locations', () => {
    expect(validateContacts([{ id: '1', name: 'Ramesh', mobile: '12345' }])).toMatch(/10-digit/);
    expect(validateContacts([{ id: '1', name: 'Ramesh', mobile: '9876543210', email: 'bad' }])).toMatch(/Email/);
    expect(validateContacts([{ id: '1', name: 'Ramesh', mobile: '9876543210' }])).toBeNull();
    expect(validateLocations([{ id: '1', name: 'Surat', address: 'ab' }])).toMatch(/Address/);
    expect(validateLocations([{ id: '1', name: 'Surat', address: 'Plot 4, GIDC', pincode: '12' }])).toMatch(/Pincode/);
    expect(validateLocations([{ id: '1', name: 'Surat', address: 'Plot 4, GIDC', pincode: '395001' }])).toBeNull();
  });
});

describe('Batch display lookups (feeder, Std output, Expected yield)', () => {
  const recipes = [
    { id: 'REC-001', items: [{ rawMaterialId: 'a' }] },
    { id: 'REC-0010', items: [{ rawMaterialId: 'a', feeder: 'F1' }, { rawMaterialId: 'g', feeder: 'F2' }] }
  ];
  it('finds exactly the recipe named in the batch formula text', () => {
    expect(recipeFromText(recipes, 'REC-001 (Version V1) - Active')?.id).toBe('REC-001');
    expect(recipeFromText(recipes, 'Copied from Active recipe (REC-0010 V2)')?.id).toBe('REC-0010');
    expect(recipeFromText(recipes, 'New formula')).toBeUndefined();
    expect(recipeFromText(recipes, undefined)).toBeUndefined();
  });
  it('shows F1 / F2 for a formulation and a dash otherwise', () => {
    expect(feederOf(recipes[1], 'a')).toBe('F1');
    expect(feederOf(recipes[1], 'g')).toBe('F2');
    expect(feederOf(recipes[0], 'a')).toBe('—');
    expect(feederOf(undefined, 'a')).toBe('—');
    expect(shownValue(undefined, '%')).toBe('—');
    expect(shownValue(0, '%')).toBe('0%');
    expect(shownValue(250)).toBe('250');
  });
});

describe('Batch totals: output per feeder', () => {
  it('is Std output x percentage / 100', () => {
    expect(feederOutput(250, 93)).toBe(232.5);
    expect(feederOutput(250, 7)).toBe(17.5);
    expect(feederOutput(250, 100)).toBe(250);
    expect(feederOutput(null, 93)).toBeNull();
    expect(feederOutput(-1, 93)).toBeNull();
  });
});
