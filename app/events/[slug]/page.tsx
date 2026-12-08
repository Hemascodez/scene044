import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cache } from "react";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { eventTicketLocation, validEventTicketToken } from "@/lib/eventTicketLocation";
import { getPublicEventById } from "@/lib/events";
import { formatSceneDateLong, formatSceneTime, relativeChecked } from "@/lib/client/istTime";
import {
  audienceTagsFor,
  deriveSceneStatus,
  eventShortIntro,
  eventSummaryBullets,
  glanceFactsFor,
  posterFor,
} from "@/lib/client/sceneEvent";
import { getFieldCardForCategory } from "@/lib/fieldCards";
import {
  eventBreadcrumbStructuredData,
  eventIdFromSlug,
  eventImageUrl,
  eventPath,
  eventSeoDescription,
  eventSeoTitle,
  eventSlug,
  eventStructuredData,
  serializeJsonLd,
} from "@/lib/seo";
import { AlertsBanner } from "@/components/scene/AlertsBanner";
import { EventGlance } from "@/components/scene/EventGlance";
import { EventPageScrollReset } from "@/components/scene/EventPageScrollReset";
import { EventPageActions } from "@/components/scene/EventPageActions";
import { EventPosterImage } from "@/components/scene/EventPosterImage";
import { HostedEventView } from "@/components/scene/hosted/HostedEventView";
import { AddaEventView } from "@/components/scene/hosted/adda/AddaEventView";
import { addaPageFor } from "@/lib/addaEvents";
import { VenueAuthBridge } from "@/components/scene/hosted/hostedAuth";
import { EventPageAuth } from "@/components/scene/EventPageAuth";
import { SceneFooter } from "@/components/scene/SceneHero";
import { StatusBadge } from "@/components/scene/ui";
import { cityHubForEvent, cityHubPath } from '@/lib/cityEvents';

export const dynamic = "force-dynamic";

interface EventPageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ticket?:string}>;
}

