import crypto from "node:crypto";
import type { PoolClient } from "pg";
import { pool, query } from "@/lib/db";
import { EventTicketError } from "@/lib/hostedEventData";
import { eventPrice } from "@/lib/eventPricing";
import { paymentDeadline, registrationDeadline } from "@/lib/eventRegistrationDeadline";
import { eventPath } from "@/lib/seo";
import type { VenueUser } from "@/lib/venueUserAuth";
import type { Ticket } from "@/lib/client/eventRegistration";
import {
  createRazorpayOrder,
  fetchCapturedPayment,
  paymentForOrder,
  razorpayCheckoutKey,
  verifyRazorpayPaymentSignature,
  type RazorpayPayment,
} from "@/lib/razorpay";

type Registration = {
  id: number;
  event_id: number;
  user_id: number | null;
  name: string;
  email: string | null;
  phone_e164: string | null;
  registration_token: string;
  ticket_token: string;
  code: string;
  amount_paise: number;
  base_amount_paise: number | null;
  discount_paise: number;
  coupon_code: string | null;
  paid_at: Date | string | null;
  payment_source?: string;
  currency: string;
  status: string;
  order_id: string | null;
  payment_id: string | null;
};
type EventRow = {
  event_id: number;
  title: string;
  status: string;
  start_at: Date;
  end_at: Date | null;
  registration_closes_at: Date | null;
  capacity: number;
  price_paise: number;
  registration_state: string;
  venue_name: string | null;
};

async function transaction<T>(
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function lockEvent(client: PoolClient, id: number): Promise<EventRow> {
  // Same lock order as curator edits and event cancellation: event, then ticketing.
  await client.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [id]);
  const { rows } = await client.query<EventRow>(
    `SELECT h.event_id,h.capacity,h.price_paise,h.registration_state,h.registration_closes_at,
    e.title,e.status,e.start_at,e.end_at,e.venue_name FROM hosted_events h JOIN events e ON e.id=h.event_id
    WHERE h.event_id=$1 FOR UPDATE OF h`,
    [id],
  );
  if (!rows[0]) throw new EventTicketError("Event not found.", 404);
  return rows[0];
}

function accepting(event: EventRow): boolean {
  return (
    ["live", "updated"].includes(event.status) &&
    event.registration_state === "open" &&
    Boolean(event.start_at) &&
    registrationDeadline(event) > Date.now()
  );
}

async function seatCounts(client: PoolClient, eventId: number, excludeId = 0) {
  const { rows } = await client.query<{ confirmed: number; held: number }>(
    `SELECT
    count(*) FILTER (WHERE status IN ('confirmed','checked_in'))::int AS confirmed,
    count(*) FILTER (WHERE status='pending' AND hold_until>now() AND id<>$2)::int AS held
    FROM event_registrations WHERE event_id=$1`,
    [eventId, excludeId],
  );
  return rows[0] ?? { confirmed: 0, held: 0 };
}

export function publicEventTicket(
  row: Pick<
    Registration,
    "code" | "name" | "phone_e164" | "status" | "ticket_token"
  > & Partial<Pick<Registration, "amount_paise" | "base_amount_paise" | "discount_paise" | "coupon_code" | "paid_at" | "payment_id" | "payment_source">>,
  eventId: number,
  title: string,
  cancelled = false,
): Ticket {
  return {
    code: row.code,
    name: row.name,
    phoneMasked: row.phone_e164 ? `+91 ••••• ${row.phone_e164.slice(-5)}` : 'Not provided',
    status: cancelled || row.status === "cancelled" ? "cancelled" : "confirmed",
    qrValue: `https://scene044.in${eventPath({ id: eventId, title })}/ticket?ticket=${row.ticket_token}`,
    ...(typeof row.amount_paise === 'number' && row.paid_at ? {receipt: {
      baseAmount: row.base_amount_paise ?? row.amount_paise,
      discount: row.discount_paise ?? 0, amount: row.amount_paise,
      couponCode: row.coupon_code ?? null, currency: 'INR' as const,
      paidAt: new Date(row.paid_at).toISOString(), reference: row.payment_id ?? row.code,
      method: row.payment_source === 'host_direct' ? 'Paid to host' : 'Razorpay',
    }} : {}),
  };
}

