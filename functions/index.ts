import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp();
const db = getFirestore();

/**
 * Scheduled background synchronization of live USGS earthquake events into Firestore.
 * Runs every 15 minutes to keep global hazard snapshots warm and auditable.
 */
export const syncGlobalHazards = onSchedule('every 15 minutes', async () => {
  const startDate = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
  const url = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${startDate}&minmagnitude=4.0&limit=60`;

  const res = await fetch(url);
  if (!res.ok) {
    logger.error('USGS sync failed', { status: res.status });
    throw new Error(`USGS fetch failed with ${res.status}`);
  }

  const payload = (await res.json()) as {
    features?: Array<{
      id: string;
      properties?: { mag?: number; place?: string; time?: number; url?: string };
      geometry?: { coordinates?: [number, number, number] };
    }>;
  };

  const batch = db.batch();
  const syncedAt = new Date().toISOString();
  let count = 0;

  for (const f of payload.features ?? []) {
    if (!f.id || !f.geometry?.coordinates) continue;
    const ref = db.collection('live_hazards').doc(`usgs-${f.id}`);
    batch.set(
      ref,
      {
        id: `usgs-${f.id}`,
        category: 'earthquake',
        title: f.properties?.place ?? 'Earthquake',
        magnitude: f.properties?.mag ?? null,
        lng: f.geometry.coordinates[0],
        lat: f.geometry.coordinates[1],
        timestamp: f.properties?.time ? new Date(f.properties.time).toISOString() : syncedAt,
        source: 'USGS Earthquake Hazards',
        sourceUrl: f.properties?.url ?? null,
        syncedAt,
      },
      { merge: true }
    );
    count++;
  }

  await batch.commit();
  logger.info('Synced USGS hazards to Firestore', { count, syncedAt });
});

/**
 * Scheduled trigger to invoke AtlasLayer's ConflictLens refresh endpoint
 * when ATLASLAYER_BASE_URL and CRON_SECRET are configured in Functions config.
 */
export const syncConflictIntelligence = onSchedule('every 60 minutes', async () => {
  const baseUrl = process.env.ATLASLAYER_BASE_URL;
  const cronSecret = process.env.CRON_SECRET;
  if (!baseUrl || !cronSecret) {
    logger.warn('Skipping ConflictLens sync: ATLASLAYER_BASE_URL or CRON_SECRET not set');
    return;
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/conflict/refresh?step=all`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cronSecret}` },
  });

  logger.info('Triggered ConflictLens refresh', { status: res.status });
});
