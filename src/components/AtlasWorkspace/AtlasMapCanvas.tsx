'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { LiveHazardEvent } from '../../lib/intelligence/types';

export type BasemapMode = 'dark' | 'light' | 'satellite';

interface AtlasMapCanvasProps {
  center: [number, number]; // [lng, lat]
  zoom: number;
  basemap: BasemapMode;
  hazards: LiveHazardEvent[];
  showEarthquakes: boolean;
  showDisasters: boolean;
  selectedPoint: { lat: number; lng: number; name?: string } | null;
  onSelectCoordinate: (lat: number, lng: number) => void;
  onSelectHazard: (hazard: LiveHazardEvent) => void;
  onViewportChange?: (center: [number, number], zoom: number) => void;
}

function buildRasterStyle(basemap: BasemapMode): StyleSpecification {
  const tiles =
    basemap === 'light'
      ? ['https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png']
      : basemap === 'satellite'
        ? ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}']
        : ['https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png'];

  const attribution =
    basemap === 'satellite'
      ? 'Tiles © Esri'
      : '© OpenStreetMap contributors © CARTO';

  return {
    version: 8,
    sources: {
      basemap: {
        type: 'raster',
        tiles,
        tileSize: 256,
        attribution,
      },
    },
    layers: [
      {
        id: 'basemap-layer',
        type: 'raster',
        source: 'basemap',
        minzoom: 0,
        maxzoom: 19,
      },
    ],
  };
}

function hazardsToGeoJson(
  hazards: LiveHazardEvent[],
  showEarthquakes: boolean,
  showDisasters: boolean
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: hazards
      .filter((h) =>
        h.category === 'earthquake' ? showEarthquakes : showDisasters
      )
      .map((h) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [h.lng, h.lat],
        },
        properties: {
          id: h.id,
          category: h.category,
          title: h.title,
          severity: h.severity,
          magnitude: h.magnitude ?? 0,
          source: h.source,
        },
      })),
  };
}

export function AtlasMapCanvas({
  center,
  zoom,
  basemap,
  hazards,
  showEarthquakes,
  showDisasters,
  selectedPoint,
  onSelectCoordinate,
  onSelectHazard,
  onViewportChange,
}: AtlasMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const hazardsRef = useRef<LiveHazardEvent[]>(hazards);
  const [cursorCoord, setCursorCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [liveZoom, setLiveZoom] = useState<number>(zoom);
  const [mapReady, setMapReady] = useState(false);

  const onSelectCoordRef = useRef(onSelectCoordinate);
  const onSelectHazardRef = useRef(onSelectHazard);
  const onViewportRef = useRef(onViewportChange);

  useEffect(() => {
    hazardsRef.current = hazards;
    onSelectCoordRef.current = onSelectCoordinate;
    onSelectHazardRef.current = onSelectHazard;
    onViewportRef.current = onViewportChange;
  }, [hazards, onSelectCoordinate, onSelectHazard, onViewportChange]);

  const ensureHazardLayers = (map: maplibregl.Map) => {
    const geojson = hazardsToGeoJson(hazardsRef.current, showEarthquakes, showDisasters);
    if (!map.getSource('live-hazards')) {
      map.addSource('live-hazards', { type: 'geojson', data: geojson });
    } else {
      const src = map.getSource('live-hazards') as maplibregl.GeoJSONSource | undefined;
      src?.setData(geojson);
    }

    if (!map.getLayer('live-hazards-circle')) {
      map.addLayer({
        id: 'live-hazards-circle',
        type: 'circle',
        source: 'live-hazards',
        paint: {
          'circle-radius': [
            'case',
            ['==', ['get', 'severity'], 'critical'],
            9,
            ['==', ['get', 'severity'], 'high'],
            7,
            ['==', ['get', 'severity'], 'moderate'],
            5.5,
            4.5,
          ],
          'circle-color': [
            'match',
            ['get', 'category'],
            'earthquake',
            '#ec9a3c',
            'wildfire',
            '#e76a6e',
            'storm',
            '#4c90f0',
            'volcano',
            '#cd4246',
            'flood',
            '#13c9ba',
            '#8f99a8',
          ],
          'circle-opacity': 0.85,
          'circle-stroke-width': 1.25,
          'circle-stroke-color': '#111418',
        },
      });
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildRasterStyle(basemap),
      center,
      zoom,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-right');

    map.on('load', () => {
      ensureHazardLayers(map);
      setMapReady(true);
    });

    map.on('mousemove', (e: maplibregl.MapMouseEvent) => {
      setCursorCoord({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    });

    map.on('moveend', () => {
      const c = map.getCenter();
      const z = map.getZoom();
      setLiveZoom(z);
      onViewportRef.current?.([c.lng, c.lat], z);
    });

    map.on('mouseenter', 'live-hazards-circle', () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'live-hazards-circle', () => {
      map.getCanvas().style.cursor = '';
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      const features = map.getLayer('live-hazards-circle')
        ? map.queryRenderedFeatures(e.point, { layers: ['live-hazards-circle'] })
        : [];
      if (features.length > 0) {
        const id = features[0].properties?.id;
        const found = hazardsRef.current.find((h) => h.id === id);
        if (found) {
          onSelectHazardRef.current(found);
          return;
        }
      }
      onSelectCoordRef.current(e.lngLat.lat, e.lngLat.lng);
    });

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      markerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update basemap style cleanly
  const prevBasemapRef = useRef<BasemapMode>(basemap);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevBasemapRef.current === basemap) return;
    prevBasemapRef.current = basemap;
    map.setStyle(buildRasterStyle(basemap));
    map.once('style.load', () => {
      ensureHazardLayers(map);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basemap]);

  // Update hazard GeoJSON source when data or layer toggles change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (map.isStyleLoaded()) {
      ensureHazardLayers(map);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hazards, showEarthquakes, showDisasters, mapReady]);

  // Fly to center/zoom when externally requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const current = map.getCenter();
    const dist = Math.hypot(current.lng - center[0], current.lat - center[1]);
    if (dist > 0.001 || Math.abs(map.getZoom() - zoom) > 0.25) {
      map.flyTo({ center, zoom, duration: 750, essential: true });
    }
  }, [center, zoom]);

  // Render selected point marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!selectedPoint) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    if (!markerRef.current) {
      const el = document.createElement('div');
      el.style.width = '12px';
      el.style.height = '12px';
      el.style.borderRadius = '50%';
      el.style.background = '#4c90f0';
      el.style.border = '2px solid #ffffff';
      el.style.boxShadow = '0 1px 4px rgba(0,0,0,0.6)';
      markerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([selectedPoint.lng, selectedPoint.lat])
        .addTo(map);
    } else {
      markerRef.current.setLngLat([selectedPoint.lng, selectedPoint.lat]);
    }
  }, [selectedPoint]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: 'var(--map-bg)' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      <div
        style={{
          position: 'absolute',
          left: 10,
          bottom: 10,
          background: 'var(--bp-dark-1)',
          border: '1px solid var(--bp-border)',
          borderRadius: 2,
          padding: '3px 8px',
          fontFamily: 'var(--font-code)',
          fontSize: 10,
          color: 'var(--bp-gray-4)',
          pointerEvents: 'none',
          zIndex: 5,
        }}
      >
        {cursorCoord
          ? `${cursorCoord.lat.toFixed(4)}, ${cursorCoord.lng.toFixed(4)} · Z${liveZoom.toFixed(1)}`
          : `Click map to inspect location · Z${liveZoom.toFixed(1)}`}
      </div>
    </div>
  );
}
