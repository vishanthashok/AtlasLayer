'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  Globe2,
  Home,
  Sprout,
  LayoutGrid,
  Check,
  Shield,
  HelpCircle,
  User,
  FileText,
  Star,
} from 'lucide-react';
import { MavenLogo } from './MavenLogo';
import { MavenTimeline, type TimelineTrackItem } from './MavenTimeline';
import styles from './MavenShell.module.css';

export type MavenModuleId = 'hub' | 'conflict' | 'parcelis' | 'fieldstone' | 'property';

export interface MavenRailTool {
  id: string;
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  onClick: () => void;
}

interface MavenShellProps {
  activeModule: MavenModuleId;
  scenarioName: string;
  status?: 'live' | 'demo' | 'offline';
  statusLabel?: string;
  toolbarCenter?: React.ReactNode;
  toolbarRight?: React.ReactNode;
  railTools?: MavenRailTool[];
  timelineTracks?: TimelineTrackItem[];
  timelineWindowLabel?: string;
  onSearchClick?: () => void;
  children: React.ReactNode;
}

const MODULE_TABS: Array<{
  id: MavenModuleId;
  href: string;
  label: string;
  sub: string;
  icon: React.ReactNode;
}> = [
  { id: 'conflict', href: '/conflict', label: 'ConflictLens', sub: 'GEOPOLITICAL RISK', icon: <Globe2 size={13} /> },
  { id: 'parcelis', href: '/parcelis', label: 'Parcelis', sub: 'PARCEL ONTOLOGY', icon: <Home size={13} /> },
  { id: 'fieldstone', href: '/fieldstone', label: 'Fieldstone', sub: 'AGRI TELEMETRY', icon: <Sprout size={13} /> },
  { id: 'hub', href: '/', label: 'Operations Hub', sub: 'WORKSPACES', icon: <LayoutGrid size={13} /> },
];

