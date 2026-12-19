import { getISTParts } from '@/lib/client/istTime';

/** The organiser's closing announcement belongs only to this edition. */
export function chapterBookingNotice(event: { id: number; startAt: string | Date | null; endAt: string | Date | null }, now = new Date()) {
  // PostgreSQL supplies Date values during SSR; browser props may use ISO text.
  const start = event.startAt ? new Date(event.startAt).getTime() : NaN;
  const end = event.endAt ? new Date(event.endAt).getTime() : NaN;
  if (event.id !== 341 || start !== Date.parse('2026-12-20T05:30:00Z')
    || !Number.isFinite(end) || end <= now.getTime()) return null;
  const today = getISTParts(now);
  const eventDay = getISTParts(new Date(start));
  const days = (Date.UTC(eventDay.year, eventDay.month - 1, eventDay.day) - Date.UTC(today.year, today.month - 1, today.day)) / 86_400_000;
  return {
    title: 'Online bookings are now closed!',
    enquiry: `Still hoping to join us ${days === 1 ? 'tomorrow' : days === 0 ? 'today' : 'for this session'}?`,
    handle: '@chapter.lounge',
    instagramUrl: 'https://www.instagram.com/chapter.lounge/',
    closing: "We'd be happy to hear from you!",
  };
}
