import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ADDA_REVIEW_PATH, ADDA_REVIEW_TICKET_PATH } from '@/lib/addaReview';
import { SELL_BEFORE_MONEY_RUNS_OUT } from '@/lib/addaEvents';
import { HostedPreviewReset } from '@/components/scene/hosted/HostedPreviewReset';

export const metadata: Metadata = {
  title: 'Sell Before the Money Runs Out | SCENE',
  description: 'Review the Madras Adda event page design before registration opens.',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
  alternates: { canonical: null },
  openGraph: {
    title: 'Sell Before the Money Runs Out',
    description: 'A startup survival game at Madras Adda · Sunday, 13 December · 4–7pm.',
    url: ADDA_REVIEW_PATH,
    images: [{ url: '/events/madras-adda/2026-12-13/poster.webp', alt: 'Sell Before the Money Runs Out event poster' }],
  },
};

export default function AddaReviewLayout({ children }: { children: ReactNode }) {
  return <>
    {children}
    <footer className="border-t border-white/15 bg-[#171615] px-4 py-6 text-[#FAC775]">
      <nav aria-label="Design previews" className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-2 text-base font-semibold">
        <Link href={ADDA_REVIEW_PATH} className="inline-flex min-h-11 items-center underline underline-offset-4">Event page</Link>
        <a href={`${ADDA_REVIEW_TICKET_PATH}?ticket=mock-existing&new=1`} className="inline-flex min-h-11 items-center underline underline-offset-4">Ticket animation</a>
        <HostedPreviewReset eventId={SELL_BEFORE_MONEY_RUNS_OUT.id} returnTo={ADDA_REVIEW_PATH} label="Reset booking demo" className="inline-flex min-h-11 items-center underline underline-offset-4" />
      </nav>
    </footer>
  </>;
}
