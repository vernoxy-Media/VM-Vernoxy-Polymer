import { describe, it, expect } from 'vitest';
import { fetchAllRows, fetchAllRowsByIds, sortByTime, ID_CHUNK_SIZE } from '../services/api/fetchAllRows';

type Row = { id: string; parent: string; at: string };

/**
 * A table that never returns more than `cap` rows in one request, like the database's own row limit.
 * Without order() the rows come in the order they were saved, which is NOT id order here.
 */
const table = (total: number, cap: number, { withCount = true, parents = 1 } = {}) => {
  const rows: Row[] = Array.from({ length: total }, (_, i) => ({
    id: `row-${String((i * 7919) % 100003).padStart(6, '0')}`,
    parent: `p${i % parents}`,
    at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString()
  }));
  const stats = { requests: 0, largestIdList: 0 };
  const makeQuery = (idList?: string[]) => {
    let after = '';
    let limit = Infinity;
    let order: { col: keyof Row; ascending: boolean } | null = null;
    const q: any = {
      order: (col: keyof Row, o: { ascending: boolean }) => ((order = { col, ascending: o.ascending }), q),
      limit: (n: number) => ((limit = n), q),
      gt: (_col: string, val: string) => ((after = val), q),
      then: (resolve: any, reject: any) => {
        stats.requests++;
        stats.largestIdList = Math.max(stats.largestIdList, idList?.length || 0);
        const matching = rows.filter((r) => r.id > after && (!idList || idList.includes(r.parent)));
        if (order) {
          const { col, ascending } = order;
          matching.sort((a, b) => a[col].localeCompare(b[col]) * (ascending ? 1 : -1));
        }
        return Promise.resolve({
          data: matching.slice(0, Math.min(limit, cap)),
          error: null,
          count: withCount ? matching.length : null
        }).then(resolve, reject);
      }
    };
    return q;
  };
  return { rows, stats, makeQuery };
};
const sortedIds = (rows: Row[] | null) => (rows || []).map((r) => r.id).sort();

describe('reading more rows than one request returns', () => {
  it('when everything fits: one request, in the same order as the plain query', async () => {
    for (const total of [0, 94]) {
      const t = table(total, 1000);
      expect((await fetchAllRows<Row>(() => t.makeQuery())).data).toEqual(t.rows);
      expect(t.stats.requests).toBe(1);
    }
  });

  it('gets all 1,070 rows when one request gives at most 1,000, still newest first', async () => {
    const t = table(1070, 1000);
    const { data } = await fetchAllRows<Row>(() => t.makeQuery(), { column: 'at', ascending: false });
    expect(data).toEqual([...t.rows].reverse());
    expect(t.stats.requests).toBe(3); // the plain query, then two pages
  });

  it('gets all rows when the database limit is smaller than the page asked for, with or without a count', async () => {
    for (const withCount of [true, false]) {
      const t = table(1070, 500, { withCount });
      expect(sortedIds((await fetchAllRows<Row>(() => t.makeQuery())).data)).toEqual(sortedIds(t.rows));
    }
  });

  it('sends many parent ids in groups and returns every child row, in time order', async () => {
    const t = table(1500, 1000, { parents: 250 });
    const parentIds = Array.from({ length: 250 }, (_, i) => `p${i}`);
    const { data } = await fetchAllRowsByIds<Row>(parentIds, (group) => t.makeQuery(group), { column: 'at', ascending: true });
    expect(data).toEqual(t.rows);
    expect(t.stats.largestIdList).toBe(ID_CHUNK_SIZE);
    expect(t.stats.requests).toBe(3);
  });

  it('makes no request when there are no parents', async () => {
    const t = table(5, 1000);
    expect(await fetchAllRowsByIds([], (group) => t.makeQuery(group))).toEqual({ data: [], error: null });
    expect(t.stats.requests).toBe(0);
  });

  it('a failing page fails the whole read, never returning only part of it', async () => {
    let request = 0;
    const q: any = {
      order: () => q,
      limit: () => q,
      gt: () => q,
      then: (r: any) =>
        r(++request === 1 ? { data: [{ id: 'a' }], error: null, count: 2 } : { data: null, error: { message: 'boom' } })
    };
    expect(await fetchAllRows(() => q)).toEqual({ data: null, error: { message: 'boom' } });
  });

  it('sorts by time down to microseconds, in either direction', () => {
    const rows = [
      { id: 'a', at: '2026-11-30T06:54:38.500002+00:00' },
      { id: 'b', at: '2026-11-30T06:54:38.500001+00:00' },
      { id: 'c', at: '2026-11-30T06:54:38+00:00' }
    ];
    expect(sortByTime(rows, { column: 'at', ascending: true }).map((r) => r.id)).toEqual(['c', 'b', 'a']);
    expect(sortByTime(rows, { column: 'at', ascending: false }).map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });
});
