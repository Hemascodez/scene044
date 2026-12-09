import { query } from '@/lib/db';
import { checkCuratorAccess } from '@/lib/auth';
import { eventApi, eventBody } from '@/lib/eventApi';
import { EventTicketError, eventIdValue } from '@/lib/hostedEventData';
import { normalizedCoupon } from '@/lib/eventPricing';
export async function POST(request: Request, context: {params: Promise<{id: string}>}) {
  return eventApi(request, async () => {
    if (!(await checkCuratorAccess(request))) throw new EventTicketError('unauthorized', 401);
    const eventId = eventIdValue((await context.params).id), body = await eventBody(request);
    const code = normalizedCoupon(body.code), discount = body.discountPaise;
    if (!code || typeof discount !== 'number' || !Number.isSafeInteger(discount) || discount<1) throw new EventTicketError('Enter a coupon code and discount amount.');
    const result = await query(`INSERT INTO event_coupons(event_id,code,discount_paise,enabled,expires_at)
      SELECT event_id,$2,$3,$4,e.start_at FROM hosted_events h JOIN events e ON e.id=h.event_id WHERE event_id=$1 AND price_paise>=$3+100
      ON CONFLICT(event_id,code) DO UPDATE SET discount_paise=excluded.discount_paise,enabled=excluded.enabled,expires_at=excluded.expires_at
      RETURNING code,discount_paise AS "discountPaise",enabled`, [eventId,code,discount,body.enabled!==false]);
    if (!result.rows[0]) throw new EventTicketError('Choose a hosted event with a price above this discount.');
    return result.rows[0];
  });
}
