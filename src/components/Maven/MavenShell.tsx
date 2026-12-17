'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  Globe2,
  Home,
  Sprout,
  Map as MapIcon,
  Sun,
  Moon,
  User,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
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
  { id: 'hub', href: '/', label: 'Atlas Map', sub: 'GEOSPATIAL WORKSPACE', icon: <MapIcon size={13} /> },
  { id: 'conflict', href: '/conflict', label: 'ConflictLens', sub: 'GEOPOLITICAL RISK', icon: <Globe2 size={13} /> },
  { id: 'parcelis', href: '/parcelis', label: 'Parcelis', sub: 'PARCEL ANALYSIS', icon: <Home size={13} /> },
  { id: 'fieldstone', href: '/fieldstone', label: 'Fieldstone', sub: 'AGRICULTURE', icon: <Sprout size={13} /> },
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
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('atlaslayer-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    }
    return 'dark';
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem('atlaslayer-theme', next);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setUtcTime(now.toISOString().slice(11, 19) + ' UTC');
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.code === 'Space') || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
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
    { id: 'property' as MavenModuleId, href: '/property', label: 'Property Appraisal Lookup', sub: 'CAD RECORDS', icon: <FileText size={13} /> },
    { id: 'hub' as MavenModuleId, href: '/login', label: 'Account Sign In', sub: 'AUTH', icon: <User size={13} /> },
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
      {/* Compact Enterprise Top Bar */}
      <header className={styles.tabStrip}>
        <Link href="/" className={styles.brandCell} title="AtlasLayer Geospatial Workspace">
          <MavenLogo size={20} />
        </Link>

        <button
          type="button"
          className={styles.railToggleBtn}
          onClick={() => setRailCollapsed((v) => !v)}
          title={railCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
          aria-label={railCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
        >
          {railCollapsed ? <PanelLeftOpen size={13} /> : <PanelLeftClose size={13} />}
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

        <div className={styles.centerSlot}>
          {toolbarCenter ?? <span className={styles.scenarioTitle}>{scenarioName}</span>}
        </div>

        <div className={styles.tabRight}>
          {toolbarRight}
          <button type="button" className={styles.searchTrigger} onClick={handleSearch} title="Quick search (Ctrl+K)">
            <Search size={12} />
            <span className={styles.searchText}>Search</span>
            <span className={styles.kbdBadge}>⌘K</span>
          </button>
          {utcTime && <span className={styles.clockPill}>{utcTime}</span>}
          <div className={styles.statusBadge} title="Feed status">
            <span className={`${styles.statusDot} ${dotClass}`} />
            <span>{statusLabel ?? (status === 'live' ? 'Live' : status === 'demo' ? 'Cached' : 'Offline')}</span>
          </div>
          <button
            type="button"
            className={styles.iconActionBtn}
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
          </button>
          <Link href="/login" className={styles.iconActionBtn} title="Account Sign In" aria-label="Account Sign In">
            <User size={13} />
          </Link>
        </div>
      </header>

      {/* Workspace Body */}
      <div className={styles.bodyRow}>
        {!railCollapsed && (
          <aside className={styles.iconRail} aria-label="Workspace navigation">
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
              <Link href="/property" className={styles.railBtn} title="Property Appraisal Lookup" aria-label="Property Appraisal Lookup">
                <FileText size={14} />
              </Link>
              <Link href="/login" className={styles.railBtn} title="Account Sign In" aria-label="Account Sign In">
                <User size={14} />
              </Link>
            </div>
          </aside>
        )}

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
              <Search size={14} color="var(--bp-blue-4)" />
              <input
                type="text"
                autoFocus
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Jump to workspace or tool..."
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
