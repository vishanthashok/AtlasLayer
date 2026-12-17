import { NextResponse } from 'next/server';
import { isFirebaseAdminConfigured } from '../../../lib/firebase/admin';
import { tryGetSupabaseAdmin, tryGetSupabaseAnon } from '../../../lib/conflict/supabase';

export async function GET() {
  const firebaseAdmin = isFirebaseAdminConfigured();
  const firebaseClient = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  );
  const supabaseAdmin = tryGetSupabaseAdmin() !== null;
  const supabaseAnon = tryGetSupabaseAnon() !== null;
  const redisConfigured = Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );

  const activeDatabase = firebaseAdmin
    ? 'firebase'
    : supabaseAdmin || supabaseAnon
      ? 'supabase'
      : 'local';

  return NextResponse.json(
    {
      status: 'ok',
      timestamp: new Date().toISOString(),
      backend: {
        activeDatabase,
        firebase: { admin: firebaseAdmin, client: firebaseClient },
        supabase: { admin: supabaseAdmin, anon: supabaseAnon },
        cache: redisConfigured ? 'upstash-redis' : 'in-memory',
      },
      integrations: {
        anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
        mapbox: Boolean(process.env.NEXT_PUBLIC_MAPBOX_TOKEN),
        publicLiveFeeds: ['open-meteo', 'usgs-earthquakes', 'nasa-eonet', 'nominatim', 'rest-countries', 'world-bank', 'state-dept-rss', 'gdelt', 'fema-nfhl', 'isric-soilgrids'],
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
