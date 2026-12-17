import { describe, expect, it, vi, afterEach } from 'vitest';
import { fetchWithRetry, UpstreamHttpError, withCachedFetch } from './http';

describe('reliability/http', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retries retryable 503 responses and succeeds on subsequent attempt', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const res = await fetchWithRetry('https://example.com/test', {
      retries: 2,
      retryDelayMs: 10,
      timeoutMs: 2000,
    });

    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry non-retryable 404 errors', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('not found', { status: 404 }));

    await expect(
      fetchWithRetry('https://example.com/missing', { retries: 2, retryDelayMs: 10 })
    ).rejects.toBeInstanceOf(UpstreamHttpError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns live then cached freshness via withCachedFetch', async () => {
    const fetcher = vi.fn<() => Promise<{ value: number }>>().mockResolvedValue({ value: 42 });
    const key = `test:cache:${Date.now()}`;

    const first = await withCachedFetch<{ value: number }>(key, 60, fetcher);
    expect(first.freshness).toBe('live');
    expect(first.data.value).toBe(42);
    expect(fetcher).toHaveBeenCalledTimes(1);

    const second = await withCachedFetch<{ value: number }>(key, 60, fetcher);
    expect(second.freshness).toBe('cached');
    expect(second.data.value).toBe(42);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