/** The event row is the serialization point for seat holds and all confirmations. */
export async function confirmEventPayment(
  registrationId: number,
  paymentId: string,
  orderId?: string,
): Promise<{ ticket: Ticket; ticketToken: string; review: boolean }> {
  const { rows } = await query<Registration>(
    "SELECT * FROM event_registrations WHERE id=$1",
    [registrationId],
  );
  const initial = rows[0];
  if (!initial?.order_id)
    throw new EventTicketError("Registration not found.", 404);
  return transaction(async (client) => {
    const event = await lockEvent(client, initial.event_id);
    const { rows: locked } = await client.query<Registration>(
      "SELECT * FROM event_registrations WHERE id=$1 FOR UPDATE",
      [registrationId],
    );
    const row = locked[0];
    if (row.payment_id && row.payment_id !== paymentId)
      throw new EventTicketError(
        "This registration has a different payment.",
        409,
      );
    if (
      ["confirmed", "checked_in", "cancelled"].includes(row.status) &&
      row.payment_id === paymentId
    ) {
      return {
        ticket: publicEventTicket(
          row,
          row.event_id,
          event.title,
          event.status === "cancelled",
        ),
        ticketToken: row.ticket_token,
        review: row.status === "cancelled",
      };
    }
    const paymentOrderId = orderId ?? row.order_id!;
    const savedOrder = (await client.query<Registration>(`SELECT * FROM event_registration_orders WHERE registration_id=$1 AND order_id=$2`, [row.id, paymentOrderId])).rows[0];
    // Legacy rows keep their original order/amount; unrelated orders can never match.
    const priced = savedOrder ?? (paymentOrderId === row.order_id ? row : null);
    if (!priced) throw new EventTicketError('Payment order does not belong to this registration.', 400);
    const counts = await seatCounts(client, row.event_id, row.id);
    const canConfirm =
      ["live", "updated"].includes(event.status) &&
      paymentDeadline(event) > Date.now() &&
      row.status !== "cancelled" &&
      counts.confirmed + counts.held < event.capacity;
    // Never capture an authorised late payment for a seat we can no longer supply.
    const existing = await paymentForOrder(paymentOrderId);
    if (existing?.id !== paymentId)
      throw new EventTicketError(
        "Could not match this payment to your registration.",
        409,
      );
    if (existing.status === "authorized" && !canConfirm)
      throw new EventTicketError(
        "Your seat hold expired. This payment needs SCENE support; please do not pay again.",
        409,
      );
    const payment = await fetchCapturedPayment(paymentId, {
      orderId: paymentOrderId,
      amountPaise: priced.amount_paise,
      currency: priced.currency,
    });
    if (payment.status !== "captured")
      throw new EventTicketError(
        "Your payment is not captured yet. Please retry confirmation.",
        409,
      );
    const { rows: saved } = await client.query<Registration>(
      `UPDATE event_registrations SET
      status=$2,payment_id=$3,fee_paise=$4,paid_at=COALESCE(paid_at,now()),updated_at=now(),
      order_id=$5,amount_paise=$6,base_amount_paise=$7,discount_paise=$8,coupon_code=$9
      WHERE id=$1 RETURNING *`,
      [
        row.id,
        canConfirm ? "confirmed" : "payment_review",
        payment.id,
        Number.isSafeInteger(payment.fee) ? payment.fee : null,
        paymentOrderId, priced.amount_paise, priced.base_amount_paise ?? priced.amount_paise, priced.discount_paise ?? 0, priced.coupon_code ?? null,
      ],
    );
    if (canConfirm)
      await client.query(
        `INSERT INTO event_notifications(registration_id,kind)
      SELECT id,'ticket' FROM event_registrations WHERE id=$1 AND whatsapp_opt_in
      ON CONFLICT(registration_id,kind) DO NOTHING`,
        [row.id],
      );
    return {
      ticket: publicEventTicket(saved[0], row.event_id, event.title),
      ticketToken: row.ticket_token,
      review: !canConfirm,
    };
  });
}

