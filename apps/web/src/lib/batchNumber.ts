// Batch number: MMDDYY/A/001  (example 112426/A/001 = 24 Nov 2026, first batch)
//   MMDDYY  date of the batch
//   A       fixed series letter
//   001     running sequence. It keeps counting and is NOT reset every day.
//
// Batches created before this format existed (BT-001, BT-002, ...) keep their numbers untouched and are
// ignored here, so the new sequence starts at 001.

export const BATCH_SERIES = 'A';

const NEW_FORMAT = /^\d{6}\/A\/(\d+)$/i;

/** 'YYYY-MM-DD' (or a Date) -> 'MMDDYY'. Falls back to today when the date is missing or invalid. */
export function batchDatePart(date?: string | Date): string {
  let y: number, m: number, d: number;
  const iso = typeof date === 'string' ? date.match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
  if (iso) {
    y = Number(iso[1]);
    m = Number(iso[2]);
    d = Number(iso[3]);
  } else {
    const dt = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();
    y = dt.getFullYear();
    m = dt.getMonth() + 1;
    d = dt.getDate();
  }
  return `${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}${String(y % 100).padStart(2, '0')}`;
}

export function formatBatchNo(date: string | Date | undefined, seq: number): string {
  return `${batchDatePart(date)}/${BATCH_SERIES}/${String(seq).padStart(3, '0')}`;
}

/** The next batch number: highest existing sequence + 1 (continuous across days). */
export function nextBatchNo(existingBatchNos: string[], date?: string | Date): string {
  let max = 0;
  for (const no of existingBatchNos) {
    const m = no.match(NEW_FORMAT);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && n > max) max = n;
    }
  }
  return formatBatchNo(date, max + 1);
}
