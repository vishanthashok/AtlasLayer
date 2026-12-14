'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Globe, BarChart2, BookOpen, Shield, PanelLeft, Table2 } from 'lucide-react';
import { useConflictStore } from '../../store/useConflictStore';
import { useWatchlistStore } from '../../store/useWatchlistStore';
import { MavenShell } from '../../components/Maven/MavenShell';
import { ConflictFilterBar } from '../../components/Conflict/ConflictFilterBar';
import { TopRiskTable } from '../../components/Conflict/TopRiskTable';
import { NewsSignalFeed } from '../../components/Conflict/NewsSignalFeed';
import { CountryDetailDrawer } from '../../components/Conflict/CountryDetailDrawer';
import { RiskLegend } from '../../components/Conflict/RiskLegend';
import { UpdateBanner } from '../../components/Conflict/UpdateBanner';
import { WatchlistSidebar } from '../../components/Conflict/WatchlistSidebar';
import type { ConflictUpdateEvent } from '../../lib/conflict/types';
import styles from './page.module.css';

const WorldHeatMap = dynamic(
  () => import('../../components/Conflict/WorldHeatMap').then((m) => m.WorldHeatMap),
  { ssr: false, loading: () => <div className={styles.mapSkeleton}>LOADING GEOSPATIAL LAYER…</div> }
);

const LinkGraph = dynamic(
  () => import('../../components/Conflict/LinkGraph').then((m) => m.LinkGraph),
  { ssr: false, loading: () => <div className={styles.mapSkeleton}>LOADING LINK ANALYSIS…</div> }
);

const MissionWorkbook = dynamic(
  () => import('../../components/Conflict/MissionWorkbook').then((m) => m.MissionWorkbook),
  { ssr: false }
);

type Tab = 'globe' | 'graph' | 'workbook';

const BOOTSTRAP_FLAG = 'conflict_bootstrapped';

interface RefreshResponse {
  ok?: boolean;
  schemaMissing?: boolean;
  hint?: string;
  error?: string;
}

function BootstrapOverlay() {
  return (
    <div className={styles.bootstrapOverlay}>
      <div className={styles.bootstrapCard}>
        <div className={styles.bootSpinner} />
        Bootstrapping ConflictLens — fetching advisories, news, and signals…
      </div>
    </div>
  );
}

function SchemaMissingPanel({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={styles.schemaMissingPanel}>
      <div className={styles.schemaMissingTitle}>CONFLICTLENS SCHEMA NOT APPLIED</div>
      <div className={styles.schemaMissingBody}>
        Run <code>supabase/schema.sql</code> in the Supabase SQL editor, then retry.
      </div>
      <button type="button" onClick={onRetry} className={styles.schemaMissingRetry}>
        Retry
      </button>
    </div>
  );
}

function ConflictBackendBanner({
  code,
  hint,
  usedAnonFallback,
  isMock,
}: {
  code: string | null;
  hint: string | null;
  usedAnonFallback: boolean;
  isMock: boolean;
}) {
  if (!code && !usedAnonFallback && !isMock) return null;

  const isError =
    code === 'supabase_unconfigured' ||
    code === 'heatmap_query_failed' ||
    code === 'heatmap_fetch_failed' ||
    code === 'conflict_schema_missing' ||
    code === 'conflict_no_country_rows';

  const cls = isError ? styles.backendBannerError : styles.backendBannerInfo;

  return (
    <div className={`${styles.backendBanner} ${cls}`}>
      <Shield size={12} className={styles.bannerIcon} />
      <div>
        {isMock && !code && (
          <div className={styles.bannerTitle}>DEMO MODE — Live Supabase data not connected</div>
        )}
        {code === 'supabase_unconfigured' && (
          <div className={styles.bannerTitle}>Supabase not configured — showing demo data</div>
        )}
        {code === 'conflict_schema_missing' && (
          <div className={styles.bannerTitle}>ConflictLens tables missing</div>
        )}
        {code === 'conflict_no_country_rows' && (
          <div className={styles.bannerTitle}>Country data not seeded — showing demo data</div>
        )}
        {code === 'heatmap_query_failed' && (
          <div className={styles.bannerTitle}>Database query failed — showing demo data</div>
        )}
        {usedAnonFallback && !isError && (
          <div className={styles.bannerTitle}>Read-only Supabase mode</div>
        )}
        {hint && <div className={styles.bannerHint}>{hint}</div>}
      </div>
    </div>
  );
}

