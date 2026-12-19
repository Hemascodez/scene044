import { getISTParts } from '@/lib/client/istTime';

/** The organiser's closing announcement belongs only to this edition. */
export function chapterBookingNotice(event: { id: number; startAt: string | null; endAt: string | null }, now = new Date()) {
  if (event.id !== 341 || event.startAt !== '2026-12-20T05:30:00.000Z'
    || !event.endAt || Date.parse(event.endAt) <= now.getTime()) return null;
  const today = getISTParts(now);
  const eventDay = getISTParts(new Date(event.startAt));
  const days = (Date.UTC(eventDay.year, eventDay.month - 1, eventDay.day) - Date.UTC(today.year, today.month - 1, today.day)) / 86_400_000;
  return {
    title: 'Online bookings are now closed!',
    enquiry: `Still hoping to join us ${days === 1 ? 'tomorrow' : days === 0 ? 'today' : 'for this session'}?`,
    handle: '@chapter.lounge',
    instagramUrl: 'https://www.instagram.com/chapter.lounge/',
    closing: "We'd be happy to hear from you!",
  };
}
