import assert from 'node:assert/strict';
import { CHAPTER_LOUNGE_FIXTURE } from '../lib/hostedEvents';
import { eventSeoTitle, eventSeoDescription, eventStructuredData, eventPath } from '../lib/seo';
import { reviewEventSeo } from '../lib/eventSeoQuality';
import type { PublicEventDetail } from '../lib/events';

const event = { ...CHAPTER_LOUNGE_FIXTURE, id: 186, title: 'Digital Dreamers Den (D3) Meetup #10',
  summary: 'Three talks about AI and full-stack engineering. Speakers discuss practical engineering ideas.',
  gist: null, highlights: ['Hear three tech talks on AI and full-stack engineering'],
  city: 'Chennai', venueName: 'Tekclan Software Solutions PVT. LTD.',
  venueAddress: '4th Floor, TICEL Biopark, Tharamani, Chennai',
  startAt: '2026-11-28T03:30:00Z', endAt: '2026-11-28T07:30:00Z', priceType: 'free' as const,
  hosted: null, hostedPricePaise: null,
};
const before = JSON.stringify(event);
const description = eventSeoDescription(event);
assert.ok(description.startsWith('Three talks about AI and full-stack engineering.'));
assert.ok(description.includes('28 Nov 2026'));
assert.ok(description.includes('9:00 am IST'));
assert.ok(description.includes('Chennai'));
assert.ok(description.endsWith('Free entry.'));
assert.ok(description.length <= 160);
assert.ok(eventSeoTitle(event).includes('#10'));
assert.equal(eventSeoTitle({ ...event, title: 'Shebuilds Chennai : Security Decoded' }), 'Shebuilds Chennai : Security Decoded | SCENE');
assert.equal(eventSeoTitle({ ...event, title: 'Bangalore Builders', city: 'Bengaluru' }), 'Bangalore Builders | SCENE');
for (const [title, city] of [
  ['Gurgaon Builders', 'Gurugram'], ['Gurugram Builders', 'Gurgaon'],
  ['Delhi Founders', 'New Delhi'], ['New Delhi Founders', 'Delhi'],
]) {
  assert.equal(eventSeoTitle({ ...event, title, city }), `${title} | SCENE`, 'city aliases must not add a duplicate suffix');
}
assert.equal(eventSeoTitle({ ...event, title: 'Delhiware Builders', city: 'New Delhi' }), 'Delhiware Builders — New Delhi | SCENE');
assert.equal(eventSeoTitle({ ...event, title: 'Gurgaonline Builders', city: 'Gurugram' }), 'Gurgaonline Builders — Gurugram | SCENE');
assert.equal(eventSeoTitle({ ...event, title: 'Delhi Founders', city: 'Gurugram' }), 'Delhi Founders — Gurugram | SCENE');
assert.equal(eventSeoTitle({ ...event, city: '' }).includes('Chennai'), false);
assert.ok(eventSeoTitle({ ...event, isOnline: true, city: 'Chennai' }).includes('Online'));
const longAddress = { ...event, city: 'Bengaluru', venueName: 'Paytm office, 1st floor, B wing, the Hub, Sarjapur main road, Bellandur, bengaluru' };
assert.ok(eventSeoDescription(longAddress).startsWith('Three talks about AI and full-stack engineering.'));
assert.ok(eventSeoDescription(longAddress).includes('Paytm office, Bengaluru'));
assert.ok(!eventSeoDescription(longAddress).includes('1st floor'));
assert.ok(!eventSeoDescription({ ...event, startAt: 'invalid' }).includes('NaN'));
assert.ok(eventSeoDescription({ ...event, startAt: 'invalid' }).includes('date to be announced'));
assert.ok(eventSeoDescription({ ...event, gist: '**Three AI talks** with the community 🤖' }).startsWith('Three AI talks with the community.'));
assert.ok(!eventSeoDescription({ ...event, gist: 'At Meetup #9 we talked about AI.' }).includes('#9'));
assert.ok(!eventSeoDescription({ ...event, gist: 'Ready to build?' }).startsWith('Ready'));
assert.ok(eventSeoDescription({ ...event, summary: null, gist: '🤖', highlights: ['C# engineering and full_stack workflows'] }).startsWith('C# engineering and full_stack workflows.'));
assert.ok(eventSeoDescription({ ...event, summary: null, gist: null, highlights: ['Meetup #10 covers C#'] }).startsWith('Meetup #10 covers C#.'));
const compactTopic = eventSeoDescription({ ...event, summary: null, gist: 'A long and detailed gist that lists all of the things taking place throughout the day at this community event with multiple speakers.' });
assert.ok(compactTopic.startsWith('Hear three tech talks on AI and full-stack engineering.'));
assert.ok(!compactTopic.includes('….'));
assert.ok(!eventSeoDescription({ ...event, city: 'Hyderabad', venueName: 'Hyderabad, Telangana, India' }).includes('Hyderabad, Hyderabad'));
assert.ok(!eventSeoDescription({ ...event, priceType: null, priceNote: null }).includes('Free entry'));
assert.ok(eventSeoDescription({ ...event, priceType: 'paid', priceNote: '₹9999', hosted: { ...CHAPTER_LOUNGE_FIXTURE.hosted, pricePaise: 29900 } }).endsWith('₹299.'));
for (const [priceNote, amount] of [
  ['₹499', '499'], ['INR 1,499.50', '1499.50'], ['Rs. 1,00,000/-', '100000'],
  ['499 INR', '499'], ['₹0.50', '0.50'], ['₹12345678901234567890.99', '12345678901234567890.99'],
]) {
  const paid = { ...event, priceType: 'paid' as const, priceNote };
  const snippet = eventSeoDescription(paid);
  assert.ok(snippet.endsWith(`₹${amount}.`), `published INR price must survive without rounding: ${priceNote}`);
  assert.ok(snippet.includes('28 Nov 2026') && snippet.includes('Chennai'));
  assert.ok(snippet.length <= 160);
  assert.equal((eventStructuredData(paid)?.offers as { price: string }).price, amount);
}
for (const priceNote of [
  '₹499–₹999', '₹499-999', 'Starting from ₹499', '₹499 onwards', '₹499 + GST',
  'Save ₹500; ticket ₹1,500', 'USD 499', '499', '₹1,49', '₹499.999', '₹499 மட்டும்',
]) {
  const paid = { ...event, priceType: 'paid' as const, priceNote };
  assert.ok(!eventSeoDescription(paid).includes('₹'), `do not infer a snippet price from ${priceNote}`);
  assert.ok(!eventSeoDescription(paid).includes('Free entry'));
  assert.equal(eventStructuredData(paid)?.offers, undefined);
}
assert.ok(!eventSeoDescription({ ...event, priceType: null, priceNote: '₹499' }).includes('₹'));
assert.ok(String(eventStructuredData(event)?.description).includes('Speakers discuss practical engineering ideas.'));
assert.equal(JSON.stringify(event), before, 'SEO must not mutate the event');
assert.equal(eventPath(event), '/events/digital-dreamers-den-d3-meetup-10-186');
const codes = (fields = {}) => reviewEventSeo({ ...event, ...fields }).map(issue => issue.code);
assert.ok(codes({ summary: 'An afternoon of AI discussions.' }).includes('daypart_conflict'));
assert.ok(!codes().includes('daypart_conflict'));
assert.ok(codes({ venueName: 'Register to See Address', venueAddress: null }).includes('withheld_venue'));
assert.ok(codes({ venueName: 'Bengaluru, India', city: 'Bengaluru' }).includes('withheld_venue'));
assert.ok(codes({ city: '' }).includes('missing_city'));
assert.ok(!codes({ city: '', isOnline: true }).includes('missing_city'));
assert.ok(codes({ priceType: null }).includes('unknown_price'));
assert.ok(codes({ startAt: '2026-11-21T00:00:00Z', endAt: '2026-11-22T00:00:00Z' }).includes('possible_date_only_time'));
assert.ok(codes({ startAt: null }).includes('missing_start'));
assert.ok(codes({ endAt: 'invalid' }).includes('invalid_end'));

