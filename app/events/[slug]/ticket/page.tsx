import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPublicEventById } from "@/lib/events";
import { eventIdFromSlug, eventPath, eventSlug } from "@/lib/seo";
import { eventTicketLocation, validEventTicketToken } from "@/lib/eventTicketLocation";
import { HostedTicketPage } from "@/components/scene/hosted/HostedTicketPage";
import { EventPageAuth } from "@/components/scene/EventPageAuth";
import { ADDA_THEME_CLASS, addaPageFor } from "@/lib/addaEvents";
// Madras Adda tickets use the poster typography (Poppins); only weights the ticket draws.
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/700.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your event ticket — SCENE", robots: { index: false, follow: false, noarchive: true }, referrer: "no-referrer" };

export default async function TicketPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ticket?: string }> }) {
  const { slug } = await params;
  const id = eventIdFromSlug(slug);
  const event = id === null ? null : await getPublicEventById(id);
  if (!event?.hosted) notFound();
  if (slug !== eventSlug(event)) {
    const token = (await searchParams).ticket;
    redirect(validEventTicketToken(token) ? eventTicketLocation(event, token) : `${eventPath(event)}/ticket`);
  }
  const adda = Boolean(addaPageFor({ ...event, hosted: event.hosted }));
  return <EventPageAuth><HostedTicketPage event={{ ...event, hosted: event.hosted }} themeClass={adda ? ADDA_THEME_CLASS : ""} printer={adda ? "adda" : "poster"} /></EventPageAuth>;
}
