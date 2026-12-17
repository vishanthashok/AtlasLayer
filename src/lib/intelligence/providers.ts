import { XMLParser } from 'fast-xml-parser';
import {
  fetchJsonWithRetry,
  fetchTextWithRetry,
  withCachedFetch,
} from '../reliability/http';
import { connectFEMA } from '../property-intelligence/connectors/fema';
import { connectUSGS } from '../property-intelligence/connectors/usgs';
import { guessedCadSiteUrl } from '../property-intelligence/countyFromAddress';
import type {
  AdvisoryNewsItem,
  AgricultureVegetationSummary,
  CountryIndicatorsData,
  FloodParcelSummary,
  GeocodeResult,
  LiveHazardEvent,
  LocationIntelligenceReport,
  ProvenanceEnvelope,
  WeatherClimateData,
} from './types';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function wmoWeatherDescription(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 95) return 'Thunderstorm';
  return `WMO code ${code}`;
}

function classifyEntityType(
  addresstype?: string,
  cls?: string
): GeocodeResult['entityType'] {
  const t = (addresstype ?? cls ?? '').toLowerCase();
  if (t.includes('country')) return 'country';
  if (t.includes('state') || t.includes('region') || t.includes('province')) return 'region';
  if (t.includes('county')) return 'county';
  if (t.includes('city') || t.includes('town') || t.includes('village') || t.includes('municipality')) {
    return 'city';
  }
  if (t.includes('house') || t.includes('building') || t.includes('parcel') || t.includes('road')) {
    return 'parcel';
  }
  return 'coordinate';
}

interface NominatimItem {
  place_id?: number;
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  addresstype?: string;
  class?: string;
  boundingbox?: [string, string, string, string];
  address?: {
    country?: string;
    country_code?: string;
    state?: string;
    county?: string;
    city?: string;
    town?: string;
    village?: string;
  };
}

