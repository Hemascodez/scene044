# Madras Adda event page: handoff to Codex

**Event:** "Sell Before the Money Runs Out", a 3 hour startup survival game hosted by Yoga Lakshmi at Madras Adda, Mylapore. Sunday 13 December 2026, 4 to 7 PM IST, ₹599 per seat.

**Latest (9 Dec 2026):** the owner authorised publication, Razorpay checkout, **15 seats** and event-specific host access. Production event ID **358** is separate from every Chapter Lounge edition. The launch runbook keeps registration closed until the tested release is deployed and public checks pass.

## Approved event and host access

- Canonical page: `https://scene044.in/events/sell-before-the-money-runs-out-358`.
- Host sign-in: `https://scene044.in/host/login?next=%2Fhost%2Fevents`. Choose **Event**, then this December 13 edition, and verify the approved host number. The private approval is stored in the database, not this repository.
- Price **₹599**, capacity **15**, Sunday **13 December 2026**, **4–7pm IST**, Madras Adda, Mylapore.
- Registrations, QR tickets, check-in and money reports are scoped by event ID. Existing Chapter Lounge attendees and payments must stay on their original editions.
- After captured payment is verified, the attendee is sent to the separate ticket page, sees the card-machine printing animation, and can reopen the same QR ticket from **My bookings**.
- The formerly shared `/preview/events/sell-before-the-money-runs-out` and its `/ticket` route redirect to the canonical event. Mock ticket parameters are dropped. They no longer take simulated bookings. Local development mocks remain under `/dev/` and cannot authorise production check-in.

## Community coupon (9 Dec 2026)

The owner authorised **PMF100**, **₹100 off** this edition only: **₹599 → ₹499**, before payment. Capacity stays 15. Configure it through curator-only `POST /api/admin/hosted-events/358/coupons` with `{ "code": "PMF100", "discountPaise": 10000 }` after the release succeeds. The code expires at the event start; normal seat availability and one paid ticket per verified attendee still apply.

- The optional field appears in the attendee form, before payment. `POST /api/events/[id]/price` returns a server-calculated quote without creating a seat hold, guest or payment. Invalid, expired, disabled and other-event codes are rejected. Registration revalidates the quote and refuses a changed expected total.
- Additive migration `2026-12-09-event-coupons.sql` keeps coupon configuration and immutable order prices private. Every issued Razorpay order remains associated with the registration, including an abandoned checkout before a coupon is added or removed. Verification, webhooks and recovery use the price of the order actually paid. Old paid registrations are never repriced.
- The private QR ticket and My bookings include a payment receipt showing original price, coupon, discount, actual total paid, date and payment reference. Host totals use the actual amount collected. This is a payment receipt, not a tax invoice.
- WhatsApp uses the existing approved confirmation template and links to the same ticket/receipt. Opt-in and duplicate-send guards remain. Checks use an isolated database and stubbed payment/WhatsApp providers; do not manufacture production registrations, real charges or test messages.

## Rendering and verification

- The host card sits immediately below the hero. Its gold front, ink reverse, 5:3 proportions, type spacing, photo, sheen, flip and hover tilt follow Claude's original. Portfolio is removed. The proof line is shown as readable normal text on narrow screens.
- Mobile flip correction (9 Dec): the owner’s iPhone screenshot showed the hidden face’s portrait/text drawing over the reverse. The visiting card now mounts **one face at a time** and uses `AnimatePresence mode="wait"` to exchange it at the flip midpoint. Keep this single-surface design; two stacked 3D faces reproduced a problem that viewport-only testing missed. Gold/ink artwork, tilt, sheen and reduced-motion support remain. Browser checks cover both sides at 375, 393, 430, 812 and 1280 CSS pixels, including repeat flips.
- All nine illustrated scenes wait for their own fold and pause offscreen. Section pause/resume controls and reduced-motion preferences remain supported. The ticket printer waits until visible.
- The isolated backend test covers a server-priced ₹599 Adda order, captured-payment verification, idempotency, the private QR ticket, My bookings, event-specific host guests and money, and preservation of other events. It uses an in-memory database and stubbed providers, never production guests or charges.
- Live Razorpay credentials were authenticated using a read-only request. `HOSTED_EVENT_PAYMENT_RECONCILIATION_ENABLED=true` enables the existing normal worker to recover captured payments if checkout closes before confirmation. No webhook secret was configured at launch preparation; the recovery worker is an independent fallback, not evidence of a configured webhook.
- Meta confirmed `scene_event_registration_confirmed_v1` (1626829511700108, English UTILITY) is APPROVED and exactly matches the sending contract. The Adda test verifies one consented confirmation with all five parameters and the correct View ticket link; duplicate verification does not queue another. Recovery rotates batches so more than 20 abandoned orders cannot starve a later payment.
- No live charge, test OTP to a real phone or WhatsApp delivery is claimed. Ordinary opted-in paid-attendee notifications use the existing approved confirmation template.

