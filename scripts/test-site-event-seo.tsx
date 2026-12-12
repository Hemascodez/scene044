import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { SELL_BEFORE_MONEY_RUNS_OUT } from '../lib/addaEvents';
import { CHAPTER_LOUNGE_DEC_06_FIXTURE, CHAPTER_LOUNGE_DEC_20_FIXTURE } from '../lib/hostedEvents';
import { eventSeoTitle, eventSeoDescription, eventStructuredData, websiteStructuredData, SITE_SHARE_IMAGE } from '../lib/seo';
import { cityHubMetadata } from '../lib/cityEventSeo';
import { getCityHub } from '../lib/cityEvents';
import { metadata as homeMetadata } from '../app/page';
import { generateMetadata as categoryMetadata } from '../app/category/[key]/page';
import { generateMetadata as collectionMetadata } from '../app/events/chennai/[collection]/page';
import { GET as shareImage } from '../app/scene-share.png/route';

async function main() {
  const event = { ...SELL_BEFORE_MONEY_RUNS_OUT, id: 358 };
  const original = JSON.stringify(event);
  const description = eventSeoDescription(event);
  assert.ok(description.startsWith('A 3 hour startup survival game for founders.'), 'describe the event before an isolated perk');
  for (const fact of ['13 Dec 2026', '4:00 pm IST', 'Madras Adda', 'Chennai', '₹599']) assert.ok(description.includes(fact), fact);
  assert.ok(description.length <= 160);
  assert.ok(!description.includes('PMF100') && !description.includes('₹499'), 'private offers cannot change the advertised base price');
  assert.equal(eventSeoTitle(event), 'Sell Before the Money Runs Out — Chennai · 13 Dec 2026 | SCENE');
  assert.notEqual(eventSeoTitle(CHAPTER_LOUNGE_DEC_06_FIXTURE), eventSeoTitle(CHAPTER_LOUNGE_DEC_20_FIXTURE), 'repeat editions have distinct dated search titles');
  assert.ok(eventSeoTitle({ ...event, startAt: '2026-12-19T20:00:00Z' }).includes('20 Dec 2026'), 'search titles use the local Indian date');
  assert.ok(!eventSeoTitle({ ...event, startAt: 'invalid' }).includes('NaN'));
  const schema = eventStructuredData(event, new Date('2026-12-12T10:00:00Z'))!;
  assert.equal(schema.maximumAttendeeCapacity, 15);
  assert.equal((schema.offers as { price: string }).price, '599.00');
  assert.equal(schema.startDate, '2026-12-13T10:30:00.000Z');
  assert.equal(JSON.stringify(event), original, 'SEO does not rewrite event content or booking settings');

  const graph = websiteStructuredData()['@graph'] as Record<string, unknown>[];
  const organization = graph.find(node => node['@type'] === 'Organization')!;
  assert.ok(!String(organization.description).includes('find venues'), 'the retired venue marketplace is not advertised');
  assert.equal((organization.logo as { url: string }).url, 'https://scene044.in/apple-icon');
  const upcoming = await collectionMetadata({ params: Promise.resolve({ collection: 'upcoming' }) });
  const category = await categoryMetadata({ params: Promise.resolve({ key: 'startups' }) });
  const city = cityHubMetadata(getCityHub('chennai', [])!, []);
  assert.notEqual(city.title, upcoming.title, 'physical city guides differ from the collection that also includes online events');
  for (const metadata of [homeMetadata, upcoming, category, city]) {
    const images = metadata.openGraph?.images as { url: string; width: number; height: number }[];
    assert.equal(images[0].url, SITE_SHARE_IMAGE);
    assert.equal(images[0].width, 1200);
    assert.equal(images[0].height, 630);
    assert.ok(metadata.twitter && 'card' in metadata.twitter);
    assert.equal(metadata.twitter.card, 'summary_large_image');
  }

  const response = shareImage();
  assert.equal(response.status, 200);
  assert.ok(response.headers.get('Content-Type')?.includes('image/png'));
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
  assert.equal(bytes.readUInt32BE(16), 1200);
  assert.equal(bytes.readUInt32BE(20), 630);
  assert.ok(bytes.length < 200_000, 'the site preview stays lightweight');
  if (process.env.SCENE_SEO_PREVIEW_IMAGE) writeFileSync(process.env.SCENE_SEO_PREVIEW_IMAGE, bytes);
  console.log('PASS source-backed founder-game snippet, dated hosted editions, IST dates, true capacity/base price, honest site identity, distinct city guides and real 1200×630 branded PNG; no DB writes, messages or payments');
}

void main().catch(error => { console.error(error); process.exitCode = 1; });
