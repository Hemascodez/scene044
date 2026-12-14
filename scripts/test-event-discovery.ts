import assert from 'node:assert/strict';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppRouterContext, type AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { load } from 'cheerio';
import type { Pool } from 'pg';
import { EVENT_COLLECTIONS, eventCollectionPath, eventCollectionDateNote, eventsForCollection, getEventCollection } from '../lib/eventDiscovery';
import { eventCollectionStructuredData, eventStructuredData, categorySeoHeading, eventSeoTitle, homeEventStructuredData, eventPath } from '../lib/seo';
import { deriveSceneStatus, isHiddenFromFeed } from '../lib/client/sceneEvent';
import { FIELD_CARDS } from '../lib/fieldCards';
import type { PublicEventDetail } from '../lib/events';
import { EventCollectionView } from '../components/scene/EventCollectionView';
import EventCollectionPage, { generateMetadata } from '../app/events/chennai/[collection]/page';
import CategoryPage, { generateMetadata as categoryMetadata } from '../app/category/[key]/page';
import sitemap from '../app/sitemap';
import Home from '../app/page';

// Account controls now share Next's router. Provide the real context in this
// isolated SSR test rather than removing the production auth wrapper.
const router: AppRouterInstance = {
  back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {}, bfcacheId: 'seo-test',
};
const renderForSearch = (node: ReactNode) => renderToStaticMarkup(
  createElement(AppRouterContext.Provider, { value: router }, node),
);