The sections below describe Claude's original implementation. The approved capacity and launch instructions above supersede earlier placeholders and review-only restrictions.

## Where everything is

| What | Where |
|---|---|
| Worktree | `/Users/hemapriyau/scene044-adda-event` |
| Branch | `feat/adda-money-runs-out-event`, made from `main` at `49a34bd`. **Uncommitted.** |
| Supplied designs (reference only) | `docs/design-references/madras-adda-2026-12-13/`, the owner's exported HTML (including the host visiting card) plus the poster |
| Poster (served) | `public/events/madras-adda/2026-12-13/poster.webp` |

The `.dc.html` design files need the `vendor/` folder from the original zips to open in a browser. The values that matter (colours, sizes, keyframes) are inline in the markup.

## Run it locally

Use the existing `.env.local`. In the worktree it is a symlink to `/Users/hemapriyau/scene044/.env.local`.

```bash
cd /Users/hemapriyau/scene044-adda-event && npm run dev -- -p 3044
```

In the Claude desktop app, the preview entry `adda-event-worktree` in `/Users/hemapriyau/scene044/.claude/launch.json` runs the same command.

| Preview (mock data, no database or payment) | URL |
|---|---|
| Event page | http://localhost:3044/dev/hosted-event?host=adda |
| Event page with 12 founders registered | http://localhost:3044/dev/hosted-event?host=adda&seats=12 |
| Ticket print (card machine) then QR ticket | http://localhost:3044/dev/hosted-ticket?event=9101&ticket=mock-existing&new=1 |
| Chapter Lounge page, unchanged (regression check) | http://localhost:3044/dev/hosted-event |

Real pages: `/events/<slug>` and `/events/<slug>/ticket`. The route picks the Madras Adda design automatically; see "How the page is chosen" below.

**Local database:** the current local database has no `hosted_events` table, and the home page logs `relation "hosted_events" does not exist`. Apply `db/schema.sql` to a local Postgres before testing the real (non-dev) routes or the curator draft action.

## What the frontend does

Page order (`components/scene/hosted/adda/AddaEventView.tsx`):

1. **Hero.** The poster rebuilt in HTML: title with "Money" in yellow, the "Your runway" bar that burns down (`lib/client/runway.ts`), When / Where / Price, a "Book your seat · ₹599" button that opens the booking flow, and a live seats line.
2. **The problem.** "Two very different plans. Same ending." Owner's story design; each plan's cash bar drains when it scrolls into view.
3. **How the game works.** Three steps, with "surprise" instead of "curveball" by request.
4. **Booking strip.** "Ready to play?" with a "Book your seat · ₹599" button that opens booking.
5. **What founders take away.** Six animated objects from the owner's design, with a "Pause motion" button.
6. **Booking strip.** "Learn it here, not with your own money."
7. **Who it's for.** Three animated scenes, plus the "No prep needed / We hand you a startup / Come alone or bring your cofounder" strip.
2. **Your host (moved directly after the hero).** A dropdown row (photo, name, role) that opens onto Yogalakshmi Gunasekaran's digital visiting card, from the owner's design. The gold front has her name, role and one proof line; the black back has her LinkedIn link and QR. It flips, tilts on hover and has a passing sheen. Details come from her LinkedIn profile, kept to what helps a booking (no phone or email). Photo: `public/events/madras-adda/yogalakshmi.jpg`, cropped inside her photo's own ring.
9. **Who's joining.** Idea bulbs: one per seat, lit for each paid registration, driven by live seat counts.
10. **Founder pass.** Price, seats-left runway bar, "Your seat includes", swipe-to-book, and the refund policy shown before payment. This opens the shared booking flow (`HostedRegistration`).
11. Good to know, Where you will be (map), Before you book (terms), Save / Share.

