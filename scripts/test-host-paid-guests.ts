/** Isolated PostgreSQL fixtures only. No production bookings, messages or payments. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { POST } from '../app/api/host/events/[id]/guests/route';
import { GET as hostPicker } from '../app/api/venue-auth/host-events/route';
import { POST as joinWaitlist } from '../app/api/events/[id]/waitlist/route';
import { getHostedEventInfo } from '../lib/hostedEventData';
import { hostEventList, hostEventMoney } from '../lib/eventHostOperations';
import { createEventRegistration, getEventTicket, myEventRegistrations } from '../lib/eventRegistrations';
import { addHostPaidGuest } from '../lib/hostPaidGuests';
import { quoteEventPrice } from '../lib/eventPricing';
import { seatSummary } from '../lib/hostedEvents';
import { hostRegistrationOpen } from '../lib/client/eventHostApi';
import { hashVenueSession, VENUE_SESSION_COOKIE, type VenueUser } from '../lib/venueUserAuth';

async function main() {
  const db = new PGlite();
  const savedPool = globalThis.__pgPool, savedFetch = globalThis.fetch, savedNow = Date.now;
  const savedKey = process.env.RAZORPAY_KEY_ID, savedSecret = process.env.RAZORPAY_KEY_SECRET;
  const query = async (sql: string, params?: unknown[]) => {
    const r = await db.query(sql, params); return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
  };
  globalThis.__pgPool = { query, connect: async () => ({ query, release() {} }) } as unknown as NonNullable<typeof globalThis.__pgPool>;
  let providerCalls = 0;
  globalThis.fetch = async () => { providerCalls++; throw new Error('No external calls allowed'); };
  let time = Date.parse('2026-12-13T14:30:00Z'); // 8pm IST: the advertised event has ended.
  Date.now = () => time;
  const migration = readFileSync('db/migrations/2026-12-13-host-paid-guests.sql', 'utf8');
  try {
    for (const file of ['db/schema.sql', 'db/migrations/2026-10-08-multi-venue-host-access.sql',
      'db/migrations/2026-11-12-hosted-events.sql', 'db/migrations/2026-11-21-offline-event-registrations.sql',
      'db/migrations/2026-12-09-event-coupons.sql']) await db.exec(readFileSync(file, 'utf8'));
    await db.exec(`INSERT INTO events(id,title,category,status,start_at,end_at,primary_source_url,source_type)
      VALUES(358,'Sell Before the Money Runs Out','startups_business','live','2026-12-13T10:30:00Z','2026-12-13T13:30:00Z','https://scene044.in/fixture-358','curator'),
      (399,'Another fixture','arts','live','2026-12-20T05:30:00Z','2026-12-20T07:30:00Z','https://scene044.in/fixture-399','curator');
      INSERT INTO hosted_events(event_id,host_name,price_paise,capacity,registration_state,refund_policy)
      VALUES(358,'Fixture host',59900,15,'open','Fixture'),(399,'Other host',29900,15,'open','Fixture');
      INSERT INTO venue_users(id,phone_e164,name,email) VALUES(1,'919800001111','Fixture host','host@example.com');
      INSERT INTO event_host_access(event_id,phone_e164,label) VALUES(358,'919800001111','Fixture host');`);
    await db.exec(migration);
    const hosted = (await getHostedEventInfo(358))!;
    assert.equal(hosted.registrationClosesAt, '2026-12-13T18:30:00.000Z');
    assert.equal(seatSummary(hosted, '2026-12-13T13:30:00Z', new Date(time)).state, 'open');
    await db.exec("UPDATE hosted_events SET registration_state='closed' WHERE event_id=358");
    await db.exec(migration);
    assert.equal((await getHostedEventInfo(358))!.registrationState, 'closed', 'restart must not undo a subsequent deliberate closure');
    assert.equal((await getHostedEventInfo(399))!.registrationClosesAt, '2026-12-20T05:30:00.000Z');
    await db.exec("UPDATE hosted_events SET registration_state='open' WHERE event_id=358");

    const token = 'a'.repeat(64);
    await db.query("INSERT INTO venue_user_sessions(user_id,token_hash,expires_at) VALUES(1,$1,now()+interval '30 days')", [hashVenueSession(token)]);
    const host: VenueUser = { id: 1, phoneE164: '919800001111', name: 'Fixture host', email: 'host@example.com', role: 'Host', venue: null };
    const input = (over: Record<string, unknown> = {}) => ({ requestId: crypto.randomUUID(), name: 'Walk-in Guest', phone: '9800002222', amountPaise: 59900, paymentReceived: true, ...over });
    async function post(body: Record<string, unknown>, eventId = 358, cookie = `${VENUE_SESSION_COOKIE}=${token}`, origin = 'https://scene044.in') {
      const response = await POST(new Request(`https://scene044.in/api/host/events/${eventId}/guests`, { method: 'POST',
        headers: { 'content-type': 'application/json', origin, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) }), { params: Promise.resolve({ id: String(eventId) }) });
      return { status: response.status, body: await response.json() };
    }
    assert.equal((await post(input(), 358, '')).status, 401);
    assert.equal((await post(input(), 399)).status, 403);
    assert.equal((await post(input(), 358, undefined, 'https://example.com')).status, 403);
    for (const bad of [{ amountPaise: 49000 }, { amountPaise: 100 }, { paymentReceived: false }, { phone: '' }, { phone: '123' }, { requestId: 'invalid' }])
      assert.equal((await post(input(bad))).status, 400, JSON.stringify(bad));

    const firstInput = input();
    const first = await post(firstInput);
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.guest.status, 'confirmed');
    assert.equal(first.body.guest.checkedInAt, null);
    assert.equal(first.body.guest.paymentSource, 'host_direct');
    assert.equal(first.body.guest.amountPaise, 59900);
    assert.equal((await post(firstInput)).body.guest.code, first.body.guest.code, 'network retries return the same ticket');
    assert.equal((await post({ ...firstInput, name: 'Different details' })).status, 409);
    assert.equal((await post(input())).status, 409, 'duplicate phone cannot receive a second ticket');
    const discounted = await post(input({ phone: '9800003333', amountPaise: 49900 }));
    assert.equal(discounted.status, 200, JSON.stringify(discounted.body)); // Same name, different person.
    assert.equal((await getEventTicket(358, discounted.body.guest.ticketToken))!.receipt!.amount, 49900);
    assert.equal((await hostEventMoney(358)).hostCollectedPaise, 109800);
    assert.equal((await hostEventMoney(358)).sceneCollectedPaise, 0);
    assert.equal((await hostEventMoney(358)).feesPaise, 0);
    const rows = (await db.query<Record<string, unknown>>('SELECT * FROM event_registrations')).rows;
    assert.equal(rows.length, 2);
    for (const row of rows) {
      assert.equal(row.recorded_by_user_id, 1); assert.equal(row.order_id, null); assert.equal(row.payment_id, null);
      assert.equal(row.whatsapp_opt_in, false); assert.equal(row.checked_in_at, null);
    }
    assert.equal((await db.query('SELECT * FROM event_notifications')).rows.length, 0);
    const guestId = (await db.query<{ id: number }>("INSERT INTO venue_users(id,phone_e164,name,email) VALUES(2,'919800002222','Walk-in Guest','guest@example.com') RETURNING id")).rows[0].id;
    assert.equal((await myEventRegistrations(guestId))[0].ticket.receipt!.amount, 59900);
    assert.equal((await getEventTicket(358, first.body.guest.ticketToken))!.receipt!.amount, 59900);
    const list = await hostEventList(host);
    assert.equal(list[0].registrationClosesAt, '2026-12-13T18:30:00.000Z');
    assert.deepEqual((list[0] as unknown as { manualPriceOptionsPaise: number[] }).manualPriceOptionsPaise, [59900, 49900]);
    assert.equal(hostRegistrationOpen(list[0], time), true);
    assert.equal(hostRegistrationOpen(list[0], Date.parse('2026-12-13T18:30:00Z')), false);

    await db.exec("UPDATE hosted_events SET capacity=2 WHERE event_id=358");
    assert.equal((await post(firstInput)).status, 200, 'idempotent retry succeeds when full');
    assert.equal((await post(input({ name: 'Third guest', phone: '9800004444' }))).status, 409);
    await db.exec("UPDATE hosted_events SET capacity=3 WHERE event_id=358");
    await db.exec(`INSERT INTO event_registrations(event_id,user_id,name,email,phone_e164,registration_token,ticket_token,code,amount_paise,status,hold_until)
      VALUES(358,1,'Held guest','held@example.com','919800009999','held-reg','held-ticket','SCN-EVT-HELD',59900,'pending',now()+interval '15 minutes')`);
    assert.equal((await post(input({ name: 'Third guest', phone: '9800004444' }))).status, 409, 'active online holds reserve capacity');
    await db.exec("DELETE FROM event_registrations WHERE status='pending'; UPDATE hosted_events SET capacity=15 WHERE event_id=358");
    await db.exec('UPDATE event_host_access SET revoked_at=now() WHERE event_id=358');
    await assert.rejects(addHostPaidGuest(358, input(), host), /no longer approved/);
    assert.equal((await post(input())).status, 403);
    await db.exec('UPDATE event_host_access SET revoked_at=NULL WHERE event_id=358');

    // Before and after start: keep the same advertised 4–7pm times throughout.
    for (const timestamp of ['2026-12-13T10:29:59Z', '2026-12-13T10:30:00Z', '2026-12-13T13:30:00Z', '2026-12-13T18:29:59Z']) {
      time = Date.parse(timestamp);
      assert.equal(seatSummary(hosted, '2026-12-13T13:30:00Z', new Date(time)).state, 'open');
    }
    time = Date.parse('2026-12-13T18:30:00Z');
    assert.equal((await post(input({ name: 'Late guest', phone: '9800005555' }))).status, 409);
    assert.equal(seatSummary(hosted, '2026-12-13T13:30:00Z', new Date(time)).state, 'closed');
    assert.equal((await post(firstInput)).status, 200, 'retry after cutoff does not create or lose a paid ticket');
    await assert.rejects(createEventRegistration(358, host, { name: 'Late online', email: 'late@example.com' }), /not open/);
    assert.equal(providerCalls, 0, 'manual operations and rejected checkout never call external providers');

    await db.exec("INSERT INTO event_coupons(event_id,code,discount_paise) VALUES(358,'PMF100',10000)");
    await db.exec("UPDATE events SET start_at=now()-interval '2 hours',end_at=now()-interval '1 hour' WHERE id=358; UPDATE hosted_events SET registration_closes_at=now()+interval '1 hour' WHERE event_id=358");
    assert.equal((await quoteEventPrice(358, 'PMF100')).amount, 49900, 'coupon preview remains available after the scheduled end');
    const choices = await (await hostPicker(new Request('https://scene044.in/api/venue-auth/host-events'))).json();
    assert.ok(choices.events.some((e: { id: number }) => e.id === 358), 'sign-in keeps the event while registrations remain open');
    await db.exec('UPDATE hosted_events SET capacity=2 WHERE event_id=358');
    const waitlist = await joinWaitlist(new Request('https://scene044.in/api/events/358/waitlist', { method: 'POST',
      headers: { origin: 'https://scene044.in', cookie: `${VENUE_SESSION_COOKIE}=${token}` } }), { params: Promise.resolve({ id: '358' }) });
    assert.equal(waitlist.status, 200, 'sold-out waitlist respects the extended cutoff too');
    await db.exec('UPDATE hosted_events SET capacity=15 WHERE event_id=358');
    await db.exec("UPDATE hosted_events SET registration_closes_at=now()-interval '1 second' WHERE event_id=358");
    await assert.rejects(quoteEventPrice(358, 'PMF100'), /not open/);
    const expiredChoices = await (await hostPicker(new Request('https://scene044.in/api/venue-auth/host-events'))).json();
    assert.ok(!expiredChoices.events.some((e: { id: number }) => e.id === 358));
    await db.exec('UPDATE hosted_events SET registration_closes_at=NULL WHERE event_id=358');
    await assert.rejects(quoteEventPrice(358, 'PMF100'), /not open/, 'other events retain their original start-time online cutoff');
    await db.exec("UPDATE events SET start_at='2026-12-13T10:30:00Z',end_at='2026-12-13T13:30:00Z' WHERE id=358; UPDATE hosted_events SET registration_closes_at='2026-12-13T18:30:00Z' WHERE event_id=358");

    // An online checkout after the scheduled end can reach the existing payment integration.
    time = Date.parse('2026-12-13T14:30:00Z');
    process.env.RAZORPAY_KEY_ID = 'rzp_test_fixture'; process.env.RAZORPAY_KEY_SECRET = 'fixture';
    globalThis.fetch = async (_url, init) => {
      providerCalls++;
      const body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ id: 'order_fixture_late', amount: body.amount, currency: body.currency, status: 'created' }), { headers: { 'Content-Type': 'application/json' } });
    };
    await db.exec("INSERT INTO venue_users(id,phone_e164,name,email) VALUES(20,'919800006666','Online fixture','online@example.com')");
    const online = await createEventRegistration(358, { ...host, id: 20, phoneE164: '919800006666' }, { name: 'Online fixture', email: 'online@example.com' });
    assert.equal(online.amount, 59900);
    assert.equal(providerCalls, 1, 'a stubbed order can start after 7pm, before midnight');
    await db.exec("UPDATE hosted_events SET registration_state='closed' WHERE event_id=358");
    await assert.rejects(createEventRegistration(358, host, {name:'Closed booking',email:'closed@example.com'}), /not open/);
    await assert.rejects(quoteEventPrice(358, 'PMF100'), /not open/);
    assert.equal(providerCalls, 1, 'closing online bookings prevents any new gateway call');
    const event = (await db.query<{ start_at: Date; end_at: Date }>('SELECT start_at,end_at FROM events WHERE id=358')).rows[0];
    assert.equal(new Date(event.end_at).toISOString(), '2026-12-13T13:30:00.000Z');
    console.log('PASS host-paid guests: ₹599/₹499, default price, auth/revocation/origin, duplicates/retries, held capacity, totals, My Bookings, no auto-check-in/messages, midnight cutoff and unchanged event times; online order stub only');
  } finally {
    globalThis.__pgPool = savedPool; globalThis.fetch = savedFetch; Date.now = savedNow;
    for (const [key, value] of [['RAZORPAY_KEY_ID', savedKey], ['RAZORPAY_KEY_SECRET', savedSecret]] as const)
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    await db.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
