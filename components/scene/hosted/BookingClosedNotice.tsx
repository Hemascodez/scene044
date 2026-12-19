import type { chapterBookingNotice } from '@/lib/chapterBookingNotice';

export function BookingClosedNotice({ notice }: { notice: NonNullable<ReturnType<typeof chapterBookingNotice>> }) {
  return <div className="border-2 border-[var(--h-line-strong)] bg-card p-5 sm:p-7">
    <h3 className="font-display text-2xl font-bold leading-tight text-[var(--h-ink)] sm:text-3xl">{notice.title}</h3>
    <p className="mt-4 text-base leading-7">{notice.enquiry} You can DM us on Instagram{' '}
      <a href={notice.instagramUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--h-ink)] underline underline-offset-4">{notice.handle}<span className="sr-only"> (opens in a new tab)</span></a>{' '}
      for last-minute enquiries.</p>
    <p className="mt-3 text-base leading-7">{notice.closing}</p>
    <a href={notice.instagramUrl} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex min-h-12 w-full items-center justify-center border border-[var(--h-ink)] bg-[var(--h-ink)] px-5 py-3 text-center text-base font-semibold text-[var(--h-on-ink)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--h-accent)] sm:w-auto">Message {notice.handle} on Instagram<span className="sr-only"> (opens in a new tab)</span></a>
  </div>;
}
