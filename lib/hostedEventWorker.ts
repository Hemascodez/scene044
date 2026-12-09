import { query } from "@/lib/db";
import { recoverEventRegistration } from "@/lib/eventRegistrations";
import {
  drainEventNotifications,
  eventNotificationsEnabled,
} from "@/lib/eventNotifications";

declare global {
  var __hostedEventTimer: ReturnType<typeof setInterval> | undefined;
}

/** Rotate bounded batches, so abandoned orders cannot block newer paid guests. */
export async function reconcilePendingHostedPayments() {
  const { rows } = await query<{ id: number; order_id: string }>(`
    UPDATE event_registrations r SET updated_at=now()
    FROM (SELECT id FROM event_registrations
      WHERE status='pending' AND order_id IS NOT NULL AND created_at>now()-interval '7 days'
      ORDER BY updated_at,id LIMIT 20 FOR UPDATE SKIP LOCKED) pending
    WHERE r.id=pending.id RETURNING r.id,r.order_id`);
  for (const row of rows) {
    try {
      await recoverEventRegistration(row);
    } catch {
      /* Retain pending; the next batch, browser or webhook can retry safely. */
    }
  }
}

export function startHostedEventWorker() {
  const reconcile =
    process.env.HOSTED_EVENT_PAYMENT_RECONCILIATION_ENABLED === "true";
  if (
    globalThis.__hostedEventTimer ||
    (!reconcile && !eventNotificationsEnabled())
  )
    return;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      if (reconcile) await reconcilePendingHostedPayments();
      await drainEventNotifications();
    } catch (error) {
      console.error(
        "Hosted event worker deferred",
        error instanceof Error ? error.name : "Unknown",
      );
    } finally {
      busy = false;
    }
  };
  globalThis.__hostedEventTimer = setInterval(() => {
    void tick();
  }, 60_000);
  globalThis.__hostedEventTimer.unref();
  void tick();
}
