# Madras Adda event page: handoff to Codex

**Event:** "Sell Before the Money Runs Out", a 3 hour startup survival game hosted by Yoga Lakshmi at Madras Adda, Mylapore. Sunday 13 December 2026, 4 to 7 PM IST, ₹599 per seat.

**Status (9 Dec 2026):** integrated as a separate host review page with a booking simulation. The public event is not created or published, and real registration stays closed pending host approval. The original Claude worktree is preserved; the review implementation is integrated in the release checkout.

## Host review link and simulation

- Review page: `https://scene044.in/preview/events/sell-before-the-money-runs-out`.
- Printer replay: `https://scene044.in/preview/events/sell-before-the-money-runs-out/ticket?ticket=mock-existing&new=1`.
- Enter attendee details and use code **123456** to demonstrate the WhatsApp verification step locally in the browser. Nothing is sent.
- The next screen simulates UPI/card completion or cancellation, then navigates to a separate ticket page with the card-machine printing animation. Its mock QR cannot pass production check-in.
- Review routes use mock data only, are excluded from analytics and search indexing, and do not create registrations, take payments or appear in the SCENE Hosted feed. The bottom links replay/reset the flow. At the owner's request, the page, form, checkout and ticket use attendee-facing wording with no demo/sample/preview labels; the owner will brief the host manually. This is a display choice only and does not enable real bookings.
- Each illustration starts when its own fold enters the viewport and pauses offscreen. Section pause buttons and reduced-motion preferences remain supported. The ticket printer also waits until it is visible.
- Body and control text is enlarged, contrast is checked against the event's panel colours, and the visiting card has enough height on narrow screens. The host's LinkedIn and bio are also available as regular readable text. Portfolio was removed at the owner's request.

The capacity of 30, game examples and refund/entry terms still need host confirmation. Do not enable real payments, publish the event or grant host access merely because the review page is reachable. Use the existing event-specific access and payment flow only after approval.

The automated draft-helper checks now run against an isolated in-memory database, including idempotency, zero guests/access, closed registration, preservation of curator edits and separation from every Chapter Lounge edition. The review-page test rejects database/provider access and checks production rendering, sample payment routing, noindex metadata, contrast, OTP simulation and QR safety. No production draft or test registration was created for these checks.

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
8. **Your host.** A dropdown row (photo, name, role) that opens onto Yogalakshmi Gunasekaran's digital visiting card, from the owner's design. The gold front has her name, role and one proof line; the black back has her LinkedIn link and QR. It flips, tilts on hover and has a passing sheen. Details come from her LinkedIn profile, kept to what helps a booking (no phone or email). Photo: `public/events/madras-adda/yogalakshmi.jpg`, cropped inside her photo's own ring.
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
   - **Capacity.** The placeholder is **30**; the poster only says "Limited seats".
   - **Terms and refund policy.** Adapted from Chapter Lounge (`lib/addaEvents.ts`). The host must approve them.
   - **Game rules wording** in "How the game works". It goes beyond her text in two places: that other teams also pitch to you, and the example "a supplier doubling their price". Change it in `lib/addaEvents.ts`, `page.howItPlays`.
   - **Host card.** Done, with her photo and profile details (`page.host` in `lib/addaEvents.ts`). The hero still says "Hosted by Yoga Lakshmi" from the stored `hosted.hostPerson`. Make the two names match if she prefers one spelling.
   - **What a seat includes** (`page.seatIncludes`). The list holds only known facts. Add refreshments, materials and similar only once she confirms them.
4. **Host access.** Approve Yoga Lakshmi as the host for this event, so she gets the guest list, check-in and payment reports (existing host flow, see `docs/venue-host-access.md` and `docs/hosted-event-backend-contract.md`).
5. **Open registration and publish** once 2 to 4 are done.
6. **Seat counts.** "Who's joining", the hero seats line and the founder pass read `GET /api/events/[id]/seats` through `HostedSeatStats`, refreshing every 30 s. LIVE shows only while that succeeds. Check the counts match paid registrations.
7. **Payment to ticket.** Run one real Razorpay test payment end to end. The ticket page at `/events/<slug>/ticket?...&new=1` should play the card machine, then the QR ticket. Check that the WhatsApp ticket and reminders read correctly for this event; the templates are shared (`lib/eventReminderTemplates.ts`).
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