const locationFor = (fields: Partial<PublicEventDetail>) => {
  const data = eventStructuredData({ ...event, ...fields });
  assert.equal(data?.['@type'], 'Event', 'unknown venue names must not suppress Event JSON-LD');
  return data?.location as { name?: string; address: Record<string, unknown> };
};
for (const placeholder of [
  null, '', '   ', 'Unknown', 'To be confirmed', 'Revealed upon approval', 'Venue to be revealed soon',
  '  REVEALED   UPON APPROVAL.  ', 'Unknown . ', 'Register to See Address', 'Address shared after registration',
  'TBA', 'TBD', 'To be announced', 'Venue to be revealed soon, Chennai',
]) {
  const fields = { venueName: placeholder, venueAddress: placeholder };
  const location = locationFor(fields);
  assert.equal(location.name, undefined);
  assert.equal(location.address.streetAddress, undefined);
  assert.equal(location.address.addressLocality, 'Chennai');
  assert.deepEqual(reviewEventSeo({ ...event, ...fields }).map(issue => [issue.code, issue.severity]), [
    ['withheld_venue', 'review'], ['missing_address', 'review'],
  ]);
  const snippet = eventSeoDescription({ ...event, ...fields });
  assert.ok(snippet.includes('28 Nov 2026') && snippet.includes('Chennai'));
  if (placeholder?.trim()) assert.ok(!snippet.toLowerCase().includes(placeholder.trim().toLowerCase()));
}
for (const [city, value] of [
  ['Chennai', 'Chennai'], ['Chennai', 'Chennai, Tamil Nadu, India'],
  ['Bengaluru', 'Bangalore, Karnataka, India'], ['Gurugram', 'Gurgaon, Haryana, India'],
  ['New Delhi', 'Delhi, India'], ['Delhi', 'New Delhi, Delhi, India'],
]) {
  const fields = { city, venueName: value, venueAddress: value };
  const location = locationFor(fields);
  assert.equal(location.name, undefined, `${value} is a city, not a venue name`);
  assert.equal(location.address.streetAddress, undefined, `${value} is not a street address`);
  assert.ok(codes(fields).includes('withheld_venue') && codes(fields).includes('missing_address'));
  assert.ok(eventSeoDescription({ ...event, ...fields }).includes(` · ${city}.`));
}
for (const venueName of [
  'Chennai Trade Centre', 'Chennai, Community Hall', 'Gurgaon Community Hall', 'New Delhi Innovation Hub',
  'Unknown Coffee House', 'Revealed Studio', 'TBA Studios', 'To Be Confirmed Studio', 'கலை அரங்கம்',
]) {
  const venueAddress = '10 Unknown Road, Chennai';
  const fields = { venueName, venueAddress };
  const location = locationFor(fields);
  assert.equal(location.name, venueName, 'retain actual venue names, including words that also occur in placeholders');
  assert.equal(location.address.streetAddress, venueAddress);
  assert.ok(!codes(fields).includes('withheld_venue') && !codes(fields).includes('missing_address'));
}
assert.equal(locationFor({ venueName: 'Unknown' }).address.streetAddress, event.venueAddress);
assert.ok(!codes({ venueName: 'Unknown' }).includes('missing_address'));
assert.equal(locationFor({ venueAddress: 'To be confirmed' }).name, event.venueName);
assert.ok(!codes({ venueAddress: 'To be confirmed' }).includes('withheld_venue'));
for (const venueAddress of ['Taramani, Chennai', 'Mylapore, Chennai', 'Kilpauk, Chennai']) {
  assert.equal(locationFor({ venueAddress }).address.streetAddress, venueAddress, 'neighbourhoods must not be discarded as city aliases');
  assert.ok(!codes({ venueAddress }).includes('missing_address'));
}
assert.ok(!codes({ isOnline: true, venueName: 'Unknown', venueAddress: 'Revealed upon approval' })
  .some(code => code === 'withheld_venue' || code === 'missing_address'));
const { venueAddress: omittedAddress, ...feedEvent } = event;
assert.ok(omittedAddress && !reviewEventSeo(feedEvent).some(issue => issue.code === 'missing_address'), 'a feed without address fields cannot validate address completeness');

const longCourse = { ...event, startAt: '2015-01-01T04:30:00Z', endAt: '2027-01-01T06:30:00Z' };
const beforeLongCourse = JSON.stringify(longCourse);
assert.deepEqual(reviewEventSeo(longCourse).map(issue => [issue.code, issue.severity]), [['suspicious_date_range', 'review']]);
assert.equal(JSON.stringify(longCourse), beforeLongCourse, 'date-range review must not mutate published records');
assert.ok(!codes().includes('suspicious_date_range'));
assert.equal(JSON.stringify(event), before, 'metadata and review must leave published facts unchanged');
console.log('PASS: strict location facts, preserved Event markup, source-backed INR snippets, city aliases, suspicious-range review and immutable facts.');
