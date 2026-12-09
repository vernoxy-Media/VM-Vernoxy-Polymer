/** Rows asked for in one page. The database may give fewer (its own limit), which is handled below. */
export const PAGE_SIZE = 1000;
/** Parent ids sent in one request: a very long id list makes the request address too long to be accepted. */
export const ID_CHUNK_SIZE = 100;
const PARALLEL_CHUNKS = 4;

export interface TimeSort {
  column: string;
  ascending: boolean;
}

interface RowsResult<T> {
  data: T[] | null;
  error: any;
}

/**
 * A time as [milliseconds, digits below a millisecond]. The database keeps microseconds, which
 * Date.parse drops, so two rows saved in the same millisecond would otherwise lose their order.
 */
const timeKey = (value: unknown): [number, string] => {
  const text = String(value ?? '');
  const fraction = /\.(\d+)/.exec(text)?.[1] || '';
  return [Date.parse(text) || 0, fraction.slice(3).padEnd(6, '0')];
};

/** Sorts rows by a date / time column; rows with the same time keep the order they came in. */
export const sortByTime = <T>(rows: T[], { column, ascending }: TimeSort): T[] =>
  [...rows].sort((a: any, b: any) => {
    const [timeA, restA] = timeKey(a[column]);
    const [timeB, restB] = timeKey(b[column]);
    const difference = timeA - timeB || restA.localeCompare(restB);
    return ascending ? difference : -difference;
  });

/**
 * Reads every row of a query. One request returns only a limited number of rows (1,000 by default),
 * and the rest are left out without any error.
 *
 * Normally everything arrives in the first request, which is the plain query, so the rows are in the
 * same order as without this helper. Only when rows are missing is the query read again page by page,
 * following the id column ("rows after the last id received"), so that a row added or removed while
 * loading cannot make another row get skipped.
 *
 * `makeQuery` must return a new query each time, built with select(columns, { count: 'exact' }) and
 * without order(): pass the order as `sort`. The table needs an id column.
 */
export async function fetchAllRows<T = any>(makeQuery: () => any, sort?: TimeSort): Promise<RowsResult<T>> {
  let first = makeQuery();
  if (sort) first = first.order(sort.column, { ascending: sort.ascending });
  const { data, error, count } = await first;
  if (error) return { data: null, error };

  const rows: any[] = data || [];
  // count = all rows that match the query
  if (rows.length === 0 || (typeof count === 'number' && rows.length >= count)) return { data: rows as T[], error: null };

  const all: any[] = [];
  let lastId: string | null = null;
  for (;;) {
    let query = makeQuery().order('id', { ascending: true }).limit(PAGE_SIZE);
    if (lastId !== null) query = query.gt('id', lastId);
    const { data: pageData, error: pageError, count: remaining } = await query;
    if (pageError) return { data: null, error: pageError };

    const page: any[] = pageData || [];
    all.push(...page);
    // remaining = rows from this page onwards. Without a count only an empty page proves the end
    // (a short page may just be the database's own limit).
    if (page.length === 0 || (remaining > 0 && page.length >= remaining)) break;
    lastId = page[page.length - 1].id;
  }
  return { data: (sort ? sortByTime(all, sort) : all) as T[], error: null };
}

/**
 * fetchAllRows for the child rows of many parents (e.g. the items of all receipts). The parent ids are
 * sent in groups; all rows of one parent come from the same group.
 */
export async function fetchAllRowsByIds<T = any>(
  ids: string[],
  makeQuery: (idGroup: string[]) => any,
  sort?: TimeSort
): Promise<RowsResult<T>> {
  const groups: string[][] = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK_SIZE) groups.push(ids.slice(i, i + ID_CHUNK_SIZE));

  const all: T[] = [];
  for (let i = 0; i < groups.length; i += PARALLEL_CHUNKS) {
    const results = await Promise.all(
      groups.slice(i, i + PARALLEL_CHUNKS).map((group) => fetchAllRows<T>(() => makeQuery(group), sort))
    );
    for (const result of results) {
      if (result.error) return { data: null, error: result.error };
      all.push(...(result.data || []));
    }
  }
  return { data: sort && groups.length > 1 ? sortByTime(all, sort) : all, error: null };
}