async function main() {
  const now = new Date('2026-10-21T04:30:00Z'); // Wednesday 10:00 IST
  const base: PublicEventDetail = {
    id: 1, title: 'Fixture Chennai meetup', summary: 'An organiser-published community session.',
    gist: null, highlights: [], tags: [], isPromoted: false, registrationNote: null,
    category: 'tech', status: 'live', startAt: '2026-10-21T12:30:00Z', endAt: null,
    isOnline: false, venueName: 'Fixture Hall', venueAddress: 'Kilpauk, Chennai', city: 'Chennai',
    organizerName: 'Fixture community', posterImageUrl: '/api/poster/1', priceType: 'free', priceNote: null,
    primarySourceUrl: 'https://example.com/register', primarySourceDomain: 'example.com', otherSourceDomains: [],
    discoveredAt: '2026-10-20T00:00:00Z', lastVerifiedAt: null, updatedAt: '2026-10-20T00:00:00Z',
  };
  const event = (id: number, fields: Partial<PublicEventDetail>): PublicEventDetail => ({ ...base, id, ...fields });
  const events = [
    base,
    event(2, { startAt: '2026-10-24T06:30:00Z', category: 'ai' }),
    event(3, { startAt: '2026-10-25T06:30:00Z', category: 'finance', priceType: 'paid', priceNote: '₹500' }),
    event(4, { startAt: '2026-10-28T06:30:00Z' }),
    event(5, { startAt: null, priceType: null }),
    event(6, { startAt: '2026-10-20T06:30:00Z' }),
    event(7, { startAt: '2026-10-21T01:00:00Z', endAt: '2026-10-21T02:00:00Z' }),
    event(8, { startAt: '2026-10-22T06:30:00Z', status: 'expired' }),
  ];
  const ids = (key: string, date = now) => eventsForCollection(events, getEventCollection(key)!, date).map(e => e.id);
  assert.deepEqual(ids('this-week'), [1, 2, 3]);
  assert.deepEqual(ids('today'), [1]);
  assert.deepEqual(ids('this-weekend'), [2, 3]);
  assert.deepEqual(ids('tech-this-week'), [1, 2]);
  assert.deepEqual(ids('finance-this-week'), [3]);
  assert.deepEqual(ids('free'), [1, 2, 4]);
  assert.deepEqual(ids('upcoming'), [1, 2, 3, 4, 5], 'evergreen upcoming includes every price and preserves undated listings');
  assert.equal(getEventCollection('unknown'), undefined);
  assert.equal(getEventCollection('this-week?category=finance'), undefined);

  const dayMs = 86_400_000;
  const laterWeeks = [7, 14, 30, 90, 365, 730].flatMap((days, index) => (['free', 'paid'] as const).map((priceType, priceIndex) => event(100 + index * 2 + priceIndex, {
    title: `${priceType} future event ${days} days ahead`, priceType,
    category: index === 0 ? 'arts' : 'tech',
    startAt: new Date(now.getTime() + days * dayMs).toISOString(),
  })));
  assert.deepEqual(eventsForCollection(laterWeeks, getEventCollection('upcoming')!, now).map(e => e.id), laterWeeks.map(e => e.id), 'paid/free and Arts events remain discoverable across all future weeks');
  assert.equal(eventsForCollection(laterWeeks, getEventCollection('this-week')!, now).length, 0, 'evergreen dates do not expand the rolling seven-day collection');

  const ongoing = event(20, { startAt: '2026-10-19T04:30:00Z', endAt: '2026-10-22T04:30:00Z' });
  assert.equal(deriveSceneStatus(ongoing, now), 'confirmed', 'a published multi-day event stays active after its first day');
  assert.equal(isHiddenFromFeed(ongoing, now), true, 'already-started events do not fill upcoming discovery');
  for (const key of ['today', 'this-week', 'tech-this-week', 'upcoming']) {
    assert.deepEqual(eventsForCollection([ongoing], getEventCollection(key)!, now).map(e => e.id), [], `${key} hides an already-started event`);
  }
  for (const status of ['cancelled', 'postponed', 'expired'] as const) {
    assert.equal(deriveSceneStatus({ ...ongoing, status }, now), status, 'published lifecycle status keeps precedence over the end date');
  }
  for (const endAt of [now.toISOString(), '2026-10-21T04:29:59Z']) {
    const finished = { ...ongoing, endAt };
    assert.equal(deriveSceneStatus(finished, now), 'expired');
    for (const key of ['today', 'this-week', 'upcoming']) assert.deepEqual(eventsForCollection([finished], getEventCollection(key)!, now), [], 'finished events are excluded at the published end boundary');
  }
  assert.equal(deriveSceneStatus({ ...base, startAt: null, endAt: ongoing.endAt }, now), 'uncertain', 'an end date cannot invent a missing start');
  assert.equal(deriveSceneStatus({ ...base, endAt: null }, now), 'confirmed', 'undated ends retain existing start-date behavior');
  for (const endAt of ['2099-10-22T04:30:00Z', 'not-a-date', '2014-10-22T04:30:00Z', null]) {
    const historical = event(21, { startAt: '2015-10-19T04:30:00Z', endAt });
    assert.equal(deriveSceneStatus(historical, now), 'expired', 'invalid or implausible end dates never revive historical courses');
    for (const key of ['today', 'this-week', 'upcoming']) assert.deepEqual(eventsForCollection([historical], getEventCollection(key)!, now), []);
  }
  const spansWeekend = event(22, { startAt: '2026-10-23T04:30:00Z', endAt: '2026-10-26T04:30:00Z' });
  assert.deepEqual(eventsForCollection([spansWeekend], getEventCollection('this-weekend')!, now).map(e => e.id), [22], 'a Friday start can overlap the coming weekend');
  assert.deepEqual(eventsForCollection([{ ...spansWeekend, endAt: '2026-10-23T18:30:00Z' }], getEventCollection('this-weekend')!, now), [], 'ending exactly at Saturday midnight does not overlap the weekend');

  const sunday = new Date('2026-10-25T04:30:00Z');
  const sundayEvents = [
    event(10, { startAt: '2026-10-25T12:30:00Z' }),
    event(11, { startAt: '2026-10-31T12:30:00Z' }),
  ];
  assert.deepEqual(eventsForCollection(sundayEvents, getEventCollection('this-weekend')!, sunday).map(e => e.id), [10], 'Sunday must not include next Saturday');
  assert.deepEqual(eventsForCollection([spansWeekend], getEventCollection('this-weekend')!, sunday).map(e => e.id), [], 'an already-started weekend event leaves upcoming discovery');
  assert.deepEqual(eventsForCollection(sundayEvents, getEventCollection('this-week')!, sunday).map(e => e.id), [10, 11], 'This week uses the same rolling seven days as the existing feed');
  const midnightIst = new Date('2026-10-21T18:35:00Z');
  assert.deepEqual(eventsForCollection([event(12, { startAt: '2026-10-21T18:40:00Z' })], getEventCollection('today')!, midnightIst).map(e => e.id), [12], 'IST midnight is independent of server timezone');
  const yearEnd = new Date('2026-12-31T18:40:00Z');
  assert.match(eventCollectionDateNote(getEventCollection('this-week')!, yearEnd), /1 Jan 2027.*7 Jan 2027/);

  for (const collection of EVENT_COLLECTIONS) {
    const matching = eventsForCollection(events, collection, now);
    const metadata = await generateMetadata({ params: Promise.resolve({ collection: collection.key }) });
    assert.equal(metadata.alternates?.canonical, eventCollectionPath(collection));
    assert.match(metadata.title as string, /Chennai/);
    assert.ok(metadata.description && metadata.description.length <= 160);
    const schema = eventCollectionStructuredData(collection, matching);
    assert.equal(schema['@type'], 'CollectionPage');
    const list = schema.mainEntity as { numberOfItems: number; itemListElement: { position: number; url: string }[] };
    assert.equal(list.numberOfItems, matching.length);
    assert.deepEqual(list.itemListElement.map(item => item.position), matching.map((_, index) => index + 1));
    assert.ok(list.itemListElement.every(item => item.url.startsWith('https://scene044.in/events/')));
    const $ = load(renderForSearch(createElement(EventCollectionView, {
      collection, events: matching, dateNote: eventCollectionDateNote(collection, now), initialNow: now.toISOString(),
    })));
    assert.equal($('h1').text(), collection.title);
    assert.equal($('h1').length, 1);
    assert.equal($('article').length, matching.length, 'actual server-rendered cards match collection schema');
    assert.equal($('article').first().attr('class'), matching.length ? 'scene-card scene-rise group relative min-w-0' : undefined, 'existing ticket card styling stays unchanged');
    assert.equal($('nav[aria-label="Find events in Chennai"] a').length, EVENT_COLLECTIONS.length, 'all discovery destinations are crawlable');
    assert.equal($('footer a[href="/events/chennai/upcoming"]').length, 1, 'the existing footer automatically links the evergreen collection');
    assert.equal($('a[href="/category/finance"]').length, 1);
  }
  const empty = load(renderForSearch(createElement(EventCollectionView, {
    collection: getEventCollection('finance-this-week')!, events: [], dateNote: '',
  })));
  assert.match(empty('main').text(), /No finance events this week listed right now/);
  assert.equal(empty('article').length, 0, 'no unrelated filler events in an empty collection');
  assert.deepEqual((await generateMetadata({ params: Promise.resolve({ collection: 'bogus' }) })).robots, { index: false, follow: false });
  await assert.rejects(EventCollectionPage({ params: Promise.resolve({ collection: 'bogus' }) }), /NEXT_HTTP_ERROR_FALLBACK;404/);
  await assert.rejects(CategoryPage({ params: Promise.resolve({ key: 'finance,ai,finance' }) }), /NEXT_REDIRECT/);
  assert.deepEqual((await categoryMetadata({ params: Promise.resolve({ key: 'ai,finance' }) })).robots, { index: false, follow: true });

  const previousPool = globalThis.__pgPool;
  try {
    globalThis.__pgPool = { query: async (sql: string) => {
      assert.match(sql, /^\s*SELECT\b/i, 'SEO requests must be read-only');
      return { rows: sql.includes('FROM events e') ? [{ ...base, startAt: '2099-10-21T12:30:00Z' }] : [] };
    } } as unknown as Pool;
    const page = await EventCollectionPage({ params: Promise.resolve({ collection: 'free' }) });
    const $ = load(renderForSearch(page));
    const renderedSchema = JSON.parse($('script[type="application/ld+json"]').first().text());
    assert.equal(renderedSchema.mainEntity.numberOfItems, 1);
    assert.equal($('article').length, 1);
    const entries = await sitemap();
    for (const collection of EVENT_COLLECTIONS) {
      assert.equal(entries.filter(entry => entry.url === `https://scene044.in${eventCollectionPath(collection)}`).length, 1);
    }
    assert.equal(entries.some(entry => entry.url.includes('/category/ai,finance')), false);
    const futureClock = Date.now();
    const publishedFuture = laterWeeks.map((e, index) => ({ ...e,
      startAt: new Date(futureClock + [7, 14, 30, 90, 365, 730][Math.floor(index / 2)] * dayMs).toISOString(),
    }));
    const activeMultiDay = { ...ongoing, startAt: new Date(futureClock - 2 * dayMs).toISOString(), endAt: new Date(futureClock + 2 * dayMs).toISOString() };
    const bogusCourse = event(300, { startAt: '2015-01-01T00:00:00Z', endAt: '2099-01-01T00:00:00Z' });
    globalThis.__pgPool = { query: async (sql: string) => {
      assert.match(sql, /^\s*SELECT\b/i);
      return { rows: sql.includes('FROM events e') ? [...publishedFuture, activeMultiDay, bogusCourse] : [] };
    } } as unknown as Pool;
    const upcomingPage = load(renderForSearch(await EventCollectionPage({ params: Promise.resolve({ collection: 'upcoming' }) })));
    const upcomingSchema = JSON.parse(upcomingPage('script[type="application/ld+json"]').first().text());
    assert.equal(upcomingPage('article').length, publishedFuture.length, 'all future weeks are rendered without already-started events');
    assert.equal(upcomingSchema.mainEntity.numberOfItems, upcomingPage('article').length);
    for (const e of publishedFuture) {
      assert.ok(upcomingPage(`article a[href="${eventPath(e)}"]`).length > 0, `${e.title} has a crawlable event link`);
      assert.ok(upcomingSchema.mainEntity.itemListElement.some((item: { url: string }) => item.url === `https://scene044.in${eventPath(e)}`));
    }
    assert.equal(upcomingPage(`article a[href="${eventPath(bogusCourse)}"]`).length, 0);
    const futureSitemap = await sitemap();
    for (const e of publishedFuture) assert.ok(futureSitemap.some(entry => entry.url === `https://scene044.in${eventPath(e)}`), 'later-week detail URLs stay in the sitemap');
    const warnings = (['cancelled', 'postponed'] as const).map((status, index) => event(310 + index, {
      title: `${status} weekly fixture`, status, startAt: new Date(futureClock + (index + 1) * dayMs).toISOString(),
    }));
    const pastWarnings = warnings.map(e => ({ ...e, id: e.id + 10, startAt: new Date(futureClock - 2 * dayMs).toISOString() }));
    const finishedWarnings = pastWarnings.map(e => ({ ...e, id: e.id + 10, endAt: new Date(futureClock - 60_000).toISOString() }));
    globalThis.__pgPool = { query: async (sql: string) => {
      assert.match(sql, /^\s*SELECT\b/i);
      return { rows: sql.includes('FROM events e') ? [...publishedFuture, activeMultiDay, bogusCourse, ...warnings, ...pastWarnings, ...finishedWarnings] : [] };
    } } as unknown as Pool;
    const home = load(renderForSearch(await Home({ searchParams: Promise.resolve({}) })));
    const homeSchema = home('script[type="application/ld+json"]').toArray()
      .map(el => JSON.parse(home(el).text())).find(schema => schema['@type'] === 'CollectionPage');
    assert.ok(homeSchema, 'homepage emits collection schema');
    assert.equal(home('#tab-this_week').attr('aria-selected'), 'true', 'This week remains the default tab');
    assert.equal(home(`#panel-this_week article a[href="${eventPath(activeMultiDay)}"]`).length, 0, 'already-started multi-day events stay out of the default homepage tab');
    for (const warning of warnings) {
      const card = home(`#panel-this_week article a[href="${eventPath(warning)}"]`).first().closest('article');
      assert.ok(card.length, 'eligible cancelled/postponed events remain visible');
      assert.ok(card.text().includes(warning.status === 'cancelled' ? 'Cancelled' : 'Postponed'), 'the published warning status remains visible');
    }
    const cardUrls = [...new Set(home('#panel-this_week article a[href^="/events/"]').map((_, el) => `https://scene044.in${home(el).attr('href')}`).get())];
    assert.equal(home('#panel-this_week article').length, 2, 'later weeks, historical courses and past/finished warnings do not fill This week');
    assert.deepEqual(cardUrls, homeSchema.mainEntity.itemListElement.map((item: { url: string }) => item.url), 'default homepage SSR cards and weekly schema describe the same ordered events');
    assert.equal(homeSchema.mainEntity.numberOfItems, home('#panel-this_week article').length);
    globalThis.__pgPool = { query: async (sql: string) => ({ rows: sql.includes('FROM events e') ? [
      { ...base, id: 201, startAt: '2099-10-21T12:30:00Z' },
      { ...base, id: 202, startAt: '2000-10-21T12:30:00Z' },
      { ...base, id: 203, startAt: '2099-10-21T12:30:00Z', city: 'Bengaluru' },
    ] : [] }) } as unknown as Pool;
    const category = load(renderForSearch(await CategoryPage({ params: Promise.resolve({ key: 'tech' }) })));
    const categorySchema = JSON.parse(category('script[type="application/ld+json"]').first().text());
    assert.equal(categorySchema.mainEntity.numberOfItems, 1, 'category schema excludes past and intercity events just like its cards');
    assert.equal(category('article').length, 1);
    const encodedCategory = await CategoryPage({ params: Promise.resolve({ key: 'ai%2Cfinance' }) });
    assert.ok(encodedCategory, 'encoded commas must not cause a canonical redirect loop');
    globalThis.__pgPool = { query: async () => { throw new Error('Fixture database outage'); } } as unknown as Pool;
    await assert.rejects(EventCollectionPage({ params: Promise.resolve({ collection: 'free' }) }), /Fixture database outage/, 'an outage cannot become an indexable empty 200 page');
  } finally { globalThis.__pgPool = previousPool; }

  assert.match(categorySeoHeading(FIELD_CARDS.find(card => card.key === 'tech')!), /Tech & Developer Events in Chennai/);
  assert.match(eventSeoTitle({ ...base, isOnline: true }), /Online event/);
  assert.equal(eventStructuredData({ ...base, startAt: 'not-a-date' }), null);
  assert.equal((eventStructuredData(base)?.offers as Record<string, unknown>).availability, undefined, 'never invent ticket availability');
  assert.equal(eventStructuredData({ ...base, posterImageUrl: null })?.image, undefined, 'stock photo is not labelled as an official event image');
  assert.equal(eventStructuredData({ ...base, endAt: '2026-10-20T00:00:00Z' })?.endDate, undefined);
  assert.equal((homeEventStructuredData([base]).mainEntity as { numberOfItems: number }).numberOfItems, 1);
  console.log('PASS event discovery: evergreen future weeks, paid/free/Arts SSR links, upcoming-only visibility and date-review guards, collection metadata/navigation/sitemap, IST boundaries and schema parity');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
