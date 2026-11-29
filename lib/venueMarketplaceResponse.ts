import { NextResponse } from 'next/server';
import { VENUE_MARKETPLACE_CLOSED } from './venueMarketplace';

/** A real 410 lets search engines retire listings without redirecting them to unrelated events. */
export function venueMarketplaceClosedResponse(pathname: string): NextResponse {
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: VENUE_MARKETPLACE_CLOSED, code: 'VENUE_MARKETPLACE_CLOSED' }, { status: 410, headers });
  return new NextResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Venue bookings are offline — SCENE</title></head><body><main><h1>Venue bookings are offline</h1><p>${VENUE_MARKETPLACE_CLOSED}</p><p><a href="/">Explore events on SCENE</a></p><p><a href="/bookings">View your tickets and booking history</a></p><p>For an existing booking, contact <a href="mailto:uhema2011@gmail.com">SCENE support</a>.</p></main></body></html>`, { status: 410, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
}
