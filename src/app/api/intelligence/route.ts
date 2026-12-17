import { NextResponse } from 'next/server';
import { getClientId, rateLimit } from '../../../lib/rateLimit';
import { buildLocationIntelligence } from '../../../lib/intelligence/providers';

export async function GET(req: Request) {
  const clientId = getClientId(req);
  const rl = await rateLimit(`intelligence:${clientId}`, { limit: 30, windowSec: 60 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded' },
      { status: 429, headers: { 'Retry-After': String(rl.resetInSec) } }
    );
  }

  const { searchParams } = new URL(req.url);
  const lat = Number(searchParams.get('lat'));
  const lng = Number(searchParams.get('lng'));
  const name = searchParams.get('name') ?? undefined;
  const countryCode = searchParams.get('iso2') ?? undefined;
  const countryName = searchParams.get('country') ?? undefined;

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json(
      { error: 'Valid numeric lat (-90..90) and lng (-180..180) parameters are required' },
      { status: 400 }
    );
  }

  const report = await buildLocationIntelligence({
    lat,
    lng,
    name,
    countryCode,
    countryName,
  });

  return NextResponse.json(report, {
    headers: { 'Cache-Control': 'public, max-age=120, stale-while-revalidate=300' },
  });
}
