# Venue marketplace retirement — 29 November 2026

Owner approved taking venues offline and preserving history. No database or
historical booking, payment, venue, user or host-access rows are deleted.

## Online behaviour

- Production defaults to venue marketplace OFF. Local development defaults ON.
- `NEXT_PUBLIC_VENUE_MARKETPLACE_ENABLED=true` explicitly restores the marketplace
  after a rebuild; `false` can also preview the retired mode locally.
- Venue listing/search/partner pages, new requests/drafts, venue-only checkout
  starts, venue reviews and venue-host operations return HTTP 410 with noindex.
- `/host` forwards to event hosting. Event sign-in only offers events online.
- Curators retain authenticated read access to the venue archive; venue changes
  are blocked. Customers retain their own read-only booking/payment snapshots.
- Venue URLs disappear from the sitemap and public navigation. Google removal
  is gradual as crawlers revisit the 410 URLs, not instantaneous.
- Venue notification/overrun workers are off even if old WhatsApp switches remain
  enabled. Existing notification rows are retained, not sent or erased.
- Event registration, Razorpay event checkout, payment verification/webhooks,
  event reminders, shared WhatsApp OTP/accounts, tickets and event host dashboards
  remain active. Shared image files under `/venues/` remain available to tickets.

## Data retention and local work

The venue and event products share Railway PostgreSQL. Event registrations and
sessions reference `venue_users` and `venue_user_sessions`, so these must stay.
The protected retained records are NOT a newly exported local backup. A source
checkout alone is not a database backup. Claude's separate local Madras Adda
workspace branch was deliberately excluded from this production change.

No Railway service or volume should be deleted for this retirement. There is no
separate venue service: the shared website, Postgres, collector and digest remain.
No hard spending cap is introduced (it could interrupt paid event registrations).

## Verification

`npm run test:venue-marketplace-retirement`

Also run hosted-event/backend, venue-auth, event-host workspace tests and the
production build. Verify production HTTP 410s, venue-free sitemap/navigation,
event page/seats availability and authenticated API boundaries after deployment.
Do not create a real registration, send reminders or take a payment to smoke test.

## Billing follow-up

Hobby is usage-based with a $5 minimum, not a $5 flat bill. At audit time the current
cycle used about $7.44 for the web app and $2.06 for PostgreSQL. The resource forecast
was about $11.50 before tax; it is not a final invoice or a measured post-retirement
saving. Billing settings need owner sign-in; downgrade completion must be verified
separately. Database usage was about 1.13 GB of a 5 GB volume.
