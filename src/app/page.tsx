'use client';

import Link from 'next/link';
import { Home, Sprout, Globe2, ArrowRight, Activity, Radio, Database, ShieldCheck, FileText } from 'lucide-react';
import { MavenShell } from '../components/Maven/MavenShell';
import styles from './page.module.css';

const MODULES = [
  {
    id: 'conflict',
    href: '/conflict',
    accentClass: styles.accentOrange,
    iconClass: styles.iconOrange,
    icon: <Globe2 size={18} />,
    code: 'MOD-01 // GEOPOLITICS',
    name: 'ConflictLens',
    status: 'LIVE SSE',
    desc: 'Real-time global risk scoring, State Department travel advisories, NLP news ingestion, link-graph analysis, and mission workbooks.',
    feeds: ['State Dept Advisories', 'NLP Conflict Scorer', 'Watchlist & Link Graph'],
    cta: 'Open ConflictLens',
  },
  {
    id: 'parcelis',
    href: '/parcelis',
    accentClass: styles.accentBlue,
    iconClass: styles.iconBlue,
    icon: <Home size={18} />,
    code: 'MOD-02 // REAL ESTATE',
    name: 'Parcelis',
    status: 'ONTOLOGY READY',
    desc: 'AI-driven parcel intelligence unifying CAD tax records, FEMA flood & USGS hazard profiles, market velocity, and house model footprint matching.',
    feeds: ['Census · OSM · USGS · FEMA', 'Travis / Bexar / Williamson CAD', 'Feasibility & Floorplan Fit'],
    cta: 'Open Parcelis',
  },
  {
    id: 'fieldstone',
    href: '/fieldstone',
    accentClass: styles.accentTurquoise,
    iconClass: styles.iconTurquoise,
    icon: <Sprout size={18} />,
    code: 'MOD-03 // AGRICULTURE',
    name: 'Fieldstone',
    status: 'SAT FEED ACTIVE',
    desc: 'Satellite-backed agricultural land modeling combining NASA POWER climate normals, SoilGrids pedology, MODIS NDVI, and what-if scenario simulation.',
    feeds: ['NASA POWER · MODIS NDVI', 'ISRIC SoilGrids · Open-Meteo', 'Scenario & Portfolio Modeler'],
    cta: 'Open Fieldstone',
  },
] as const;

export default function LandingPage() {
  return (
    <MavenShell
      activeModule="hub"
      scenarioName="AtlasLayer // Operations Launchpad"
      status="live"
      statusLabel="SYSTEM NOMINAL"
      timelineTracks={[
        { id: 'sat', label: 'Satellite & Advisories', count: '1.5k', color: 'blue' },
        { id: 'parcels', label: 'Parcel Ontology Sync', count: '501', color: 'turquoise' },
        { id: 'signals', label: 'Conflict Signals', count: '27', color: 'orange' },
      ]}
      timelineWindowLabel="GLOBAL MULTI-LAYER TELEMETRY"
    >
      <div className={styles.canvas}>
        <div className={styles.inner}>
          {/* Mission Header */}
          <header className={styles.hero}>
            <div className={styles.eyebrowRow}>
              <span className={styles.eyebrow}>ATLASLAYER // FOUNDRY WORKSPACE LAUNCHER</span>
              <span className={styles.telemetryChip}>
                <Activity size={11} />
                <span>3 ACTIVE MODULES</span>
              </span>
            </div>
            <h1 className={styles.title}>Unified Geospatial & Land Intelligence</h1>
            <p className={styles.subtitle}>
              Select an operational workspace to inspect live global risk layers, parcel ontologies, or agricultural climate simulations.
            </p>
          </header>

          {/* Telemetry Strip */}
          <section className={styles.kpiStrip} aria-label="Platform Telemetry">
            <div className={styles.kpiCell}>
              <span className={styles.kpiLabel}>GEOSPATIAL ENGINE</span>
              <span className={styles.kpiVal}>Mapbox GL + Turf.js</span>
            </div>
            <div className={styles.kpiCell}>
              <span className={styles.kpiLabel}>AI ANALYST MODELS</span>
              <span className={styles.kpiVal}>Claude 4.6 / 4.8 + Gemini</span>
            </div>
            <div className={styles.kpiCell}>
              <span className={styles.kpiLabel}>DATA CONNECTORS</span>
              <span className={styles.kpiVal}>CAD · FEMA · USGS · NASA · SoilGrids</span>
            </div>
            <div className={styles.kpiCell}>
              <span className={styles.kpiLabel}>SECURITY POSTURE</span>
              <span className={styles.kpiValGreen}>
                <ShieldCheck size={12} />
                <span>UNCLASSIFIED // OPS</span>
              </span>
            </div>
          </section>

          {/* Module Cards */}
          <main className={styles.grid}>
            {MODULES.map((mod) => (
              <Link key={mod.id} href={mod.href} className={`${styles.card} ${mod.accentClass}`}>
                <div className={styles.cardHeader}>
                  <div className={`${styles.iconBox} ${mod.iconClass}`}>{mod.icon}</div>
                  <div className={styles.cardMeta}>
                    <span className={styles.cardCode}>{mod.code}</span>
                    <span className={styles.cardStatus}>{mod.status}</span>
                  </div>
                </div>

                <h2 className={styles.cardTitle}>{mod.name}</h2>
                <p className={styles.cardDesc}>{mod.desc}</p>

                <ul className={styles.feedList}>
                  {mod.feeds.map((feed) => (
                    <li key={feed}>
                      <Radio size={10} />
                      <span>{feed}</span>
                    </li>
                  ))}
                </ul>

                <div className={styles.cardAction}>
                  <span>{mod.cta}</span>
                  <ArrowRight size={13} />
                </div>
              </Link>
            ))}
          </main>

          {/* Secondary Utilities Row */}
          <section className={styles.utilityRow}>
            <Link href="/property" className={styles.utilityCard}>
              <FileText size={14} color="#4C90F0" />
              <div>
                <div className={styles.utilityTitle}>Official Property CAD Dossier</div>
                <div className={styles.utilitySub}>Direct county appraisal record lookup (Travis, Bexar, Williamson)</div>
              </div>
              <ArrowRight size={13} className={styles.utilityArrow} />
            </Link>

            <Link href="/login" className={styles.utilityCard}>
              <Database size={14} color="#13C9BA" />
              <div>
                <div className={styles.utilityTitle}>Operator Access & Sync</div>
                <div className={styles.utilitySub}>Authenticate with Supabase workspace credentials</div>
              </div>
              <ArrowRight size={13} className={styles.utilityArrow} />
            </Link>
          </section>
        </div>
      </div>
    </MavenShell>
  );
}
