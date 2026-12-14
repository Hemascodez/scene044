import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import { getPublicEvents, type PublicEvent } from "@/lib/events";
import { FIELD_CARDS, getFieldCardForKeys } from "@/lib/fieldCards";
import { categorySeoDescription, categorySeoHeading, categoryStructuredData, serializeJsonLd, SITE_SHARE_IMAGE } from "@/lib/seo";
import { EventPageAuth } from "@/components/scene/EventPageAuth";
import { SceneFooter, SectionHead } from "@/components/scene/SceneHero";
import { CategoryFeed } from "@/components/scene/CategoryFeed";
import { eventsForCollection } from "@/lib/eventDiscovery";

export const dynamic = "force-dynamic";

interface CategoryPageProps {
  params: Promise<{ key: string }>;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { key } = await params;
  const card = getFieldCardForKeys(key);
  if (!card) return { title: "Field not found — SCENE", robots: { index: false, follow: false } };
  const title = `${categorySeoHeading(card)} | SCENE`;
  const description = categorySeoDescription(card);
  const canonical = `/category/${card.key}`;
  const image = SITE_SHARE_IMAGE;
  return {
    title,
    description,
    alternates: { canonical },
    // Combined-interest links remain useful for readers without creating an
    // indexable page for every permutation of the category filters.
    ...(card.key.includes(',') ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: canonical,
      siteName: "SCENE",
      title,
      description,
      images: [{ url: image, width: 1200, height: 630, alt: 'SCENE — events in Chennai and across India' }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { key } = await params;
  const card = getFieldCardForKeys(key);
  if (!card) notFound();
  // Next may provide a comma as %2C. Comparing the encoded segment to the
  // decoded canonical key would redirect that URL back to itself forever.
  let decodedKey = key;
  try { decodedKey = decodeURIComponent(key); } catch { /* already validated above */ }
  if (decodedKey !== card.key) permanentRedirect(`/category/${card.key}`);
  const shownKeys = new Set(card.key.split(","));

  let events: PublicEvent[] = [];
  const now = new Date();
  try {
    // The crawlable schema and rendered cards must describe the same upcoming events.
    events = eventsForCollection(await getPublicEvents(card.categories), {
      key: card.key, title: card.label, label: card.label, description: '', period: 'upcoming',
    }, now);
  } catch (err) {
    console.error(`CategoryPage(${key}): failed to load events`, err);
    throw err;
  }
  const description = categorySeoDescription(card);

  return (
    <EventPageAuth>
    <div className="min-h-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(categoryStructuredData(card, events)) }}
      />

      <section className="border-b-2 border-foreground bg-foreground text-background">
        <div className="mx-auto max-w-6xl px-4 py-12 lg:px-6 lg:py-16">
          <span className="font-mono text-3xl" aria-hidden>
            {card.mark}
          </span>
          <h1 className="mt-3 font-display text-4xl font-black leading-[0.98] tracking-tighter sm:text-5xl">
            {categorySeoHeading(card)}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-background/80">{description}</p>
        </div>
      </section>

      <main id="feed" className="mx-auto max-w-6xl px-4 py-12 lg:px-6">
        <SectionHead
          kicker="Field feed"
          title="Upcoming in Chennai"
          note="Soonest first · past events hidden"
        />
        <CategoryFeed events={events} fieldLabel={card.label} prefiltered initialNow={now.toISOString()} />

        <nav className="mt-16">
          <SectionHead kicker="Other fields" title="Keep looking" />
          <div className="mt-6 grid grid-cols-2 border-l-2 border-t-2 border-foreground sm:grid-cols-3 lg:grid-cols-4">
            {FIELD_CARDS.filter((c) => !shownKeys.has(c.key)).map((other) => (
              <a
                key={other.key}
                href={`/category/${other.key}`}
                className="group flex flex-col items-start gap-3 border-b-2 border-r-2 border-foreground bg-card p-4 transition-colors hover:bg-foreground hover:text-background"
              >
                <span className="font-mono text-xl" aria-hidden>
                  {other.mark}
                </span>
                <span className="font-display text-sm font-bold leading-tight">{other.label}</span>
              </a>
            ))}
          </div>
        </nav>
      </main>

      <SceneFooter />
    </div>
    </EventPageAuth>
  );
}
