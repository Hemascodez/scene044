/** An unlisted design review, separate from published events and real ticketing. */
export const ADDA_REVIEW_PATH = '/preview/events/sell-before-the-money-runs-out';
export const ADDA_REVIEW_TICKET_PATH = `${ADDA_REVIEW_PATH}/ticket`;
export const ADDA_REVIEW_ROUTES = { event: ADDA_REVIEW_PATH, ticket: ADDA_REVIEW_TICKET_PATH };
export const SAMPLE_ATTENDEE = { name: 'Sample Guest', phone: '+919876543210', email: 'sample@example.com' };

export type HostedPreviewRoutes = { event: string; ticket: string };

export function hostedMockTicketHref(base: string, token: string, eventId: number) {
  const params = new URLSearchParams({ ticket: token, event: String(eventId) });
  return `${base}?${params}`;
}