export async function geocodeSearch(
  query: string
): Promise<ProvenanceEnvelope<GeocodeResult[]>> {
  const trimmed = query.trim();
  const now = new Date().toISOString();
  if (!trimmed) {
    return {
      data: [],
      source: 'OpenStreetMap Nominatim',
      sourceUrl: 'https://nominatim.openstreetmap.org',
      fetchedAt: now,
      freshness: 'live',
    };
  }

  try {
    const key = `geo:search:${trimmed.toLowerCase()}`;
    const res = await withCachedFetch(key, 3600, async () => {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(trimmed)}`;
      const items = await fetchJsonWithRetry<NominatimItem[]>(url, { timeoutMs: 6500, retries: 1 });
      return items
        .filter((i) => i.lat && i.lon)
        .map((i): GeocodeResult => {
          const bbox = i.boundingbox
            ? ([
                Number(i.boundingbox[2]),
                Number(i.boundingbox[0]),
                Number(i.boundingbox[3]),
                Number(i.boundingbox[1]),
              ] as [number, number, number, number])
            : undefined;
          return {
            id: String(i.place_id ?? `${i.lat},${i.lon}`),
            name: i.name || i.display_name?.split(',')[0] || trimmed,
            displayName: i.display_name || trimmed,
            lat: Number(i.lat),
            lng: Number(i.lon),
            entityType: classifyEntityType(i.addresstype, i.class),
            countryCode: i.address?.country_code?.toUpperCase(),
            countryName: i.address?.country,
            admin1: i.address?.state,
            county: i.address?.county,
            bbox,
          };
        });
    });

    return {
      data: res.data,
      source: 'OpenStreetMap Nominatim',
      sourceUrl: 'https://nominatim.openstreetmap.org',
      fetchedAt: res.fetchedAt,
      freshness: res.freshness,
    };
  } catch (err) {
    return {
      data: null,
      source: 'OpenStreetMap Nominatim',
      sourceUrl: 'https://nominatim.openstreetmap.org',
      fetchedAt: now,
      freshness: 'unavailable',
      error: err instanceof Error ? err.message : 'Geocoding failed',
    };
  }
}

export async function reverseGeocode(
  lat: number,
  lng: number
): Promise<GeocodeResult> {
  const fallback: GeocodeResult = {
    id: `${lat.toFixed(4)},${lng.toFixed(4)}`,
    name: `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
    displayName: `${lat.toFixed(4)}°, ${lng.toFixed(4)}°`,
    lat,
    lng,
    entityType: 'coordinate',
  };

  try {
    const key = `geo:rev:${lat.toFixed(3)},${lng.toFixed(3)}`;
    const res = await withCachedFetch(key, 86400, async () => {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=10&lat=${lat}&lon=${lng}`;
      const item = await fetchJsonWithRetry<NominatimItem>(url, { timeoutMs: 5500, retries: 1 });
      if (!item || !item.display_name) return fallback;
      const city = item.address?.city ?? item.address?.town ?? item.address?.village;
      return {
        id: String(item.place_id ?? fallback.id),
        name: city || item.address?.county || item.address?.state || item.address?.country || fallback.name,
        displayName: item.display_name,
        lat,
        lng,
        entityType: classifyEntityType(item.addresstype, item.class),
        countryCode: item.address?.country_code?.toUpperCase(),
        countryName: item.address?.country,
        admin1: item.address?.state,
        county: item.address?.county,
      };
    });
    return res.data;
  } catch {
    return fallback;
  }
}

interface OpenMeteoResponse {
  elevation?: number;
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    precipitation?: number;
    weather_code?: number;
    wind_speed_10m?: number;
  };
  hourly?: {
    soil_moisture_0_to_1cm?: Array<number | null>;
    soil_temperature_0cm?: Array<number | null>;
    et0_fao_evapotranspiration?: Array<number | null>;
  };
  daily?: {
    time?: string[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_sum?: number[];
  };
}

export async function fetchWeatherAndClimate(
  lat: number,
  lng: number
): Promise<ProvenanceEnvelope<WeatherClimateData>> {
  const now = new Date().toISOString();
  try {
    const key = `intel:weather:${lat.toFixed(2)},${lng.toFixed(2)}`;
    const res = await withCachedFetch(key, 900, async () => {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m` +
        `&hourly=soil_moisture_0_to_1cm,soil_temperature_0cm,et0_fao_evapotranspiration` +
        `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&forecast_days=7&timezone=UTC`;
      const raw = await fetchJsonWithRetry<OpenMeteoResponse>(url, { timeoutMs: 7000, retries: 1 });
      const code = raw.current?.weather_code ?? 0;
      const times = raw.daily?.time ?? [];
      const dailyForecast = times.map((date, idx) => ({
        date,
        tempMaxC: raw.daily?.temperature_2m_max?.[idx] ?? 0,
        tempMinC: raw.daily?.temperature_2m_min?.[idx] ?? 0,
        precipMm: raw.daily?.precipitation_sum?.[idx] ?? 0,
      }));
      return {
        temperatureC: raw.current?.temperature_2m ?? 0,
        apparentTemperatureC: raw.current?.apparent_temperature ?? 0,
        windSpeedKmh: raw.current?.wind_speed_10m ?? 0,
        humidityPct: raw.current?.relative_humidity_2m ?? 0,
        precipitationMm: raw.current?.precipitation ?? 0,
        weatherCode: code,
        weatherSummary: wmoWeatherDescription(code),
        elevationM: typeof raw.elevation === 'number' ? raw.elevation : null,
        soilMoistureM3: raw.hourly?.soil_moisture_0_to_1cm?.[0] ?? null,
        soilTempC: raw.hourly?.soil_temperature_0cm?.[0] ?? null,
        evapotranspirationMm: raw.hourly?.et0_fao_evapotranspiration?.[0] ?? null,
        dailyForecast,
      } satisfies WeatherClimateData;
    });

    return {
      data: res.data,
      source: 'Open-Meteo Forecast & Soil API',
      sourceUrl: 'https://open-meteo.com',
      fetchedAt: res.fetchedAt,
      freshness: res.freshness,
    };
  } catch (err) {
    return {
      data: null,
      source: 'Open-Meteo Forecast & Soil API',
      sourceUrl: 'https://open-meteo.com',
      fetchedAt: now,
      freshness: 'unavailable',
      error: err instanceof Error ? err.message : 'Weather lookup failed',
    };
  }
}

interface UsgsGeoJson {
  features?: Array<{
    id: string;
    properties?: {
      mag?: number;
      place?: string;
      time?: number;
      url?: string;
    };
    geometry?: {
      coordinates?: [number, number, number];
    };
  }>;
}

interface EonetResponse {
  events?: Array<{
    id: string;
    title: string;
    link?: string;
    categories?: Array<{ id: string; title: string }>;
    geometry?: Array<{
      date: string;
      type: string;
      coordinates: number[] | number[][];
    }>;
  }>;
}

function mapEonetCategory(catId?: string): LiveHazardEvent['category'] {
  const c = (catId ?? '').toLowerCase();
  if (c.includes('wildfire')) return 'wildfire';
  if (c.includes('storm') || c.includes('cyclone')) return 'storm';
  if (c.includes('volcano')) return 'volcano';
  if (c.includes('flood')) return 'flood';
  return 'other';
}

export async function fetchGlobalLiveHazards(): Promise<ProvenanceEnvelope<LiveHazardEvent[]>> {
  const now = new Date().toISOString();
  try {
    const res = await withCachedFetch('intel:global-hazards:v1', 300, async () => {
      const startDate = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
      const usgsUrl = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${startDate}&minmagnitude=4.0&limit=60`;
      const eonetUrl = 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=60';

      const [usgsResult, eonetResult] = await Promise.allSettled([
        fetchJsonWithRetry<UsgsGeoJson>(usgsUrl, { timeoutMs: 4500, retries: 1 }),
        fetchJsonWithRetry<EonetResponse>(eonetUrl, { timeoutMs: 4500, retries: 0 }),
      ]);

      const events: LiveHazardEvent[] = [];

      if (usgsResult.status === 'fulfilled') {
        for (const f of usgsResult.value.features ?? []) {
          const coords = f.geometry?.coordinates;
          if (!coords || coords.length < 2) continue;
          const mag = f.properties?.mag ?? 0;
          events.push({
            id: `usgs-${f.id}`,
            category: 'earthquake',
            title: f.properties?.place ? `M${mag.toFixed(1)} — ${f.properties.place}` : `M${mag.toFixed(1)} Earthquake`,
            lng: coords[0],
            lat: coords[1],
            magnitude: mag,
            severity: mag >= 6.5 ? 'critical' : mag >= 5.5 ? 'high' : mag >= 4.5 ? 'moderate' : 'low',
            timestamp: f.properties?.time ? new Date(f.properties.time).toISOString() : now,
            source: 'USGS Earthquake Hazards',
            sourceUrl: f.properties?.url,
          });
        }
      }

      if (eonetResult.status === 'fulfilled') {
        for (const ev of eonetResult.value.events ?? []) {
          const latest = ev.geometry?.[ev.geometry.length - 1];
          if (!latest || latest.type !== 'Point' || !Array.isArray(latest.coordinates)) continue;
          const [lng, lat] = latest.coordinates as number[];
          if (typeof lat !== 'number' || typeof lng !== 'number') continue;
          const cat = mapEonetCategory(ev.categories?.[0]?.id);
          events.push({
            id: `eonet-${ev.id}`,
            category: cat,
            title: ev.title,
            lat,
            lng,
            severity: cat === 'volcano' || cat === 'storm' ? 'high' : 'moderate',
            timestamp: latest.date || now,
            source: 'NASA EONET',
            sourceUrl: ev.link,
          });
        }
      }

      if (usgsResult.status === 'rejected' && eonetResult.status === 'rejected') {
        throw new Error('Both USGS and NASA EONET feeds are currently unreachable');
      }

      return events.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    });

    return {
      data: res.data,
      source: 'USGS Earthquake Hazards + NASA EONET',
      sourceUrl: 'https://eonet.gsfc.nasa.gov',
      fetchedAt: res.fetchedAt,
      freshness: res.freshness,
    };
  } catch (err) {
    return {
      data: null,
      source: 'USGS Earthquake Hazards + NASA EONET',
      sourceUrl: 'https://eonet.gsfc.nasa.gov',
      fetchedAt: now,
      freshness: 'unavailable',
      error: err instanceof Error ? err.message : 'Hazard feed unavailable',
    };
  }
}

export async function fetchNearbyHazards(
  lat: number,
  lng: number,
  radiusKm = 800
): Promise<ProvenanceEnvelope<LiveHazardEvent[]>> {
  const global = await fetchGlobalLiveHazards();
  if (!global.data) return global;
  const nearby = global.data
    .map((ev) => ({ ...ev, distanceKm: Math.round(haversineKm(lat, lng, ev.lat, ev.lng)) }))
    .filter((ev) => ev.distanceKm <= radiusKm)
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
    .slice(0, 15);
  return { ...global, data: nearby };
}

interface WikidataBindingValue {
  value?: string;
}

interface WikidataSparqlResponse {
  results?: {
    bindings?: Array<{
      countryLabel?: WikidataBindingValue;
      pop?: WikidataBindingValue;
      gdp?: WikidataBindingValue;
      area?: WikidataBindingValue;
      capitalLabel?: WikidataBindingValue;
      continentLabel?: WikidataBindingValue;
    }>;
  };
}

export async function fetchCountryIndicators(
  iso2?: string
): Promise<ProvenanceEnvelope<CountryIndicatorsData>> {
  const now = new Date().toISOString();
  if (!iso2 || iso2.length !== 2) {
    return {
      data: null,
      source: 'Wikidata Open Knowledge Graph',
      sourceUrl: 'https://query.wikidata.org',
      fetchedAt: now,
      freshness: 'unavailable',
      error: 'No ISO-2 country resolved for this location',
    };
  }

  const code = iso2.toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) {
    return {
      data: null,
      source: 'Wikidata Open Knowledge Graph',
      sourceUrl: 'https://query.wikidata.org',
      fetchedAt: now,
      freshness: 'unavailable',
      error: 'Invalid ISO-2 country code',
    };
  }

  try {
    const res = await withCachedFetch(`intel:country:wd:${code}`, 86400, async () => {
      const sparql = `SELECT ?countryLabel ?pop ?gdp ?area ?capitalLabel ?continentLabel WHERE {
        ?country wdt:P297 "${code}".
        OPTIONAL { ?country wdt:P1082 ?pop. }
        OPTIONAL { ?country wdt:P2131 ?gdp. }
        OPTIONAL { ?country wdt:P2046 ?area. }
        OPTIONAL { ?country wdt:P36 ?capital. }
        OPTIONAL { ?country wdt:P30 ?continent. }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
      } LIMIT 1`;

      const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
      const payload = await fetchJsonWithRetry<WikidataSparqlResponse>(url, {
        timeoutMs: 6500,
        retries: 1,
        headers: { Accept: 'application/sparql-results+json' },
      });

      const row = payload.results?.bindings?.[0];
      if (!row) throw new Error(`No Wikidata country record found for ${code}`);

      const population = row.pop?.value ? Number(row.pop.value) : null;
      const gdpUsd = row.gdp?.value ? Number(row.gdp.value) : null;
      const areaKm2 = row.area?.value ? Number(row.area.value) : null;
      const gdpPerCapitaUsd =
        population && gdpUsd && population > 0 ? Math.round(gdpUsd / population) : null;

      return {
        iso2: code,
        name: row.countryLabel?.value ?? code,
        officialName: row.countryLabel?.value ?? code,
        region: row.continentLabel?.value ?? 'Unknown',
        subregion: '',
        capital: row.capitalLabel?.value ?? null,
        population: Number.isFinite(population) ? population : null,
        areaKm2: Number.isFinite(areaKm2) ? areaKm2 : null,
        currencies: [],
        gdpUsd: Number.isFinite(gdpUsd) ? gdpUsd : null,
        gdpYear: 'latest',
        gdpPerCapitaUsd,
      } satisfies CountryIndicatorsData;
    });

    return {
      data: res.data,
      source: 'Wikidata Open Knowledge Graph',
      sourceUrl: 'https://www.wikidata.org',
      fetchedAt: res.fetchedAt,
      freshness: res.freshness,
    };
  } catch (err) {
    return {
      data: null,
      source: 'Wikidata Open Knowledge Graph',
      sourceUrl: 'https://www.wikidata.org',
      fetchedAt: now,
      freshness: 'unavailable',
      error: err instanceof Error ? err.message : 'Country indicators unavailable',
    };
  }
}

interface GdeltDocResponse {
  articles?: Array<{
    url?: string;
    title?: string;
    seendate?: string;
    domain?: string;
  }>;
}

export async function fetchAdvisoriesAndNews(
  placeName: string,
  countryName?: string
): Promise<ProvenanceEnvelope<AdvisoryNewsItem[]>> {
  const now = new Date().toISOString();
  const queryTerm = (countryName || placeName).trim();
  if (!queryTerm) {
    return {
      data: [],
      source: 'US State Dept RSS + GDELT Doc 2.0',
      fetchedAt: now,
      freshness: 'live',
    };
  }

  try {
    const key = `intel:news:${queryTerm.toLowerCase()}`;
    const res = await withCachedFetch(key, 600, async () => {
      const items: AdvisoryNewsItem[] = [];

      const [stateRes, gdeltRes] = await Promise.allSettled([
        withCachedFetch('intel:statedept:rss', 3600, async () => {
          const xml = await fetchTextWithRetry('https://travel.state.gov/_res/rss/TAsTWs.xml', {
            timeoutMs: 6500,
            retries: 1,
          });
          const parser = new XMLParser({ ignoreAttributes: false });
          const parsed = parser.parse(xml) as {
            rss?: { channel?: { item?: Array<{ title?: string; link?: string; pubDate?: string }> } };
          };
          return parsed?.rss?.channel?.item ?? [];
        }),
        fetchJsonWithRetry<GdeltDocResponse>(
          `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(`"${queryTerm}"`)}&mode=ArtList&maxrecords=8&format=json&sort=DateDesc`,
          { timeoutMs: 6500, retries: 1 }
        ),
      ]);

      if (stateRes.status === 'fulfilled') {
        const needle = queryTerm.toLowerCase();
        for (const row of stateRes.value.data) {
          const title = String(row.title ?? '');
          if (!title.toLowerCase().includes(needle)) continue;
          const levelMatch = title.match(/Level\s+(\d)/i);
          items.push({
            id: `adv-${row.link ?? title}`,
            title,
            url: String(row.link ?? 'https://travel.state.gov'),
            source: 'U.S. Department of State',
            publishedAt: row.pubDate ? new Date(row.pubDate).toISOString() : now,
            kind: 'advisory',
            level: levelMatch ? Number(levelMatch[1]) : undefined,
          });
          if (items.length >= 2) break;
        }
      }

      if (gdeltRes.status === 'fulfilled') {
        for (const art of gdeltRes.value.articles ?? []) {
          if (!art.title || !art.url) continue;
          const rawDate = art.seendate ?? '';
          let isoDate = now;
          if (/^\d{8}T\d{6}Z$/.test(rawDate)) {
            isoDate = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}T${rawDate.slice(9, 11)}:${rawDate.slice(11, 13)}:${rawDate.slice(13, 15)}Z`;
          }
          items.push({
            id: `news-${art.url}`,
            title: art.title,
            url: art.url,
            source: art.domain || 'GDELT Public News',
            publishedAt: isoDate,
            kind: 'news',
          });
        }
      }

      return items;
    });

    return {
      data: res.data,
      source: 'U.S. State Dept RSS + GDELT Doc 2.0',
      sourceUrl: 'https://www.gdeltproject.org',
      fetchedAt: res.fetchedAt,
      freshness: res.freshness,
    };
  } catch (err) {
    return {
      data: null,
      source: 'U.S. State Dept RSS + GDELT Doc 2.0',
      fetchedAt: now,
      freshness: 'unavailable',
      error: err instanceof Error ? err.message : 'News and advisory feeds unavailable',
    };
  }
}

