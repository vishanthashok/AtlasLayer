'use client';

import React from 'react';
import {
  CloudSun,
  AlertTriangle,
  Globe2,
  Newspaper,
  Home,
  Sprout,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import type {
  FreshnessStatus,
  LocationIntelligenceReport,
  ProvenanceEnvelope,
} from '../../lib/intelligence/types';
import styles from './AtlasWorkspace.module.css';

interface LocationInspectorProps {
  report: LocationIntelligenceReport | null;
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
  onQuickSelect: (preset: { name: string; lat: number; lng: number; countryCode: string; countryName: string }) => void;
}

const PRESETS = [
  { name: 'Austin, TX', lat: 30.2672, lng: -97.7431, countryCode: 'US', countryName: 'United States' },
  { name: 'Kyiv', lat: 50.4501, lng: 30.5234, countryCode: 'UA', countryName: 'Ukraine' },
  { name: 'Tokyo', lat: 35.6762, lng: 139.6503, countryCode: 'JP', countryName: 'Japan' },
  { name: 'Taipei', lat: 25.033, lng: 121.5654, countryCode: 'TW', countryName: 'Taiwan' },
];

function formatCompactNum(n: number | null | undefined, prefix = ''): string {
  if (n == null || !Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1e12) return `${prefix}${(n / 1e12).toFixed(2)}T`;
  if (Math.abs(n) >= 1e9) return `${prefix}${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1e6) return `${prefix}${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1e3) return `${prefix}${(n / 1e3).toFixed(1)}K`;
  return `${prefix}${n.toLocaleString()}`;
}

function formatTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().slice(11, 16) + ' UTC';
}

function FreshnessTag({ status }: { status: FreshnessStatus }) {
  const cls =
    status === 'live'
      ? styles.freshLive
      : status === 'cached'
        ? styles.freshCached
        : status === 'stale'
          ? styles.freshStale
          : styles.freshUnavailable;
  return <span className={`${styles.freshTag} ${cls}`}>{status}</span>;
}

function ProvenanceFooter({ env }: { env: ProvenanceEnvelope<unknown> }) {
  return (
    <div className={styles.provenanceRow}>
      <span className={styles.provenanceSource} title={env.source}>
        {env.sourceUrl ? (
          <a href={env.sourceUrl} target="_blank" rel="noreferrer" className={styles.sourceLink}>
            {env.source}
          </a>
        ) : (
          env.source
        )}
      </span>
      <span className={styles.provenanceMeta}>
        {formatTime(env.fetchedAt)}
        <FreshnessTag status={env.freshness} />
      </span>
    </div>
  );
}

