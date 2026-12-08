// Poster typography, self-hosted (see `.adda-theme` in app/globals.css).
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import Link from "next/link";
import { formatSceneTime } from "@/lib/client/istTime";
import { formatRupees, type HostedEventDetail } from "@/lib/hostedEvents";
import { ADDA_THEME_CLASS, type AddaPageCopy } from "@/lib/addaEvents";
import type { HostedPreviewRoutes } from "@/lib/addaReview";
import { AlertsBanner } from "@/components/scene/AlertsBanner";
import { HostedPageActions } from "@/components/scene/hosted/HostedPageActions";
import { HostedSeatStatsProvider } from "@/components/scene/hosted/HostedSeatStats";
import { HostedThemeClass } from "@/components/scene/hosted/hostedThemeClass";
import { HostedGoodToKnow, HostedTerms, HostedWhere } from "@/components/scene/hosted/HostedVenueSections";
import { AddaRegistration, BookSeatButton, BookStrip, FoundersJoining, HeroRunway, HeroSeats, Reveal } from "./AddaClient";
import { AddaHowItPlays, AddaStory, AddaTakeaways, AddaWhoFor } from "./AddaSections";
import { AddaHostCard } from "./HostCard";
import { FoldMotion } from './FoldMotion';

const REGISTER_ID = "register";

const ist = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...options }).format(new Date(iso));

/** Section label in the poster's voice: small, spaced, warm yellow. */
function Eyebrow({ children, id }: { children: string; id?: string }) {
  return (
    <p id={id} className="text-sm font-semibold uppercase tracking-[0.24em] text-[var(--h-accent)] sm:text-sm">
      {children}
    </p>
  );
}

/**
 * The page for events Madras Adda hosts on SCENE (first: "Sell Before the
 * Money Runs Out", 13 Dec 2026). Same booking backend, seat stats, practical
 * sections and terms as the Chapter Lounge page; its own story, built from
 * the organiser's poster and designs: the runway, the two plans that both ran
 * out, how the game works, the six takeaways and who it's for. Copy comes from
 * `page` (lib/addaEvents.ts).
 */