// Metadata and page rendering ask for the same row. React's request cache keeps
// that to one database query per render.
const getEvent = cache(getPublicEventById);

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  const { slug } = await params;
  const id = eventIdFromSlug(slug);
  const event = id === null ? null : await getEvent(id);
  if (!event) {
    return {
      title: "Event not found — SCENE",
      robots: { index: false, follow: false },
    };
  }

  const title = eventSeoTitle(event);
  const description = eventSeoDescription(event);
  const canonical = eventPath(event);
  const image = eventImageUrl(event);
  return {
    title,
    description,
    ...(event.hosted ? {referrer:'no-referrer' as const} : {}),
    alternates: { canonical },
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: canonical,
      siteName: "SCENE",
      title,
      description,
      images: [{ url: image, alt: event.posterImageUrl ? `Poster for ${event.title}` : 'SCENE event discovery' }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function EventPage({ params,searchParams }: EventPageProps) {
  const { slug } = await params;
  const id = eventIdFromSlug(slug);
  if (id === null) notFound();

  const event = await getEvent(id);
  if (!event) notFound();
  const ticket = (await searchParams)?.ticket;
  // Keep already-delivered WhatsApp links working, without displaying a ticket inline.
  if (event.hosted && validEventTicketToken(ticket)) redirect(eventTicketLocation(event, ticket));
  if (slug !== eventSlug(event)) {
    const ticket=(await searchParams)?.ticket;
    permanentRedirect(eventPath(event)+(event.hosted && typeof ticket==='string' && /^[a-f0-9]{64}$/.test(ticket) ? `?ticket=${ticket}` : ''));
  }

  const field = getFieldCardForCategory(event.category);
  const fieldName = field?.label ?? event.category;
  const fieldHref = field ? `/category/${field.key}` : "/";
  const cityHub = cityHubForEvent(event);
  const poster = posterFor(event);
  const status = deriveSceneStatus(event);
  const audienceTags = audienceTagsFor(event);
  // Prefer the purpose-written gist. Events predating that field (and
  // curator-added ones, which skip the editorial pass) fall back to the first
  // useful sentence of the story so the block is never empty.
  const glanceGist = event.gist ?? eventShortIntro(event);
  const facts = glanceFactsFor(event);
  const bullets = eventSummaryBullets(event);
  const heroByline = event.organizerName ?? (event.isOnline ? "Online event" : (event.venueName ?? event.city));
  const jsonLd = [eventBreadcrumbStructuredData(event), eventStructuredData(event)].filter(Boolean);

  if (event.hosted) {
    return (
      <div className="min-h-full">
        <EventPageScrollReset />
        {jsonLd.map((data, index) => (
          <script
            key={index}
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
          />
        ))}
        <EventPageAuth>
        <div className="venue-surface hosted-root">
            <VenueAuthBridge>
              {(() => {
                const hostedEvent = { ...event, hosted: event.hosted };
                // Madras Adda editions get their own design on the same booking flow.
                const addaPage = addaPageFor(hostedEvent);
                return addaPage
                  ? <AddaEventView event={hostedEvent} page={addaPage} api="http" />
                  : <HostedEventView event={hostedEvent} api="http" />;
              })()}
            </VenueAuthBridge>
        </div>
        {cityHub && <nav aria-label="More events in this city" className="mx-auto max-w-5xl px-4 py-4 lg:px-6"><Link href={cityHubPath(cityHub)} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4 hover:text-primary-ink">More events in {cityHub.city} →</Link></nav>}
        <SceneFooter />
        </EventPageAuth>
      </div>
    );
  }

  return (
    <div className="min-h-full">
      <EventPageScrollReset />
      {jsonLd.map((data, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
        />
      ))}

      <EventPageAuth>

      <main>
        <section className="border-b-2 border-foreground bg-foreground text-background">
          <div className="mx-auto max-w-5xl px-4 py-6 lg:px-6 lg:py-8">
            <nav aria-label="Breadcrumb" className="font-mono text-[10px] uppercase tracking-[0.14em] text-background/60">
              <Link href="/" className="hover:text-primary">Events</Link>
              <span aria-hidden> / </span>
              <Link href={cityHub ? cityHubPath(cityHub) : fieldHref} className="hover:text-primary">{cityHub ? `${cityHub.city} events` : fieldName}</Link>
            </nav>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="bg-primary px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-primary-foreground">
                {fieldName}
              </span>
                <StatusBadge status={status} />
                {event.isPromoted && (
                  <span className="bg-primary-ink px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-white">
                    Promoted
                  </span>
                )}
              {event.priceType === "free" && (
                <span
                  className="bg-signal-ink px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-white"
                >
                  Free
                </span>
              )}
              {event.priceType === "paid" && (
                <span className="border border-background/50 px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-background">
                  {event.priceNote ?? "Paid"}
                </span>
              )}
            </div>
            <h1 className="mt-3 max-w-4xl font-display text-3xl font-black leading-[0.98] tracking-tighter sm:text-4xl lg:text-5xl">
              {event.title}
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-background/75">
              {event.startAt ? (
                <time dateTime={new Date(event.startAt).toISOString()}>
                  {formatSceneDateLong(event.startAt)} · {formatSceneTime(event.startAt)} IST
                </time>
              ) : (
                "Date not announced"
              )}
              <span aria-hidden> · </span>
              {heroByline}
            </p>
            {audienceTags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2" aria-label="Who this event is for">
                {audienceTags.map((tag) => (
                  <span
                    key={tag.label}
                    className="border border-background/35 px-2 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-background/85"
                  >
                    #{tag.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        <div className="mx-auto max-w-5xl px-4 pt-8 lg:px-6 lg:pt-10">
          <div className="relative flex min-h-48 items-center justify-center overflow-hidden border-2 border-foreground bg-muted shadow-[6px_6px_0_0_var(--color-foreground)]">
            <EventPosterImage
              src={poster.src}
              alt={poster.isStock ? "" : `Poster for ${event.title}`}
              aria-hidden={poster.isStock || undefined}
              fetchPriority="high"
            />
            {poster.isStock && (
              <span className="absolute bottom-0 right-0 m-2 bg-foreground/85 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-background">
                Scene image · not the official poster
              </span>
            )}
          </div>
        </div>

        <article className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-9 lg:px-6 lg:py-12">
          <div className="min-w-0">
            {status === "cancelled" && (
              <Notice tone="bad" flush>This event has been cancelled by the organizer.</Notice>
            )}
            {status === "postponed" && (
              <Notice flush>This event was postponed. Confirm the latest date on the original source.</Notice>
            )}
            {status === "expired" && (
              <Notice flush>This event has ended. Browse the related field for upcoming events.</Notice>
            )}

            <EventGlance
              gist={glanceGist}
              facts={facts}
              bullets={bullets}
              className={status === "confirmed" ? "" : "mt-7"}
            />

            {event.registrationNote && (
              <p className="mt-6 border-l-4 border-warn-ink bg-secondary px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-warn-ink">
                Registration: {event.registrationNote}
              </p>
            )}
          </div>

          <div className="min-w-0">
            <div className="scene-rise-tight border-2 border-foreground bg-secondary p-4 shadow-[5px_5px_0_0_var(--color-foreground)]">
              <EventPageActions id={event.id} title={event.title} startAt={event.startAt} />
            </div>

            {/*
              Provenance and freshness, kept after the actions rather than
              dropped with the old details card. Everything else that card held
              is now either in the hero or the glance, but these two are not
              repeated anywhere — and "original source always shown" plus a
              visible last-checked date is the promise the whole feed rests on.
            */}
            <p className="mt-3 font-mono text-[10px] uppercase leading-relaxed tracking-[0.1em] text-muted-foreground">
              Source: {event.primarySourceDomain}
              {event.otherSourceDomains.length > 0 && ` · also on ${event.otherSourceDomains.join(", ")}`}
              <span aria-hidden> · </span>
              {event.lastVerifiedAt
                ? `Checked ${relativeChecked(event.lastVerifiedAt)} by SCENE`
                : "Not re-checked since discovery"}
            </p>

            <Link
              href={fieldHref}
              className="mt-6 flex items-center justify-between border-2 border-foreground bg-card px-4 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors hover:bg-foreground hover:text-background active:translate-y-0.5"
            >
              More {fieldName} <span aria-hidden>→</span>
            </Link>
          </div>
        </article>

        <div className="mx-auto max-w-5xl px-4 pb-12 lg:px-6">
          <AlertsBanner categoryHint={fieldName} />
        </div>
      </main>

      <SceneFooter />
      </EventPageAuth>
    </div>
  );
}

function Notice({
  children,
  tone = "warn",
  flush = false,
}: {
  children: ReactNode;
  tone?: "warn" | "bad";
  flush?: boolean;
}) {
  return (
    <div className={`${flush ? "" : "mt-7"} border-l-4 px-4 py-3 text-sm ${tone === "bad" ? "border-primary-ink bg-primary/10" : "border-warn-ink bg-warn/10"}`}>
      {children}
    </div>
  );
}
