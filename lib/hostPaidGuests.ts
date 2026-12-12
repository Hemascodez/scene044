import { query } from '@/lib/db';
import { EventTicketError } from '@/lib/hostedEventData';
import { hostEventGuests } from '@/lib/eventHostOperations';
import { recordOfflineEventRegistrations } from '@/lib/offlineEventRegistrations';
import type { VenueUser } from '@/lib/venueUserAuth';

/** The authenticated host records money already received; this never charges anyone. */
export async function addHostPaidGuest(eventId: number, body: Record<string, unknown>, host: VenueUser | null) {
  const requestId = typeof body.requestId === 'string' ? body.requestId : '';
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestId)
    || body.paymentReceived !== true || typeof body.name !== 'string' || typeof body.phone !== 'string'
    || !body.phone.trim() || typeof body.amountPaise !== 'number')
    throw new EventTicketError('Enter the guest details and confirm that you have received their payment.');
  const event = (await query<{ title: string }>('SELECT title FROM events WHERE id=$1', [eventId])).rows[0];
  if (!event) throw new EventTicketError('Event not found.', 404);
  const reference = `host:${host?.id ?? 'curator'}:${requestId.toLowerCase()}`;
  await recordOfflineEventRegistrations({ eventId, expectedTitle: event.title, expectedTotalPaise: body.amountPaise,
    guests: [{ reference, name: body.name, phone: body.phone, amountPaise: body.amountPaise }] }, true, { host });
  const row = (await query<{ code: string }>('SELECT code FROM event_registrations WHERE event_id=$1 AND offline_reference=$2', [eventId, reference])).rows[0];
  const guest = (await hostEventGuests(eventId)).find(g => g.code === row?.code);
  if (!guest) throw new EventTicketError('Guest was saved. Refresh the guest list to view their ticket.', 503);
  return { guest };
}
