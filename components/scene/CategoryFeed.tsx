"use client";

import { useMemo } from "react";
import Link from "next/link";
import type { PublicEvent } from "@/lib/events";
import { byPromotedThenSoonest, isHiddenFromFeed } from "@/lib/client/sceneEvent";
import { useEventInteractions } from "@/lib/client/useEventInteractions";
import { EventCard } from "@/components/scene/EventCard";
import { ReturnPrompt } from "@/components/scene/ReturnPrompt";
import { AlertsBanner } from "@/components/scene/AlertsBanner";
import { useFeedClock } from '@/lib/client/useFeedClock';

/** Per-field listing. Same card, save and return-prompt behaviour as the home
 *  feed — it shares `useEventInteractions` so the two can't diverge. */
export function CategoryFeed({
  events,
  fieldLabel = null,
  emptyTitle = 'Nothing in this field yet',
  emptyDescription = 'SCENE hasn’t found an upcoming Chennai event here. New ones land as they’re discovered.',
  initialNow,
}: {
  events: PublicEvent[];
  /** FIELD_CARDS label, used to preselect the matching alert interest. */
  fieldLabel?: string | null;
  emptyTitle?: string;
  emptyDescription?: string;
  /** Server chose the date window; the live start-time filter still applies. */
  prefiltered?: boolean;
  initialNow?: string;
}) {
  const now = useFeedClock(events, initialNow);
  const upcoming = useMemo(
    () => events.filter((e) => !isHiddenFromFeed(e, now)).sort(byPromotedThenSoonest),
    [events, now],
  );
  const interactions = useEventInteractions(upcoming);

  return (
    <>
      <AlertsBanner categoryHint={fieldLabel} className="mt-8" />

      {upcoming.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center border-2 border-dashed border-foreground bg-card p-12 text-center">
          <span
            className="font-display text-6xl font-black tracking-tighter text-muted-foreground/30"
            aria-hidden
          >
            SCENE
          </span>
          <h3 className="mt-4 font-display text-xl font-bold">{emptyTitle}</h3>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            {emptyDescription}
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center border-2 border-foreground bg-foreground px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-background transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
          >
            Back to all events →
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
          {upcoming.map((event, i) => (
            <EventCard
              key={event.id}
              event={event}
              index={i}
              saved={interactions.isSaved(event.id)}
              lastViewed={event.id === interactions.lastViewedId}
              onToggleSave={() => interactions.toggleSaved(event.id)}
            />
          ))}
        </div>
      )}

      {interactions.returnEvent && (
        <ReturnPrompt
          event={interactions.returnEvent}
          saved={interactions.isSaved(interactions.returnEvent.id)}
          onSave={() => interactions.toggleSaved(interactions.returnEvent!.id)}
          onClose={interactions.dismissReturnPrompt}
        />
      )}
    </>
  );
}