export default function ConflictPage() {
  const {
    filteredCountries,
    countries,
    selectedCountry,
    fetchHeatmap,
    selectCountry,
    lastUpdated,
    isLoading,
    filters,
    heatmapApiError,
    heatmapApiHint,
    heatmapUsedAnonFallback,
  } = useConflictStore();

  const { unreadCount, markAllRead, alerts, watchedIsos, hydrate, checkForAlerts } =
    useWatchlistStore();

  const [activeTab, setActiveTab] = useState<Tab>('globe');
  const [showWatchlist, setShowWatchlist] = useState(true);
  const [showDataRow, setShowDataRow] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const prevCountriesRef = useRef(countries);
  const eventSourceRef = useRef<EventSource | null>(null);
  const didBootstrapRef = useRef(false);

  const isMockData =
    heatmapApiError === 'supabase_unconfigured' || heatmapApiError === 'conflict_no_country_rows';

  const connStatus: 'live' | 'demo' | 'offline' = sseConnected
    ? 'live'
    : isMockData
      ? 'demo'
      : filteredCountries.length > 0 && !heatmapApiError
        ? 'live'
        : 'demo';

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    void fetchHeatmap();
  }, [fetchHeatmap, filters.region, filters.stateDeptLevel]);

  useEffect(() => {
    if (countries.length > 0 && prevCountriesRef.current.length > 0) {
      checkForAlerts(countries, prevCountriesRef.current);
    }
    prevCountriesRef.current = countries;
  }, [countries, checkForAlerts]);

  useEffect(() => {
    if (didBootstrapRef.current) return;
    if (isLoading) return;
    if (filteredCountries.length > 0) return;
    if (typeof window === 'undefined') return;
    if (window.localStorage.getItem(BOOTSTRAP_FLAG) === '1') return;

    didBootstrapRef.current = true;
    void (async () => {
      setBootstrapping(true);
      setBannerMsg('Bootstrapping ConflictLens…');
      try {
        const resp = await fetch('/api/conflict/refresh?step=bootstrap', { method: 'POST' });
        const data = (await resp.json().catch(() => ({}))) as RefreshResponse;
        if (resp.status === 412 && data.schemaMissing) {
          setSchemaMissing(true);
          setBannerMsg(null);
          return;
        }
        if (!resp.ok || !data.ok) {
          setBannerMsg(data.error ?? 'Bootstrap failed');
          return;
        }
        window.localStorage.setItem(BOOTSTRAP_FLAG, '1');
        await fetchHeatmap();
        setRefreshKey((k) => k + 1);
        setBannerMsg('ConflictLens ready');
      } catch (e) {
        setBannerMsg(`Bootstrap error: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        setBootstrapping(false);
      }
    })();
  }, [filteredCountries.length, isLoading, fetchHeatmap]);

  useEffect(() => {
    function open() {
      const es = new EventSource('/api/conflict/stream');
      eventSourceRef.current = es;
      es.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data) as ConflictUpdateEvent | { event: 'heartbeat' };
          if (data.event === 'scores_updated' || data.event === 'advisories_refreshed') {
            setBannerMsg(
              data.event === 'scores_updated' ? 'Risk scores updated' : 'Advisories refreshed'
            );
            void fetchHeatmap();
            setRefreshKey((k) => k + 1);
            setSseConnected(true);
          }
        } catch {
          /* ignore */
        }
      };
      es.onerror = () => {
        es.close();
        eventSourceRef.current = null;
        setTimeout(open, 5000);
      };
    }
    open();
    return () => {
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
    };
  }, [fetchHeatmap]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const resp = await fetch('/api/conflict/refresh?step=all', { method: 'POST' });
      if (resp.status === 412) setSchemaMissing(true);
      else setSchemaMissing(false);
    } catch {
      /* ignore */
    } finally {
      await fetchHeatmap();
      setRefreshKey((k) => k + 1);
      setRefreshing(false);
    }
  }, [fetchHeatmap]);

  const highRiskCount = useMemo(
    () => filteredCountries.filter((c) => (c.state_dept_level ?? 0) >= 3 || c.composite_score >= 0.6).length,
    [filteredCountries]
  );

  const railTools = [
    {
      id: 'tab-globe',
      label: 'Geospatial Globe View',
      icon: <Globe size={14} />,
      active: activeTab === 'globe',
      onClick: () => setActiveTab('globe'),
    },
    {
      id: 'tab-graph',
      label: 'Entity Link Graph',
      icon: <BarChart2 size={14} />,
      active: activeTab === 'graph',
      onClick: () => setActiveTab('graph'),
    },
    {
      id: 'tab-workbook',
      label: 'Mission Workbook',
      icon: <BookOpen size={14} />,
      active: activeTab === 'workbook',
      onClick: () => setActiveTab('workbook'),
    },
    {
      id: 'toggle-watchlist',
      label: 'Toggle Watchlist Inspector',
      icon: <PanelLeft size={14} />,
      active: showWatchlist,
      onClick: () => setShowWatchlist((v) => !v),
    },
    {
      id: 'toggle-table',
      label: 'Toggle Risk Table & Signal Feed',
      icon: <Table2 size={14} />,
      active: showDataRow,
      onClick: () => setShowDataRow((v) => !v),
    },
  ];

  const toolbarRight = (
    <div className={styles.toolbarRightGroup}>
      {lastUpdated && (
        <span className={styles.syncTime}>SYNC {new Date(lastUpdated).toLocaleTimeString()}</span>
      )}
      <div className={styles.alertAnchor}>
        <button
          type="button"
          className={styles.bellBtn}
          onClick={() => {
            setShowAlerts((v) => !v);
            if (unreadCount > 0) markAllRead();
          }}
          aria-label="Watchlist alerts"
        >
          <Bell size={12} />
          {unreadCount > 0 && <span className={styles.bellBadge}>{unreadCount}</span>}
        </button>
        {showAlerts && (
          <div className={styles.alertsDropdown}>
            <div className={styles.alertsDropHeader}>
              <span>WATCHLIST ALERTS</span>
              <button
                type="button"
                className={styles.alertsClearBtn}
                onClick={() => setShowAlerts(false)}
              >
                Close
              </button>
            </div>
            {alerts.slice(0, 8).map((a) => (
              <div key={a.id} className={styles.alertDropItem}>
                <div>
                  <div className={styles.alertDropName}>{a.entityName}</div>
                  <div className={styles.alertDropMsg}>{a.message}</div>
                </div>
              </div>
            ))}
            {alerts.length === 0 && <div className={styles.alertsEmpty}>No active alerts</div>}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <MavenShell
      activeModule="conflict"
      scenarioName="ConflictLens // Global Situation"
      status={connStatus}
      toolbarCenter={
        <div className={styles.toolbarFilterWrap}>
          <ConflictFilterBar onRefresh={onRefresh} isRefreshing={refreshing || isLoading} />
        </div>
      }
      toolbarRight={toolbarRight}
      railTools={railTools}
      timelineTracks={[
        { id: 'countries', label: 'Monitored Territories', count: String(filteredCountries.length), color: 'blue' },
        { id: 'watchlist', label: 'Watchlist Entities', count: String(watchedIsos.size), color: 'turquoise' },
        { id: 'highrisk', label: 'Elevated Risk Zones', count: String(highRiskCount), color: 'orange' },
      ]}
      timelineWindowLabel="GLOBAL RISK & ADVISORY TIMELINE"
    >
      <div className={styles.workspace}>
        <ConflictBackendBanner
          code={heatmapApiError}
          hint={heatmapApiHint}
          usedAnonFallback={heatmapUsedAnonFallback}
          isMock={isMockData}
        />

        {/* Sub-view Tab Strip */}
        <div className={styles.tabBar}>
          <button
            type="button"
            className={`${styles.tab} ${activeTab === 'globe' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('globe')}
          >
            <Globe size={12} /> Globe View
          </button>
          <button
            type="button"
            className={`${styles.tab} ${activeTab === 'graph' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('graph')}
          >
            <BarChart2 size={12} /> Link Graph
          </button>
          <button
            type="button"
            className={`${styles.tab} ${activeTab === 'workbook' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('workbook')}
          >
            <BookOpen size={12} /> Mission Workbook
          </button>
        </div>

        {/* Workspace Body */}
        <div className={styles.body}>
          {showWatchlist && (
            <div className={styles.sidebarWrap}>
              <WatchlistSidebar />
            </div>
          )}

          <div className={styles.contentArea}>
            {activeTab === 'globe' && (
              <div className={styles.globeLayout}>
                <section className={styles.mapSection}>
                  <WorldHeatMap
                    key={refreshKey}
                    countries={filteredCountries}
                    onSelect={selectCountry}
                    selectedIso={selectedCountry?.iso_a2 ?? null}
                  />
                  <div className={styles.legendWrap}>
                    <RiskLegend lastUpdated={lastUpdated} />
                  </div>
                  <div className={styles.updateBannerWrap}>
                    <UpdateBanner message={bannerMsg} onDismiss={() => setBannerMsg(null)} />
                  </div>
                  {bootstrapping && <BootstrapOverlay />}
                  {schemaMissing && <SchemaMissingPanel onRetry={onRefresh} />}
                </section>

                {showDataRow && (
                  <div className={styles.dataRow}>
                    <div className={styles.dataCell}>
                      <TopRiskTable
                        countries={filteredCountries}
                        onSelect={selectCountry}
                        selectedIso={selectedCountry?.iso_a2 ?? null}
                      />
                    </div>
                    <div className={styles.dataCell}>
                      <NewsSignalFeed refreshKey={refreshKey} />
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'graph' && (
              <div className={styles.fullPanel}>
                <LinkGraph
                  countries={filteredCountries}
                  onSelectCountry={(iso) => {
                    const c = filteredCountries.find((item) => item.iso_a2 === iso);
                    if (c) {
                      selectCountry(c);
                      setActiveTab('globe');
                    }
                  }}
                />
              </div>
            )}

            {activeTab === 'workbook' && (
              <div className={styles.fullPanel}>
                <MissionWorkbook />
              </div>
            )}
          </div>
        </div>

        <CountryDetailDrawer country={selectedCountry} onClose={() => selectCountry(null)} />
      </div>
    </MavenShell>
  );
}