export async function fetchPropertyAndFlood(
  lat: number,
  lng: number,
  location: GeocodeResult
): Promise<ProvenanceEnvelope<FloodParcelSummary>> {
  const now = new Date().toISOString();
  const isUs = location.countryCode === 'US';
  if (!isUs) {
    return {
      data: null,
      source: 'FEMA NFHL + USGS Elevation (US Coverage)',
      fetchedAt: now,
      freshness: 'unavailable',
      error: 'FEMA flood and US county appraisal lookups apply to U.S. locations',
    };
  }

  try {
    const res = await withCachedFetch(
      `intel:flood:${lat.toFixed(4)},${lng.toFixed(4)}`,
      3600,
      async () => {
        const [fema, usgs] = await Promise.allSettled([
          connectFEMA(lat, lng),
          connectUSGS(lat, lng),
        ]);
        const femaData = fema.status === 'fulfilled' && fema.value.ok ? fema.value.data : null;
        const usgsData = usgs.status === 'fulfilled' && usgs.value.ok ? usgs.value.data : null;
        const elevM =
          typeof usgsData?.elevation_ft === 'number'
            ? Number((usgsData.elevation_ft * 0.3048).toFixed(1))
            : null;
        return {
          floodZone: femaData?.zone ?? null,
          inSpecialFloodHazardArea: femaData ? femaData.inFloodZone : null,
          elevationM: elevM,
          cadPortalUrl: guessedCadSiteUrl(location.displayName),
          county: location.county ?? null,
        } satisfies FloodParcelSummary;
      }
    );

    return {
      data: res.data,
      source: 'FEMA NFHL + USGS EPQS + County CAD',
      sourceUrl: 'https://msc.fema.gov',
      fetchedAt: res.fetchedAt,
      freshness: res.freshness,
    };
  } catch (err) {
    return {
      data: null,
      source: 'FEMA NFHL + USGS EPQS',
      fetchedAt: now,
      freshness: 'unavailable',
      error: err instanceof Error ? err.message : 'Flood/elevation lookup failed',
    };
  }
}

