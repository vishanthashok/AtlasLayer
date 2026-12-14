'use client';

import { useMemo, useState } from 'react';
import type { CountryRisk } from '../../lib/conflict/types';
import { useConflictStore } from '../../store/useConflictStore';
import { scoreToColor, LEVEL_COLOR_VAR } from './colors';

interface Props {
  countries: CountryRisk[];
  onSelect: (country: CountryRisk) => void;
  selectedIso: string | null;
}

type SortKey = 'composite_score' | 'state_dept_level' | 'name' | 'region';

export function TopRiskTable({ countries, onSelect, selectedIso }: Props) {
  const heatmapApiError = useConflictStore((s) => s.heatmapApiError);
  const heatmapApiHint = useConflictStore((s) => s.heatmapApiHint);
  const [sortKey, setSortKey] = useState<SortKey>('composite_score');
  const [asc, setAsc] = useState(false);

  const rows = useMemo(() => {
    const sorted = [...countries].sort((a, b) => {
      let av: number | string;
      let bv: number | string;
      switch (sortKey) {
        case 'composite_score':
          av = a.composite_score;
          bv = b.composite_score;
          break;
        case 'state_dept_level':
          av = a.state_dept_level ?? -1;
          bv = b.state_dept_level ?? -1;
          break;
        case 'name':
          av = a.name;
          bv = b.name;
          break;
        case 'region':
          av = a.region ?? '';
          bv = b.region ?? '';
          break;
      }
      if (av < bv) return asc ? -1 : 1;
      if (av > bv) return asc ? 1 : -1;
      return 0;
    });
    return sorted.slice(0, 50);
  }, [countries, sortKey, asc]);

  function toggle(key: SortKey) {
    if (sortKey === key) setAsc(!asc);
    else {
      setSortKey(key);
      setAsc(key === 'name' || key === 'region');
    }
  }

  return (
    <div
      style={{
        background: 'var(--bp-dark-2)',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      <div
        style={{
          padding: '7px 12px',
          borderBottom: '1px solid var(--bp-border)',
          background: 'var(--bp-dark-1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: '10px',
            fontFamily: 'var(--font-code)',
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: 'var(--bp-blue-4)',
          }}
        >
          Top Risk Territories
        </h3>
        <span style={{ fontSize: '10px', fontFamily: 'var(--font-code)', color: 'var(--bp-gray-4)' }}>
          {countries.length} TOTAL
        </span>
      </div>
      <div style={{ flex: 1, overflow: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
          <thead style={{ position: 'sticky', top: 0, background: 'var(--bp-dark-3)' }}>
            <tr>
              {([
                { key: 'name' as const, label: 'Country' },
                { key: 'region' as const, label: 'Region' },
                { key: 'composite_score' as const, label: 'Risk' },
                { key: 'state_dept_level' as const, label: 'Level' },
              ]).map((col) => (
                <th
                  key={col.key}
                  onClick={() => toggle(col.key)}
                  style={{
                    padding: '6px 10px',
                    textAlign: col.key === 'composite_score' ? 'right' : 'left',
                    fontWeight: 600,
                    fontSize: '9.5px',
                    fontFamily: 'var(--font-code)',
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: 'var(--bp-gray-4)',
                    cursor: 'pointer',
                    userSelect: 'none',
                    borderBottom: '1px solid var(--bp-border)',
                  }}
                >
                  {col.label}
                  {sortKey === col.key && (asc ? ' ↑' : ' ↓')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c, idx) => {
              const selected = c.iso_a2 === selectedIso;
              return (
                <tr
                  key={c.iso_a2}
                  onClick={() => onSelect(c)}
                  style={{
                    cursor: 'pointer',
                    background: selected ? 'rgba(45, 114, 210, 0.22)' : 'transparent',
                    borderTop: '1px solid var(--bp-border-subtle)',
                  }}
                >
                  <td style={{ padding: '6px 10px' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: 22,
                        color: 'var(--bp-gray-4)',
                        fontFamily: 'var(--font-code)',
                        fontSize: '10px',
                      }}
                    >
                      {idx + 1}
                    </span>
                    {c.iso_a2 ? (
                      <img
                        src={`https://flagcdn.com/w20/${c.iso_a2.toLowerCase()}.png`}
                        alt=""
                        width={18}
                        height={12}
                        style={{ verticalAlign: 'middle', marginRight: 7, borderRadius: 1 }}
                      />
                    ) : null}
                    <span style={{ color: 'var(--bp-light-3)', fontWeight: 500 }}>{c.name}</span>
                  </td>
                  <td style={{ padding: '6px 10px', color: 'var(--bp-gray-4)', fontSize: '11px' }}>
                    {c.region ?? '—'}
                  </td>
                  <td style={{ padding: '6px 10px', textAlign: 'right' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        justifyContent: 'flex-end',
                      }}
                    >
                      <span
                        aria-hidden
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          background: scoreToColor(c.composite_score),
                        }}
                      />
                      <span
                        style={{
                          color: 'var(--bp-light-2)',
                          fontFamily: 'var(--font-code)',
                          fontSize: '11px',
                        }}
                      >
                        {(c.composite_score * 100).toFixed(0)}
                      </span>
                    </span>
                  </td>
                  <td style={{ padding: '6px 10px' }}>
                    {c.state_dept_level != null ? (
                      <span
                        style={{
                          padding: '1px 6px',
                          borderRadius: 2,
                          fontFamily: 'var(--font-code)',
                          fontSize: '9.5px',
                          fontWeight: 700,
                          color: LEVEL_COLOR_VAR[c.state_dept_level] ?? 'var(--bp-gray-4)',
                          border: `1px solid ${LEVEL_COLOR_VAR[c.state_dept_level] ?? 'var(--bp-gray-4)'}`,
                        }}
                      >
                        L{c.state_dept_level}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--bp-gray-3)' }}>—</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={4}
                  style={{
                    padding: 20,
                    color: 'var(--bp-gray-4)',
                    textAlign: 'center',
                    fontSize: '11.5px',
                    lineHeight: 1.5,
                  }}
                >
                  {heatmapApiError ? (
                    <>
                      <div style={{ color: 'var(--bp-orange-4)', fontWeight: 600, marginBottom: 6 }}>
                        {heatmapApiError}
                      </div>
                      <div>{heatmapApiHint}</div>
                    </>
                  ) : (
                    'No countries match current filters.'
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
