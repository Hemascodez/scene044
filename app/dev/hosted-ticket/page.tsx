import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CHAPTER_LOUNGE_EDITIONS, LATEST_CHAPTER_LOUNGE_EDITION, type HostedEventDetail } from "@/lib/hostedEvents";
import { ADDA_EDITIONS, ADDA_THEME_CLASS } from "@/lib/addaEvents";
import { HostedTicketPage } from "@/components/scene/hosted/HostedTicketPage";
// Madras Adda tickets use the poster typography (Poppins).
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/700.css";
import "@fontsource/ibm-plex-mono/500.css";
export const metadata: Metadata = { title: "Ticket preview — SCENE", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** `&event=<id>` (added by the preview booking flow) opens that event's ticket design. */
export default async function TicketPreview({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const id = Number((await searchParams).event);
  const adda = Object.values(ADDA_EDITIONS).find((edition) => edition.id === id);
  if (adda) {
    const event: HostedEventDetail = adda;
    return <HostedTicketPage event={event} preview themeClass={ADDA_THEME_CLASS} printer="adda" previewHref="/dev/hosted-event?host=adda" />;
  }
  return <HostedTicketPage event={CHAPTER_LOUNGE_EDITIONS[LATEST_CHAPTER_LOUNGE_EDITION]} preview />;
}