export function LocationInspector({
  report,
  loading,
  error,
  onRetry,
  onQuickSelect,
}: LocationInspectorProps) {
  if (loading && !report) {
    return (
      <div className={styles.inspectorEmpty}>
        <div className={styles.loadingLine} />
        <div className={styles.loadingLineShort} />
        <div className={styles.loadingBlock} />
        <div className={styles.loadingBlock} />
        <span className={styles.mutedCaption}>Querying live geospatial feeds…</span>
      </div>
    );
  }

  if (error && !report) {
    return (
      <div className={styles.inspectorEmpty}>
        <div className={styles.errorBox}>{error}</div>
        {onRetry && (
          <button type="button" className={styles.secondaryBtn} onClick={onRetry}>
            <RefreshCw size={12} /> Retry query
          </button>
        )}
      </div>
    );
  }

  if (!report) {
    return (
      <div className={styles.inspectorEmpty}>
        <div className={styles.emptyTitle}>Select a location on the map</div>
        <p className={styles.mutedCaption}>
          Click any country, city, county, or coordinate — or use geographic search — to retrieve live weather,
          disasters, indicators, advisories, flood zones, and soil data with full source provenance.
        </p>
        <div className={styles.presetRow}>
          {PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              className={styles.presetChip}
              onClick={() => onQuickSelect(p)}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const { location, weather, hazards, indicators, advisoriesAndNews, propertyAndFlood, agriculture } = report;

  return (
    <div className={styles.inspectorScroll}>
      {/* Selected Entity Header */}
      <div className={styles.entityHeader}>
        <div className={styles.entityTitleRow}>
          <h2 className={styles.entityName}>{location.name}</h2>
          <span className={styles.entityTypeTag}>{location.entityType}</span>
        </div>
        <div className={styles.entitySub}>{location.displayName}</div>
        <div className={styles.entityCoords}>
          {location.lat.toFixed(4)}°, {location.lng.toFixed(4)}°
          {location.countryCode ? ` · ${location.countryCode}` : ''}
          {loading && <span className={styles.updatingTag}>Updating…</span>}
        </div>
      </div>

      {/* Weather & Climate */}
      <section className={styles.sectionBlock}>
        <div className={styles.sectionHead}>
          <CloudSun size={13} />
          <span>Weather & Climate</span>
        </div>
        {weather.data ? (
          <>
            <div className={styles.kvGrid}>
              <div className={styles.kvCell}>
                <span className={styles.kvLabel}>Temperature</span>
                <span className={styles.kvValue}>{weather.data.temperatureC.toFixed(1)} °C</span>
              </div>
              <div className={styles.kvCell}>
                <span className={styles.kvLabel}>Conditions</span>
                <span className={styles.kvValue}>{weather.data.weatherSummary}</span>
              </div>
              <div className={styles.kvCell}>
                <span className={styles.kvLabel}>Wind</span>
                <span className={styles.kvValue}>{weather.data.windSpeedKmh.toFixed(1)} km/h</span>
              </div>
              <div className={styles.kvCell}>
                <span className={styles.kvLabel}>Humidity</span>
                <span className={styles.kvValue}>{weather.data.humidityPct}%</span>
              </div>
            </div>
            {weather.data.dailyForecast.length > 0 && (
              <div className={styles.forecastStrip}>
                {weather.data.dailyForecast.slice(0, 4).map((d) => (
                  <div key={d.date} className={styles.forecastDay}>
                    <span className={styles.forecastDate}>{d.date.slice(5)}</span>
                    <span className={styles.forecastTemp}>
                      {Math.round(d.tempMaxC)}° / {Math.round(d.tempMinC)}°
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className={styles.unavailableNote}>{weather.error ?? 'Weather data unavailable'}</div>
        )}
        <ProvenanceFooter env={weather} />
      </section>

      {/* Active Hazards Nearby */}
      <section className={styles.sectionBlock}>
        <div className={styles.sectionHead}>
          <AlertTriangle size={13} />
          <span>Hazards Within 800 km ({hazards.data?.length ?? 0})</span>
        </div>
        {hazards.data && hazards.data.length > 0 ? (
          <div className={styles.itemList}>
            {hazards.data.slice(0, 5).map((h) => (
              <div key={h.id} className={styles.listRow}>
                <div className={styles.listRowTitle}>
                  <span className={styles.severityDot} data-severity={h.severity} />
                  <span>{h.title}</span>
                </div>
                <div className={styles.listRowMeta}>
                  <span>{h.category}</span>
                  {h.magnitude != null && <span>M{h.magnitude.toFixed(1)}</span>}
                  {h.distanceKm != null && <span>{h.distanceKm} km</span>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={styles.unavailableNote}>
            {hazards.error ?? 'No active USGS earthquakes (M4+) or NASA EONET hazards detected within 800 km.'}
          </div>
        )}
        <ProvenanceFooter env={hazards} />
      </section>

      {/* Population & Economic Indicators */}
      <section className={styles.sectionBlock}>
        <div className={styles.sectionHead}>
          <Globe2 size={13} />
          <span>Population & Economic Indicators</span>
        </div>
        {indicators.data ? (
          <div className={styles.kvGrid}>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>Country</span>
              <span className={styles.kvValue}>{indicators.data.name}</span>
            </div>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>Population</span>
              <span className={styles.kvValue}>{formatCompactNum(indicators.data.population)}</span>
            </div>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>GDP ({indicators.data.gdpYear ?? 'latest'})</span>
              <span className={styles.kvValue}>{formatCompactNum(indicators.data.gdpUsd, '$')}</span>
            </div>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>GDP / Capita</span>
              <span className={styles.kvValue}>{formatCompactNum(indicators.data.gdpPerCapitaUsd, '$')}</span>
            </div>
          </div>
        ) : (
          <div className={styles.unavailableNote}>{indicators.error ?? 'Country indicators unavailable'}</div>
        )}
        <ProvenanceFooter env={indicators} />
      </section>

      {/* News & Travel Advisories */}
      <section className={styles.sectionBlock}>
        <div className={styles.sectionHead}>
          <Newspaper size={13} />
          <span>Regional News & Advisories ({advisoriesAndNews.data?.length ?? 0})</span>
        </div>
        {advisoriesAndNews.data && advisoriesAndNews.data.length > 0 ? (
          <div className={styles.itemList}>
            {advisoriesAndNews.data.slice(0, 6).map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className={styles.newsRow}
              >
                <div className={styles.newsTitle}>
                  {item.kind === 'advisory' && (
                    <span className={styles.advisoryTag}>L{item.level ?? '?'}</span>
                  )}
                  <span>{item.title}</span>
                  <ExternalLink size={10} className={styles.extIcon} />
                </div>
                <div className={styles.listRowMeta}>
                  <span>{item.source}</span>
                  <span>{item.publishedAt.slice(0, 10)}</span>
                </div>
              </a>
            ))}
          </div>
        ) : (
          <div className={styles.unavailableNote}>
            {advisoriesAndNews.error ?? 'No recent public advisories or GDELT articles returned.'}
          </div>
        )}
        <ProvenanceFooter env={advisoriesAndNews} />
      </section>

      {/* Property Appraisal & Flood Zone */}
      <section className={styles.sectionBlock}>
        <div className={styles.sectionHead}>
          <Home size={13} />
          <span>Property & Flood Records</span>
        </div>
        {propertyAndFlood.data ? (
          <div className={styles.kvGrid}>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>FEMA Flood Zone</span>
              <span className={styles.kvValue}>{propertyAndFlood.data.floodZone ?? 'Not mapped'}</span>
            </div>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>Special Flood Area</span>
              <span className={styles.kvValue}>
                {propertyAndFlood.data.inSpecialFloodHazardArea == null
                  ? '—'
                  : propertyAndFlood.data.inSpecialFloodHazardArea
                    ? 'Yes (SFHA)'
                    : 'No'}
              </span>
            </div>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>Elevation</span>
              <span className={styles.kvValue}>
                {propertyAndFlood.data.elevationM != null ? `${propertyAndFlood.data.elevationM} m` : '—'}
              </span>
            </div>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>Appraisal Portal</span>
              <span className={styles.kvValue}>
                {propertyAndFlood.data.cadPortalUrl ? (
                  <a
                    href={propertyAndFlood.data.cadPortalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.sourceLink}
                  >
                    County CAD ↗
                  </a>
                ) : (
                  '—'
                )}
              </span>
            </div>
          </div>
        ) : (
          <div className={styles.unavailableNote}>
            {propertyAndFlood.error ?? 'Property/flood records unavailable for this location.'}
          </div>
        )}
        <ProvenanceFooter env={propertyAndFlood} />
      </section>

      {/* Agriculture & Soil */}
      <section className={styles.sectionBlock}>
        <div className={styles.sectionHead}>
          <Sprout size={13} />
          <span>Soil & Agricultural Telemetry</span>
        </div>
        {agriculture.data ? (
          <div className={styles.kvGrid}>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>Soil pH</span>
              <span className={styles.kvValue}>{agriculture.data.soilPh ?? '—'}</span>
            </div>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>Organic Carbon</span>
              <span className={styles.kvValue}>
                {agriculture.data.soilOrganicCarbonGKg != null
                  ? `${agriculture.data.soilOrganicCarbonGKg} g/kg`
                  : '—'}
              </span>
            </div>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>Clay / Sand</span>
              <span className={styles.kvValue}>
                {agriculture.data.soilClayPct != null && agriculture.data.soilSandPct != null
                  ? `${agriculture.data.soilClayPct}% / ${agriculture.data.soilSandPct}%`
                  : '—'}
              </span>
            </div>
            <div className={styles.kvCell}>
              <span className={styles.kvLabel}>Soil Moisture</span>
              <span className={styles.kvValue}>
                {agriculture.data.soilMoistureM3 != null
                  ? `${agriculture.data.soilMoistureM3.toFixed(3)} m³/m³`
                  : '—'}
              </span>
            </div>
          </div>
        ) : (
          <div className={styles.unavailableNote}>{agriculture.error ?? 'Soil telemetry unavailable'}</div>
        )}
        <ProvenanceFooter env={agriculture} />
      </section>
    </div>
  );
}
