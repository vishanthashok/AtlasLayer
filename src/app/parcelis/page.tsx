'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { Map, PanelRight, Cpu } from 'lucide-react';
import styles from './page.module.css';
import { useStore } from '../../store/useStore';
import { matchHouseModels } from '../../services/aiService';
import { fetchHouseModels } from '../../services/houseModelService';
import { MavenShell } from '../../components/Maven/MavenShell';
import ParcelisPanel from '../../components/Parcelis/ParcelisPanel';
import type { AIAnalysisResult } from '../../models/types';

const ParcelisMap = dynamic(() => import('../../components/Parcelis/ParcelisMap'), { ssr: false });

export default function ParcelisPage() {
  const { selectedLand, recommendationList, setRecommendationList, aiModel, setAiModel } = useStore();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AIAnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'map' | 'panel'>('map');
  const [showInspector, setShowInspector] = useState(true);

  const handleAnalyze = async () => {
    if (!selectedLand) return;
    setIsAnalyzing(true);
    setAnalysisResult(null);
    setError(null);
    try {
      const models = await fetchHouseModels();
      const { ranked, analysis } = await matchHouseModels(selectedLand, models);
      setAnalysisResult(analysis);
      setRecommendationList(ranked);
    } catch (e: unknown) {
      console.error('Analysis failed', e);
      setError(
        e instanceof Error
          ? e.message
          : 'An unexpected error occurred during intelligence analysis.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const railTools = [
    {
      id: 'parcelis-map',
      label: 'Parcel Map Canvas',
      icon: <Map size={14} />,
      active: mobileTab === 'map',
      onClick: () => setMobileTab('map'),
    },
    {
      id: 'parcelis-inspector',
      label: 'Toggle Parcel Ontology Panel',
      icon: <PanelRight size={14} />,
      active: showInspector,
      onClick: () => {
        if (typeof window !== 'undefined' && window.innerWidth <= 768) {
          setMobileTab((t) => (t === 'panel' ? 'map' : 'panel'));
          setShowInspector(true);
        } else {
          setShowInspector((v) => !v);
        }
      },
    },
  ];

  const toolbarRight = (
    <div className={styles.modelSelector}>
      <Cpu size={12} color="#4C90F0" />
      <select
        value={aiModel}
        onChange={(e) => setAiModel(e.target.value)}
        className={styles.modelSelect}
        aria-label="AI Analyst Model"
      >
        <option value="claude-sonnet-4-6">Claude Sonnet 4.6</option>
        <option value="claude-opus-4-8">Claude Opus 4.8</option>
        <option value="claude-haiku-4-5-20251001">Claude Haiku 4.5</option>
      </select>
    </div>
  );

  return (
    <MavenShell
      activeModule="parcelis"
      scenarioName={
        selectedLand?.address
          ? `Parcelis // ${selectedLand.address}`
          : 'Parcelis // Real Estate Parcel Intelligence'
      }
      status="live"
      statusLabel={isAnalyzing ? 'ANALYZING' : 'ONTOLOGY READY'}
      toolbarRight={toolbarRight}
      railTools={railTools}
      timelineTracks={[
        { id: 'cad', label: 'CAD & Tax Registry', count: selectedLand ? '1' : '0', color: 'blue' },
        { id: 'models', label: 'Matched House Models', count: String(recommendationList.length), color: 'turquoise' },
        { id: 'hazards', label: 'FEMA / USGS Layers', count: '4', color: 'orange' },
      ]}
      timelineWindowLabel="PARCEL ONTOLOGY & HAZARD TELEMETRY"
    >
      <div className={styles.workspace}>
        <div className={styles.mobileTabs}>
          <button
            type="button"
            className={`${styles.mobileTab} ${mobileTab === 'map' ? styles.mobileTabActive : ''}`}
            onClick={() => setMobileTab('map')}
          >
            Map
          </button>
          <button
            type="button"
            className={`${styles.mobileTab} ${mobileTab === 'panel' ? styles.mobileTabActive : ''}`}
            onClick={() => setMobileTab('panel')}
          >
            Intelligence
          </button>
        </div>

        <div className={styles.content}>
          <div className={`${styles.mapContainer} ${mobileTab !== 'map' ? styles.mobileHidden : ''}`}>
            <ParcelisMap onAnalyze={handleAnalyze} isAnalyzing={isAnalyzing} />
          </div>
          <div
            className={`${styles.panelContainer} ${!showInspector ? styles.desktopHidden : ''} ${mobileTab !== 'panel' ? styles.mobileHidden : ''}`}
          >
            <ParcelisPanel
              isAnalyzing={isAnalyzing}
              analysisResult={analysisResult}
              error={error}
            />
          </div>
        </div>
      </div>
    </MavenShell>
  );
}