export function MavenShell({
  activeModule,
  scenarioName,
  status = 'live',
  statusLabel,
  toolbarCenter,
  toolbarRight,
  railTools,
  timelineTracks,
  timelineWindowLabel,
  onSearchClick,
  children,
}: MavenShellProps) {
  const router = useRouter();
  const [utcTime, setUtcTime] = useState<string>('');
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setUtcTime(now.toISOString().slice(11, 19) + 'Z');
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.code === 'Space') || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p')) {
        e.preventDefault();
        if (onSearchClick) onSearchClick();
        else setQuickOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setQuickOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSearchClick]);

  const handleSearch = () => {
    if (onSearchClick) onSearchClick();
    else setQuickOpen(true);
  };

  const quickItems = [
    ...MODULE_TABS,
    { id: 'property' as MavenModuleId, href: '/property', label: 'Official Property Dossier', sub: 'CAD REGISTRY', icon: <FileText size={13} /> },
    { id: 'hub' as MavenModuleId, href: '/login', label: 'Operator Access', sub: 'AUTH', icon: <User size={13} /> },
  ].filter(
    (item) =>
      !quickQuery.trim() ||
      item.label.toLowerCase().includes(quickQuery.toLowerCase()) ||
      item.sub.toLowerCase().includes(quickQuery.toLowerCase())
  );

  const dotClass =
    status === 'live' ? styles.dotLive : status === 'demo' ? styles.dotDemo : styles.dotOffline;

  return (
    <div className={styles.shell}>
      {/* Classification Banner */}
      <div className={styles.classificationBar}>
        UNCLASSIFIED // ATLASLAYER MAVEN INTELLIGENCE
      </div>

      {/* Primary Workspace Tab Bar */}
      <div className={styles.tabStrip}>
        <Link href="/" className={styles.brandCell} title="AtlasLayer Operations Hub">
          <MavenLogo size={20} />
        </Link>

        <button type="button" className={styles.searchTrigger} onClick={handleSearch}>
          <Search size={12} />
          <span className={styles.searchText}>Search...</span>
          <span className={styles.kbdBadge}>Ctrl Space</span>
        </button>

        <nav className={styles.moduleTabs} aria-label="AtlasLayer Workspaces">
          {MODULE_TABS.map((tab) => {
            const isActive = activeModule === tab.id;
            return (
              <Link
                key={tab.id}
                href={tab.href}
                className={`${styles.moduleTab} ${isActive ? styles.moduleTabActive : ''}`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className={styles.tabRight}>
          {utcTime && <span className={styles.clockPill}>{utcTime}</span>}
          <div className={styles.statusBadge}>
            <span className={`${styles.statusDot} ${dotClass}`} />
            <span>{statusLabel ?? (status === 'live' ? 'LIVE' : status === 'demo' ? 'DEMO' : 'OFFLINE')}</span>
          </div>
        </div>
      </div>

      {/* Secondary Menu & Scenario Bar */}
      <div className={styles.menuBar}>
        <div className={styles.menuLeft}>
          <button type="button" className={styles.menuAction} onClick={handleSearch}>
            File
          </button>
          <button type="button" className={styles.menuAction} onClick={handleSearch}>
            Edit
          </button>
          <button type="button" className={styles.menuAction} onClick={handleSearch}>
            View
          </button>
          <Link href="/" className={styles.menuAction}>
            Support
          </Link>
          <span className={styles.savedIndicator}>
            <Check size={11} />
            <span>Saved</span>
          </span>
        </div>

        <div className={styles.menuCenter}>
          {toolbarCenter ?? (
            <span className={styles.scenarioTitle}>
              <Star size={11} color="#4C90F0" />
              <span>{scenarioName}</span>
            </span>
          )}
        </div>

        <div className={styles.menuRight}>
          {toolbarRight}
          <Link href="/login" className={styles.clearancePill} title="Operator Access">
            <Shield size={11} color="#4C90F0" />
            <span>ATLAS//OPS</span>
          </Link>
        </div>
      </div>

      {/* Workspace Body */}
      <div className={styles.bodyRow}>
        {/* Narrow Tactical Icon Rail */}
        <aside className={styles.iconRail} aria-label="Tactical Tool Rail">
          <div className={styles.railGroup}>
            {MODULE_TABS.map((tab) => (
              <Link
                key={tab.id}
                href={tab.href}
                title={tab.label}
                aria-label={tab.label}
                className={`${styles.railBtn} ${activeModule === tab.id ? styles.railBtnActive : ''}`}
              >
                {tab.icon}
              </Link>
            ))}
          </div>

          {railTools && railTools.length > 0 && (
            <>
              <div className={styles.railDivider} />
              <div className={styles.railGroup}>
                {railTools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    title={tool.label}
                    aria-label={tool.label}
                    onClick={tool.onClick}
                    className={`${styles.railBtn} ${tool.active ? styles.railBtnActive : ''}`}
                  >
                    {tool.icon}
                  </button>
                ))}
              </div>
            </>
          )}

          <div className={styles.railSpacer} />

          <div className={styles.railGroup}>
            <Link href="/property" className={styles.railBtn} title="Property CAD Dossier" aria-label="Property CAD Dossier">
              <FileText size={14} />
            </Link>
            <Link href="/" className={styles.railBtn} title="Platform Hub & Docs" aria-label="Platform Hub">
              <HelpCircle size={14} />
            </Link>
            <Link href="/login" className={styles.railBtn} title="Operator Login" aria-label="Operator Login">
              <User size={14} />
            </Link>
          </div>
        </aside>

        {/* Center Canvas + Optional Bottom Timeline */}
        <div className={styles.workspaceColumn}>
          <div className={styles.mainContent}>{children}</div>
          {timelineTracks && timelineTracks.length > 0 && (
            <MavenTimeline tracks={timelineTracks} windowLabel={timelineWindowLabel} />
          )}
        </div>
      </div>

      {/* Quick-Switch Modal */}
      {quickOpen && (
        <div className={styles.modalBackdrop} onClick={() => setQuickOpen(false)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalSearchRow}>
              <Search size={14} color="#4C90F0" />
              <input
                type="text"
                autoFocus
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Jump to workspace, layer, or dossier..."
                className={styles.modalInput}
              />
              <span className={styles.kbdBadge}>ESC</span>
            </div>
            <div className={styles.modalList}>
              {quickItems.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  className={styles.modalItem}
                  onClick={() => {
                    setQuickOpen(false);
                    setQuickQuery('');
                    router.push(item.href);
                  }}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  <span className={styles.modalItemSub}>{item.sub}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