The booking strips and the founder pass's "Your seat includes" were added after a conversion review. Before them, desktop had no way to book between the hero and the bottom of the page.

After payment, the ticket page plays the **card machine** (`CardMachinePrinter.tsx`). The machine approves, prints a ticket with the real name, date, length and venue, and the ticket lifts off. Then it shows the QR ticket. Chapter Lounge keeps its own ticket printer.

The theme is `.adda-theme`, defined beside `.hosted-theme` in `app/globals.css`, using the organiser's palette:

| Role | Colour |
|---|---|
| Base | `#141414`, softened with gradients |
| Text | `#FFFFFF` |
| Accent | `#FAC775` |
| Danger only | `#E24B4A` |
| Secondary text | `#9A9A9A` |
| Subheadings | `#CFCFCF` |

Fonts: the hero uses Poppins, as on the poster. The sections from the supplied designs use Bricolage Grotesque, Inter, IBM Plex Mono and Kalam. All fonts are self-hosted through `@fontsource`.

### Files

**New**
- `lib/addaEvents.ts`: the edition, holding event data plus all page copy (`page`), and `addaPageFor()`.
- `lib/client/runway.ts`: runway / seat bar logic (pure, tested).
- `lib/client/printerPalettes.ts`: printer colours (Chapter Lounge `poster`, Madras Adda `adda`).
- `components/scene/hosted/hostedThemeClass.tsx`: passes the theme class to the portalled sign-up dialog.
- `components/scene/hosted/adda/`:
  - `AddaEventView.tsx`: the page.
  - `AddaClient.tsx`: hero runway, book button, founder pass, Who's joining.
  - `AddaSections.tsx`: The problem, How the game works, Takeaways, Who it's for.
  - `TakeawayArt.tsx` and `WhoForArt.tsx`: illustrations, generated from the designs.
  - `CardMachinePrinter.tsx`: the ticket print.
  - `adda-illustrations.css` and `adda-ticket.css`: global styles, with every class and keyframe prefixed `adda-`.
  - `AddaEvent.module.css`.
- `scripts/test-adda-event.ts`: part of `npm run test:hosted-event`.

**Changed (shared, backwards compatible: Chapter Lounge renders as before)**
- `HostedRegistration.tsx`: an optional `pass` slot, so the opening card, the dialog wording ("founder pass") and the phone bar text can vary per event.
- `RegisterBar.tsx`: `note` and `cta` props.
- `EventFlowDialog.tsx`: reads the theme class.
- `HostedTicketPage.tsx`: `themeClass`, `printer` and `previewHref` props; Madras Adda uses the card machine.
- `TicketPrinter.tsx`: palettes.
- `TicketView.tsx`: a `data-ticket-card` hook so the cream ticket keeps dark ink.
- `HostedVenueSections.tsx`: a `subtitle` prop.
- `HostedCard.module.css`, `globals.css`: the `adda-theme` rules.
- `app/events/[slug]/page.tsx` and `.../ticket/page.tsx`: pick the design.
- `app/dev/hosted-event` and `app/dev/hosted-ticket`: `?host=adda` and `?event=`.
- `lib/hostedEventAdmin.ts`: `prepareChapterLoungeDraft` refactored onto a shared `prepareHostedDraft`, plus a new `prepareAddaDraft`. Category and price note now come from the edition; Chapter Lounge's values are unchanged (`arts`, `₹299`).
- `app/api/admin/hosted-events/route.ts`: action `prepare-madras-adda`.
- `components/curator/EventHostingSection.tsx`: a "Prepare Madras Adda draft" button.
- `package.json`: adds `@fontsource/ibm-plex-mono`, `@fontsource-variable/inter`, `@fontsource/kalam` and `@fontsource/poppins`.

