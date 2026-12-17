import { cacheGet, cacheSet } from '../property-intelligence/cache';

export interface RetryFetchOptions {
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  headers?: Record<string, string>;
  method?: 'GET' | 'POST';
  body?: string;
}

export class UpstreamHttpError extends Error {
  status: number;
  url: string;
  constructor(url: string, status: number, message?: string) {
    super(message ?? `Upstream request failed (${status}) for ${url}`);
    this.name = 'UpstreamHttpError';
    this.status = status;
    this.url = url;
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

export async function fetchWithRetry(
  url: string,
  options: RetryFetchOptions = {}
): Promise<Response> {
  const {
    timeoutMs = 8000,
    retries = 2,
    retryDelayMs = 350,
    headers = {},
    method = 'GET',
    body,
  } = options;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        body,
        headers: {
          'User-Agent': 'AtlasLayer-Geospatial-Intelligence/1.0 (https://atlaslayer.app)',
          ...headers,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res.ok) return res;

      if (!isRetryableStatus(res.status) || attempt === retries) {
        throw new UpstreamHttpError(url, res.status);
      }
      lastError = new UpstreamHttpError(url, res.status);
    } catch (err) {
      if (err instanceof UpstreamHttpError && !isRetryableStatus(err.status)) {
        throw err;
      }
      lastError = err;
      if (attempt === retries) throw err;
    }

    const backoff = retryDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 120);
    await new Promise((resolve) => setTimeout(resolve, backoff));
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export async function fetchJsonWithRetry<T>(
  url: string,
  options: RetryFetchOptions = {}
): Promise<T> {
  const res = await fetchWithRetry(url, {
    ...options,
    headers: { Accept: 'application/json', ...(options.headers ?? {}) },
  });
  return (await res.json()) as T;
}

export async function fetchTextWithRetry(
  url: string,
  options: RetryFetchOptions = {}
): Promise<string> {
  const res = await fetchWithRetry(url, options);
  return res.text();
}

export interface CachedFetchResult<T> {
  data: T;
  fetchedAt: string;
  freshness: 'live' | 'cached';
}

interface CacheWrapper<T> {
  data: T;
  fetchedAt: string;
}

export async function withCachedFetch<T>(
  cacheKey: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>
): Promise<CachedFetchResult<T>> {
  const hit = await cacheGet<CacheWrapper<T>>(cacheKey);
  if (hit && hit.data !== undefined) {
    return { data: hit.data, fetchedAt: hit.fetchedAt, freshness: 'cached' };
  }
  const data = await fetcher();
  const fetchedAt = new Date().toISOString();
  await cacheSet(cacheKey, { data, fetchedAt }, ttlSeconds);
  return { data, fetchedAt, freshness: 'live' };
}
