/**
 * The venue marketplace is retired online; the local prototype remains usable.
 * Never use this switch to remove shared accounts, event tables or payment history.
 * Explicitly opt in at build time only when intentionally restoring the marketplace.
 */
export function venueMarketplaceEnabled(): boolean {
  const setting = process.env.NEXT_PUBLIC_VENUE_MARKETPLACE_ENABLED;
  return setting === undefined ? process.env.NODE_ENV !== 'production' : setting === 'true';
}

export const VENUE_MARKETPLACE_CLOSED = 'Venue bookings are no longer available on SCENE. Existing booking and payment records are preserved. Event tickets are unaffected.';

function under(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}/`);
}

/** Public asset URLs are also used by event tickets and historical bookings. */
export function isVenueMarketplaceRequest(path: string, method: string): boolean {
  if (under(path, '/venues')) return !/\.(?:avif|gif|ico|jpe?g|png|svg|webp)$/i.test(path);
  if (under(path, '/api/venues') || under(path, '/api/venue-booking-drafts')) return true;
  if (under(path, '/api/venue-bookings')) return !['GET', 'HEAD'].includes(method);
  if (path === '/api/razorpay/create-order') return true;
  if (under(path, '/host')) return path !== '/host' && path !== '/host/login' && !under(path, '/host/events');
  if (under(path, '/api/host')) return !under(path, '/api/host/events');
  // Curator reads remain authenticated archives, not public listings. Do not
  // permit an old browser tab to create, edit or erase venue records online.
  if (under(path, '/api/admin/venues') || path.startsWith('/api/admin/venue-')) return !['GET', 'HEAD'].includes(method);
  return false;
}
