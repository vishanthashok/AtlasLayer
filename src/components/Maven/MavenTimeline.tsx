'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Maximize2,
  SlidersHorizontal,
  X,
  ChevronUp,
} from 'lucide-react';
import styles from './MavenTimeline.module.css';

export interface TimelineTrackItem {
  id: string;
  label: string;
  count: string;
  color: 'blue' | 'turquoise' | 'orange';
}

interface MavenTimelineProps {
  tracks: TimelineTrackItem[];
  defaultCollapsed?: boolean;
  windowLabel?: string;
}

const COLOR_MAP: Record<TimelineTrackItem['color'], string> = {
  blue: '#4C90F0',
  turquoise: '#13C9BA',
  orange: '#EC9A3C',
};

function formatPlayheadClock(progress: number): string {
  const totalSeconds = Math.floor(progress * 86399);
  const hh = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function MavenTimeline({
  tracks,
  defaultCollapsed = false,
  windowLabel = '7D OPERATIONAL WINDOW',
}: MavenTimelineProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0.28);
  const trackAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setProgress((p) => (p >= 0.995 ? 0.02 : p + 0.004));
    }, 120);
    return () => window.clearInterval(id);
  }, [playing]);

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = trackAreaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const next = Math.min(0.99, Math.max(0.01, (e.clientX - rect.left) / rect.width));
    setProgress(next);
  };

  const rulerTicks = ['T-5D', 'T-4D', 'T-3D', 'T-2D', 'T-1D', 'NOW'];

  return (
    <section
      className={`${styles.dock} ${collapsed ? styles.dockCollapsed : ''}`}
      aria-label="Operational Timeline"
    >
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <span className={styles.title}>Timeline</span>
          <span className={styles.liveTag}>{playing ? 'PLAYBACK' : 'LIVE TELEMETRY'}</span>
        </div>

        <div className={styles.transport}>
          <button
            type="button"
            className={styles.transportBtn}
            onClick={() => setProgress((p) => Math.max(0.01, p - 0.1))}
            title="Step backward"
            aria-label="Step backward"
          >
            <SkipBack size={11} />
          </button>
          <button
            type="button"
            className={`${styles.transportBtn} ${playing ? styles.playBtnActive : ''}`}
            onClick={() => setPlaying((v) => !v)}
          >
            {playing ? <Pause size={11} /> : <Play size={11} />}
            <span>{playing ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            className={styles.transportBtn}
            onClick={() => setProgress((p) => Math.min(0.99, p + 0.1))}
            title="Step forward"
            aria-label="Step forward"
          >
            <SkipForward size={11} />
          </button>
        </div>

        <div className={styles.tools}>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => {
              setPlaying(false);
              setProgress(0.96);
            }}
            title="Jump to live"
            aria-label="Jump to live"
          >
            <Maximize2 size={11} />
          </button>
          <button
            type="button"
            className={styles.toolBtn}
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand timeline' : 'Collapse timeline'}
            aria-label={collapsed ? 'Expand timeline' : 'Collapse timeline'}
          >
            {collapsed ? <ChevronUp size={12} /> : <SlidersHorizontal size={11} />}
          </button>
          {!collapsed && (
            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => setCollapsed(true)}
              title="Minimize timeline"
              aria-label="Minimize timeline"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <>
          <div className={styles.body}>
            <div
              ref={trackAreaRef}
              className={styles.trackArea}
              onClick={handleScrub}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  setProgress((p) => Math.max(0.01, p - 0.05));
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  setProgress((p) => Math.min(0.99, p + 0.05));
                } else if (e.key === 'Home') {
                  e.preventDefault();
                  setProgress(0.01);
                } else if (e.key === 'End') {
                  e.preventDefault();
                  setPlaying(false);
                  setProgress(0.99);
                }
              }}
              role="slider"
              aria-label="Timeline scrubber"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
              tabIndex={0}
            >
              <div className={styles.ruler}>
                {rulerTicks.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>

              <div className={styles.tracks}>
                <div className={styles.trackRow}>
                  <div className={styles.trackBarBlue} />
                </div>
                <div className={styles.trackRow}>
                  <div className={styles.trackBarTurquoise} />
                </div>
                <div className={styles.trackRow}>
                  <svg
                    className={styles.trackWaveSvg}
                    viewBox="0 0 600 18"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M0 14 L24 12 L48 15 L72 9 L96 13 L120 7 L144 11 L168 14 L192 8 L216 12 L240 6 L264 13 L288 10 L312 14 L336 9 L360 12 L384 5 L408 11 L432 14 L456 8 L480 12 L504 9 L528 13 L552 7 L576 11 L600 10 L600 18 L0 18 Z"
                      fill="rgba(236, 154, 60, 0.24)"
                    />
                    <path
                      d="M0 14 L24 12 L48 15 L72 9 L96 13 L120 7 L144 11 L168 14 L192 8 L216 12 L240 6 L264 13 L288 10 L312 14 L336 9 L360 12 L384 5 L408 11 L432 14 L456 8 L480 12 L504 9 L528 13 L552 7 L576 11 L600 10"
                      fill="none"
                      stroke="#EC9A3C"
                      strokeWidth="1.25"
                    />
                  </svg>
                </div>
              </div>

              <div className={styles.playhead} style={{ left: `${progress * 100}%` }}>
                <div className={styles.playheadHandle} />
                <div className={styles.playheadTime}>{formatPlayheadClock(progress)}</div>
              </div>
            </div>

            <div className={styles.legend}>
              {tracks.slice(0, 3).map((track) => (
                <div key={track.id} className={styles.legendItem}>
                  <span
                    className={styles.legendSwatch}
                    style={{ backgroundColor: COLOR_MAP[track.color] }}
                  />
                  <span className={styles.legendLabel}>{track.label}</span>
                  <span className={styles.legendCount}>{track.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className={styles.footerBar}>
            <span>{windowLabel}</span>
            <span>ATLASLAYER // MAVEN GEOSPATIAL ENGINE</span>
            <span>UTC SYNC</span>
          </div>
        </>
      )}
    </section>
  );
}
