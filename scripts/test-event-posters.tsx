import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { load } from 'cheerio';
import type { Pool } from 'pg';
import { AppRouterContext, type AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { EventPosterImage } from '../components/scene/EventPosterImage';
import { EventCard } from '../components/scene/EventCard';
import { EventTicketCard } from '../components/venues/figma/EventTicketCard';
import { PosterField } from '../components/curator/CandidateReview';
import EventPage from '../app/events/[slug]/page';
import { CHAPTER_LOUNGE_FIXTURE } from '../lib/hostedEvents';
import { eventSlug } from '../lib/seo';
import type { MyEventTicket } from '../lib/client/myEventTickets';

const router: AppRouterInstance = {
  back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {}, bfcacheId: 'poster-test',
};
const render = (node: ReactNode) => load(renderToStaticMarkup(
  <AppRouterContext.Provider value={router}>{node}</AppRouterContext.Provider>,
));
function fullPoster($: ReturnType<typeof load>, src: string) {
  const img = $('img[data-event-poster]');
  assert.equal(img.length, 1);
  assert.equal(img.attr('src'), src);
  assert.match(img.attr('style')!, /object-fit:contain/);
  assert.doesNotMatch(img.attr('class')!, /object-cover|scale-/);
  return img;
}

async function main() {
  // Arbitrary source shapes use the same rule; dimensions and responsive
  // sources must pass through, including the hosted portrait/landscape pair.
  for (const [width, height] of [[1080, 1350], [1080, 1080], [1280, 720], [2400, 500]]) {
    const src = `/api/poster/${width}-${height}`;
    const $ = render(<EventPosterImage src={src} width={width} height={height} alt="Full original poster" />);
    const img = fullPoster($, src);
    assert.equal(img.attr('width'), String(width));
    assert.equal(img.attr('height'), String(height));
    assert.equal(img.attr('alt'), 'Full original poster');
  }
  const sourceSet = '/poster-small.png 640w, /poster-large.png 1280w';
  const responsive = render(<EventPosterImage layout="fill" src="/poster.png" srcSet={sourceSet} sizes="100vw" alt="" aria-hidden style={{ objectFit: 'cover' }} className="size-full" />);
  assert.equal(fullPoster(responsive, '/poster.png').attr('srcset'), sourceSet);
  assert.equal(responsive('img').attr('aria-hidden'), 'true');

  const event = { ...CHAPTER_LOUNGE_FIXTURE, hosted: undefined, startAt: '2099-12-20T05:30:00Z', endAt: '2099-12-20T07:30:00Z' };
  const card = render(<EventCard event={{ ...event, hostedPricePaise: 29900, isPromoted: true }} saved={false} onToggleSave={() => {}} />);
  const cardPoster = fullPoster(card, event.posterImageUrl!);
  const frame = cardPoster.parent();
  assert.equal(frame.text().trim(), '', 'time and badges never obscure poster artwork');
  assert.equal(frame.find('img').length, 1);
  assert.match(cardPoster.attr('class')!, /p-2\.5/, 'ticket notches cannot overlap the poster edges');
  assert.match(cardPoster.attr('class')!, /absolute.*inset-0.*size-full/, 'portrait images cannot expand or overflow a compact thumbnail frame');
  assert.match(frame.next().text(), /SCENE hosted/);
  assert.match(frame.next().text(), /Promoted/);
  assert.equal(card('a[aria-label]').attr('href'), `/events/${eventSlug(event)}`);
  const curator = render(<PosterField value={event.posterImageUrl!} category="arts" onChange={() => {}} />);
  fullPoster(curator, event.posterImageUrl!);
  assert.match(curator.root().text(), /Full image preserved/);

  const ticket: MyEventTicket = {
    eventId: event.id, slug: eventSlug(event), title: event.title, posterImageUrl: event.posterImageUrl,
    startAt: event.startAt, endAt: event.endAt, venueName: event.venueName,
    ticket: { code: 'SCN-SAMPLE', name: 'Sample', phoneMasked: '', status: 'confirmed', qrValue: 'sample' },
    ticketToken: 'sample',
  };
  const bookings = render(<EventTicketCard t={ticket} i={0} />);
  fullPoster(bookings, event.posterImageUrl!);
  assert.match(bookings('a').attr('href')!, /\/ticket\?ticket=sample$/);

  // Exercise the real server page with a database double. No live database,
  // payments, notifications or registrations are touched by these checks.
  const previousPool = globalThis.__pgPool;
  const previousFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error('Poster rendering must not call external services'); };
    globalThis.__pgPool = { query: async (sql: string) => {
      assert.match(sql, /^\s*SELECT/i);
      return { rows: sql.includes('FROM events e') ? [{ ...event, sourceDomains: [] }] : [] };
    } } as unknown as Pool;
    const detail = render(await EventPage({ params: Promise.resolve({ slug: eventSlug(event) }), searchParams: Promise.resolve({}) }));
    const poster = fullPoster(detail, event.posterImageUrl!);
    assert.doesNotMatch(poster.parent().attr('class')!, /aspect-|max-h-/, 'the main frame adapts to the original poster proportions');
  } finally {
    globalThis.__pgPool = previousPool;
    globalThis.fetch = previousFetch;
  }
  const css = readFileSync('app/globals.css', 'utf8');
  assert.doesNotMatch(css, /\.scene-card\[data-pressed="true"\]\s+img\s*\{[^}]*scale\s*:/, 'touch feedback never zooms and clips posters');
  console.log('PASS full event posters in detail pages, homepage cards, bookings and curator previews; original dimensions, responsive sources, unobscured artwork and no touch zoom');
}
void main();
