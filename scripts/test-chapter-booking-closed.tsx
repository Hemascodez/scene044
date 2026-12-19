import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { load } from 'cheerio';
import { chapterBookingNotice } from '../lib/chapterBookingNotice';
import { CHAPTER_LOUNGE_DEC_20_FIXTURE } from '../lib/hostedEvents';
import { HostedRegistration } from '../components/scene/hosted/HostedRegistration';
import { HostedSeatStatsProvider } from '../components/scene/hosted/HostedSeatStats';
import { MockHostedAuth } from '../components/scene/hosted/hostedAuth';
import { ReadersEnrolled } from '../components/scene/hosted/ReadersEnrolled';
import { httpRegistrationApi } from '../lib/client/eventRegistration';
import { mergeHostedSeatStats } from '../lib/client/hostedSeatStats';

async function main() {
  const RealDate = Date, oldFetch = globalThis.fetch;
  const now = Date.parse('2026-12-19T12:00:00Z');
  class FixedDate extends RealDate {
    constructor(value?: string | number | Date) { super(value === undefined ? now : value instanceof RealDate ? value.getTime() : value); }
    static now() { return now; }
  }
  globalThis.Date = FixedDate as DateConstructor;
  try {
    const event = { ...CHAPTER_LOUNGE_DEC_20_FIXTURE, id: 341,
      hosted: { ...CHAPTER_LOUNGE_DEC_20_FIXTURE.hosted, registeredCount: 7, registrationState: 'closed' as const } };
    const notice = chapterBookingNotice(event)!;
    assert.deepEqual(chapterBookingNotice({ ...event, startAt: new RealDate(event.startAt!), endAt: new RealDate(event.endAt!) }), notice, 'PostgreSQL Date values and serialized props render the same notice');
    assert.equal(notice.enquiry, 'Still hoping to join us tomorrow?');
    assert.match(chapterBookingNotice(event, new RealDate('2026-12-20T02:00:00Z'))!.enquiry, /today/);
    assert.equal(chapterBookingNotice(event, new RealDate('2026-12-20T07:30:00Z')), null, 'tomorrow/today announcement ends with this edition');
    assert.equal(chapterBookingNotice({ ...event, id: 238 }), null);
    function render(registeredCount: number, serverDates = false) {
      const dates = serverDates ? { startAt: new RealDate(event.startAt!), endAt: new RealDate(event.endAt!) } : {};
      const page = { ...event, ...dates, hosted: { ...event.hosted, registeredCount } } as typeof event;
      return load(renderToStaticMarkup(<MockHostedAuth><HostedSeatStatsProvider event={page} api="mock">
        <div className="hosted-surface"><ReadersEnrolled event={page} api="mock" /><HostedRegistration event={page} api="mock" anchorId="register" /></div>
      </HostedSeatStatsProvider></MockHostedAuth>));
    }
    for (const count of [0,7,15]) for (const serverDates of [false,true]) {
      const $ = render(count, serverDates);
      assert.equal($('#register h3').text(), 'Online bookings are now closed!');
      assert.match($('#register').text(), /Still hoping to join us tomorrow\? You can DM us on Instagram @chapter.lounge.*last-minute enquiries/);
      assert.match($('#register').text(), /We'd be happy to hear from you!/);
      assert.equal($('#register a[href="https://www.instagram.com/chapter.lounge/"]').length, 2);
      assert.ok($('a').toArray().every(a => $(a).attr('rel')?.includes('noopener')));
      assert.equal($('form').length, 0);
      assert.equal($('button').filter((_,el) => /swipe|first seat|join the waitlist|pay.*razorpay/i.test($(el).text()+' '+$(el).attr('aria-label'))).length, 0);
      assert.match($.text(), /Online bookings closed/);
    }
    globalThis.fetch = async () => new Response(JSON.stringify({registeredCount:7,capacity:15,registrationState:'closed',registrationClosesAt:event.startAt}), {headers:{'Content-Type':'application/json'}});
    const fresh = await httpRegistrationApi(341).getSeats();
    assert.equal(fresh?.registrationState, 'closed', 'the HTTP client must preserve the live closure');
    const merged = mergeHostedSeatStats({ ...event.hosted, registrationState:'open' }, fresh)!;
    assert.equal(merged.registrationState, 'closed');
    assert.equal(merged.registeredCount, 7);
    assert.equal(mergeHostedSeatStats(event.hosted, {registeredCount:7,capacity:15,registrationState:'unknown'}), null);
    console.log('PASS Chapter Lounge closure: exact copy/profile, day-aware wording, zero/partial/full closed UI without booking/waitlist actions, live state propagation and other editions excluded');
  } finally { globalThis.Date = RealDate; globalThis.fetch = oldFetch; }
}
main().catch(error => {console.error(error);process.exitCode=1;});
