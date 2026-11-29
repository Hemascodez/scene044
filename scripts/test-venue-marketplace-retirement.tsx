/** No real database, checkout, messages or registrations. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { load } from 'cheerio';
import { NextRequest } from 'next/server';
import { venueMarketplaceEnabled, isVenueMarketplaceRequest } from '../lib/venueMarketplace';
import { proxy, config } from '../proxy';
import { listPublicVenues } from '../lib/venueCatalog';
import { GET as hostVenues } from '../app/api/venue-auth/host-venues/route';
import { venueNotificationsEnabled, drainVenueNotifications, queueVenueOverrunNotices } from '../lib/venueNotifications';
import { startVenueNotificationWorker } from '../lib/venueNotificationWorker';
import { eventNotificationsEnabled } from '../lib/eventNotifications';
import { SceneHero } from '../components/scene/SceneHero';
import { EventAccountNav } from '../components/scene/EventAccountNav';
import { SiteFooter } from '../components/venues/figma/SiteChrome';
import MyBookings from '../components/venues/figma/MyBookings';
import type { Booking } from '../components/venues/figma/bookingsData';

async function main() {
  // This installed Next version still exports the old testing-helper name.
  const { unstable_doesMiddlewareMatch: doesProxyMatch } = await import('next/experimental/testing/server');
  delete process.env.NEXT_PUBLIC_VENUE_MARKETPLACE_ENABLED;
  assert.equal(venueMarketplaceEnabled(), process.env.NODE_ENV !== 'production', 'production is closed by default; local dev remains available');
  process.env.NEXT_PUBLIC_VENUE_MARKETPLACE_ENABLED = 'false';
  process.env.WHATSAPP_VENUE_NOTIFICATIONS_ENABLED = 'true';
  const oldPool = globalThis.__pgPool;
  let queries = 0;
  globalThis.__pgPool = new Proxy({} as NonNullable<typeof oldPool>, { get() { queries++; throw new Error('No database calls allowed in retirement test'); } });
  try {
    assert.equal(venueMarketplaceEnabled(), false);
    const blocked: [string, string][] = [
      ['/venues', 'GET'], ['/venues/search', 'GET'], ['/venues/partner', 'GET'], ['/venues/madras-adda', 'GET'],
      ['/venues/madras-adda/work', 'GET'], ['/venues/chennai-yoga-studio', 'GET'],
      ['/api/venue-bookings', 'POST'], ['/api/venue-bookings/sample-token', 'DELETE'],
      ['/api/venue-booking-drafts', 'POST'], ['/api/venues/madras-adda/reviews', 'GET'],
      ['/api/venues/madras-adda/reviews', 'POST'], ['/api/venues/partner-requests', 'POST'],
      ['/api/razorpay/create-order', 'POST'], ['/api/host/venue', 'PATCH'], ['/api/host/bookings', 'GET'],
      ['/api/host/checkin', 'POST'], ['/host/checkin/sample-token', 'GET'],
      ['/api/admin/venues/madras-adda', 'PATCH'], ['/api/admin/venue-bookings/1/trial', 'POST'],
      ['/api/admin/venue-notifications', 'POST'], ['/api/admin/venue-hosts', 'POST'],
    ];
    for (const [path, method] of blocked) {
      assert.equal(isVenueMarketplaceRequest(path, method), true, `${method} ${path}`);
      assert.equal(doesProxyMatch({ config, nextConfig: {}, url: `https://scene044.in${path}` }), true, `matcher must cover ${path}`);
      const response = await proxy(new NextRequest(`https://scene044.in${path}`, { method }));
      assert.equal(response.status, 410, `${method} ${path} must be closed even without authentication`);
      assert.match(response.headers.get('x-robots-tag')!, /noindex/);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const body = await response.text();
      assert.match(body, /preserved/);
      assert.doesNotMatch(body, /sample-token/);
      if (!path.startsWith('/api/')) {
        const $ = load(body);
        assert.equal($('h1').text(), 'Venue bookings are offline');
        assert.equal($('a[href="/"]').length, 1);
        assert.equal($('a[href="/bookings"]').length, 1);
      }
    }
    for (const path of [
      '/', '/bookings', '/events/chapter-lounge-sunday-reads-238', '/api/events/238/registrations',
      '/api/events/238/registrations/verify', '/api/events/238/tickets/sample-token', '/api/events/238/seats',
      '/api/me/event-registrations', '/api/venue-auth/me', '/api/venue-auth/photo', '/api/venue-auth/host-events',
      '/api/whatsapp/send-otp', '/api/whatsapp/verify-otp', '/api/whatsapp/webhook',
      '/api/razorpay/webhook', '/api/razorpay/verify-payment', '/host/login', '/host/events',
      '/api/host/events/238/checkin', '/api/host/events/238/reminders', '/api/admin/hosted-events',
      '/venues/figma/profile-623be.svg', '/venues/photos/reading.jpg', '/venues/poster.webp',
    ]) assert.equal(isVenueMarketplaceRequest(path, 'POST'), false, `preserve event/shared/asset path ${path}`);
    assert.equal(isVenueMarketplaceRequest('/api/venue-bookings', 'GET'), false, 'own history remains available behind existing auth');
    assert.equal(isVenueMarketplaceRequest('/api/admin/venue-bookings', 'GET'), false, 'authenticated curator archive remains');
    const archivedAdmin = await proxy(new NextRequest('https://scene044.in/api/admin/venue-bookings'));
    assert.equal(archivedAdmin.status, 401, 'archives must not become public');
    const oldHost = await proxy(new NextRequest('https://scene044.in/host?ref=SCN-TEST'));
    assert.equal(oldHost.headers.get('location'), 'https://scene044.in/host/events', 'existing event-host bookmarks still work');
    const publicAsset = await proxy(new NextRequest('https://scene044.in/venues/figma/profile-623be.svg'));
    assert.equal(publicAsset.headers.get('x-middleware-next'), '1');
    assert.deepEqual(await listPublicVenues(), []);
    assert.deepEqual(await (await hostVenues()).json(), { venues: [] });
    assert.equal(venueNotificationsEnabled(), false);
    await queueVenueOverrunNotices();
    await drainVenueNotifications(async () => { throw new Error('Must not send'); });
    startVenueNotificationWorker();
    assert.equal(globalThis.__venueNotificationTimer, undefined);
    assert.equal(queries, 0, 'closed public catalog and venue workers do not touch Postgres');
    const previousEventSetting = process.env.WHATSAPP_HOSTED_EVENTS_ENABLED;
    process.env.WHATSAPP_HOSTED_EVENTS_ENABLED = 'true';
    assert.equal(eventNotificationsEnabled(), true, 'venue retirement must not disable event reminders');
    if (previousEventSetting === undefined) delete process.env.WHATSAPP_HOSTED_EVENTS_ENABLED; else process.env.WHATSAPP_HOSTED_EVENTS_ENABLED = previousEventSetting;
    assert.equal(load(renderToStaticMarkup(<SceneHero onExplore={() => {}} />))('a[href="/venues"]').length, 0);
    assert.equal(load(renderToStaticMarkup(<SiteFooter />))('a[href^="/venues"]').length, 0);
    const profile = { name: 'Sample reader', phone: '9876543210', role: 'Host' as const };
    assert.equal(load(renderToStaticMarkup(<EventAccountNav profile={profile} ready onSignIn={() => {}} />))('a[href="/host"]').length, 0);
    assert.equal(load(renderToStaticMarkup(<EventAccountNav profile={{ ...profile, hostEventId: 238 }} ready onSignIn={() => {}} />))('a[href="/host/events"]').length, 1);
    const booking = { id: '1', status: 'due', venue: 'Archived venue', space: 'Room', eventType: 'Workshop', date: '22 Nov 2026', time: '11 am', guests: '10 guests', img: '/venues/photo.jpg', sentAt: 0, amount: '₹299', code: 'SCN-TEST' } as Booking;
    const $ = load(renderToStaticMarkup(<MyBookings profile={profile} bookings={[booking]} setBookings={() => {}} reviews={[]} setReviews={() => {}} onSaveProfile={async () => {}} onAuth={() => {}} onExplore={() => {}} onHome={() => {}} onPay={async () => {}} onWithdrawBooking={async () => {}} onPublishReview={async () => {}} />));
    assert.match($.text(), /Venue booking archive/);
    assert.doesNotMatch($.text(), /Pay ₹299|Explore venues|Browse more Chennai spaces|Slot held for/);
    assert.match($.text(), /Explore events/);
    assert.match(readFileSync('app/sitemap.ts', 'utf8'), /if \(venueMarketplaceEnabled\(\)\) venues = await listPublicVenues/);
    assert.match(readFileSync('instrumentation.ts', 'utf8'), /startHostedEventWorker\(\)/);
    process.env.NEXT_PUBLIC_VENUE_MARKETPLACE_ENABLED = 'true';
    assert.equal(venueMarketplaceEnabled(), true, 'explicit local restore switch survives');
    console.log(`PASS ${blocked.length} retired routes, real Next matchers/410s, zero venue DB/worker calls, private read-only history, event/auth/payment/asset exclusions and event-host navigation`);
  } finally { globalThis.__pgPool = oldPool; }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