### How the page is chosen

`addaPageFor(event)` returns the page copy when `hosted.hostName === "Madras Adda"` **and** the event's IST date is a key of `ADDA_EDITIONS` (currently `2026-12-13`). This is the same identity the curator draft uses. A curator retitling the event or replacing its poster keeps the design.

A Madras Adda event on another date falls back to the standard hosted page until it gets its own edition.

## Backend to-do for Codex

1. **Database.** Make sure `db/schema.sql` (which includes `hosted_events`) is applied locally and in production.
2. **Create the event.** In Curator → Event hosting, click **Prepare Madras Adda draft**. It creates the event as `pending_review`, registration `closed`, zero registrations, never published. Verify this against a real database: `prepareHostedDraft` was refactored and has only been typechecked. Also run "Prepare Chapter Lounge draft" once to confirm nothing changed for it.
3. **Confirm with Yoga Lakshmi, then set in Curator → Event hosting:**
   - **Capacity.** The owner confirmed **15** on 9 December; the poster says "Limited seats".
   - **Terms and refund policy.** Adapted from Chapter Lounge (`lib/addaEvents.ts`). The host must approve them.
   - **Game rules wording** in "How the game works". It goes beyond her text in two places: that other teams also pitch to you, and the example "a supplier doubling their price". Change it in `lib/addaEvents.ts`, `page.howItPlays`.
   - **Host card.** Done, with her photo and profile details (`page.host` in `lib/addaEvents.ts`). The hero still says "Hosted by Yoga Lakshmi" from the stored `hosted.hostPerson`. Make the two names match if she prefers one spelling.
   - **What a seat includes** (`page.seatIncludes`). The list holds only known facts. Add refreshments, materials and similar only once she confirms them.
4. **Host access.** Approve Yoga Lakshmi as the host for this event, so she gets the guest list, check-in and payment reports (existing host flow, see `docs/venue-host-access.md` and `docs/hosted-event-backend-contract.md`).
5. **Open registration and publish** once 2 to 4 are done.
6. **Seat counts.** "Who's joining", the hero seats line and the founder pass read `GET /api/events/[id]/seats` through `HostedSeatStats`, refreshing every 30 s. LIVE shows only while that succeeds. Check the counts match paid registrations.
7. **Payment to ticket.** Use isolated provider tests; a real captured payment remains a user-run final check. The ticket page at `/events/<slug>/ticket?...&new=1` should play the card machine, then the QR ticket. Check that the WhatsApp ticket and reminders read correctly for this event; the templates are shared (`lib/eventReminderTemplates.ts`).
8. **Optional, later.** The page copy lives in code (`ADDA_EDITIONS[...].page`), like the Chapter Lounge fixtures. If curators need to edit it without a deploy, move it into the database (for example a `page_design` JSON column on `hosted_events`) and keep `addaPageFor` as the fallback.

## Checks

```bash
npm run test:hosted-event
```

Expect all PASS, plus `adda event: ok`.

```bash
npx tsc --noEmit -p .
```

The only error is the existing, unrelated `LayoutProps` error from Next's generated types.

Then go through the preview URLs above at phone width (375 px) and desktop (1440 px), with reduced motion both on and off. Under reduced motion every animation shows its final state, and the illustrations have a Pause button.

## Leave as is

- The design-derived files (`TakeawayArt.tsx`, `WhoForArt.tsx`, `CardMachinePrinter.tsx`, the `adda-*.css`). Positions, colours and timings are the owner's; change them only on a new design.
- The poster image still says "Curveball". It is only used as the share image, and the page itself no longer uses the word.
