import type { PublicEvent } from '@/lib/events';
import type { Category } from '@/lib/types';
import { formatSceneDateLong, getISTParts } from '@/lib/client/istTime';
import { byPromotedThenSoonest, isHiddenFromFeed } from '@/lib/client/sceneEvent';
import { isChennaiDiscoveryEvent } from '@/lib/eventLocations';
import { eventDateRangeNeedsReview } from '@/lib/eventDates';

export const EVENTS_SEARCH_TITLE = 'Events in Chennai | Tech, Arts & Workshops — SCENE';
export const EVENTS_SEARCH_DESCRIPTION = 'Discover events in Chennai this week and beyond: tech meetups, arts, book clubs, startup networking and workshops. See dates, venues, tickets and registration.';

export interface EventCollection {
  key: string;
  title: string;
  label: string;
  description: string;
  period: 'week' | 'weekend' | 'today' | 'upcoming';
  categories?: readonly Category[];
  freeOnly?: boolean;
}

// A small, useful set of permanent destinations, not an indexable URL for
// every possible search/filter combination. They refresh from the live feed.
export const EVENT_COLLECTIONS: readonly EventCollection[] = [
  {
    key: 'upcoming', label: 'Upcoming events', title: 'Upcoming Events in Chennai', period: 'upcoming',
    description: 'Explore upcoming Chennai events across all future weeks: tech meetups, arts, book clubs and workshops. Compare published dates, venues, free entry and paid tickets, then find registration details.',
  },
  {
    key: 'this-week', label: 'Events this week', title: 'Events in Chennai This Week', period: 'week',
    description: 'Explore Chennai events over the next seven days: tech meetups, arts, book clubs, startup networking and workshops. Compare dates, venues and tickets. Register on SCENE for hosted events or follow the organiser’s link.',
  },
  {
    key: 'this-weekend', label: 'Events this weekend', title: 'Events in Chennai This Weekend', period: 'weekend',
    description: 'Plan your Chennai weekend with Saturday and Sunday meetups, arts, reading sessions and workshops. Compare dates, venues and tickets. Register on SCENE for hosted events or follow the organiser’s link.',
  },
  {
    key: 'today', label: 'Events today', title: 'Events in Chennai Today', period: 'today',
    description: 'See Chennai events happening today, from developer and AI meetups to business and design sessions. Times are shown in IST. Check the organiser’s page for the latest registration and entry details.',
  },
  {
    key: 'free', label: 'Free events', title: 'Free Events in Chennai', period: 'upcoming', freeOnly: true,
    description: 'Discover upcoming free events in Chennai, including professional meetups, community sessions and workshops. Only events explicitly listed as free by the source appear here; registration may still be required.',
  },
  {
    key: 'tech-this-week', label: 'Tech events this week', title: 'Tech Events in Chennai This Week', period: 'week',
    categories: ['tech', 'ai', 'data', 'cybersecurity'],
    description: 'Find this week’s Chennai tech events: developer meetups, AI and machine learning sessions, cloud workshops and cybersecurity gatherings. Explore the next seven days and register with the original organiser.',
  },
  {
    key: 'finance-this-week', label: 'Finance events this week', title: 'Finance Events in Chennai This Week', period: 'week', categories: ['finance'],
    description: 'Browse finance and fintech events in Chennai over the next seven days. Find published dates, locations and entry details for upcoming community sessions, workshops and networking events.',
  },
];

export function eventCollectionPath(collection: Pick<EventCollection, 'key'>): string {
  return `/events/chennai/${collection.key}`;
}

export function getEventCollection(key: string): EventCollection | undefined {
  return EVENT_COLLECTIONS.find(collection => collection.key === key);
}

export function eventsForCollection(events: readonly PublicEvent[], collection: EventCollection, now: Date): PublicEvent[] {
  const today = getISTParts(now);
  // On Sunday, this weekend includes today, not the following Saturday.
  const saturdayOffset = today.weekday === 0 ? -1 : 6 - today.weekday;
  const dayMs = 24 * 60 * 60 * 1000;
  const midnight = Date.UTC(today.year, today.month - 1, today.day) - 5.5 * 60 * 60 * 1000;
  const weekendStart = midnight + saturdayOffset * dayMs;
  const windowStart = collection.period === 'weekend' ? Math.max(midnight, weekendStart) : midnight;
  const windowEnd = collection.period === 'weekend' ? weekendStart + 2 * dayMs
    : midnight + (collection.period === 'today' ? 1 : 7) * dayMs;

  return events.filter(event => {
    if (!isChennaiDiscoveryEvent(event)) return false;
    if (isHiddenFromFeed(event, now)) return false;
    if (collection.categories && !collection.categories.includes(event.category)) return false;
    if (collection.freeOnly && event.priceType !== 'free') return false;
    // Finished listings never fill a collection, including cancelled/postponed ones.
    if (event.endAt && Date.parse(event.endAt) <= now.getTime()) return false;
    if (collection.period === 'upcoming') return true;
    if (!event.startAt || !Number.isFinite(Date.parse(event.startAt))) return false;
    const start = Date.parse(event.startAt);
    if (start >= windowEnd) return false;
    if (start >= windowStart) return true;
    // Events that began before the window need a valid published end that
    // overlaps it; never infer a long-running event from an old start alone.
    const end = event.endAt ? Date.parse(event.endAt) : NaN;
    return Number.isFinite(end) && !eventDateRangeNeedsReview(event.startAt, event.endAt)
      && end > windowStart;
  }).sort(byPromotedThenSoonest);
}

export function eventCollectionDateNote(collection: EventCollection, now: Date): string {
  const today = formatSceneDateLong(now.toISOString());
  if (collection.period === 'today') return `${today} · IST`;
  if (collection.period === 'week') {
    const lastDay = new Date(now.getTime() + 6 * 24 * 60 * 60 * 1000);
    return `${today} – ${formatSceneDateLong(lastDay.toISOString())} · IST`;
  }
  return collection.period === 'weekend' ? 'Saturday & Sunday · IST' : 'Upcoming · IST';
}
