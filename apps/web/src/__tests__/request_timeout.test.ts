import { describe, it, expect, vi, afterEach } from 'vitest';
import { apiClient, apiRequest, REQUEST_TIMEOUT_MS, TIMEOUT_MESSAGE } from '../lib/apiClient';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A server that never answers (until the request is aborted) */
const hangingFetch = () =>
  vi.fn((_url: string, init: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    });
  });

describe('API requests give up instead of loading forever', () => {
  it('a request with no answer ends with a clear TIMEOUT error after the time limit', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', hangingFetch());
    const pending = apiRequest('/auth/me', { method: 'GET' });
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);
    let settled = false;
    pending.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false); // still waiting just before the limit
    await vi.advanceTimersByTimeAsync(1);
    const out = await pending;
    expect(out.status).toBe(0);
    expect(out.json.error).toEqual({ message: TIMEOUT_MESSAGE, code: 'TIMEOUT' });
  });

  it('database queries report the timeout as an error result', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', hangingFetch());
    // the query is sent when it is awaited, so start it before moving the clock
    const pending = Promise.resolve(apiClient.from('batches').select('*'));
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    const out = await pending;
    expect(out.data).toBeNull();
    expect(out.error?.code).toBe('TIMEOUT');
  });

  it('a normal answer is unchanged, and a network failure is still reported as NETWORK', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ data: [{ id: 1 }], count: null }), { status: 200 }))
    );
    expect(await apiClient.from('batches').select('*')).toEqual({ data: [{ id: 1 }], error: null, count: null });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );
    const out = await apiRequest('/auth/me', { method: 'GET' });
    expect(out.json.error).toEqual({ message: 'Failed to fetch', code: 'NETWORK' });
  });
});