interface SoilGridsResponse {
  properties?: {
    layers?: Array<{
      name: string;
      depths?: Array<{ values?: { mean?: number | null } }>;
    }>;
  };
}

export async function fetchAgricultureData(
  lat: number,
  lng: number,
  weatherData: WeatherClimateData | null
): Promise<ProvenanceEnvelope<AgricultureVegetationSummary>> {
  const now = new Date().toISOString();
  try {
    const res = await withCachedFetch(
      `intel:soil:${lat.toFixed(2)},${lng.toFixed(2)}`,
      86400,
      async () => {
        const url =
          `https://rest.isric.org/soilgrids/v2.0/properties/query?lon=${lng}&lat=${lat}` +
          `&property=soc&property=phh2o&property=clay&property=sand&depth=0-5cm&value=mean`;
        const raw = await fetchJsonWithRetry<SoilGridsResponse>(url, {
          timeoutMs: 6500,
          retries: 1,
        });
        const getVal = (name: string): number | null => {
          const layer = raw.properties?.layers?.find((l) => l.name === name);
          const v = layer?.depths?.[0]?.values?.mean;
          return typeof v === 'number' ? v : null;
        };
        const soc = getVal('soc');
        const ph = getVal('phh2o');
        const clay = getVal('clay');
        const sand = getVal('sand');
        return {
          soilOrganicCarbonGKg: soc != null ? Number((soc / 10).toFixed(1)) : null,
          soilPh: ph != null ? Number((ph / 10).toFixed(1)) : null,
          soilClayPct: clay != null ? Number((clay / 10).toFixed(1)) : null,
          soilSandPct: sand != null ? Number((sand / 10).toFixed(1)) : null,
          soilMoistureM3: weatherData?.soilMoistureM3 ?? null,
          evapotranspirationMm: weatherData?.evapotranspirationMm ?? null,
        } satisfies AgricultureVegetationSummary;
      }
    );

    return {
      data: res.data,
      source: 'ISRIC SoilGrids v2.0 + Open-Meteo Soil',
      sourceUrl: 'https://soilgrids.org',
      fetchedAt: res.fetchedAt,
      freshness: res.freshness,
    };
  } catch (err) {
    if (weatherData?.soilMoistureM3 != null || weatherData?.evapotranspirationMm != null) {
      return {
        data: {
          soilOrganicCarbonGKg: null,
          soilPh: null,
          soilClayPct: null,
          soilSandPct: null,
          soilMoistureM3: weatherData.soilMoistureM3,
          evapotranspirationMm: weatherData.evapotranspirationMm,
        },
        source: 'Open-Meteo Soil (ISRIC SoilGrids unavailable)',
        fetchedAt: now,
        freshness: 'stale',
        error: err instanceof Error ? err.message : 'SoilGrids unavailable',
      };
    }
    return {
      data: null,
      source: 'ISRIC SoilGrids v2.0',
      fetchedAt: now,
      freshness: 'unavailable',
      error: err instanceof Error ? err.message : 'Agricultural soil data unavailable',
    };
  }
}

