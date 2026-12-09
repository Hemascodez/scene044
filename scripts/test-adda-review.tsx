import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { load } from 'cheerio';
import type { Pool } from 'pg';
import { AppRouterContext, type AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import ReviewPage from '../app/preview/events/sell-before-the-money-runs-out/page';
import ReviewLayout, { metadata } from '../app/preview/events/sell-before-the-money-runs-out/layout';
import TicketReview from '../app/preview/events/sell-before-the-money-runs-out/ticket/page';
import { ADDA_PUBLISHED_EVENT_PATH, ADDA_REVIEW_PATH, ADDA_REVIEW_ROUTES, ADDA_REVIEW_TICKET_PATH, hostedMockTicketHref } from '../lib/addaReview';
import { SELL_BEFORE_MONEY_RUNS_OUT } from '../lib/addaEvents';
import { mockRegistrationApi } from '../lib/client/eventRegistration';
import { mockAttendeeAuth } from '../lib/client/attendeeAuth';
import { validEventTicketToken } from '../lib/eventTicketLocation';
import config from '../next.config';
import { readFileSync } from 'node:fs';
import { TicketView } from '../components/scene/hosted/TicketView';
import { MockHostedAuth } from '../components/scene/hosted/hostedAuth';
import { AddaEventView } from '../components/scene/hosted/adda/AddaEventView';
import { getURLFromRedirectError } from 'next/dist/client/components/redirect';
import { isRedirectError } from 'next/dist/client/components/redirect-error';

const router: AppRouterInstance = { back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {}, bfcacheId: 'review-test' };

async function main() {
  const oldPool = globalThis.__pgPool;
  const oldFetch = globalThis.fetch;
  try {
    globalThis.__pgPool = { query: async () => { throw new Error('The review must never touch the live database'); } } as unknown as Pool;
    globalThis.fetch = async () => { throw new Error('No payment, notification, seat or analytics requests in this review test'); };
    for (const retiredPage of [ReviewPage, TicketReview]) {
      assert.throws(retiredPage, error => isRedirectError(error) && getURLFromRedirectError(error) === ADDA_PUBLISHED_EVENT_PATH,
        'public review and mock ticket links must open the published event without mock query parameters');
    }
    const $ = load(renderToStaticMarkup(<AppRouterContext.Provider value={router}><ReviewLayout><MockHostedAuth><AddaEventView event={SELL_BEFORE_MONEY_RUNS_OUT} page={SELL_BEFORE_MONEY_RUNS_OUT.page} api="mock" previewRoutes={ADDA_REVIEW_ROUTES} /></MockHostedAuth></ReviewLayout></AppRouterContext.Provider>));
    assert.match($('h1').text(), /Sell Before the Money Runs Out/);
    assert.equal($('.adda-theme').length, 1);
    assert.equal($('[aria-label="Design review notice"]').length, 0, 'the owner communicates review instructions directly');
    assert.doesNotMatch($.root().text(), /Host design review|awaiting the host|\b(?:demo|preview|sample|simulation)\b/i);
    assert.equal($('a').filter((_, el) => /portfolio/i.test($(el).text() + $(el).attr('href'))).length, 0, 'the host card keeps only the approved LinkedIn link');
    assert.ok($('.adda-fold[data-motion-active="false"]').length >= 9, 'each offscreen illustration waits for its own fold');
    assert.equal($(`a[href="${ADDA_REVIEW_TICKET_PATH}?ticket=mock-existing&new=1"]`).length, 1);
    assert.equal($('button').filter((_, el) => $(el).text() === 'Get Scened →').length, 0, 'the review does not offer real subscriber collection');
    assert.match($.root().text(), /₹599/);
    assert.match($.root().text(), /Sunday,? 13 Dec/);
    assert.equal((metadata.robots as { index: boolean }).index, false);
    assert.equal((metadata.robots as { follow: boolean }).follow, false);
    assert.equal(metadata.alternates?.canonical, null);
    const headers = await config.headers!();
    const rule = headers.find(r => r.source === '/preview/:path*')!;
    assert.ok(rule.headers.some(h => h.key === 'X-Robots-Tag' && h.value.includes('noindex')));

    // Contrast uses the actual theme values against its lightest dark panel.
    const styles = readFileSync('app/globals.css', 'utf8');
    const theme = styles.match(/\.hosted-theme\.adda-theme\s*\{([\s\S]*?)\n\}/)![1];
    const color = (key: string) => theme.match(new RegExp(`--${key}:\\s*(#[a-f0-9]{6})`, 'i'))![1];
    const luminance = (hex: string) => {
      const rgb = hex.slice(1).match(/../g)!.map(x => parseInt(x, 16) / 255).map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
      return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
    };
    for (const key of ['h-text', 'h-text-soft', 'h-text-sub', 'h-text-accent', 'h-text-good', 'h-text-bad']) {
      const a = luminance(color(key)), b = luminance(color('h-card-2'));
      assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5, `${key} meets AA normal-text contrast`);
    }

    const details = { name: 'Guest', email: 'guest@example.com', phone: '+919876543210' };
    await mockAttendeeAuth.send(details.phone);
    assert.equal((await mockAttendeeAuth.verify(details, '123456')).name, details.name);
    await assert.rejects(mockAttendeeAuth.verify(details, '000000'), /code is incorrect/);
    assert.equal(SELL_BEFORE_MONEY_RUNS_OUT.hosted.capacity, 15);
    const api = mockRegistrationApi({ registeredCount: 0, capacity: 15, pricePaise: SELL_BEFORE_MONEY_RUNS_OUT.hosted.pricePaise });
    const pending = await api.create({ name: details.name, email: details.email, whatsappOptIn: false });
    assert.equal(pending.amount, 59900);
    const confirmed = await api.verify({ registrationToken: pending.registrationToken, razorpay_order_id: pending.orderId, razorpay_payment_id: 'pay_mock', razorpay_signature: 'sig_mock' });
    const sampleTicket = load(renderToStaticMarkup(<TicketView ticket={confirmed.ticket} event={SELL_BEFORE_MONEY_RUNS_OUT} preview />));
    assert.match(sampleTicket.root().text(), /YOU'RE IN/);
    assert.doesNotMatch(sampleTicket.root().text(), /\b(?:demo|preview|sample|simulation)\b/i);
    assert.equal(sampleTicket('a[href="/bookings"]').length, 0, 'the mock ticket must not link to a real booking list');
    assert.equal(validEventTicketToken(confirmed.ticketToken), false, 'a sample ticket can never authorize production entry');
    assert.deepEqual(await api.getSeats(), { registeredCount: 0, capacity: 15 });
    const link = new URL(hostedMockTicketHref(ADDA_REVIEW_TICKET_PATH, confirmed.ticketToken, 9101), 'https://scene044.in');
    assert.equal(link.pathname, ADDA_REVIEW_TICKET_PATH);
    assert.equal(link.searchParams.get('ticket'), confirmed.ticketToken);
    assert.ok(!link.pathname.startsWith('/dev/'));
    assert.equal(ADDA_REVIEW_PATH.startsWith('/preview/'), true);
  } finally {
    globalThis.__pgPool = oldPool;
    globalThis.fetch = oldFetch;
  }
  console.log('PASS retired public simulations redirect safely; local mock rendering, noindex, 15 seats, ₹599, OTP and QR safety; no database/provider calls');
}
void main();