export async function recoverEventRegistration(
  row: Pick<Registration, "id" | "order_id">,
): Promise<void> {
  const orders = (await query<{order_id: string}>('SELECT order_id FROM event_registration_orders WHERE registration_id=$1 ORDER BY created_at DESC', [row.id])).rows;
  for (const id of new Set([...orders.map(o => o.order_id), ...(row.order_id ? [row.order_id] : [])])) {
    const payment = await paymentForOrder(id);
    if (payment?.status === 'captured' || payment?.status === 'authorized') {
      await confirmEventPayment(row.id, payment.id, id);
      return;
    }
  }
}

export async function createEventRegistration(
  eventId: number,
  user: VenueUser,
  body: { name?: unknown; email?: unknown; whatsappOptIn?: unknown; couponCode?: unknown; expectedAmount?: unknown },
) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (
    name.length < 2 ||
    name.length > 120 ||
    email.length > 300 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
    throw new EventTicketError("Enter your name and a valid email address.");
  const { rows: prior } = await query<Registration>(
    "SELECT * FROM event_registrations WHERE event_id=$1 AND user_id=$2",
    [eventId, user.id],
  );
  if (prior[0]?.status === "pending" && prior[0].order_id)
    await recoverEventRegistration(prior[0]);
  return transaction(async (client) => {
    const event = await lockEvent(client, eventId);
    // Serialize with offline entry too: a verified phone must never pay twice.
    const offline = (await client.query<{ ticket_token: string }>(`SELECT ticket_token FROM event_registrations
      WHERE event_id=$1 AND payment_source='host_direct' AND phone_e164=$2
      AND status IN ('confirmed','checked_in') AND paid_at IS NOT NULL`, [eventId, user.phoneE164])).rows[0];
    if (offline) throw new EventTicketError("You're already registered.", 409, { existingTicketToken: offline.ticket_token });
    const { rows: old } = await client.query<Registration>(
      "SELECT * FROM event_registrations WHERE event_id=$1 AND user_id=$2 FOR UPDATE",
      [eventId, user.id],
    );
    let row = old[0];
    if (row && ["confirmed", "checked_in"].includes(row.status))
      throw new EventTicketError("You're already registered.", 409, {
        existingTicketToken: row.ticket_token,
      });
    if (row?.payment_id || row?.status === "cancelled")
      throw new EventTicketError(
        "This registration needs SCENE support. Please do not make another payment.",
        409,
      );
    if (!accepting(event))
      throw new EventTicketError(
        event.status === "cancelled"
          ? "This event has been cancelled."
          : "Registration is not open for this event.",
        409,
      );
    const price = await eventPrice(client, eventId, event.price_paise, body.couponCode);
    if (body.expectedAmount !== undefined && body.expectedAmount !== price.amount)
      throw new EventTicketError('The price changed. Please apply your coupon again before paying.', 409);
    if (row?.order_id) await client.query(`INSERT INTO event_registration_orders(order_id,registration_id,base_amount_paise,discount_paise,coupon_code,amount_paise,currency)
      VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(order_id) DO NOTHING`,
      [row.order_id,row.id,row.base_amount_paise ?? row.amount_paise,row.discount_paise ?? 0,row.coupon_code ?? null,row.amount_paise,row.currency]);
    const counts = await seatCounts(client, eventId, row?.id);
    if (counts.confirmed + counts.held >= event.capacity)
      throw new EventTicketError(
        "All seats are booked or temporarily held. Please try again shortly.",
        409,
        { soldOut: true },
      );
    if (!row) {
      const inserted = await client.query<Registration>(
        `INSERT INTO event_registrations
        (event_id,user_id,name,email,phone_e164,whatsapp_opt_in,registration_token,ticket_token,code,amount_paise,base_amount_paise,discount_paise,coupon_code)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [
          eventId,
          user.id,
          name,
          email,
          user.phoneE164,
          body.whatsappOptIn === true,
          crypto.randomBytes(32).toString("hex"),
          crypto.randomBytes(32).toString("hex"),
          `SCN-EVT-${crypto.randomBytes(5).toString("hex").toUpperCase()}`,
          price.amount, price.baseAmount, price.discount, price.couponCode,
        ],
      );
      row = inserted.rows[0];
    } else {
      row = (await client.query<Registration>(
        `UPDATE event_registrations SET name=$2,email=$3,whatsapp_opt_in=$4,amount_paise=$5,base_amount_paise=$6,discount_paise=$7,coupon_code=$8,
        hold_until=now()+interval '15 minutes',updated_at=now() WHERE id=$1 RETURNING *`,
        [row.id, name, email, body.whatsappOptIn === true,price.amount,price.baseAmount,price.discount,price.couponCode],
      )).rows[0];
    }
    const reusable = (await client.query<{order_id: string}>(`SELECT order_id FROM event_registration_orders
      WHERE registration_id=$1 AND amount_paise=$2 AND base_amount_paise=$3 AND discount_paise=$4 AND coupon_code IS NOT DISTINCT FROM $5
      ORDER BY created_at DESC LIMIT 1`, [row.id,price.amount,price.baseAmount,price.discount,price.couponCode])).rows[0];
    let orderId = reusable?.order_id;
    if (!orderId) {
      const receipt = `scene-e${row.id}-${crypto.randomBytes(6).toString('hex')}`;
      const order = await createRazorpayOrder({amountPaise: price.amount,currency: 'INR',receipt});
      if (!order.ok) throw new EventTicketError('Could not start payment. Please retry shortly.',503);
      if (order.order.amount !== price.amount || order.order.currency !== 'INR') throw new EventTicketError('Payment provider returned an unexpected order.',503);
      orderId = order.order.id;
      await client.query(`INSERT INTO event_registration_orders(order_id,registration_id,base_amount_paise,discount_paise,coupon_code,amount_paise,currency,receipt)
        VALUES($1,$2,$3,$4,$5,$6,'INR',$7)`, [orderId,row.id,price.baseAmount,price.discount,price.couponCode,price.amount,receipt]);
    }
    row.order_id = orderId;
    await client.query('UPDATE event_registrations SET order_id=$2,updated_at=now() WHERE id=$1', [row.id,orderId]);
    return {
      registrationToken: row.registration_token,
      orderId: row.order_id,
      amount: row.amount_paise,
      currency: row.currency,
      keyId: razorpayCheckoutKey(),
      baseAmount: price.baseAmount, discount: price.discount, couponCode: price.couponCode,
    };
  });
}

export async function verifyEventRegistration(
  eventId: number,
  userId: number,
  body: Record<string, unknown>,
) {
  const { rows } = await query<Registration>(
    `SELECT * FROM event_registrations WHERE event_id=$1 AND user_id=$2 AND registration_token=$3`,
    [
      eventId,
      userId,
      typeof body.registrationToken === "string" ? body.registrationToken : "",
    ],
  );
  const row = rows[0];
  if (!row?.order_id)
    throw new EventTicketError("Registration not found.", 404);
  if (
    typeof body.razorpay_order_id !== "string" ||
    !(body.razorpay_order_id === row.order_id || (await query("SELECT order_id FROM event_registration_orders WHERE registration_id=$1 AND order_id=$2", [row.id,body.razorpay_order_id])).rows.length) ||
    typeof body.razorpay_payment_id !== "string" ||
    typeof body.razorpay_signature !== "string" ||
    !verifyRazorpayPaymentSignature({
      orderId: body.razorpay_order_id,
      paymentId: body.razorpay_payment_id,
      signature: body.razorpay_signature,
    })
  )
    throw new EventTicketError("Payment verification failed.", 400);
  const result = await confirmEventPayment(row.id, body.razorpay_payment_id, body.razorpay_order_id);
  if (result.review)
    throw new EventTicketError(
      "Payment received, but your seat needs manual confirmation. Contact SCENE with your payment ID; do not pay again.",
      409,
    );
  return { ticket: result.ticket, ticketToken: result.ticketToken };
}

export async function getEventTicket(
  eventId: number,
  token: string,
): Promise<Ticket | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const { rows } = await query<
    Registration & { title: string; event_status: string }
  >(
    `SELECT r.*,e.title,e.status AS event_status
    FROM event_registrations r JOIN events e ON e.id=r.event_id WHERE r.event_id=$1 AND r.ticket_token=$2
    AND r.status IN ('confirmed','checked_in','cancelled') AND r.paid_at IS NOT NULL`,
    [eventId, token],
  );
  return rows[0]
    ? publicEventTicket(
        rows[0],
        eventId,
        rows[0].title,
        rows[0].event_status === "cancelled",
      )
    : null;
}

export async function myEventRegistrations(userId: number) {
  const pending = await query<Registration>(
    `SELECT * FROM event_registrations WHERE user_id=$1 AND status='pending' AND order_id IS NOT NULL ORDER BY id DESC LIMIT 5`,
    [userId],
  );
  for (const row of pending.rows) {
    try {
      await recoverEventRegistration(row);
    } catch {
      /* Keep uncertain payments pending; never create a second charge. */
    }
  }
  const { rows } = await query<
    Registration & {
      title: string;
      poster_image_url: string;
      start_at: Date;
      end_at: Date | null;
      venue_name: string;
      event_status: string;
    }
  >(
    `SELECT r.*,e.title,e.poster_image_url,e.start_at,e.end_at,e.venue_name,e.status AS event_status
    FROM event_registrations r JOIN events e ON e.id=r.event_id
    WHERE (r.user_id=$1 OR (r.payment_source='host_direct' AND r.phone_e164=(SELECT phone_e164 FROM venue_users WHERE id=$1)))
    AND r.status IN ('confirmed','checked_in','cancelled') AND r.paid_at IS NOT NULL ORDER BY e.start_at,r.id`,
    [userId],
  );
  return rows.map((row) => ({
    eventId: row.event_id,
    slug: eventPath({ id: row.event_id, title: row.title }).split("/").at(-1),
    title: row.title,
    posterImageUrl: row.poster_image_url,
    startAt: new Date(row.start_at).toISOString(),
    endAt: row.end_at ? new Date(row.end_at).toISOString() : null,
    venueName: row.venue_name,
    ticket: publicEventTicket(
      row,
      row.event_id,
      row.title,
      row.event_status === "cancelled",
    ),
    ticketToken: row.ticket_token,
  }));
}

export async function handleCapturedEventPayment(
  payment: RazorpayPayment,
): Promise<boolean> {
  if (payment.status !== "captured") return false;
  const { rows } = await query<Registration & {expected_amount: number}>(
    `SELECT r.*,COALESCE(o.amount_paise,r.amount_paise) AS expected_amount FROM event_registrations r LEFT JOIN event_registration_orders o ON o.registration_id=r.id AND o.order_id=$1
     WHERE r.order_id=$1 OR o.order_id=$1`,
    [payment.order_id],
  );
  if (!rows[0]) return false; // A venue order or another product is not an event registration.
  if (
    rows[0].expected_amount !== payment.amount ||
    rows[0].currency !== payment.currency
  )
    throw new EventTicketError("Payment amount mismatch.", 400);
  await confirmEventPayment(rows[0].id, payment.id, payment.order_id);
  return true;
}
