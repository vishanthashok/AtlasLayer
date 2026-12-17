import { NextResponse } from 'next/server';
import { getClientId, rateLimit } from '../../../lib/rateLimit';
import { geocodeSearch, reverseGeocode } from '../../../lib/intelligence/providers';

export async function GET(req: Request) {
  const clientId = getClientId(req);
  const rl = await rateLimit(`geocode:${clientId}`, { limit: 60, windowSec: 60 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Retry shortly.' },
      { status: 429, headers: { 'Retry-After': String(rl.resetInSec) } }
    );
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q');
  const latStr = searchParams.get('lat');
  const lngStr = searchParams.get('lng');

  if (q != null) {
    const result = await geocodeSearch(q);
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=600' },
    });
  }

  if (latStr != null && lngStr != null) {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return NextResponse.json({ error: 'Invalid lat/lng coordinates' }, { status: 400 });
    }
    const loc = await reverseGeocode(lat, lng);
    return NextResponse.json({
      data: loc,
      source: 'OpenStreetMap Nominatim',
      fetchedAt: new Date().toISOString(),
      freshness: 'live',
    });
  }

  return NextResponse.json(
    { error: 'Provide either ?q=<query> or ?lat=<lat>&lng=<lng>' },
    { status: 400 }
  );
}
