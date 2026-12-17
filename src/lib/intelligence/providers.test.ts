import { describe, expect, it } from 'vitest';
import {
  fetchCountryIndicators,
  fetchGlobalLiveHazards,
  fetchPropertyAndFlood,
  fetchWeatherAndClimate,
} from './providers';

describe('intelligence/providers (live integration & provenance)', () => {
  it('retrieves live weather & climate from Open-Meteo with provenance', async () => {
    const env = await fetchWeatherAndClimate(30.2672, -97.7431);
    expect(env.source).toContain('Open-Meteo');
    expect(env.fetchedAt).toBeTruthy();
    expect(['live', 'cached']).toContain(env.freshness);
    expect(env.data).not.toBeNull();
    expect(typeof env.data?.temperatureC).toBe('number');
  });

  it('retrieves live global hazards from USGS + NASA EONET', async () => {
    const env = await fetchGlobalLiveHazards();
    expect(env.source).toContain('USGS');
    expect(['live', 'cached']).toContain(env.freshness);
    expect(Array.isArray(env.data)).toBe(true);
    expect((env.data?.length ?? 0) > 0).toBe(true);
  });

  it('retrieves real country population & GDP indicators', async () => {
    const env = await fetchCountryIndicators('JP');
    expect(env.source).toContain('Wikidata');
    expect(env.data?.iso2).toBe('JP');
    expect((env.data?.population ?? 0) > 100_000_000).toBe(true);
    expect((env.data?.gdpUsd ?? 0) > 1_000_000_000_000).toBe(true);
  });

  it('marks U.S.-only property/flood records unavailable for non-U.S. locations instead of fabricating', async () => {
    const env = await fetchPropertyAndFlood(35.6762, 139.6503, {
      id: 'tokyo',
      name: 'Tokyo',
      displayName: 'Tokyo, Japan',
      lat: 35.6762,
      lng: 139.6503,
      entityType: 'city',
      countryCode: 'JP',
      countryName: 'Japan',
    });
    expect(env.freshness).toBe('unavailable');
    expect(env.data).toBeNull();
    expect(env.error).toContain('U.S.');
  });
});
