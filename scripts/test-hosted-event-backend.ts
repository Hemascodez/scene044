/** Real PostgreSQL SQL in an isolated in-memory database; every provider call is stubbed. */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server";
import { hashVenueSession, VENUE_SESSION_COOKIE } from "../lib/venueUserAuth";
import type { WhatsappTemplateInput } from '../lib/whatsappSend';
import type {
  CreatedRegistration,
  Ticket,
} from "../lib/client/eventRegistration";

async function main() {
  const db = new PGlite();
  const oldPool = globalThis.__pgPool;
  const oldFetch = globalThis.fetch;
  const envKeys = [
    "CURATOR_PASSWORD",
    "RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "WHATSAPP_ACCESS_TOKEN",
    "WHATSAPP_PHONE_NUMBER_ID",
    "WHATSAPP_GRAPH_API_VERSION",
    "WHATSAPP_APP_SECRET",
    "WHATSAPP_OTP_TEMPLATE_NAME",
    "WHATSAPP_OTP_TEMPLATE_LANGUAGE",
    "WHATSAPP_HOSTED_EVENTS_ENABLED",
    "WHATSAPP_EVENT_TICKET_TEMPLATE_NAME",
    "WHATSAPP_EVENT_DAY_BEFORE_TEMPLATE_NAME",
  ];
  const saved = envKeys.map((key) => [key, process.env[key]] as const);
  let tail = Promise.resolve();
  async function acquire() {
    let release!: () => void;
    const next = new Promise<void>((r) => {
      release = r;
    });
    const prev = tail;
    tail = next;
    await prev;
    return release;
  }
  const execute = async (sql: string, params?: unknown[]) => {
    try {
      const result = await db.query(sql, params);
      return {
        rows: result.rows,
        rowCount: result.affectedRows ?? result.rows.length,
      };
    } catch (error) {
      console.error(
        "Isolated SQL failed:",
        sql,
        error instanceof Error ? error.message : error,
      );
      throw error;
    }
  };
  globalThis.__pgPool = {
    query: async (sql: string, params?: unknown[]) => {
      const release = await acquire();
      try {
        return await execute(sql, params);
      } finally {
        release();
      }
    },
    connect: async () => {
      const release = await acquire();
      return { query: execute, release };
    },
  } as unknown as NonNullable<typeof globalThis.__pgPool>;
  process.env.CURATOR_PASSWORD = "isolated-curator";
  process.env.RAZORPAY_KEY_ID = "rzp_test_isolated";
  process.env.RAZORPAY_KEY_SECRET = "isolated-payment-secret";
  process.env.RAZORPAY_WEBHOOK_SECRET = "isolated-webhook-secret";
  process.env.WHATSAPP_ACCESS_TOKEN = "isolated-token";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "1234";
  process.env.WHATSAPP_GRAPH_API_VERSION = "v99.0";
  process.env.WHATSAPP_APP_SECRET = "isolated-otp-secret";
  process.env.WHATSAPP_OTP_TEMPLATE_NAME = "isolated-otp";
  process.env.WHATSAPP_OTP_TEMPLATE_LANGUAGE = "en";
  delete process.env.WHATSAPP_HOSTED_EVENTS_ENABLED;
  type Payment = {
    id: string;
    order_id: string;
    amount: number;
    currency: string;
    status: string;
    fee: number;
  };
  const orders = new Map<
    string,
    {
      id: string;
      amount: number;
      currency: string;
      receipt: string;
      status: string;
    }
  >();
  const payments = new Map<string, Payment>();
  let otp = "";
  let providerCalls = 0;
  let metaCalls = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    providerCalls++;
    const json = (value: unknown, status = 200) =>
      new Response(JSON.stringify(value), {
        status,
        headers: { "Content-Type": "application/json" },
      });
    if (
      url === "https://api.razorpay.com/v1/orders" &&
      init?.method === "POST"
    ) {
      const body = JSON.parse(String(init.body)) as {
        amount: number;
        currency: string;
        receipt: string;
      };
      const id = `order_${orders.size + 1}`;
      const order = { id, ...body, status: "created" };
      orders.set(id, order);
      return json(order);
    }
    const byOrder =
      /https:\/\/api\.razorpay\.com\/v1\/orders\/(order_\w+)\/payments$/.exec(
        url,
      );
    if (byOrder)
      return json({
        items: [...payments.values()].filter((p) => p.order_id === byOrder[1]),
      });
    const byPayment =
      /https:\/\/api\.razorpay\.com\/v1\/payments\/(pay_\w+)(\/capture)?$/.exec(
        url,
      );
    if (byPayment) {
      const p = payments.get(byPayment[1]);
      if (!p) return json({}, 404);
      if (byPayment[2]) p.status = "captured";
      return json(p);
    }
    if (url === "https://graph.facebook.com/v99.0/1234/messages") {
      metaCalls++;
      const body = JSON.parse(String(init?.body));
      otp = body.template.components.find(
        (c: { type: string }) => c.type === "body",
      ).parameters[0].text;
      return json({ messages: [{ id: `wamid.isolated${metaCalls}` }] });
    }
    throw new Error(`Unexpected provider request blocked by test: ${url}`);
  }) as typeof fetch;
  const req = (
    path: string,
    method = "GET",
    body?: unknown,
    session?: string,
    admin = false,
    origin?: string,
  ) =>
    new Request(`http://localhost${path}`, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(session ? { cookie: `${VENUE_SESSION_COOKIE}=${session}` } : {}),
        ...(admin
          ? {
              authorization: `Basic ${Buffer.from("curator:isolated-curator").toString("base64")}`,
            }
          : {}),
        ...(origin ? { origin } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  const ctx = (id: number, token?: string) => ({
    params: Promise.resolve({ id: String(id), ...(token ? { token } : {}) }),
  });
  const data = async <T>(response: Response) => (await response.json()) as T;
  try {
    await db.exec(readFileSync("db/schema.sql", "utf8"));
    await db.exec(
      readFileSync(
        "db/migrations/2026-10-08-multi-venue-host-access.sql",
        "utf8",
      ),
    );
    await db.exec(
      readFileSync("db/migrations/2026-11-12-hosted-events.sql", "utf8"),
    );
    await db.exec(
      readFileSync("db/migrations/2026-11-12-hosted-events.sql", "utf8"),
    ); // repeatable migration
    await db.exec(readFileSync('db/migrations/2026-11-21-offline-event-registrations.sql', 'utf8'));
    await db.exec(readFileSync('db/migrations/2026-12-09-event-coupons.sql', 'utf8'));
    await db.exec(readFileSync('db/migrations/2026-12-13-host-paid-guests.sql', 'utf8'));
    const { prepareChapterLoungeDraft, prepareAddaDraft, saveHostedEventSettings, hostedEventAdminCatalog } =
      await import("../lib/hostedEventAdmin");
    const draft = await prepareChapterLoungeDraft("2026-11-22");
    const december = await prepareChapterLoungeDraft("2026-12-06");
    const festive = await prepareChapterLoungeDraft("2026-12-20");
    assert.notEqual(december.eventId, draft.eventId, "each edition is its own event");
    assert.notEqual(festive.eventId, december.eventId, "20 December cannot reuse 6 December registrations");
    assert.notEqual(festive.eventId, draft.eventId, "20 December cannot reuse November registrations");
    assert.equal((await prepareChapterLoungeDraft()).eventId, festive.eventId, "default prepares the latest edition");
    await assert.rejects(() => prepareChapterLoungeDraft("2027-01-01"), /Unknown Chapter Lounge date/);
    assert.equal(
      (await prepareChapterLoungeDraft("2026-11-22")).eventId,
      draft.eventId,
      "draft preparation is idempotent",
    );
    await db.query("UPDATE events SET title='Previous reading-event title' WHERE id=$1", [draft.eventId]);
    assert.equal((await prepareChapterLoungeDraft("2026-11-22")).eventId, draft.eventId, 'draft identity survives a title edit');
    await db.query("UPDATE events SET title='Chapter Lounge - Sunday Reads' WHERE id=$1", [draft.eventId]);
    const chapter = await db.query<{ status: string; category: string }>(
      "SELECT status,category FROM events WHERE id=$1",
      [draft.eventId],
    );
    assert.deepEqual(chapter.rows[0], {
      status: "pending_review",
      category: "arts",
    });
    assert.equal(
      (await db.query("SELECT id FROM event_registrations")).rows.length,
      0,
    );
    const { getHostedEventInfo } = await import("../lib/hostedEventData");
    const decemberInfo = (await getHostedEventInfo(december.eventId))!;
    const festiveInfo = (await getHostedEventInfo(festive.eventId))!;
    assert.equal(festiveInfo.registeredCount, 0);
    assert.equal(festiveInfo.registrationState, "closed", "preparation never opens registrations automatically");
    assert.equal(festiveInfo.pricePaise, 29900);
    assert.equal(festiveInfo.capacity, 15);
    const festiveRow = (await db.query<{ poster_image_url: string; start_at: Date; status: string }>(
      "SELECT poster_image_url,start_at,status FROM events WHERE id=$1", [festive.eventId],
    )).rows[0];
    assert.equal(festiveRow.poster_image_url, "/events/chapter-lounge/2026-12-20/poster.png");
    assert.equal(new Date(festiveRow.start_at).toISOString(), "2026-12-20T05:30:00.000Z");
    assert.equal(festiveRow.status, "pending_review");
    assert.equal((await db.query("SELECT id FROM event_registrations WHERE event_id=$1", [festive.eventId])).rows.length, 0);
    assert.equal((await db.query("SELECT id FROM event_host_access WHERE event_id=$1", [festive.eventId])).rows.length, 0,
      "a new edition does not automatically inherit unrelated host approvals");
    assert.equal(decemberInfo.registeredCount, 0);
    assert.equal(decemberInfo.registrationState, "closed");
    assert.equal(decemberInfo.pricePaise, 29900);
    assert.equal(decemberInfo.capacity, 15);
    assert.equal(decemberInfo.gallery[0].src, "/events/chapter-lounge/last-time-8.jpg");
    const decemberEvent = (await db.query<{ status: string; poster_image_url: string; start_at: Date }>(
      "SELECT status,poster_image_url,start_at FROM events WHERE id=$1", [december.eventId],
    )).rows[0];
    assert.equal(decemberEvent.status, "pending_review");
    assert.equal(decemberEvent.poster_image_url, "/events/chapter-lounge/2026-12-06/poster.jpg");
    assert.equal(new Date(decemberEvent.start_at).toISOString(), "2026-12-06T05:30:00.000Z");
    assert.equal(
      (await getHostedEventInfo(draft.eventId))?.registeredCount,
      0,
      "no preview guest is copied into the database",
    );
    assert.equal(
      (await getHostedEventInfo(draft.eventId))?.gallery.length,
      7,
      "real supplied photos are retained",
    );
    console.log(
      "PASS migration, repeatable unpublished Arts draft, real content and zero initial registrations",
    );
    const settings = (await hostedEventAdminCatalog()).find(e => e.id === draft.eventId)!;
    const gist = "Two uninterrupted hours, just you and your book with a cup of tea and good company.";
    await saveHostedEventSettings({ ...settings, eventId: draft.eventId, capacity: 15, gist });
    assert.equal((await getHostedEventInfo(draft.eventId))?.capacity, 15);
    assert.equal((await db.query<{gist:string}>("SELECT gist FROM events WHERE id=$1", [draft.eventId])).rows[0].gist, gist);
    await saveHostedEventSettings({ ...settings, eventId: draft.eventId, capacity: 15, gist: "A separate isolated copy update." });
    const withoutGist = { ...settings };
    delete withoutGist.gist;
    await saveHostedEventSettings({ ...withoutGist, eventId: draft.eventId, capacity: 15 });
    assert.equal((await db.query<{gist:string}>("SELECT gist FROM events WHERE id=$1", [draft.eventId])).rows[0].gist, "A separate isolated copy update.", "legacy settings saves preserve the gist when omitted");
    await assert.rejects(() => saveHostedEventSettings({ ...settings, eventId: draft.eventId, gist: "x".repeat(141) }), /140 characters/);
    console.log("PASS 15-seat correction and editable At a glance copy; omitted gist preserved and invalid copy rejected");
    const quote = { ...settings.quote, text: "It's warm to see people immerse themselves in books. Stories, conversations and some chai. Thank you Sadhana and Chapter Lounge for this beautiful Sunday morning." };
    await db.query("UPDATE hosted_events SET quote=$2::jsonb WHERE event_id=$1", [draft.eventId, JSON.stringify({ text: "Previous stored review.", by: settings.quote.by })]);
    await saveHostedEventSettings({ ...settings, eventId: draft.eventId, quote });
    assert.deepEqual((await getHostedEventInfo(draft.eventId))?.quote, quote, "review text is persisted, not preview-only");
    const withoutQuote = { ...settings };
    delete withoutQuote.quote;
    await saveHostedEventSettings({ ...withoutQuote, eventId: draft.eventId });
    assert.deepEqual((await getHostedEventInfo(draft.eventId))?.quote, quote, "unrelated settings saves preserve the live review");
    for (const invalid of [{text:"",by:"Reader"},{text:"Review",by:""},{text:"Review",by:"Reader",highlight:"not present"}]) {
      await assert.rejects(() => saveHostedEventSettings({ ...settings, eventId: draft.eventId, quote: invalid }), /Enter a review/);
    }
    console.log("PASS live review updates, retained attribution, omitted-review preservation and invalid review rejection");
    const decemberSettings = (await hostedEventAdminCatalog()).find(e => e.id === december.eventId)!;
    await saveHostedEventSettings({ ...decemberSettings, eventId: december.eventId, capacity: 14, registrationState: "open" });
    await prepareChapterLoungeDraft("2026-12-06");
    assert.equal((await getHostedEventInfo(december.eventId))?.capacity, 14, "repeat preparation preserves curator settings");
    assert.equal((await getHostedEventInfo(december.eventId))?.registrationState, "open");
    assert.equal((await getHostedEventInfo(draft.eventId))?.capacity, 15, "new edition edits never change the previous edition");
    assert.equal((await getHostedEventInfo(draft.eventId))?.registrationState, "closed");
    console.log("PASS separate December edition, correct poster/date/price, zero inherited attendees and non-destructive repeat preparation");

    const chapterBeforeAdda = (await db.query('SELECT * FROM hosted_events WHERE event_id=ANY($1::int[]) ORDER BY event_id', [[draft.eventId, december.eventId, festive.eventId]])).rows;
    const adda = await prepareAddaDraft('2026-12-13');
    assert.ok(![draft.eventId, december.eventId, festive.eventId].includes(adda.eventId));
    const addaRow = (await db.query<{ status: string; category: string; start_at: Date; end_at: Date; price_note: string }>('SELECT status,category,start_at,end_at,price_note FROM events WHERE id=$1', [adda.eventId])).rows[0];
    assert.equal(addaRow.status, 'pending_review');
    assert.equal(addaRow.category, 'startups');
    assert.equal(addaRow.price_note, '₹599');
    assert.equal(new Date(addaRow.start_at).toISOString(), '2026-12-13T10:30:00.000Z');
    assert.equal(new Date(addaRow.end_at).toISOString(), '2026-12-13T13:30:00.000Z');
    assert.equal((await getHostedEventInfo(adda.eventId))?.registrationState, 'closed');
    assert.equal((await getHostedEventInfo(adda.eventId))?.registeredCount, 0);
    assert.equal((await getHostedEventInfo(adda.eventId))?.pricePaise, 59900);
    assert.equal((await getHostedEventInfo(adda.eventId))?.capacity, 15);
    assert.equal((await db.query('SELECT id FROM event_host_access WHERE event_id=$1', [adda.eventId])).rows.length, 0);
    await db.query('UPDATE hosted_events SET capacity=23 WHERE event_id=$1', [adda.eventId]);
    assert.equal((await prepareAddaDraft()).eventId, adda.eventId);
    assert.equal((await getHostedEventInfo(adda.eventId))?.capacity, 23, 'preparing again cannot overwrite an approved capacity');
    assert.deepEqual((await db.query('SELECT * FROM hosted_events WHERE event_id=ANY($1::int[]) ORDER BY event_id', [[draft.eventId, december.eventId, festive.eventId]])).rows, chapterBeforeAdda);
    await assert.rejects(() => prepareAddaDraft('2027-01-01'), /Unknown Madras Adda date/);
    console.log('PASS separate Adda draft: closed/unpublished, correct price/date/category, no inherited guests/access, idempotent and no Chapter Lounge changes');

    const userIds: number[] = [];
    const sessions: string[] = [];
    for (let i = 0; i < 4; i++) {
      const phone = `91987654321${i}`;
      const user = (
        await db.query<{ id: number }>(
          "INSERT INTO venue_users(phone_e164,name,email,role) VALUES($1,$2,$3,'Organiser') RETURNING id",
          [phone, `Guest ${i}`, `guest${i}@example.com`],
        )
      ).rows[0];
      userIds.push(user.id);
      const token = crypto.randomBytes(32).toString("hex");
      sessions.push(token);
      await db.query(
        "INSERT INTO venue_user_sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '1 day')",
        [user.id, hashVenueSession(token)],
      );
    }
    const eventId = draft.eventId;
    await db.query(
      "UPDATE events SET status='live',start_at=now()+interval '10 days',end_at=now()+interval '10 days 2 hours' WHERE id=$1",
      [eventId],
    );
    await db.query(
      "UPDATE hosted_events SET registration_state='open',capacity=1 WHERE event_id=$1",
      [eventId],
    );
    const { POST: create } =
      await import("../app/api/events/[id]/registrations/route");
    const { POST: verify } =
      await import("../app/api/events/[id]/registrations/verify/route");
    const { GET: seats } = await import("../app/api/events/[id]/seats/route");
    const { GET: ticket } =
      await import("../app/api/events/[id]/tickets/[token]/route");
    const { GET: mine } =
      await import("../app/api/me/event-registrations/route");
    const { POST: webhook } = await import("../app/api/razorpay/webhook/route");
    const details = {
      name: "Guest Zero",
      email: "guest0@example.com",
      whatsappOptIn: true,
    };
    assert.equal(
      (
        await create(
          req("/api/events/x/registrations", "POST", details),
          ctx(eventId),
        )
      ).status,
      401,
    );
    assert.equal(
      (
        await create(
          req(
            "/api/events/x/registrations",
            "POST",
            details,
            sessions[0],
            false,
            "https://evil.example",
          ),
          ctx(eventId),
        )
      ).status,
      403,
    );
    const concurrent = await Promise.all([
      create(
        req("/api/events/x/registrations", "POST", details, sessions[0]),
        ctx(eventId),
      ),
      create(
        req(
          "/api/events/x/registrations",
          "POST",
          { ...details, name: "Guest One" },
          sessions[1],
        ),
        ctx(eventId),
      ),
    ]);
    assert.deepEqual(
      concurrent.map((r) => r.status).sort(),
      [200, 409],
      "only one attendee may hold the last seat",
    );
    const winner = concurrent[0].status === 200 ? 0 : 1;
    const loser = 1 - winner;
    const order = await data<CreatedRegistration>(concurrent[winner]);
    assert.equal(order.amount, 29900);
    assert.equal(orders.size, 1);
    const retried = await create(
      req("/api/events/x/registrations", "POST", details, sessions[winner]),
      ctx(eventId),
    );
    assert.equal(
      (await data<CreatedRegistration>(retried)).orderId,
      order.orderId,
    );
    assert.equal(orders.size, 1, "retry reuses the order");
    assert.deepEqual(
      await data<{registeredCount: number; capacity: number}>(await seats(req("/api/events/x/seats"), ctx(eventId))).then(({registeredCount, capacity}) => ({registeredCount, capacity})),
      { registeredCount: 0, capacity: 1 },
      "held seats are not paid registrations",
    );
    const payment: Payment = {
      id: "pay_one",
      order_id: order.orderId,
      amount: 29900,
      currency: "INR",
      status: "captured",
      fee: 700,
    };
    payments.set(payment.id, payment);
    const signature = crypto
      .createHmac("sha256", "isolated-payment-secret")
      .update(`${order.orderId}|${payment.id}`)
      .digest("hex");
    const verification = {
      registrationToken: order.registrationToken,
      razorpay_order_id: order.orderId,
      razorpay_payment_id: payment.id,
      razorpay_signature: signature,
    };
    assert.equal(
      (
        await verify(
          req(
            "/api/events/x/registrations/verify",
            "POST",
            verification,
            sessions[loser],
          ),
          ctx(eventId),
        )
      ).status,
      404,
      "another account cannot confirm this registration",
    );
    assert.equal(
      (
        await verify(
          req(
            "/api/events/x/registrations/verify",
            "POST",
            { ...verification, razorpay_signature: "invalid" },
            sessions[winner],
          ),
          ctx(eventId),
        )
      ).status,
      400,
    );
    const verified = await verify(
      req(
        "/api/events/x/registrations/verify",
        "POST",
        verification,
        sessions[winner],
      ),
      ctx(eventId),
    );
    assert.equal(verified.status, 200, await verified.clone().text());
    const paid = await data<{ ticket: Ticket; ticketToken: string }>(verified);
    assert.equal(paid.ticket.status, "confirmed");
    assert.match(paid.ticket.code, /^SCN-EVT-/);
    assert.ok(!JSON.stringify(paid.ticket).includes("@example.com"));
    assert.equal(
      (
        await ticket(req("/api/events/x/tickets/x"), {
          params: Promise.resolve({
            id: String(eventId),
            token: paid.ticketToken,
          }),
        })
      ).status,
      200,
    );
    assert.deepEqual(
      await data<{registeredCount: number; capacity: number}>(await seats(req("/api/events/x/seats"), ctx(eventId))).then(({registeredCount, capacity}) => ({registeredCount, capacity})),
      { registeredCount: 1, capacity: 1 },
    );
    const signedWebhook = () => {
      const raw = JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: payment } },
      });
      return new Request("http://localhost/api/razorpay/webhook", {
        method: "POST",
        headers: {
          "x-razorpay-signature": crypto
            .createHmac("sha256", "isolated-webhook-secret")
            .update(raw)
            .digest("hex"),
        },
        body: raw,
      });
    };
    assert.equal(
      (await webhook(req("/api/razorpay/webhook", "POST", { bad: true })))
        .status,
      401,
    );
    assert.equal((await webhook(signedWebhook())).status, 200);
    assert.equal((await webhook(signedWebhook())).status, 200);
    assert.equal(
      (await db.query("SELECT id FROM event_notifications")).rows.length,
      1,
      "browser callback and duplicate webhooks queue exactly one confirmation",
    );
    assert.equal(
      (
        await data<{ registrations: unknown[] }>(
          await mine(
            req(
              "/api/me/event-registrations",
              "GET",
              undefined,
              sessions[winner],
            ),
          ),
        )
      ).registrations.length,
      1,
    );
    assert.equal(
      (
        await data<{ registrations: unknown[] }>(
          await mine(
            req(
              "/api/me/event-registrations",
              "GET",
              undefined,
              sessions[loser],
            ),
          ),
        )
      ).registrations.length,
      0,
    );
    console.log(
      "PASS server price, last-seat hold, order reuse, signature/owner checks, captured payment, ticket privacy and idempotent webhook",
    );

    const { POST: approve, GET: hostAccess } =
      await import("../app/api/admin/event-hosts/route");
    const { GET: listHost } = await import("../app/api/host/events/route");
    const { GET: guestList } =
      await import("../app/api/host/events/[id]/guests/route");
    const { POST: checkin } =
      await import("../app/api/host/events/[id]/checkin/route");
    const { POST: sendOtp } =
      await import("../app/api/whatsapp/send-otp/route");
    const { POST: verifyOtp } =
      await import("../app/api/whatsapp/verify-otp/route");
    const hostPhone = "9876543213";
    assert.equal((await hostAccess(req("/api/admin/event-hosts"))).status, 401);
    assert.equal(
      (
        await approve(
          req(
            "/api/admin/event-hosts",
            "POST",
            { eventId, phone: hostPhone, label: "Approved event host" },
            undefined,
            true,
          ),
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await sendOtp(
          req("/api/whatsapp/send-otp", "POST", {
            phone: "9876543212",
            role: "Host",
            eventId,
          }),
        )
      ).status,
      403,
    );
    assert.equal(metaCalls, 0);
    assert.equal(
      (
        await sendOtp(
          req("/api/whatsapp/send-otp", "POST", {
            phone: hostPhone,
            role: "Host",
            eventId,
          }),
        )
      ).status,
      200,
    );
    const login = await verifyOtp(
      req("/api/whatsapp/verify-otp", "POST", {
        phone: hostPhone,
        code: otp,
        role: "Host",
        eventId,
        name: "Approved event host",
      }),
    );
    assert.equal(login.status, 200, await login.clone().text());
    const loginProfile = await data<{
      profile: { hostEventId: number; venue?: string };
    }>(login);
    assert.equal(loginProfile.profile.hostEventId, eventId);
    assert.equal(loginProfile.profile.venue, undefined);
    const hostSession = /scene044_venue_session=([a-f0-9]+)/.exec(
      login.headers.get("set-cookie")!,
    )![1];
    assert.equal(
      (await listHost(req("/api/host/events", "GET", undefined, hostSession)))
        .status,
      200,
    );
    assert.equal(
      (
        await guestList(
          req("/api/host/events/x/guests", "GET", undefined, sessions[loser]),
          ctx(eventId),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await guestList(
          req("/api/host/events/x/guests", "GET", undefined, hostSession),
          ctx(eventId + 1),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await data<{ guests: unknown[] }>(
          await guestList(
            req("/api/host/events/x/guests", "GET", undefined, hostSession),
            ctx(eventId),
          ),
        )
      ).guests.length,
      1,
    );
    // A new edition is an explicit grant, not a copy of the old guest/payment rows.
    assert.equal((await guestList(req('/api/host/events/x/guests', 'GET', undefined, hostSession), ctx(december.eventId))).status, 403);
    assert.equal((await approve(req('/api/admin/event-hosts', 'POST', {
      eventId: december.eventId, phone: hostPhone, label: 'Approved event host',
    }, undefined, true))).status, 200);
    const editions = await data<{ events: { id: number; registeredCount: number }[] }>(await listHost(req('/api/host/events', 'GET', undefined, hostSession)));
    assert.deepEqual(new Set(editions.events.map(e => e.id)), new Set([eventId, december.eventId]), 'existing November login immediately sees a newly approved edition without another OTP');
    assert.equal(editions.events.find(e => e.id === eventId)?.registeredCount, 1);
    assert.equal(editions.events.find(e => e.id === december.eventId)?.registeredCount, 0);
    assert.deepEqual((await data<{ guests: unknown[] }>(await guestList(req('/api/host/events/x/guests', 'GET', undefined, hostSession), ctx(december.eventId)))).guests, []);
    const { GET: editionMoney } = await import('../app/api/host/events/[id]/payments/route');
    assert.equal((await data<{ grossPaise: number }>(await editionMoney(req('/api/host/events/x/payments', 'GET', undefined, hostSession), ctx(december.eventId)))).grossPaise, 0);
    const { GET: publicHostEvents } = await import('../app/api/venue-auth/host-events/route');
    const editionDates = (await db.query<{ start_at: Date; end_at: Date }>('SELECT start_at,end_at FROM events WHERE id=$1', [december.eventId])).rows[0];
    const upcomingDate = (await db.query<{ start_at: Date }>("UPDATE events SET start_at=now()+interval '1 day',end_at=now()+interval '1 day 2 hours' WHERE id=$1 RETURNING start_at", [december.eventId])).rows[0].start_at;
    const privateChoices = await data<{ events: { id: number; startAt: string }[] }>(await publicHostEvents(req('/api/venue-auth/host-events')));
    assert.equal(privateChoices.events.some(e => e.id === december.eventId), false, 'date labels never expose a private draft');
    await db.query("UPDATE events SET status='live' WHERE id=$1", [december.eventId]);
    const choiceResponse = await publicHostEvents(req('/api/venue-auth/host-events'));
    assert.equal(choiceResponse.headers.get('Cache-Control'), 'no-store', 'time-sensitive host choices cannot be cached');
    const choices = await data<{ events: { id: number; startAt: string }[] }>(choiceResponse);
    const decemberChoice = choices.events.find(e => e.id === december.eventId)!;
    assert.equal(decemberChoice.startAt, new Date(upcomingDate).toISOString());
    assert.deepEqual(Object.keys(decemberChoice).sort(), ['id', 'startAt', 'title'], 'public choices expose only event name/date/id, not host numbers');
    assert.ok(choices.events.findIndex(e => e.id === december.eventId) < choices.events.findIndex(e => e.id === eventId), 'the next event comes before later editions');
    const editionIsSelectable = async () => (await data<{ events: { id: number }[] }>(await publicHostEvents(req('/api/venue-auth/host-events')))).events.some(e => e.id === december.eventId);
    await db.query("UPDATE events SET start_at=now()-interval '2 hours',end_at=now()+interval '1 hour' WHERE id=$1", [december.eventId]);
    assert.equal(await editionIsSelectable(), true, 'a currently running event remains selectable');
    await db.query("UPDATE events SET end_at=now()-interval '1 minute' WHERE id=$1", [december.eventId]);
    assert.equal(await editionIsSelectable(), false, 'finished events leave sign-in immediately, without the public-feed grace period');
    assert.ok((await data<{ events: { id: number }[] }>(await listHost(req('/api/host/events', 'GET', undefined, hostSession)))).events.some(e => e.id === december.eventId), 'past editions remain in the signed-in host dashboard');
    assert.equal((await data<{ guests: unknown[] }>(await guestList(req('/api/host/events/x/guests', 'GET', undefined, hostSession), ctx(eventId)))).guests.length, 1, 'filtering sign-in choices preserves existing registrations');
    await db.query("UPDATE events SET start_at=now()-interval '1 hour',end_at=NULL WHERE id=$1", [december.eventId]);
    assert.equal(await editionIsSelectable(), true, 'events without an end use the shared six-hour duration');
    await db.query("UPDATE events SET start_at=now()-interval '7 hours' WHERE id=$1", [december.eventId]);
    assert.equal(await editionIsSelectable(), false, 'undated endings cannot keep old events in sign-in forever');
    await db.query("UPDATE events SET status='expired',start_at=now()+interval '1 day' WHERE id=$1", [december.eventId]);
    assert.equal(await editionIsSelectable(), false, 'explicitly expired events remain hidden even with a future date');
    await db.query("UPDATE events SET status='live' WHERE id=$1", [december.eventId]);
    await db.query('DELETE FROM event_host_access WHERE event_id=$1', [december.eventId]);
    assert.equal(await editionIsSelectable(), false, 'future events still require explicit host access');
    await db.query("UPDATE events SET status='draft',start_at=$2,end_at=$3 WHERE id=$1", [december.eventId, editionDates.start_at, editionDates.end_at]);
    console.log('PASS explicit per-edition approval, separate guests/payments, current chronological host sign-in choices and preserved history');

    const checked = await data<{ alreadyCheckedIn: boolean }>(
      await checkin(
        req(
          "/api/host/events/x/checkin",
          "POST",
          { token: paid.ticketToken },
          hostSession,
        ),
        ctx(eventId),
      ),
    );
    assert.equal(checked.alreadyCheckedIn, false);
    assert.equal(
      (
        await data<{ alreadyCheckedIn: boolean }>(
          await checkin(
            req(
              "/api/host/events/x/checkin",
              "POST",
              { code: paid.ticket.code },
              hostSession,
            ),
            ctx(eventId),
          ),
        )
      ).alreadyCheckedIn,
      true,
    );
    const { checkHostAccess } = await import("../lib/venueHostAccess");
    assert.equal(
      await checkHostAccess(
        req("/api/host/bookings", "GET", undefined, hostSession),
      ),
      false,
      "event login never grants venue access",
    );
    const { proxy } = await import("../proxy");
    assert.equal(
      (
        await proxy(
          new NextRequest("http://localhost/host/events", {
            headers: { cookie: `${VENUE_SESSION_COOKIE}=${hostSession}` },
          }),
        )
      ).headers.get("x-middleware-next"),
      "1",
    );
    const { GET: money } =
      await import("../app/api/host/events/[id]/payments/route");
    const totals = await data<{
      grossPaise: number;
      feesPaise: number;
      netPaise: number;
      paymentsCount: number;
    }>(
      await money(
        req("/api/host/events/x/payments", "GET", undefined, hostSession),
        ctx(eventId),
      ),
    );
    assert.equal(totals.grossPaise, 29900);
    assert.equal(totals.feesPaise, 700);
    assert.equal(totals.netPaise, 29200);
    assert.equal(totals.paymentsCount, 1);
    console.log(
      "PASS manual curator approval, real OTP/session logic (stub sender), event/venue isolation, per-event privacy, check-in and real-payment totals",
    );

    const waitlist = await import("../app/api/events/[id]/waitlist/route");
    assert.equal(
      (
        await waitlist.POST(
          req("/api/events/x/waitlist", "POST", undefined, sessions[loser]),
          ctx(eventId),
        )
      ).status,
      200,
    );
    assert.deepEqual(
      await data(
        await waitlist.GET(
          req("/api/events/x/waitlist", "GET", undefined, sessions[loser]),
          ctx(eventId),
        ),
      ),
      { waitlisted: true },
    );
    assert.equal(
      (
        await waitlist.DELETE(
          req("/api/events/x/waitlist", "DELETE", undefined, sessions[loser]),
          ctx(eventId),
        )
      ).status,
      200,
    );
    assert.deepEqual(
      await data(
        await waitlist.GET(
          req("/api/events/x/waitlist", "GET", undefined, sessions[loser]),
          ctx(eventId),
        ),
      ),
      { waitlisted: false },
    );
    const { POST: reminder } =
      await import("../app/api/host/events/[id]/reminders/route");
    assert.equal(
      (
        await reminder(
          req(
            "/api/host/events/x/reminders",
            "POST",
            { templateId: "day-before" },
            hostSession,
          ),
          ctx(eventId),
        )
      ).status,
      409,
      "unapproved templates cannot send",
    );
    process.env.WHATSAPP_HOSTED_EVENTS_ENABLED = "true";
    process.env.WHATSAPP_EVENT_TICKET_TEMPLATE_NAME = "isolated-ticket";
    process.env.WHATSAPP_EVENT_DAY_BEFORE_TEMPLATE_NAME = "isolated-reminder";
    const notifications = await import("../lib/eventNotifications");
    await notifications.drainEventNotifications();
    const job = (
      await db.query<{
        id: number;
        state: string;
        provider_message_id: string;
      }>("SELECT id,state,provider_message_id FROM event_notifications")
    ).rows[0];
    assert.equal(job.state, "accepted");
    await notifications.recordEventNotificationReceipt(
      job.provider_message_id,
      "read",
      `event-notification:${job.id}`,
    );
    await notifications.recordEventNotificationReceipt(
      job.provider_message_id,
      "sent",
      `event-notification:${job.id}`,
    );
    assert.equal(
      (
        await db.query<{ state: string }>(
          "SELECT state FROM event_notifications WHERE id=$1",
          [job.id],
        )
      ).rows[0].state,
      "read",
      "late callback cannot regress read",
    );
    assert.equal(
      (
        await reminder(
          req(
            "/api/host/events/x/reminders",
            "POST",
            { templateId: "day-before" },
            hostSession,
          ),
          ctx(eventId),
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await reminder(
          req(
            "/api/host/events/x/reminders",
            "POST",
            { templateId: "day-before" },
            hostSession,
          ),
          ctx(eventId),
        )
      ).status,
      409,
      "repeat reminder is not broadcast twice",
    );
    console.log(
      "PASS persisted waitlist, template gates, opted-in outbox, accurate delivery status and duplicate-reminder prevention",
    );

    const access = (
      await db.query<{ id: number }>(
        "SELECT id FROM event_host_access WHERE event_id=$1",
        [eventId],
      )
    ).rows[0];
    const { DELETE: revoke } =
      await import("../app/api/admin/event-hosts/[id]/route");
    assert.equal(
      (
        await revoke(
          req("/api/admin/event-hosts/x", "DELETE", undefined, undefined, true),
          ctx(access.id),
        )
      ).status,
      200,
    );
    assert.equal(
      (await listHost(req("/api/host/events", "GET", undefined, hostSession)))
        .status,
      403,
      "revocation applies to existing sessions",
    );
    assert.equal(
      (
        await proxy(
          new NextRequest("http://localhost/api/host/events", {
            headers: { cookie: `${VENUE_SESSION_COOKIE}=${hostSession}` },
          }),
        )
      ).status,
      403,
    );
    await db.query("UPDATE events SET status='cancelled' WHERE id=$1", [
      eventId,
    ]);
    assert.equal(
      (
        await create(
          req("/api/events/x/registrations", "POST", details, sessions[loser]),
          ctx(eventId),
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await data<{ ticket: Ticket }>(
          await ticket(req("/api/events/x/tickets/x"), {
            params: Promise.resolve({
              id: String(eventId),
              token: paid.ticketToken,
            }),
          }),
        )
      ).ticket.status,
      "cancelled",
    );
    console.log(
      `PASS immediate revocation, cancellation guards; all ${providerCalls} provider requests were intercepted locally (no real registrations, charges or messages)`,
    );

    // Lost browser callback and a late payment after its seat has been sold.
    const extra = (
      await db.query<{
        id: number;
      }>(`INSERT INTO events(title,summary,category,start_at,end_at,primary_source_url,source_type,status,city)
      VALUES('Isolated payment recovery','Test only','arts',now()+interval '10 days',now()+interval '10 days 2 hours','https://example.com/isolated','curator','live','Chennai') RETURNING id`)
    ).rows[0].id;
    await db.query(
      `INSERT INTO hosted_events(event_id,host_name,price_paise,capacity,registration_state,description,refund_policy,terms)
      VALUES($1,'Test organiser',29900,2,'open','Synthetic test only','Test refund policy','["Test terms"]')`,
      [extra],
    );
    const recoveryOrders: CreatedRegistration[] = [];
    for (let i = 0; i < 2; i++) {
      const r = await create(
        req(
          "/api/events/x/registrations",
          "POST",
          {
            name: `Guest ${i}`,
            email: `guest${i}@example.com`,
            whatsappOptIn: false,
          },
          sessions[i],
        ),
        ctx(extra),
      );
      assert.equal(r.status, 200, await r.clone().text());
      recoveryOrders.push(await data<CreatedRegistration>(r));
    }
    await assert.rejects(
      () =>
        saveHostedEventSettings({
          eventId: extra,
          hostName: "Test organiser",
          pricePaise: 29900,
          capacity: 1,
          registrationState: "open",
          description: "Synthetic test only",
          refundPolicy: "Test refund policy",
          terms: ["Test terms"],
        }),
      /Capacity cannot be lower/,
    );
    await db.query(
      "UPDATE event_registrations SET hold_until=now()-interval '1 minute' WHERE event_id=$1 AND user_id=$2",
      [extra, userIds[0]],
    );
    await db.query("UPDATE hosted_events SET capacity=1 WHERE event_id=$1", [
      extra,
    ]); // fixture state after an expired hold
    const recovered: Payment = {
      id: "pay_recovered",
      order_id: recoveryOrders[1].orderId,
      amount: 29900,
      currency: "INR",
      status: "captured",
      fee: 700,
    };
    payments.set(recovered.id, recovered);
    // No client-side verify: My bookings recovers the captured order itself.
    const recoveredMine = await data<{ registrations: { eventId: number }[] }>(
      await mine(
        req("/api/me/event-registrations", "GET", undefined, sessions[1]),
      ),
    );
    assert.ok(recoveredMine.registrations.some((r) => r.eventId === extra));
    assert.equal(
      (
        await db.query(
          "SELECT n.id FROM event_notifications n JOIN event_registrations r ON r.id=n.registration_id WHERE r.event_id=$1",
          [extra],
        )
      ).rows.length,
      0,
      "opting out never queues a confirmation",
    );
    const late: Payment = {
      id: "pay_late",
      order_id: recoveryOrders[0].orderId,
      amount: 29900,
      currency: "INR",
      status: "authorized",
      fee: 700,
    };
    payments.set(late.id, late);
    const lateVerify = {
      registrationToken: recoveryOrders[0].registrationToken,
      razorpay_order_id: late.order_id,
      razorpay_payment_id: late.id,
      razorpay_signature: crypto
        .createHmac("sha256", "isolated-payment-secret")
        .update(`${late.order_id}|${late.id}`)
        .digest("hex"),
    };
    assert.equal(
      (
        await verify(
          req(
            "/api/events/x/registrations/verify",
            "POST",
            lateVerify,
            sessions[0],
          ),
          ctx(extra),
        )
      ).status,
      409,
    );
    assert.equal(
      late.status,
      "authorized",
      "a late authorised payment is not captured when no seat is available",
    );
    late.status = "captured";
    assert.equal(
      (
        await verify(
          req(
            "/api/events/x/registrations/verify",
            "POST",
            lateVerify,
            sessions[0],
          ),
          ctx(extra),
        )
      ).status,
      409,
    );
    const lateReg = (
      await db.query<{ status: string; ticket_token: string }>(
        "SELECT status,ticket_token FROM event_registrations WHERE order_id=$1",
        [late.order_id],
      )
    ).rows[0];
    assert.equal(lateReg.status, "payment_review");
    assert.equal(
      (
        await ticket(req("/api/events/x/tickets/x"), {
          params: Promise.resolve({
            id: String(extra),
            token: lateReg.ticket_token,
          }),
        })
      ).status,
      404,
      "a late captured payment does not issue an oversold ticket",
    );
    assert.equal((await getHostedEventInfo(extra))?.registeredCount, 1);
    console.log(
      "PASS active-hold capacity protection, lost-callback recovery, explicit opt-out, late-payment review and no oversold ticket",
    );

    const { PATCH: renameEvent } = await import('../app/api/admin/events/update/route');
    const renamePath = '/api/admin/events/update';
    const oldTitle = (await db.query<{title:string}>('SELECT title FROM events WHERE id=$1', [draft.eventId])).rows[0].title;
    const beforeRename = (await db.query<Record<string, unknown>>('SELECT * FROM events WHERE id=$1', [draft.eventId])).rows[0];
    const registrationsBefore = (await db.query('SELECT * FROM event_registrations WHERE event_id=$1 ORDER BY id', [draft.eventId])).rows;
    const settingsBefore = (await db.query('SELECT * FROM hosted_events WHERE event_id=$1', [draft.eventId])).rows;
    const renameBody = { eventId: draft.eventId, title: 'Renamed reading session', expectedTitle: oldTitle };
    assert.equal((await renameEvent(req(renamePath, 'PATCH', renameBody))).status, 401);
    assert.equal((await renameEvent(req(renamePath, 'PATCH', { ...renameBody, pricePaise: 10 }, undefined, true))).status, 400);
    assert.equal((await renameEvent(req(renamePath, 'PATCH', renameBody, undefined, true))).status, 200);
    assert.equal((await renameEvent(req(renamePath, 'PATCH', renameBody, undefined, true))).status, 409, 'stale title guard prevents overwrites');
    const afterRename = (await db.query<Record<string, unknown>>('SELECT * FROM events WHERE id=$1', [draft.eventId])).rows[0];
    for (const key of Object.keys(beforeRename)) {
      if (!['title', 'primary_source_url', 'updated_at'].includes(key)) assert.deepEqual(afterRename[key], beforeRename[key], `rename preserves ${key}`);
    }
    assert.match(String(afterRename.primary_source_url), /\/events\/renamed-reading-session-\d+$/);
    assert.deepEqual((await db.query('SELECT * FROM event_registrations WHERE event_id=$1 ORDER BY id', [draft.eventId])).rows, registrationsBefore, 'paid registrations, ticket tokens and payment IDs stay untouched');
    assert.deepEqual((await db.query('SELECT * FROM hosted_events WHERE event_id=$1', [draft.eventId])).rows, settingsBefore, 'capacity, price and host settings stay untouched');
    console.log('PASS authenticated atomic rename, stale-edit guard, canonical source URL and unchanged registrations, payments, host settings and draft identity');

    // Run the real Adda handlers with isolated Razorpay responses, including the
    // attendee's My bookings view and an independently approved event host.
    {
      const chapterRows = (await db.query('SELECT * FROM event_registrations WHERE event_id<>$1 ORDER BY id', [adda.eventId])).rows;
      await db.query("UPDATE events SET status='live',start_at=now()+interval '20 days',end_at=now()+interval '20 days 3 hours' WHERE id=$1", [adda.eventId]);
      await db.query("UPDATE hosted_events SET capacity=15,registration_state='open' WHERE event_id=$1", [adda.eventId]);
      const { POST: approve } = await import('../app/api/admin/event-hosts/route');
      const { GET: guests } = await import('../app/api/host/events/[id]/guests/route');
      const { GET: money } = await import('../app/api/host/events/[id]/payments/route');
      const hostBody = { eventId: adda.eventId, phone: '9876543213', label: 'Adda host' };
      assert.equal((await approve(req('/api/admin/event-hosts', 'POST', hostBody, sessions[3]))).status, 401);
      assert.equal((await approve(req('/api/admin/event-hosts', 'POST', hostBody, undefined, true))).status, 200);
      assert.equal((await guests(req('/api/host/events/x/guests', 'GET', undefined, sessions[2]), ctx(adda.eventId))).status, 403);
      const addResponse = await create(req('/api/events/x/registrations', 'POST', { name: 'Adda Guest', email: 'adda@example.com', whatsappOptIn: true }, sessions[2]), ctx(adda.eventId));
      assert.equal(addResponse.status, 200);
      const addOrder = await data<CreatedRegistration>(addResponse);
      assert.equal(addOrder.amount, 59900);
      payments.set('pay_adda', { id: 'pay_adda', order_id: addOrder.orderId, amount: 59900, currency: 'INR', status: 'captured', fee: 1414 });
      const confirmation = { registrationToken: addOrder.registrationToken, razorpay_order_id: addOrder.orderId, razorpay_payment_id: 'pay_adda', razorpay_signature: crypto.createHmac('sha256', 'isolated-payment-secret').update(`${addOrder.orderId}|pay_adda`).digest('hex') };
      const addVerified = await verify(req('/api/events/x/registrations/verify', 'POST', confirmation, sessions[2]), ctx(adda.eventId));
      assert.equal(addVerified.status, 200);
      const addPaid = await data<{ticket: Ticket; ticketToken: string}>(addVerified);
      assert.equal((await verify(req('/api/events/x/registrations/verify', 'POST', confirmation, sessions[2]), ctx(adda.eventId))).status, 200);
      const myTickets = await data<{registrations: {eventId: number; title: string; ticketToken: string; ticket: Ticket}[]}>(await mine(req('/api/me/event-registrations', 'GET', undefined, sessions[2])));
      const addMine = myTickets.registrations.filter(row => row.eventId === adda.eventId);
      assert.equal(addMine.length, 1);
      assert.equal(addMine[0].title, 'Sell Before the Money Runs Out');
      assert.equal(addMine[0].ticketToken, addPaid.ticketToken);
      assert.equal(addMine[0].ticket.code, addPaid.ticket.code);
      assert.equal((await ticket(req('/api/events/x/tickets/x'), {params: Promise.resolve({id: String(adda.eventId), token: addPaid.ticketToken})})).status, 200);
      const liveSeats = await data<{registeredCount: number; capacity: number; registrationState: string; registrationClosesAt: string}>(await seats(req('/api/events/x/seats'), ctx(adda.eventId)));
      assert.equal(liveSeats.registeredCount, 1); assert.equal(liveSeats.capacity, 15);
      assert.equal(liveSeats.registrationState, 'open'); assert.ok(Number.isFinite(Date.parse(liveSeats.registrationClosesAt)));
      const addGuests = await data<{guests: unknown[]}>(await guests(req('/api/host/events/x/guests', 'GET', undefined, sessions[3]), ctx(adda.eventId)));
      assert.equal(addGuests.guests.length, 1);
      assert.equal((await data<{grossPaise: number}>(await money(req('/api/host/events/x/payments', 'GET', undefined, sessions[3]), ctx(adda.eventId)))).grossPaise, 59900);
      const queued = await db.query<{count: number}>("SELECT count(*)::int AS count FROM event_notifications n JOIN event_registrations r ON r.id=n.registration_id WHERE r.event_id=$1 AND n.kind='ticket'", [adda.eventId]);
      assert.equal(queued.rows[0].count, 1, 'a paid opted-in Adda guest gets exactly one confirmation');
      const { drainEventNotifications } = await import('../lib/eventNotifications');
      process.env.WHATSAPP_HOSTED_EVENTS_ENABLED = 'true';
      process.env.WHATSAPP_EVENT_TICKET_TEMPLATE_NAME = 'scene_event_registration_confirmed_v1';
      const sent: WhatsappTemplateInput[] = [];
      await drainEventNotifications(async message => {
        if (message.bodyParameters[1] === 'Sell Before the Money Runs Out') sent.push(message);
        return {ok: true, providerMessageId: `wamid.adda${crypto.randomUUID()}`};
      });
      assert.equal(sent.length, 1);
      assert.equal(sent[0].name, 'scene_event_registration_confirmed_v1');
      assert.equal(sent[0].bodyParameters.length, 5);
      assert.equal(sent[0].bodyParameters[4], addPaid.ticket.code);
      assert.equal(sent[0].urlButtonSuffix, `sell-before-the-money-runs-out-${adda.eventId}/ticket?ticket=${addPaid.ticketToken}`);
      await drainEventNotifications(async () => { throw Error('Confirmation must not send twice'); });
      assert.deepEqual((await db.query('SELECT * FROM event_registrations WHERE event_id<>$1 ORDER BY id', [adda.eventId])).rows, chapterRows);
      console.log('PASS Adda: 15 seats, ₹599 verified payment, QR/My bookings, scoped host guests/money and one consented WhatsApp confirmation with the correct ticket; other events unchanged');

      const {POST: couponAdmin} = await import('../app/api/admin/hosted-events/[id]/coupons/route');
      const {POST: quotePrice} = await import('../app/api/events/[id]/price/route');
      const couponRequest={code:'PMF100',discountPaise:10000};
      assert.equal((await couponAdmin(req('/api/admin/hosted-events/x/coupons','POST',couponRequest,sessions[3]),ctx(adda.eventId))).status,401);
      assert.equal((await couponAdmin(req('/api/admin/hosted-events/x/coupons','POST',couponRequest,undefined,true),ctx(adda.eventId))).status,200);
      const quote=(id:number,code:string)=>quotePrice(req('/api/events/x/price','POST',{couponCode:code}),ctx(id));
      const callsBeforeQuote=providerCalls,rowsBeforeQuote=(await db.query('SELECT id FROM event_registrations')).rows.length;
      assert.deepEqual(await data(await quote(adda.eventId,' pmf100 ')),{baseAmount:59900,discount:10000,amount:49900,couponCode:'PMF100',currency:'INR'});
      assert.equal(providerCalls,callsBeforeQuote);assert.equal((await db.query('SELECT id FROM event_registrations')).rows.length,rowsBeforeQuote,'applying a code creates no hold/payment/guest');
      assert.notEqual((await quote(eventId,'PMF100')).status,200,'the code cannot cross events');
      assert.equal((await quote(adda.eventId,'INVALID')).status,400);
      await db.query("UPDATE event_coupons SET expires_at=now()-interval '1 minute' WHERE event_id=$1",[adda.eventId]);
      assert.equal((await quote(adda.eventId,'PMF100')).status,400);
      await db.query('UPDATE event_coupons SET expires_at=NULL,enabled=false WHERE event_id=$1',[adda.eventId]);
      assert.equal((await quote(adda.eventId,'PMF100')).status,400);
      await db.query('UPDATE event_coupons SET enabled=true WHERE event_id=$1',[adda.eventId]);
      async function couponGuest(n:number){
        const u=(await db.query<{id:number}>("INSERT INTO venue_users(phone_e164,name,email) VALUES($1,$2,$3) RETURNING id",[`+9170000000${String(n).padStart(2,'0')}`,`Coupon Guest ${n}`,`coupon${n}@example.com`])).rows[0];
        const token=crypto.randomBytes(32).toString('hex');
        await db.query("INSERT INTO venue_user_sessions(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '1 day')",[u.id,hashVenueSession(token)]);
        return {id:u.id,token};
      }
      const c0=await couponGuest(0),c1=await couponGuest(1),c2=await couponGuest(2),c3=await couponGuest(3);
      async function couponOrder(user:{token:string},code?:string){
        const response=await create(req('/api/events/x/registrations','POST',{name:'Community Guest',email:'community@example.com',whatsappOptIn:true,...(code?{couponCode:code}:{}),expectedAmount:code?49900:59900},user.token),ctx(adda.eventId));
        assert.equal(response.status,200,await response.clone().text());return data<CreatedRegistration>(response);
      }
      function payBody(o:CreatedRegistration,id:string){return {registrationToken:o.registrationToken,razorpay_order_id:o.orderId,razorpay_payment_id:id,razorpay_signature:crypto.createHmac('sha256','isolated-payment-secret').update(`${o.orderId}|${id}`).digest('hex')};}
      const full0=await couponOrder(c0),discount0=await couponOrder(c0,'pmf100');
      assert.notEqual(full0.orderId,discount0.orderId);assert.equal(discount0.amount,49900);
      assert.equal(orders.get(discount0.orderId)?.amount,49900);
      assert.notEqual(orders.get(full0.orderId)?.receipt,orders.get(discount0.orderId)?.receipt,'Razorpay order receipts remain unique when applying a coupon');
      assert.ok((orders.get(discount0.orderId)?.receipt.length??100)<=40);
      assert.equal((await couponOrder(c0,'PMF100')).orderId,discount0.orderId,'retry reuses the same discounted order');
      assert.equal((await couponOrder(c0)).orderId,full0.orderId,'removing a coupon reuses the earlier full-price order');
      assert.equal((await couponOrder(c0,'PMF100')).orderId,discount0.orderId);
      const orderCount=orders.size;
      assert.equal((await create(req('/api/events/x/registrations','POST',{name:'Community Guest',email:'community@example.com',couponCode:'INVALID'},c0.token),ctx(adda.eventId))).status,400);
      assert.equal((await create(req('/api/events/x/registrations','POST',{name:'Community Guest',email:'community@example.com',couponCode:'PMF100',expectedAmount:1,amount:1,discount:59900},c0.token),ctx(adda.eventId))).status,409);
      assert.equal(orders.size,orderCount,'invalid/tampered prices never create provider orders');
      payments.set('pay_coupon',{id:'pay_coupon',order_id:discount0.orderId,amount:100,currency:'INR',status:'captured',fee:1180});
      assert.notEqual((await verify(req('/api/events/x/registrations/verify','POST',payBody(discount0,'pay_coupon'),c0.token),ctx(adda.eventId))).status,200,'a low or mismatched payment never issues a ticket');
      payments.set('pay_coupon',{id:'pay_coupon',order_id:discount0.orderId,amount:49900,currency:'INR',status:'captured',fee:1180});
      const v0=await verify(req('/api/events/x/registrations/verify','POST',payBody(discount0,'pay_coupon'),c0.token),ctx(adda.eventId));assert.equal(v0.status,200);
      const paidCoupon=await data<{ticket:Ticket;ticketToken:string}>(v0);
      assert.equal(paidCoupon.ticket.receipt?.baseAmount,59900);assert.equal(paidCoupon.ticket.receipt?.discount,10000);assert.equal(paidCoupon.ticket.receipt?.amount,49900);assert.equal(paidCoupon.ticket.receipt?.couponCode,'PMF100');
      assert.equal(paidCoupon.ticket.receipt?.reference,'pay_coupon');
      const myCoupon=await data<{registrations:{eventId:number;ticket:Ticket;ticketToken:string}[]}>(await mine(req('/api/me/event-registrations','GET',undefined,c0.token)));
      assert.equal(myCoupon.registrations.find(t=>t.eventId===adda.eventId)?.ticket.receipt?.amount,49900);
      assert.equal((await data<{ticket:Ticket}>(await ticket(req('/api/events/x/tickets/x'),{params:Promise.resolve({id:String(adda.eventId),token:paidCoupon.ticketToken})}))).ticket.receipt?.amount,49900);
      assert.equal((await data<{grossPaise:number}>(await money(req('/api/host/events/x/payments','GET',undefined,sessions[3]),ctx(adda.eventId)))).grossPaise,109800,'host sees ₹599 + ₹499, not two full-price payments');
      const sentCoupon:WhatsappTemplateInput[]=[];
      await drainEventNotifications(async message=>{sentCoupon.push(message);return {ok:true,providerMessageId:'wamid.coupon'+crypto.randomUUID()};});
      assert.equal(sentCoupon.length,1);assert.equal(sentCoupon[0].bodyParameters[4],paidCoupon.ticket.code);assert.ok(sentCoupon[0].urlButtonSuffix?.includes(paidCoupon.ticketToken));
      assert.equal((await verify(req('/api/events/x/registrations/verify','POST',payBody(discount0,'pay_coupon'),c0.token),ctx(adda.eventId))).status,200);
      await drainEventNotifications(async()=>{throw Error('Coupon confirmation must not repeat');});
      await db.exec(readFileSync('db/migrations/2026-12-09-event-coupons.sql','utf8'));
      assert.equal((await data<{ticket:Ticket}>(await ticket(req('/api/events/x/tickets/x'),{params:Promise.resolve({id:String(adda.eventId),token:paidCoupon.ticketToken})}))).ticket.receipt?.amount,49900,'migration replay preserves discounted receipts');
      assert.equal((await data<{ticket:Ticket}>(await ticket(req('/api/events/x/tickets/x'),{params:Promise.resolve({id:String(adda.eventId),token:addPaid.ticketToken})}))).ticket.receipt?.amount,59900,'previous full-price payments remain full price');
      // Late completion of an older checkout must use that order's stored price.
      const full1=await couponOrder(c1);await couponOrder(c1,'PMF100');
      payments.set('pay_oldfull',{id:'pay_oldfull',order_id:full1.orderId,amount:59900,currency:'INR',status:'captured',fee:1414});
      const {recoverEventRegistration}=await import('../lib/eventRegistrations');
      const r1=(await db.query<{id:number;order_id:string}>('SELECT id,order_id FROM event_registrations WHERE event_id=$1 AND user_id=$2',[adda.eventId,c1.id])).rows[0];await recoverEventRegistration(r1);
      const receipt1=(await data<{registrations:{ticket:Ticket}[]}>(await mine(req('/api/me/event-registrations','GET',undefined,c1.token)))).registrations[0].ticket.receipt;
      assert.equal(receipt1?.amount,59900);assert.equal(receipt1?.couponCode,null);
      const disc2=await couponOrder(c2,'PMF100');await couponOrder(c2);
      const p2={id:'pay_olddiscount',order_id:disc2.orderId,amount:49900,currency:'INR',status:'captured',fee:1180};payments.set(p2.id,p2);
      const raw2=JSON.stringify({event:'payment.captured',payload:{payment:{entity:p2}}});
      const hook2=await webhook(new Request('http://localhost/api/razorpay/webhook',{method:'POST',headers:{'x-razorpay-signature':crypto.createHmac('sha256','isolated-webhook-secret').update(raw2).digest('hex')},body:raw2}));assert.equal(hook2.status,200);
      assert.equal((await data<{registrations:{ticket:Ticket}[]}>(await mine(req('/api/me/event-registrations','GET',undefined,c2.token)))).registrations[0].ticket.receipt?.amount,49900,'older discounted checkout is not orphaned after code removal');
      const disc3=await couponOrder(c3,'PMF100');payments.set('pay_couponclosed',{id:'pay_couponclosed',order_id:disc3.orderId,amount:49900,currency:'INR',status:'captured',fee:1180});
      assert.equal((await data<{registrations:{ticket:Ticket}[]}>(await mine(req('/api/me/event-registrations','GET',undefined,c3.token)))).registrations[0].ticket.receipt?.amount,49900,'My bookings recovers a coupon payment after a closed browser');
      assert.deepEqual((await db.query('SELECT * FROM event_registrations WHERE event_id<>$1 ORDER BY id',[adda.eventId])).rows,chapterRows,'coupon checks do not alter other events');
      console.log('PASS PMF100: event-only ₹499 orders, invalid/expired/disabled/tamper guards, retry and old-order recovery, ₹499 receipt/QR/My bookings/host totals, exactly one opted-in WhatsApp confirmation, repeat migration and previous prices preserved');

      // More than one batch of abandoned checkouts cannot starve a later payment.
      await db.query(`INSERT INTO venue_users(phone_e164,name) SELECT '+91888888'||lpad(n::text,4,'0'),'Recovery guest '||n FROM generate_series(1,21) n`);
      await db.query(`INSERT INTO event_registrations(event_id,user_id,name,email,phone_e164,registration_token,ticket_token,code,amount_paise,order_id,updated_at,hold_until)
        SELECT $1,id,name,'recovery@example.com',phone_e164,repeat(md5('r'||id),2),repeat(md5('t'||id),2),'RECOVERY-'||id,59900,'order_recovery'||id,now()-interval '1 day'+(id*interval '1 second'),now()-interval '1 hour'
        FROM venue_users WHERE name LIKE 'Recovery guest %'`, [adda.eventId]);
      const last = (await db.query<{id: number; order_id: string}>("SELECT id,order_id FROM event_registrations WHERE code LIKE 'RECOVERY-%' ORDER BY updated_at DESC LIMIT 1")).rows[0];
      payments.set('pay_recovery', {id: 'pay_recovery', order_id: last.order_id, amount: 59900, currency: 'INR', status: 'captured', fee: 1414});
      const { reconcilePendingHostedPayments } = await import('../lib/hostedEventWorker');
      for (let batch = 0; batch < 3; batch++) await reconcilePendingHostedPayments();
      assert.equal((await db.query<{status: string}>('SELECT status FROM event_registrations WHERE id=$1', [last.id])).rows[0].status, 'confirmed');
      console.log('PASS automatic recovery reaches a paid guest beyond 20 abandoned checkouts');
    }

    const { gaInlineScript } = await import("../lib/client/analytics");
    for (const [search, expected] of [
      ["?ticket=secret", 0],
      ["?utm_source=scene", 1],
    ] as const) {
      const calls: unknown[][] = [];
      const previewWindow = {
        location: new URL(`https://scene044.in/events/isolated-reading-1${search}`),
        dataLayer: { push: (args: IArguments) => calls.push(Array.from(args)) },
        history: { pushState() {}, replaceState() {} },
        addEventListener() {},
      };
      runInNewContext(gaInlineScript("G-ISOLATED"), {
        window: previewWindow,
        document: { title: "Isolated reading — SCENE", referrer: "" },
        URL,
      });
      assert.equal(
        calls.filter(call => call[0] === "event" && call[1] === "page_view").length,
        expected,
        "public pages get one controlled view; bearer ticket links get none",
      );
      if (!expected) assert.equal(calls.length, 0, "bearer ticket links never initialise analytics");
    }
    console.log("PASS ticket-link analytics privacy");
  } finally {
    globalThis.fetch = oldFetch;
    globalThis.__pgPool = oldPool;
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await db.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
