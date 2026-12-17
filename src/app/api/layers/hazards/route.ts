import { NextResponse } from 'next/server';
import { getClientId, rateLimit } from '../../../../lib/rateLimit';
import { fetchGlobalLiveHazards } from '../../../../lib/intelligence/providers';

export async function GET(req: Request) {
  const clientId = getClientId(req);
  const rl = await rateLimit(`hazards:${clientId}`, { limit: 60, windowSec: 60 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded' },
      { status: 429, headers: { 'Retry-After': String(rl.resetInSec) } }
    );
  }

  const envelope = await fetchGlobalLiveHazards();
  return NextResponse.json(envelope, {
    status: envelope.freshness === 'unavailable' ? 503 : 200,
    headers: { 'Cache-Control': 'public, max-age=180, stale-while-revalidate=300' },
  });
}
