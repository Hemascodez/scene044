import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { getPublicEventById, type PublicEvent } from "@/lib/events";
import { eventPath, homeEventStructuredData, serializeJsonLd, websiteStructuredData, SITE_SHARE_IMAGE } from "@/lib/seo";
import { SceneApp } from "@/components/scene/SceneApp";
import { EVENTS_SEARCH_DESCRIPTION, EVENTS_SEARCH_TITLE, eventsForCollection, getEventCollection } from '@/lib/eventDiscovery';
import { normalizeEventCity } from '@/lib/eventLocations';
import { getCityHubEvents } from '@/lib/cityEventData';
import { activeCityHubs } from '@/lib/cityEvents';

export const dynamic = "force-dynamic";

interface HomeProps {
  searchParams: Promise<{ event?: string; tab?: string; city?: string }>;
}

function parseDeepLinkEventId(eventParam: string | undefined): number | null {
  if (typeof eventParam !== "string" || !/^\d+$/.test(eventParam)) return null;
  const id = Number(eventParam);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

const HOME_TITLE = EVENTS_SEARCH_TITLE;
const HOME_DESCRIPTION = EVENTS_SEARCH_DESCRIPTION;

export const metadata: Metadata = {
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/",
    siteName: "SCENE",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: [{ url: SITE_SHARE_IMAGE, width: 1200, height: 630, alt: "SCENE — events in Chennai and across India" }],
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: [SITE_SHARE_IMAGE],
  },
};

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  const deepLinkEventId = parseDeepLinkEventId(params.event);

  // Preserve every previously shared `/?event=123` link while consolidating
  // it into the event's permanent, descriptive canonical URL.
  if (deepLinkEventId !== null) {
    let linkedEvent = null;
    try {
      linkedEvent = await getPublicEventById(deepLinkEventId);
    } catch (err) {
      console.error(`Home: failed to resolve legacy event link ${deepLinkEventId}`, err);
    }
    if (linkedEvent) permanentRedirect(eventPath(linkedEvent));
  }

  // Read public listings in-process, with location/update facts for city links.
  // Every section on this page reads the same event snapshot.
  let events: PublicEvent[] = [];
  let fetchFailed = false;
  try {
    events = await getCityHubEvents();
  } catch (err) {
    console.error("Home: failed to load public events", err);
    fetchFailed = true;
  }

  const now = new Date();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteStructuredData()) }}
      />
      {!fetchFailed && <script type="application/ld+json" dangerouslySetInnerHTML={{
        __html: serializeJsonLd(homeEventStructuredData(eventsForCollection(events, getEventCollection('this-week')!, now))),
      }} />}
      <SceneApp events={events} fetchFailed={fetchFailed} initialFeedTab={params.tab} initialCity={normalizeEventCity(params.city)} cityHubs={activeCityHubs(events, now)} initialNow={now.toISOString()} />
    </>
  );
}
