"use client";
import { clearStoredTicketToken } from "@/lib/client/eventRegistration";
/** Resets only the selected sample's browser token. Never touches the server. */
export function HostedPreviewReset({ eventId, returnTo, label = 'Sample data only · Reset registration preview', className = 'min-h-11 w-full border-b border-foreground bg-card px-4 text-xs' }: { eventId: number; returnTo?: string; label?: string; className?: string }) {
  return <button type="button" className={className} onClick={() => { clearStoredTicketToken(eventId); if (returnTo) window.location.assign(returnTo); else window.location.reload(); }}>{label}</button>;
}
