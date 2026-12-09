/**
 * Browser client for the Jay Polymers API server.
 *
 * It exposes the same chainable query style the app already uses (from().select().eq() ... and rpc()),
 * but instead of talking to the database directly it sends a description of the query to the server.
 * The server checks the signed-in user's role and runs it with the secret database key, so the browser
 * never holds a database key.
 */
const TOKEN_KEY = 'jp_api_token';

export const API_URL: string = ((import.meta.env.VITE_API_URL as string | undefined) || '')
  .trim()
  .replace(/\/$/, '');
export const isApiMode = (): boolean => API_URL !== '';

export const getToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};
export const setToken = (token: string): void => {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* storage unavailable */
  }
};
export const clearToken = (): void => {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
};

export const UNAUTHORIZED_EVENT = 'jp:unauthorized';

interface ApiError {
  message: string;
  code?: string;
  details?: string;
  hint?: string;
}
interface ApiResult<T = any> {
  data: T | null;
  error: ApiError | null;
  count?: number | null;
}
interface RequestInitLite {
  method?: string;
  body?: unknown;
  auth?: boolean;
}

/**
 * A request that gets no answer is abandoned after this long, so the app shows an error instead of
 * loading forever. Long enough for a sleeping free-plan server to wake up (30-50 seconds).
 */
export const REQUEST_TIMEOUT_MS = 60_000;
export const TIMEOUT_MESSAGE = 'The server did not respond in time. Check your connection and try again.';

const send = async (path: string, init: RequestInitLite = {}): Promise<{ status: number; json: any }> => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token && init.auth !== false) headers.Authorization = `Bearer ${token}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: init.method || 'POST',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal
    });
  } catch (err: any) {
    if (controller.signal.aborted) throw Object.assign(new Error(TIMEOUT_MESSAGE), { code: 'TIMEOUT' });
    throw err;
  } finally {
    clearTimeout(timer);
  }
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* empty body */
  }
  if (res.status === 401 && init.auth !== false && token) {
    clearToken();
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  return { status: res.status, json };
};

/** Plain request used for login and user management */
export const apiRequest = async (path: string, init: RequestInitLite = {}) => {
  try {
    return await send(path, init);
  } catch (err: any) {
    return { status: 0, json: { error: { message: err?.message || 'Cannot reach the server', code: err?.code || 'NETWORK' } } };
  }
};

const post = async (path: string, body: unknown): Promise<ApiResult> => {
  try {
    const { status, json } = await send(path, { body });
    if (json && json.error) return { data: null, error: json.error, count: null };
    if (json && 'data' in json) return { data: json.data, error: null, count: json.count ?? null };
    return { data: null, error: { message: `Unexpected server response (${status})` } };
  } catch (err: any) {
    return { data: null, error: { message: err?.message || 'Cannot reach the server', code: err?.code || 'NETWORK' } };
  }
};

interface Filter {
  type: string;
  col: string;
  val: unknown;
}

class QueryBuilder implements PromiseLike<ApiResult> {
  private op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  private columns = '*';
  private returning: string | null = null;
  private selectOpts: unknown;
  private upsertOpts: unknown;
  private payload: unknown;
  private filters: Filter[] = [];
  private orders: { col: string; ascending: boolean }[] = [];
  private limitN: number | undefined;
  private singleMode: 'single' | 'maybeSingle' | null = null;

  constructor(private table: string) {}

  select(columns?: string, opts?: unknown) {
    if (this.op === 'select') {
      this.columns = columns || '*';
      this.selectOpts = opts;
    } else {
      // select() after insert / update / upsert / delete asks for the changed rows back
      this.returning = columns || '*';
    }
    return this;
  }
  insert(payload: unknown) {
    this.op = 'insert';
    this.payload = payload;
    return this;
  }
  update(payload: unknown) {
    this.op = 'update';
    this.payload = payload;
    return this;
  }
  upsert(payload: unknown, opts?: unknown) {
    this.op = 'upsert';
    this.payload = payload;
    this.upsertOpts = opts;
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  private addFilter(type: string, col: string, val: unknown) {
    this.filters.push({ type, col, val });
    return this;
  }
  eq(col: string, val: unknown) {
    return this.addFilter('eq', col, val);
  }
  neq(col: string, val: unknown) {
    return this.addFilter('neq', col, val);
  }
  in(col: string, val: unknown[]) {
    return this.addFilter('in', col, val);
  }
  ilike(col: string, val: string) {
    return this.addFilter('ilike', col, val);
  }
  like(col: string, val: string) {
    return this.addFilter('like', col, val);
  }
  gt(col: string, val: unknown) {
    return this.addFilter('gt', col, val);
  }
  gte(col: string, val: unknown) {
    return this.addFilter('gte', col, val);
  }
  lt(col: string, val: unknown) {
    return this.addFilter('lt', col, val);
  }
  lte(col: string, val: unknown) {
    return this.addFilter('lte', col, val);
  }
  is(col: string, val: unknown) {
    return this.addFilter('is', col, val);
  }
  contains(col: string, val: unknown) {
    return this.addFilter('contains', col, val);
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, ascending: opts?.ascending !== false });
    return this;
  }
  limit(n: number) {
    this.limitN = n;
    return this;
  }
  single() {
    this.singleMode = 'single';
    return this;
  }
  maybeSingle() {
    this.singleMode = 'maybeSingle';
    return this;
  }

  private run(): Promise<ApiResult> {
    return post('/db/query', {
      table: this.table,
      op: this.op,
      columns: this.columns,
      returning: this.returning,
      selectOpts: this.selectOpts,
      upsertOpts: this.upsertOpts,
      payload: this.payload,
      filters: this.filters,
      order: this.orders,
      limit: this.limitN,
      single: this.singleMode
    });
  }

  then<R1 = ApiResult, R2 = never>(
    onfulfilled?: ((value: ApiResult) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null
  ): PromiseLike<R1 | R2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

export const apiClient = {
  from: (table: string) => new QueryBuilder(table),
  rpc: (fn: string, args: Record<string, unknown> = {}): PromiseLike<ApiResult> => post('/db/rpc', { fn, args })
};
