export type FreshnessStatus = 'live' | 'cached' | 'stale' | 'unavailable';

export interface ProvenanceEnvelope<T> {
  data: T | null;
  source: string;
  sourceUrl?: string;
  fetchedAt: string;
  freshness: FreshnessStatus;
  error?: string;
}

export interface GeocodeResult {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  entityType: 'country' | 'region' | 'county' | 'city' | 'parcel' | 'coordinate';
  countryCode?: string;
  countryName?: string;
  admin1?: string;
  county?: string;
  bbox?: [number, number, number, number];
}

export interface WeatherClimateData {
  temperatureC: number;
  apparentTemperatureC: number;
  windSpeedKmh: number;
  humidityPct: number;
  precipitationMm: number;
  weatherCode: number;
  weatherSummary: string;
  elevationM: number | null;
  soilMoistureM3: number | null;
  soilTempC: number | null;
  evapotranspirationMm: number | null;
  dailyForecast: Array<{
    date: string;
    tempMaxC: number;
    tempMinC: number;
    precipMm: number;
  }>;
}

export interface LiveHazardEvent {
  id: string;
  category: 'earthquake' | 'wildfire' | 'storm' | 'volcano' | 'flood' | 'other';
  title: string;
  lat: number;
  lng: number;
  magnitude?: number;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  timestamp: string;
  source: string;
  sourceUrl?: string;
  distanceKm?: number;
}

export interface CountryIndicatorsData {
  iso2: string;
  name: string;
  officialName: string;
  region: string;
  subregion: string;
  capital: string | null;
  population: number | null;
  areaKm2: number | null;
  currencies: string[];
  gdpUsd: number | null;
  gdpYear: string | null;
  gdpPerCapitaUsd: number | null;
}

export interface AdvisoryNewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  kind: 'advisory' | 'news';
  level?: number;
}

export interface FloodParcelSummary {
  floodZone: string | null;
  inSpecialFloodHazardArea: boolean | null;
  elevationM: number | null;
  cadPortalUrl: string | null;
  county: string | null;
}

export interface AgricultureVegetationSummary {
  soilOrganicCarbonGKg: number | null;
  soilPh: number | null;
  soilClayPct: number | null;
  soilSandPct: number | null;
  soilMoistureM3: number | null;
  evapotranspirationMm: number | null;
}

export interface LocationIntelligenceReport {
  location: GeocodeResult;
  generatedAt: string;
  weather: ProvenanceEnvelope<WeatherClimateData>;
  hazards: ProvenanceEnvelope<LiveHazardEvent[]>;
  indicators: ProvenanceEnvelope<CountryIndicatorsData>;
  advisoriesAndNews: ProvenanceEnvelope<AdvisoryNewsItem[]>;
  propertyAndFlood: ProvenanceEnvelope<FloodParcelSummary>;
  agriculture: ProvenanceEnvelope<AgricultureVegetationSummary>;
}
