import type { QueryResultRow } from 'pg';
import { query } from '@/lib/db';
import { EventTicketError } from '@/lib/hostedEventData';
import type { EventPriceQuote } from '@/lib/client/eventRegistration';

type Sql = {query: <T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]) => Promise<{rows: T[]}>};
export function normalizedCoupon(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > 64) throw new EventTicketError('Enter a valid coupon code.');
  const code = value.trim().toUpperCase();
  if (!code) return null;
  if (!/^[A-Z0-9_-]{1,32}$/.test(code)) throw new EventTicketError('Enter a valid coupon code.');
  return code;
}

/** Never accepts an amount/discount from the browser. Also used under the event lock. */
export async function eventPrice(sql: Sql, eventId: number, baseAmount: number, input: unknown): Promise<EventPriceQuote> {
  const couponCode = normalizedCoupon(input);
  let discount = 0;
  if (couponCode) {
    const coupon = (await sql.query<{discount_paise: number}>(`SELECT discount_paise FROM event_coupons
      WHERE event_id=$1 AND code=$2 AND enabled AND (expires_at IS NULL OR expires_at>now())`, [eventId, couponCode])).rows[0];
    if (!coupon || coupon.discount_paise > baseAmount-100) throw new EventTicketError('This coupon is invalid or has expired for this event.');
    discount = coupon.discount_paise;
  }
  return {baseAmount, discount, amount: baseAmount-discount, couponCode, currency: 'INR'};
}

/** Price preview only: no seat hold, registration, payment or message. */
export async function quoteEventPrice(eventId: number, coupon: unknown) {
  const event = (await query<{price_paise: number}>(`SELECT h.price_paise FROM hosted_events h JOIN events e ON e.id=h.event_id
    WHERE h.event_id=$1 AND e.status IN ('live','updated') AND h.registration_state='open'
    AND COALESCE(h.registration_closes_at,e.start_at)>now()`, [eventId])).rows[0];
  if (!event) throw new EventTicketError('Registration is not open for this event.', 409);
  return eventPrice({query}, eventId, event.price_paise, coupon);
}