export function AddaEventView({ event, page, api, previewRoutes }: { event: HostedEventDetail; page: AddaPageCopy; api: "http" | "mock"; previewRoutes?: HostedPreviewRoutes }) {
  const { hosted } = event;
  const price = formatRupees(hosted.pricePaise);
  const day = event.startAt ? ist(event.startAt, { weekday: "long", day: "numeric", month: "short" }) : "Date to be announced";
  const dayShort = event.startAt ? ist(event.startAt, { weekday: "short", day: "numeric", month: "short" }) : "";
  const hours = event.startAt ? `${formatSceneTime(event.startAt)}${event.endAt ? ` to ${formatSceneTime(event.endAt)}` : ""}` : "";
  const area = event.venueAddress?.includes("Mylapore") ? "Mylapore, Chennai" : event.city;
  // "SUN 13 DEC · 4:00 PM TO 7:00 PM · MADRAS ADDA" on the booking strips.
  const stripFacts = [dayShort, hours, event.venueName ?? event.city].filter(Boolean).join(" · ");
  // "13 DEC 2026 · CHENNAI" on the host's visiting card.
  const hostCardDate = [event.startAt ? ist(event.startAt, { day: "numeric", month: "short", year: "numeric" }).toUpperCase() : "", event.city.toUpperCase()].filter(Boolean).join(" · ");

  return (
    <HostedSeatStatsProvider key={event.id} event={event} api={api}>
      <HostedThemeClass value={ADDA_THEME_CLASS}>
        <main className={`hosted-surface hosted-theme ${ADDA_THEME_CLASS} overflow-x-clip pb-28 text-white sm:pb-0`}>
          {/* ── Hero: the poster, as a page ─────────────────────────── */}
          <section aria-labelledby="adda-title" className="border-b border-[var(--h-rule)]">
            <div className="mx-auto max-w-5xl px-4 pb-12 pt-6 sm:pb-16 lg:px-6 lg:pt-8">
              <div className="flex items-center justify-between gap-4 text-sm font-semibold uppercase tracking-[0.2em] text-[var(--h-text-soft)]">
                <nav aria-label="Breadcrumb">
                  <Link href="/" className="inline-flex min-h-11 items-center hover:text-white">Events</Link>
                  <span aria-hidden="true"> / </span>
                  <span>{hosted.hostName}</span>
                </nav>
                {dayShort && <span className="text-[var(--h-text-sub)]">{dayShort}</span>}
              </div>

              <Reveal className="mt-8 sm:mt-14">
                <Eyebrow>{page.eyebrow}</Eyebrow>
                <p className="mt-3 text-xl leading-snug text-[var(--h-text-sub)] sm:text-2xl">{page.lede}</p>
                <h1 id="adda-title" className="mt-3 max-w-4xl text-balance text-[clamp(2.6rem,9vw,5.6rem)] font-bold leading-[0.98] tracking-[-0.035em]">
                  {page.title.lead}{" "}
                  <span className="sm:whitespace-nowrap">
                    <span className="text-[var(--h-accent)]">{page.title.money}</span> {page.title.tail}
                  </span>
                </h1>
              </Reveal>

              <div className="mt-10 sm:mt-14">
                <HeroRunway />
              </div>

              <dl className="mt-10 grid grid-cols-3 border-y border-[var(--h-rule)] sm:mt-14">
                {[
                  { k: "When", v: day, s: hours },
                  { k: "Where", v: event.venueName ?? event.city, s: area },
                  { k: "Price", v: price, s: "per seat" },
                ].map((fact, i) => (
                  <div key={fact.k} className={`min-w-0 py-4 sm:py-5 ${i > 0 ? "border-l border-[var(--h-rule)] pl-3 sm:pl-6" : "pr-3"}`}>
                    <dt className="text-sm font-semibold uppercase tracking-[0.22em] text-[var(--h-accent)] sm:text-sm">{fact.k}</dt>
                    <dd className="mt-1.5 text-base font-semibold leading-snug sm:text-xl">{fact.v}</dd>
                    {fact.s && <dd className="mt-0.5 text-sm text-[var(--h-text-sub)] sm:text-base">{fact.s}</dd>}
                  </div>
                ))}
              </dl>

              <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <BookSeatButton
                  anchorId={REGISTER_ID}
                  className="inline-flex min-h-14 items-center justify-center rounded-xl bg-[var(--h-accent)] px-7 text-base font-semibold text-[#141414] shadow-[0_18px_40px_-18px_rgba(250,199,117,0.7)] transition-[transform,background-color] duration-200 hover:bg-[var(--h-accent-light)] active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--h-accent)]"
                />
                <div className="flex flex-col gap-1 sm:items-end">
                  <HeroSeats />
                  {hosted.hostPerson && (
                    <span className="text-base text-[var(--h-text-soft)]">
                      Hosted by {hosted.hostPerson} · {hosted.hostName}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {event.status === "cancelled" && (
            <div className="mx-auto mt-10 max-w-5xl px-4 lg:px-6">
              <div className="rounded-xl border border-[var(--h-danger)] bg-[rgba(226,75,74,0.08)] px-4 py-3 text-base">
                This event has been cancelled. Contact SCENE with your payment reference for cancellation and refund updates.
              </div>
            </div>
          )}

          {/* ── Meet the host → the problem → game → takeaways → who it's for ── */}
          <div className="flex flex-col gap-24 px-4 pb-16 pt-8 sm:gap-28 sm:px-8 sm:pb-24 sm:pt-10">
            <FoldMotion><AddaHostCard host={page.host} dateLine={hostCardDate} /></FoldMotion>
            <AddaStory story={page.story} />
            <AddaHowItPlays how={page.howItPlays} />
            {page.bookStrips[0] && <BookStrip anchorId={REGISTER_ID} facts={stripFacts} {...page.bookStrips[0]} />}
            <AddaTakeaways items={page.takeaways} />
            {page.bookStrips[1] && <BookStrip anchorId={REGISTER_ID} facts={stripFacts} {...page.bookStrips[1]} />}
            <AddaWhoFor whoFor={page.whoFor} />
            <FoldMotion><FoundersJoining preview={Boolean(previewRoutes)} /></FoldMotion>
          </div>

          <div className="mx-auto flex max-w-5xl flex-col gap-20 px-4 pb-14 sm:gap-28 sm:pb-20 lg:px-6">
            {/* ── Book: the founder pass ───────────────────────────────── */}
            <section aria-labelledby="adda-book" className="mx-auto w-full max-w-2xl">
              <Reveal>
                <Eyebrow id="adda-book">Book your seat</Eyebrow>
                <p className="mt-3 text-lg text-[var(--h-text-sub)]">
                  {day}{hours ? `, ${hours}` : ""} at {event.venueName ?? event.city}. Teams are made in the room.
                </p>
              </Reveal>
              <div className="mt-6">
                <AddaRegistration event={event} api={api} anchorId={REGISTER_ID} includes={page.seatIncludes} barNote={`Founder pass · ${dayShort}`} previewRoutes={previewRoutes} />
              </div>
            </section>

            <div className="mx-auto flex w-full max-w-3xl flex-col gap-10">
              <HostedGoodToKnow groups={hosted.goodToKnow} subtitle="Everything you need for Sunday." />
              {!event.isOnline && event.venueName && (
                <HostedWhere venueName={event.venueName} address={event.venueAddress} city={event.city} />
              )}
              <HostedTerms terms={hosted.terms} refundPolicy={hosted.refundPolicy} />
              {!previewRoutes && <HostedPageActions id={event.id} title={event.title} startAt={event.startAt} />}
            </div>
          </div>

          {!previewRoutes && <div className="mx-auto max-w-5xl px-4 pb-12 lg:px-6">
            <AlertsBanner categoryHint="hosted events" />
          </div>}
        </main>
      </HostedThemeClass>
    </HostedSeatStatsProvider>
  );
}
