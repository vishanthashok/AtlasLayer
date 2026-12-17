'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Layers,
  Search,
  Table2,
  Bookmark,
  Trash2,
  RefreshCw,
  PanelLeft,
  PanelRight,
  X,
  Crosshair,
} from 'lucide-react';
import { MavenShell } from '../Maven/MavenShell';
import { AtlasMapCanvas, type BasemapMode } from './AtlasMapCanvas';
import { LocationInspector } from './LocationInspector';
import type {
  GeocodeResult,
  LiveHazardEvent,
  LocationIntelligenceReport,
  ProvenanceEnvelope,
} from '../../lib/intelligence/types';
import {
  deleteWorkspace,
  saveWorkspace,
  subscribeWorkspaces,
  type SavedWorkspace,
} from '../../lib/firebase/workspaces';
import styles from './AtlasWorkspace.module.css';

export function AtlasWorkspace() {
  // Resizable & collapsible panels
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [tableOpen, setTableOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(270);
  const [rightWidth, setRightWidth] = useState(348);
  const [tableHeight] = useState(200);

  // Map viewport & layers
  const [center, setCenter] = useState<[number, number]>([-97.7431, 30.2672]);
  const [zoom, setZoom] = useState<number>(3.2);
  const [basemap, setBasemap] = useState<BasemapMode>('dark');
  const [showEarthquakes, setShowEarthquakes] = useState(true);
  const [showDisasters, setShowDisasters] = useState(true);
  const viewportRef = useRef<{ center: [number, number]; zoom: number }>({
    center: [-97.7431, 30.2672],
    zoom: 3.2,
  });

  // Live global hazards feed
  const [hazardsEnv, setHazardsEnv] = useState<ProvenanceEnvelope<LiveHazardEvent[]> | null>(null);
  const [hazardsLoading, setHazardsLoading] = useState(true);
  const [tableFilter, setTableFilter] = useState<'all' | 'earthquake' | 'wildfire' | 'storm' | 'volcano' | 'flood'>('all');

  // Geographic search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Selected entity & live intelligence report
  const [selectedPoint, setSelectedPoint] = useState<{ lat: number; lng: number; name?: string } | null>(null);
  const [report, setReport] = useState<LocationIntelligenceReport | null>(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelError, setIntelError] = useState<string | null>(null);
  const [lastQuery, setLastQuery] = useState<{
    lat: number;
    lng: number;
    name?: string;
    countryCode?: string;
    countryName?: string;
  } | null>(null);

  // Saved workspaces (Firestore real-time + localStorage fallback)
  const [workspaces, setWorkspaces] = useState<SavedWorkspace[]>([]);
  const [workspaceSource, setWorkspaceSource] = useState<'firestore' | 'local'>('local');
  const [workspaceName, setWorkspaceName] = useState('');

  // Load live global hazards on mount
  const fetchHazardsPayload = useCallback(async () => {
    try {
      const res = await fetch('/api/layers/hazards');
      const json = (await res.json()) as ProvenanceEnvelope<LiveHazardEvent[]>;
      setHazardsEnv(json);
    } catch {
      setHazardsEnv({
        data: [],
        source: 'USGS + NASA EONET',
        fetchedAt: new Date().toISOString(),
        freshness: 'unavailable',
        error: 'Could not reach live hazards endpoint',
      });
    } finally {
      setHazardsLoading(false);
    }
  }, []);

  const loadHazards = useCallback(async () => {
    setHazardsLoading(true);
    await fetchHazardsPayload();
  }, [fetchHazardsPayload]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!active) return;
      await fetchHazardsPayload();
    };
    void run();
    const timer = window.setInterval(() => {
      void fetchHazardsPayload();
    }, 5 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [fetchHazardsPayload]);

  // Subscribe to saved workspaces
  useEffect(() => {
    return subscribeWorkspaces((items, source) => {
      setWorkspaces(items);
      setWorkspaceSource(source);
    });
  }, []);

  // Fetch full location intelligence report
  const inspectLocation = useCallback(
    async (params: {
      lat: number;
      lng: number;
      name?: string;
      countryCode?: string;
      countryName?: string;
      targetZoom?: number;
    }) => {
      setLastQuery(params);
      setSelectedPoint({ lat: params.lat, lng: params.lng, name: params.name });
      setRightOpen(true);
      setIntelLoading(true);
      setIntelError(null);

      if (params.targetZoom != null) {
        setCenter([params.lng, params.lat]);
        setZoom(params.targetZoom);
      }

      try {
        const qs = new URLSearchParams({
          lat: params.lat.toFixed(5),
          lng: params.lng.toFixed(5),
        });
        if (params.name) qs.set('name', params.name);
        if (params.countryCode) qs.set('iso2', params.countryCode);
        if (params.countryName) qs.set('country', params.countryName);

        const res = await fetch(`/api/intelligence?${qs.toString()}`);
        if (!res.ok) {
          throw new Error(`Intelligence query failed (${res.status})`);
        }
        const data = (await res.json()) as LocationIntelligenceReport;
        setReport(data);
      } catch (err) {
        setIntelError(err instanceof Error ? err.message : 'Failed to retrieve location intelligence');
      } finally {
        setIntelLoading(false);
      }
    },
    []
  );

  // Geographic search submit
  const handleGeocodeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const json = (await res.json()) as ProvenanceEnvelope<GeocodeResult[]>;
      setSearchResults(json.data ?? []);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  // Drag-resize handlers for left and right panels
  const startResize = (side: 'left' | 'right') => (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const initial = side === 'left' ? leftWidth : rightWidth;

    const onMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX;
      if (side === 'left') {
        setLeftWidth(Math.max(220, Math.min(420, initial + delta)));
      } else {
        setRightWidth(Math.max(280, Math.min(520, initial - delta)));
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = workspaceName.trim() || report?.location.name || `Workspace ${workspaces.length + 1}`;
    const ws: SavedWorkspace = {
      id: `ws_${Date.now()}`,
      name: title,
      module: 'atlas',
      center: viewportRef.current.center,
      zoom: viewportRef.current.zoom,
      basemap,
      layers: {
        earthquakes: showEarthquakes,
        disasters: showDisasters,
        boundaries: true,
      },
      selectedLocation: report
        ? {
            name: report.location.name,
            lat: report.location.lat,
            lng: report.location.lng,
            countryCode: report.location.countryCode,
          }
        : null,
      updatedAt: new Date().toISOString(),
    };
    await saveWorkspace(ws);
    setWorkspaceName('');
    if (workspaceSource === 'local') {
      setWorkspaces((prev) => [ws, ...prev.filter((w) => w.id !== ws.id)]);
    }
  };

  const handleLoadWorkspace = (ws: SavedWorkspace) => {
    setBasemap(ws.basemap);
    setShowEarthquakes(ws.layers.earthquakes);
    setShowDisasters(ws.layers.disasters);
    setCenter(ws.center);
    setZoom(ws.zoom);
    if (ws.selectedLocation) {
      void inspectLocation({
        lat: ws.selectedLocation.lat,
        lng: ws.selectedLocation.lng,
        name: ws.selectedLocation.name,
        countryCode: ws.selectedLocation.countryCode,
      });
    }
  };

  const handleDeleteWorkspace = async (id: string) => {
    await deleteWorkspace(id);
    if (workspaceSource === 'local') {
      setWorkspaces((prev) => prev.filter((w) => w.id !== id));
    }
  };

  const allHazards = useMemo(() => hazardsEnv?.data ?? [], [hazardsEnv]);
  const eqCount = useMemo(() => allHazards.filter((h) => h.category === 'earthquake').length, [allHazards]);
  const disasterCount = useMemo(() => allHazards.filter((h) => h.category !== 'earthquake').length, [allHazards]);

  const filteredTableRows = useMemo(() => {
    if (tableFilter === 'all') return allHazards;
    return allHazards.filter((h) => h.category === tableFilter);
  }, [allHazards, tableFilter]);

  const feedStatus: 'live' | 'demo' | 'offline' =
    hazardsEnv?.freshness === 'live'
      ? 'live'
      : hazardsEnv?.freshness === 'cached'
        ? 'demo'
        : hazardsLoading
          ? 'live'
          : 'offline';

  return (
    <MavenShell
      activeModule="hub"
      scenarioName={report ? `${report.location.name} · Geospatial Analysis` : 'Global Geospatial Workspace'}
      status={feedStatus}
      statusLabel={
        hazardsLoading
          ? 'Syncing'
          : hazardsEnv?.freshness === 'live'
            ? `Live (${allHazards.length})`
            : hazardsEnv?.freshness === 'cached'
              ? `Cached (${allHazards.length})`
              : 'Degraded'
      }
      onSearchClick={() => {
        setLeftOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      }}
      railTools={[
        {
          id: 'layers',
          label: 'Toggle Search & Layers Panel',
          icon: <Layers size={14} />,
          active: leftOpen,
          onClick: () => setLeftOpen((v) => !v),
        },
        {
          id: 'table',
          label: 'Toggle Live Events Data Table',
          icon: <Table2 size={14} />,
          active: tableOpen,
          onClick: () => setTableOpen((v) => !v),
        },
        {
          id: 'inspector',
          label: 'Toggle Location Inspector',
          icon: <Crosshair size={14} />,
          active: rightOpen,
          onClick: () => setRightOpen((v) => !v),
        },
      ]}
    >
      <div className={styles.workspaceRoot}>
        {/* Resizable Left Analytical Panel: Search, Layers, Saved Workspaces */}
        {leftOpen && (
          <>
            <aside className={styles.leftPanel} style={{ width: leftWidth }}>
              <div className={styles.panelHeader}>
                <span className={styles.panelTitle}>
                  <Layers size={12} /> Layers & Search
                </span>
                <button
                  type="button"
                  className={styles.panelCloseBtn}
                  onClick={() => setLeftOpen(false)}
                  aria-label="Collapse left panel"
                >
                  <X size={13} />
                </button>
              </div>

              <div className={styles.panelScroll}>
                {/* Geographic Search */}
                <div className={styles.controlGroup}>
                  <span className={styles.groupLabel}>Geographic Search</span>
                  <form onSubmit={handleGeocodeSearch} className={styles.searchForm}>
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="City, country, county, address…"
                      className={styles.searchInput}
                    />
                    <button type="submit" className={styles.primaryBtn} disabled={searching}>
                      <Search size={12} />
                    </button>
                  </form>
                  {searchResults.length > 0 && (
                    <div className={styles.searchResults}>
                      {searchResults.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          className={styles.searchResultItem}
                          onClick={() => {
                            setSearchResults([]);
                            void inspectLocation({
                              lat: r.lat,
                              lng: r.lng,
                              name: r.name,
                              countryCode: r.countryCode,
                              countryName: r.countryName,
                              targetZoom: r.entityType === 'country' ? 5 : r.entityType === 'parcel' ? 14 : 9,
                            });
                          }}
                        >
                          <span className={styles.searchResultTitle}>{r.name}</span>
                          <span className={styles.searchResultSub}>{r.displayName}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Basemap Selector */}
                <div className={styles.controlGroup}>
                  <span className={styles.groupLabel}>Basemap</span>
                  <div className={styles.segmentedRow}>
                    {(['dark', 'light', 'satellite'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`${styles.segBtn} ${basemap === mode ? styles.segBtnActive : ''}`}
                        onClick={() => setBasemap(mode)}
                      >
                        {mode === 'dark' ? 'Graphite' : mode === 'light' ? 'Light' : 'Satellite'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Interactive Geographic Layers */}
                <div className={styles.controlGroup}>
                  <div className={styles.groupLabel}>
                    <span>Live Data Layers</span>
                    <button
                      type="button"
                      className={styles.panelCloseBtn}
                      onClick={() => void loadHazards()}
                      title="Refresh live feeds"
                      aria-label="Refresh live feeds"
                    >
                      <RefreshCw size={11} />
                    </button>
                  </div>

                  <label className={styles.layerToggle}>
                    <span className={styles.layerToggleLeft}>
                      <input
                        type="checkbox"
                        checked={showEarthquakes}
                        onChange={(e) => setShowEarthquakes(e.target.checked)}
                      />
                      <span>USGS Earthquakes (M4+)</span>
                    </span>
                    <span className={styles.layerCount}>{eqCount}</span>
                  </label>

                  <label className={styles.layerToggle}>
                    <span className={styles.layerToggleLeft}>
                      <input
                        type="checkbox"
                        checked={showDisasters}
                        onChange={(e) => setShowDisasters(e.target.checked)}
                      />
                      <span>NASA EONET Hazards</span>
                    </span>
                    <span className={styles.layerCount}>{disasterCount}</span>
                  </label>
                </div>

                {/* Saved Analytical Workspaces */}
                <div className={styles.controlGroup}>
                  <div className={styles.groupLabel}>
                    <span>Saved Workspaces</span>
                    <span>{workspaceSource === 'firestore' ? 'Firestore' : 'Local'}</span>
                  </div>
                  <form onSubmit={handleSaveWorkspace} className={styles.searchForm}>
                    <input
                      type="text"
                      value={workspaceName}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      placeholder="Workspace name…"
                      className={styles.searchInput}
                    />
                    <button type="submit" className={styles.secondaryBtn} title="Save current view">
                      <Bookmark size={11} /> Save
                    </button>
                  </form>
                  {workspaces.length === 0 ? (
                    <span className={styles.mutedCaption}>
                      No saved workspaces yet. Save your active map extent, layers, and selected location.
                    </span>
                  ) : (
                    <div className={styles.itemList}>
                      {workspaces.map((ws) => (
                        <div key={ws.id} className={styles.workspaceItem}>
                          <button
                            type="button"
                            className={styles.workspaceLoadBtn}
                            onClick={() => handleLoadWorkspace(ws)}
                          >
                            {ws.name}
                          </button>
                          <button
                            type="button"
                            className={styles.panelCloseBtn}
                            onClick={() => void handleDeleteWorkspace(ws.id)}
                            aria-label={`Delete ${ws.name}`}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </aside>
            <div className={styles.resizeHandleV} onMouseDown={startResize('left')} />
          </>
        )}

        {/* Center Full-Screen Map + Dockable Bottom Data Table */}
        <div className={styles.centerColumn}>
          <div className={styles.mapStage}>
            <div className={styles.floatingControls}>
              {!leftOpen && (
                <button type="button" className={styles.floatingBtn} onClick={() => setLeftOpen(true)}>
                  <PanelLeft size={12} /> Layers
                </button>
              )}
              {!tableOpen && (
                <button type="button" className={styles.floatingBtn} onClick={() => setTableOpen(true)}>
                  <Table2 size={12} /> Events ({allHazards.length})
                </button>
              )}
              {!rightOpen && (
                <button type="button" className={styles.floatingBtn} onClick={() => setRightOpen(true)}>
                  <PanelRight size={12} /> Inspector
                </button>
              )}
            </div>

            <AtlasMapCanvas
              center={center}
              zoom={zoom}
              basemap={basemap}
              hazards={allHazards}
              showEarthquakes={showEarthquakes}
              showDisasters={showDisasters}
              selectedPoint={selectedPoint}
              onViewportChange={(c, z) => {
                viewportRef.current = { center: c, zoom: z };
              }}
              onSelectCoordinate={(lat, lng) => {
                void inspectLocation({ lat, lng });
              }}
              onSelectHazard={(hazard) => {
                void inspectLocation({
                  lat: hazard.lat,
                  lng: hazard.lng,
                  name: hazard.title,
                  targetZoom: 6.5,
                });
              }}
            />
          </div>

          {/* Dockable Live Events Data Table */}
          {tableOpen && (
            <section className={styles.tableDock} style={{ height: tableHeight }}>
              <div className={styles.tableHeader}>
                <div className={styles.panelTitle}>
                  <Table2 size={12} />
                  <span>Live Global Events ({filteredTableRows.length})</span>
                </div>
                <div className={styles.tableFilters}>
                  {(['all', 'earthquake', 'wildfire', 'storm', 'volcano', 'flood'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`${styles.filterChip} ${tableFilter === cat ? styles.filterChipActive : ''}`}
                      onClick={() => setTableFilter(cat)}
                    >
                      {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={styles.panelCloseBtn}
                    onClick={() => setTableOpen(false)}
                    aria-label="Close events table"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>

              <div className={styles.tableWrap}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th>Severity</th>
                      <th>Type</th>
                      <th>Event</th>
                      <th>Coords</th>
                      <th>Source</th>
                      <th>Timestamp (UTC)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTableRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className={styles.monoCell}>
                          {hazardsLoading ? 'Loading live USGS and NASA EONET feeds…' : 'No matching active events.'}
                        </td>
                      </tr>
                    ) : (
                      filteredTableRows.slice(0, 60).map((row) => (
                        <tr
                          key={row.id}
                          onClick={() =>
                            void inspectLocation({
                              lat: row.lat,
                              lng: row.lng,
                              name: row.title,
                              targetZoom: 6.5,
                            })
                          }
                        >
                          <td>
                            <span className={styles.severityDot} data-severity={row.severity} />{' '}
                            {row.severity}
                          </td>
                          <td className={styles.monoCell}>
                            {row.category}
                            {row.magnitude != null ? ` M${row.magnitude.toFixed(1)}` : ''}
                          </td>
                          <td>{row.title}</td>
                          <td className={styles.monoCell}>
                            {row.lat.toFixed(2)}, {row.lng.toFixed(2)}
                          </td>
                          <td className={styles.monoCell}>{row.source}</td>
                          <td className={styles.monoCell}>{row.timestamp.slice(0, 16).replace('T', ' ')}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {/* Resizable Right Contextual Entity Inspector */}
        {rightOpen && (
          <>
            <div className={styles.resizeHandleV} onMouseDown={startResize('right')} />
            <aside className={styles.rightPanel} style={{ width: rightWidth }}>
              <div className={styles.panelHeader}>
                <span className={styles.panelTitle}>
                  <Crosshair size={12} /> Location Intelligence
                </span>
                <button
                  type="button"
                  className={styles.panelCloseBtn}
                  onClick={() => setRightOpen(false)}
                  aria-label="Collapse inspector panel"
                >
                  <X size={13} />
                </button>
              </div>

              <LocationInspector
                report={report}
                loading={intelLoading}
                error={intelError}
                onRetry={
                  lastQuery ? () => void inspectLocation(lastQuery) : undefined
                }
                onQuickSelect={(preset) =>
                  void inspectLocation({
                    lat: preset.lat,
                    lng: preset.lng,
                    name: preset.name,
                    countryCode: preset.countryCode,
                    countryName: preset.countryName,
                    targetZoom: 8,
                  })
                }
              />
            </aside>
          </>
        )}
      </div>
    </MavenShell>
  );
}
