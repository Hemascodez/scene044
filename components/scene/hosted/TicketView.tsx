"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ticketQrDataUrl } from "@/lib/client/ticketQr";
import type { Ticket } from "@/lib/client/eventRegistration";
import { downloadEventIcs } from "@/lib/client/ics";
import { formatSceneDate, formatSceneTime } from "@/lib/client/istTime";
import type { PublicEventDetail } from "@/lib/events";
import { formatRupees } from "@/lib/hostedEvents";
import { eventPath } from "@/lib/seo";
import { CalendarIcon, Clock, MapPin, Users } from "@/components/venues/figma/icons";

function hostWhatsappHref(eventTitle: string, ticketCode: string): string | null {
  const digits = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
  if (digits.length < 11 || digits.length > 15) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(`Hi! I can't make it to "${eventTitle}". My ticket is ${ticketCode}.`)}`;
}

const mono = "font-mono text-[10px] font-bold tracking-[0.16em] text-[var(--h-ink-soft)]";
const button = "flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-[14px] px-3 py-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--h-accent)] disabled:opacity-50";

/** The supplied QR Ticket design, with responsive flow layout and a real server-issued QR. */
export function TicketView({ ticket, event, preview = false }: { ticket: Ticket; event: PublicEventDetail; preview?: boolean }) {
  const reduced = useReducedMotion();
  const [qr, setQr] = useState<string | null>(null);
  const [qrError, setQrError] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    // Four-module quiet zone stays unobstructed: decorations must never make the QR unscannable.
    ticketQrDataUrl(ticket.qrValue)
      .then(url => { if (active) { setQr(url); setQrError(false); } })
      .catch(() => { if (active) setQrError(true); });
    return () => { active = false; };
  }, [ticket.qrValue]);

  function addToCalendar() {
    if (preview) { setFeedback('Calendar downloads will be available when registrations open.'); return; }
    if (!event.startAt) return;
    try {
      downloadEventIcs({ eventId: event.id, title: event.title, summary: event.summary, startAt: event.startAt, endAt: event.endAt, isOnline: event.isOnline, venueName: event.venueName, city: event.city, primarySourceDomain: "scene044.in" });
      setFeedback("Calendar file downloaded. Open it to add the event to your calendar.");
    } catch { setFeedback("Couldn't download the calendar file. Please try again."); }
  }
  async function share() {
    if (preview) { setFeedback('Invitations will be available when registrations open.'); return; }
    const url = `${window.location.origin}${eventPath(event)}`;
    const text = `I'm going to ${event.title}${event.startAt ? ` on ${formatSceneDate(event.startAt)}` : ""}. Join me?`;
    if (navigator.share) {
      try { await navigator.share({ title: event.title, text, url }); }
      catch { /* sharing dismissed; never claim success */ }
    } else {
      try { await navigator.clipboard.writeText(url); setCopied(true); setFeedback("Public event link copied. Your private ticket wasn't shared."); }
      catch { window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, "_blank", "noopener,noreferrer"); }
    }
  }
  const hostHref = hostWhatsappHref(event.title, ticket.code);
  if (ticket.status !== "confirmed") return <p role="alert">This ticket was cancelled and is not valid for entry.</p>;
  return <motion.article aria-label={`Confirmed ticket for ${ticket.name}`} initial={{ opacity: 0, y: reduced ? 0 : 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.45 }}
    data-ticket-card=""
    className="relative mx-auto w-full max-w-[390px] rounded-[26px] border border-[var(--h-line)] text-[var(--h-ink)] shadow-[0_40px_70px_-30px_rgba(0,0,0,.75),inset_0_1px_0_rgba(255,255,255,.7)]"
    style={{ background: "linear-gradient(160deg,#fffaf3 0%,#fbefe2 55%,#f6e3cf 100%)" }}>
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[26px]" style={{ background: "radial-gradient(ellipse at 100% 0%,rgba(239,190,110,.42),rgba(239,190,110,0) 55%)" }} />
    <div className="relative px-[22px] pt-[22px]">
      <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold tracking-[0.16em] text-[var(--h-sage)]">
        <motion.span aria-hidden="true" className="size-2 rounded-full bg-[var(--h-sage)] shadow-[0_0_10px_rgba(95,118,66,.7)]" animate={reduced ? {} : { scale: [1, 1.5, 1], opacity: [1, 0.45, 1] }} transition={{ duration: 1.6, repeat: 2 }} /> YOU&apos;RE IN
      </div>
      <h2 className="mt-2.5 font-display text-[30px] font-bold leading-[1.08] tracking-[-0.02em]">See you there,<br /><span className="break-words text-[var(--h-accent-ink)]">{ticket.name.trim().split(/\s+/)[0]}.</span></h2>
      <div className="mt-3.5 flex flex-wrap gap-2 text-xs font-medium text-[var(--h-ink)]">
        {event.startAt && <><Chip><CalendarIcon className="size-[13px] shrink-0 text-[var(--h-accent)]" />{formatSceneDate(event.startAt)}</Chip><Chip><Clock className="size-[13px] shrink-0 text-[var(--h-accent)]" />{formatSceneTime(event.startAt)} IST</Chip></>}
        <Chip><MapPin className="size-[13px] shrink-0 text-[var(--h-accent)]" /><span className="break-words">{event.isOnline ? "Online" : event.venueName ?? event.city}</span></Chip>
      </div>
    </div>
    <div aria-hidden="true" className="relative mt-[22px] h-6">
      <div className="absolute -left-[13px] top-0 size-6 rounded-full border-r border-[var(--h-line)] bg-[var(--h-notch)]" />
      <div className="absolute -right-[13px] top-0 size-6 rounded-full border-l border-[var(--h-line)] bg-[var(--h-notch)]" />
      <div className="absolute inset-x-[22px] top-[11px] border-t-2 border-dashed border-[var(--h-line-strong)]" />
    </div>
    <div className="relative px-[22px] pb-[22px] pt-1">
      <div className="relative mx-auto size-[206px] rounded-[20px] bg-[#fbf6ee] p-3 shadow-[0_0_0_1px_rgba(59,37,22,.14),0_20px_40px_-16px_rgba(154,79,31,.45)]">
        {/* The design's scan accent runs behind, not across, the actual QR modules. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-[20px]">
          {!reduced && <motion.div className="absolute inset-x-0 top-0 h-[46px] border-b-2 border-[var(--h-accent)] bg-[linear-gradient(180deg,transparent,rgba(217,164,92,.4))]" initial={{ y: -46 }} animate={{ y: [-46, 190, -46] }} transition={{ duration: 3.2, ease: "easeInOut" }} />}
        </div>
        {qr ? <img src={qr} alt={`Ticket QR code for ${ticket.name}`} width={182} height={182} className="relative block size-[182px] bg-[#fbf6ee]" /> : <div role="status" className="relative grid size-[182px] place-items-center bg-[#fbf6ee] px-3 text-center text-xs text-[#14110f]">{qrError ? "QR unavailable. Ask the host to enter the ticket code below." : "Preparing your QR…"}</div>}
        <div aria-hidden="true" className="pointer-events-none absolute -left-1.5 -top-1.5 size-[26px] rounded-tl-[10px] border-l-[3px] border-t-[3px] border-[var(--h-accent)]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-1.5 -top-1.5 size-[26px] rounded-tr-[10px] border-r-[3px] border-t-[3px] border-[var(--h-accent)]" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-1.5 -left-1.5 size-[26px] rounded-bl-[10px] border-b-[3px] border-l-[3px] border-[var(--h-accent)]" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-1.5 -right-1.5 size-[26px] rounded-br-[10px] border-b-[3px] border-r-[3px] border-[var(--h-accent)]" />
      </div>
      <div className="mt-5 text-center"><p className={mono}>TICKET</p><p className="mt-1 break-all font-mono text-[clamp(17px,4.8vw,24px)] font-bold tracking-[0.04em] [text-shadow:0_0_24px_rgba(217,164,92,.6)]">{ticket.code}</p></div>
      <dl className="mt-4 grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
        <div className="min-w-0 rounded-[14px] border border-[var(--h-line)] bg-[var(--h-card)] px-3 py-2.5"><dt className={mono}>NAME</dt><dd className="mt-1 break-words text-[15px] font-bold">{ticket.name}</dd></div>
        <div className="min-w-0 rounded-[14px] border border-[var(--h-line)] bg-[var(--h-card)] px-3 py-2.5"><dt className={mono}>WHATSAPP</dt><dd className="mt-1 break-words text-[15px] font-bold">{ticket.phoneMasked}</dd></div>
      </dl>
      {ticket.receipt&&<details className="mt-4 rounded-[14px] border border-[var(--h-line)] bg-[var(--h-card)] p-3">
        <summary className="min-h-11 cursor-pointer text-base font-bold">Payment receipt · {formatRupees(ticket.receipt.amount)}</summary>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between gap-3"><dt>Ticket price</dt><dd>{formatRupees(ticket.receipt.baseAmount)}</dd></div>
          {ticket.receipt.discount>0&&<div className="flex justify-between gap-3"><dt>Discount ({ticket.receipt.couponCode})</dt><dd>−{formatRupees(ticket.receipt.discount)}</dd></div>}
          <div className="flex justify-between gap-3 border-t border-[var(--h-line)] pt-2 text-base font-bold"><dt>Total paid</dt><dd>{formatRupees(ticket.receipt.amount)}</dd></div>
          <div><dt>Payment method</dt><dd>{ticket.receipt.method}</dd></div>
          <div><dt>Paid on</dt><dd>{formatSceneDate(ticket.receipt.paidAt)} · {formatSceneTime(ticket.receipt.paidAt)} IST</dd></div>
          <div><dt>Payment reference</dt><dd className="break-all font-mono">{ticket.receipt.reference}</dd></div>
        </dl>
      </details>}
      <p className="mt-3.5 text-center text-[13px] font-medium leading-relaxed text-[var(--h-ink-soft)]">Show this QR at the door. Your ticket is also saved in {preview ? 'My bookings' : <a href="/bookings" className="text-[var(--h-accent-ink)] underline underline-offset-4">My bookings</a>}.</p>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button type="button" className={`${button} bg-[var(--h-ink)] text-[var(--h-on-ink)] shadow-[0_10px_20px_-10px_rgba(59,37,22,.7)] hover:bg-[var(--h-accent)]`} onClick={addToCalendar} disabled={!event.startAt}><CalendarIcon className="size-4 shrink-0" /><span>Add to calendar</span></button>
        <button type="button" className={`${button} border border-[var(--h-line-strong)] bg-[var(--h-card)] hover:border-[var(--h-accent)]`} onClick={() => void share()}><Users className="size-4 shrink-0" /><span>{copied ? "Link copied" : "Invite a friend"}</span></button>
      </div>
      {feedback && <p role="status" className="mt-3 text-center text-xs leading-relaxed text-[var(--h-ink)]">{feedback}</p>}
      {!preview && hostHref && <a href={hostHref} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 w-full items-center justify-center text-center text-xs text-[var(--h-ink-soft)] underline underline-offset-4">Can&apos;t make it? Message SCENE</a>}
    </div>
  </motion.article>;
}

function Chip({ children }: { children: ReactNode }) {
  return <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--h-line)] bg-[var(--h-card)] px-2.5 py-1.5">{children}</span>;
}
