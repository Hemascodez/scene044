import type { MetadataRoute } from "next";
import { FIELD_CARDS } from "@/lib/fieldCards";
import { getPublicEventSitemapEntries } from "@/lib/events";
import { absoluteUrl, eventPath, venuePath, SITE_URL as BASE_URL } from "@/lib/seo";
import { listPublicVenues } from "@/lib/venueCatalog";
import { escapeSitemapUrls } from "@/lib/sitemapXml";
import { EVENT_COLLECTIONS, eventCollectionPath } from '@/lib/eventDiscovery';
import { getCityHubEvents } from '@/lib/cityEventData';
import { cityHubSitemapEntries } from '@/lib/cityEventSeo';
import { venueMarketplaceEnabled } from '@/lib/venueMarketplace';

export const dynamic = "force-dynamic";

function validDate(value: string): Date | undefined {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let events: Awaited<ReturnType<typeof getPublicEventSitemapEntries>> = [];
  try {
    events = await getPublicEventSitemapEntries();
  } catch (err) {
    // Keep the sitemap reachable during a transient database outage. Static
    // discovery pages remain useful and event URLs return on the next request.
    console.error("sitemap: failed to load event URLs", err);
  }

  let venues: Awaited<ReturnType<typeof listPublicVenues>> = [];
  try {
    if (venueMarketplaceEnabled()) venues = await listPublicVenues();
  } catch (err) {
    console.error("sitemap: failed to load venue URLs", err);
  }

  let cityHubs: MetadataRoute.Sitemap = [];
  try {
    cityHubs = cityHubSitemapEntries(await getCityHubEvents());
  } catch (err) {
    console.error('sitemap: failed to load city hubs', err);
  }

  const latestSiteUpdate = events
    .map((event) => validDate(event.updatedAt))
    .filter((date): date is Date => !!date)
    .sort((a, b) => b.getTime() - a.getTime())[0];

  return escapeSitemapUrls([
    ...cityHubs,
    {
      url: BASE_URL,
      ...(latestSiteUpdate ? { lastModified: latestSiteUpdate } : {}),
      changeFrequency: "daily",
      priority: 1,
    },
    ...(venueMarketplaceEnabled() ? [{
      url: `${BASE_URL}/venues`,
      changeFrequency: "weekly" as const,
      priority: 0.9,
    }] : []),
    ...EVENT_COLLECTIONS.map(collection => ({
      url: absoluteUrl(eventCollectionPath(collection)),
      changeFrequency: 'daily' as const,
      priority: 0.8,
    })),
    ...["privacy", "terms", "account/delete"].map((path) => ({
      url: `${BASE_URL}/${path}`,
      changeFrequency: "yearly" as const,
      priority: 0.2,
    })),
    ...venues
      .filter((venue) => venue.status === "live")
      .map((venue) => ({
        url: absoluteUrl(venuePath(venue)),
        changeFrequency: "weekly" as const,
        priority: 0.8,
        ...(venue.photos.length ? { images: venue.photos.map((photo) => absoluteUrl(photo)) } : {}),
      })),
    ...FIELD_CARDS.map((card) => {
      const lastModified = events
        .filter((event) => card.categories.includes(event.category))
        .map((event) => validDate(event.updatedAt))
        .filter((date): date is Date => !!date)
        .sort((a, b) => b.getTime() - a.getTime())[0];
      return {
        url: `${BASE_URL}/category/${card.key}`,
        ...(lastModified ? { lastModified } : {}),
        changeFrequency: "daily" as const,
        priority: 0.8,
      };
    }),
    ...events.map((event) => ({
      url: absoluteUrl(eventPath(event)),
      ...(validDate(event.updatedAt) ? { lastModified: validDate(event.updatedAt) } : {}),
      changeFrequency: "weekly" as const,
      priority: 0.7,
      ...(event.posterImageUrl ? { images: [absoluteUrl(event.posterImageUrl)] } : {}),
    })),
  ]);
}
