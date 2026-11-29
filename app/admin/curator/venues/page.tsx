import type { Metadata } from "next";
import { VenueCuratorApp } from "@/components/curator/VenueCuratorApp";
import { venueMarketplaceEnabled } from '@/lib/venueMarketplace';

/** Same access model as /admin/curator: proxy.ts gates the whole /admin/*
 *  and /api/admin/* space, so there is no client-side guard here either. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Venue curator — SCENE",
  robots: { index: false, follow: false },
};

export default function VenueCuratorPage() {
  return <>
    {!venueMarketplaceEnabled() && <div className="border-b-2 border-foreground bg-background p-4 text-foreground" role="note"><strong>Venue archive — read-only.</strong> Listings are offline and venue changes, new bookings and messages are disabled. Historical records are preserved. Event hosting remains active.</div>}
    <VenueCuratorApp />
  </>;
}