export async function buildLocationIntelligence(params: {
  lat: number;
  lng: number;
  name?: string;
  countryCode?: string;
  countryName?: string;
}): Promise<LocationIntelligenceReport> {
  const location = params.name
    ? {
        id: `${params.lat.toFixed(4)},${params.lng.toFixed(4)}`,
        name: params.name,
        displayName: params.countryName ? `${params.name}, ${params.countryName}` : params.name,
        lat: params.lat,
        lng: params.lng,
        entityType: 'coordinate' as const,
        countryCode: params.countryCode?.toUpperCase(),
        countryName: params.countryName,
      }
    : await reverseGeocode(params.lat, params.lng);

  const [weather, hazards, indicators, advisoriesAndNews, propertyAndFlood] = await Promise.all([
    fetchWeatherAndClimate(params.lat, params.lng),
    fetchNearbyHazards(params.lat, params.lng),
    fetchCountryIndicators(location.countryCode),
    fetchAdvisoriesAndNews(location.name, location.countryName),
    fetchPropertyAndFlood(params.lat, params.lng, location),
  ]);

  const agriculture = await fetchAgricultureData(params.lat, params.lng, weather.data);

  return {
    location,
    generatedAt: new Date().toISOString(),
    weather,
    hazards,
    indicators,
    advisoriesAndNews,
    propertyAndFlood,
    agriculture,
  };
}
