import { query } from "@/lib/db";
import { eventApi } from "@/lib/eventApi";
import { ASSUMED_DURATION_MS } from "@/lib/eventDates";

export const dynamic = "force-dynamic";

/** Public event names/dates only. Never returns approved staff numbers or private drafts. */
export async function GET(request: Request) {
  return eventApi(request, async () => ({
    events: (
      await query(`SELECT e.id,e.title,e.start_at AS "startAt" FROM hosted_events h JOIN events e ON e.id=h.event_id
    WHERE e.status IN ('live','updated','postponed','cancelled')
    AND COALESCE(h.registration_closes_at,e.end_at, e.start_at + ($1::bigint * interval '1 millisecond')) > now()
    AND EXISTS(SELECT 1 FROM event_host_access a WHERE a.event_id=e.id AND a.revoked_at IS NULL)
    ORDER BY e.start_at ASC,e.id ASC`, [ASSUMED_DURATION_MS])
    ).rows,
  }));
}
