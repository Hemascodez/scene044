"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { POSTER_RUNWAY, runwayBlocks, type RunwayBlock } from "@/lib/client/runway";
import type { HostedPreviewRoutes } from "@/lib/addaReview";
import { formatRupees, seatProgress, type HostedEventDetail, type HostedEventInfo } from "@/lib/hostedEvents";
import { HostedRegistration, type HostedPassSlot } from "@/components/scene/hosted/HostedRegistration";
import { useHostedSeatStats } from "@/components/scene/hosted/HostedSeatStats";
import { REGISTER_OPEN_EVENT } from "@/components/scene/hosted/RegisterBar";
import { PassFooter, SwipeToPay } from "@/components/scene/hosted/ReaderPass";
import styles from "./AddaEvent.module.css";
import "./adda-illustrations.css";

/*
 * Client pieces of the Madras Adda event page. Motion is restrained and
 * carries meaning (runway draining, the stamp landing); it animates colour on
 * twelve small blocks and transform/opacity elsewhere, and under reduced motion
 * everything renders in its final state.
 */

const EASE = [0.22, 1, 0.36, 1] as const;

const BLOCK_CLASS: Record<RunwayBlock, string> = {
  full: styles.full,
  low: styles.low,
  spent: styles.spent,
  end: styles.end,
};

function Blocks({ blocks, size = "lg" }: { blocks: RunwayBlock[]; size?: "lg" | "sm" }) {
  return (
    <div className={`${styles.runway} ${size === "sm" ? styles.runwaySm : ""}`} aria-hidden="true">
      {blocks.map((block, i) => (
        <span key={i} className={`${styles.block} ${BLOCK_CLASS[block]}`} />
      ))}
    </div>
  );
}

/**
 * The hero's "Your runway": starts full, then burns down to the poster's state
 * (seven left, two fading, two gone) and stops one breath short of red.
 */
export function HeroRunway() {
  const reduce = useReducedMotion();
  const [burned, setBurned] = useState<RunwayBlock[]>(() => runwayBlocks(11, 11));
  const [started, setStarted] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);
  // Reduced motion is only known after hydration, so it decides what is drawn, not the initial state.
  const blocks = reduce ? POSTER_RUNWAY : burned;

  function burn() {
    if (started || reduce) return;
    setStarted(true);
    // 11 → 9 left, one block at a time, so the eye follows the money going.
    [10, 9].forEach((left, step) => {
      timers.current.push(window.setTimeout(() => setBurned(runwayBlocks(left, 11)), 650 + step * 520));
    });
  }

  return (
    <motion.div onViewportEnter={burn} viewport={{ once: true, amount: 0.6 }}>
      <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[var(--h-accent)]">Your runway</p>
      <div className="mt-3">
        <Blocks blocks={blocks} />
      </div>
      <div className="mt-3 flex justify-between text-sm font-semibold uppercase tracking-[0.2em]">
        <span className="text-[var(--h-text-sub)]">Day 1</span>
        <span className="text-[var(--h-text-bad)]">Money runs out</span>
      </div>
    </motion.div>
  );
}

/** Fade-and-rise once on scroll. Static under reduced motion. */
export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.5, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

/** Hero CTA: scrolls to the founder pass and opens the booking flow, like the phone bar. */
export function BookSeatButton({ anchorId, className = "" }: { anchorId: string; className?: string }) {
  const { hosted } = useHostedSeatStats();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        document.getElementById(anchorId)?.scrollIntoView({ behavior: "smooth", block: "start" });
        window.dispatchEvent(new CustomEvent(REGISTER_OPEN_EVENT));
      }}
    >
      {/* One text run: the button is a flex box, which would drop spaces between separate pieces. */}
      <span>Book your seat <span aria-hidden="true">·</span> {formatRupees(hosted.pricePaise)}</span>
    </button>
  );
}

/** Live seats line for the hero. Never claims scarcity the count doesn't show. */
export function HeroSeats() {
  const { hosted } = useHostedSeatStats();
  const { left, capacity } = seatProgress(hosted);
  const text =
    hosted.registrationState === "closed" ? "Booking opens soon"
    : left === 0 || hosted.registrationState === "sold_out" ? "Every seat is taken"
    : left <= 10 ? `Only ${left} ${left === 1 ? "seat" : "seats"} left`
    : `Limited seats · ${capacity} founders`;
  return (
    <span aria-live="polite" className="text-sm font-semibold uppercase tracking-[0.22em] text-[var(--h-text-sub)]">
      {text}
    </span>
  );
}

/**
 * The founder pass: the page's Reader pass, for founders. The seat bar is the
 * poster's runway: each booking burns a block, red is a full room.
 */
export function FounderPass({ hosted, onSwipe, includes = [] }: { hosted: HostedEventInfo; onSwipe: () => void; includes?: readonly string[] }) {
  const price = formatRupees(hosted.pricePaise);
  const seats = seatProgress(hosted);
  return (
    <div className={`${styles.panel} ${styles.passPanel} relative overflow-hidden p-5 sm:p-7`}>
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-md border border-[var(--h-rule-strong)] px-3 py-1.5 text-sm font-semibold uppercase tracking-[0.2em]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--h-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 9a2 2 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 1 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z" />
              <path d="M14 5v14" strokeDasharray="2 3" />
            </svg>
            Founder pass
          </span>
          <span className="rounded-md bg-[var(--h-accent-soft)] px-3 py-1.5 text-sm font-semibold uppercase tracking-[0.18em] text-[var(--h-accent)]">
            {seats.left <= 10 ? `Only ${seats.left} ${seats.left === 1 ? "seat" : "seats"} left` : `${seats.left} seats left`}
          </span>
        </div>

        <div className="mt-6 flex items-baseline gap-3">
          <span className="text-[56px] font-bold leading-none tracking-[-0.04em] text-white sm:text-[72px]">{price}</span>
          <span className="text-base text-[var(--h-text-soft)]">per founder</span>
        </div>

        <div
          className="mt-6"
          role="progressbar"
          aria-label="Seats left"
          aria-valuemin={0}
          aria-valuemax={seats.capacity}
          aria-valuenow={seats.left}
          aria-valuetext={`${seats.left} of ${seats.capacity} seats left`}
        >
          <Blocks blocks={runwayBlocks(seats.left, seats.capacity)} />
          <div className="mt-3 flex justify-between text-sm font-semibold uppercase tracking-[0.18em]">
            <span className="text-[var(--h-text-sub)]">{seats.booked} {seats.booked === 1 ? "founder" : "founders"} in</span>
            <span className="text-[var(--h-text-bad)]">Room full</span>
          </div>
        </div>

        {includes.length > 0 && (
          <div className="mt-6 border-t border-dashed border-[var(--h-rule-strong)] pt-5">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--h-accent)]">Your seat includes</p>
            <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {includes.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-base leading-snug text-[var(--h-text-sub)]">
                  <svg className="mt-[3px] shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--h-accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6 border-t border-dashed border-[var(--h-rule-strong)]" />
        <div className="mt-6">
          <SwipeToPay label={`Swipe to book · ${price}`} ariaLabel={`Swipe right, or press Enter, to book a founder pass for ${price}`} onComplete={onSwipe} />
        </div>
        <PassFooter />
        {/* Said here, before paying, not only in the terms. */}
        <p className="mt-2 text-sm leading-5 text-[var(--h-text-soft)]">{hosted.refundPolicy}</p>
      </div>
    </div>
  );
}

/** The shared booking flow (OTP → Razorpay → ticket), opening on the founder pass. */
export function AddaRegistration({ event, api, anchorId, includes, barNote, previewRoutes }: { event: HostedEventDetail; api: "http" | "mock"; anchorId: string; includes: readonly string[]; barNote: string; previewRoutes?: HostedPreviewRoutes }) {
  const pass = useMemo<HostedPassSlot>(() => ({
    name: "founder pass",
    render: (hosted, onSwipe) => <FounderPass hosted={hosted} onSwipe={onSwipe} includes={includes} />,
    barNote,
    barCta: "Book seat",
  }), [includes, barNote]);
  return <HostedRegistration event={event} api={api} anchorId={anchorId} pass={pass} previewRoutes={previewRoutes} />;
}

/**
 * A booking strip between sections, so someone convinced halfway down can book
 * without scrolling to the end. Same action as the hero button.
 */
export function BookStrip({ anchorId, lead, line, facts }: { anchorId: string; lead: string; line: string; facts: string }) {
  return (
    <aside aria-label="Book a seat" className="adda-card mx-auto flex w-full max-w-[1240px] flex-col gap-5 rounded-[20px] px-6 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8">
      <div className="min-w-0">
        <p className="adda-m m-0 text-sm font-medium uppercase tracking-[0.12em] text-[#FAC775]">{facts}</p>
        <p className="adda-bg m-0 mt-2 text-[clamp(22px,2.4vw,30px)] font-bold leading-[1.2] tracking-[-0.01em] text-white">
          {lead} <span className="text-white/70">{line}</span>
        </p>
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:items-end">
        <BookSeatButton
          anchorId={anchorId}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#FAC775] px-6 text-base font-semibold text-[#141414] transition-colors duration-200 hover:bg-[#ffd99c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FAC775]"
        />
        <HeroSeats />
      </div>
    </aside>
  );
}

/* ── Who's joining: idea bulbs (the owner's design), on live seat counts ── */

const BULB_PATH = "M20 4C10.6 4 4 11 4 19.5c0 6 3.2 10 6.2 13.2 2 2.1 3.3 4.3 3.3 7.3v2h13v-2c0-3 1.3-5.2 3.3-7.3C32.8 29.5 36 25.5 36 19.5 36 11 29.4 4 20 4Z";

function OpenBulb({ next }: { next: boolean }) {
  const stroke = next ? "#B26B12" : "#B9AD98";
  return (
    <svg className="block h-auto w-full overflow-visible" viewBox="0 0 40 60" aria-hidden="true">
      <path d={BULB_PATH} fill={next ? "rgba(250,199,117,0.35)" : "rgba(255,255,255,0.45)"} stroke={stroke} strokeWidth="1.8" strokeDasharray="3.5 3" />
      <rect x="13.5" y="44" width="13" height="9" rx="2" fill="none" stroke={stroke} strokeWidth="1.8" strokeDasharray="3 2.5" />
    </svg>
  );
}

function LitBulb() {
  return (
    <svg className="block h-auto w-full overflow-visible" viewBox="0 0 40 60" aria-hidden="true">
      <path d={BULB_PATH} fill="#FAC775" stroke="#141414" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M11 14c1.4-3 3.6-4.8 6.5-5.6" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16.5 42v-8.5M23.5 42v-8.5M14.5 27c1.8 4 3.7 4 5.5 0s3.7-4 5.5 0" fill="none" stroke="#141414" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="12.5" y="42" width="15" height="5" rx="1.5" fill="#FFFFFF" stroke="#141414" strokeWidth="2" />
      <rect x="12.5" y="47" width="15" height="5" rx="1.5" fill="#FFFFFF" stroke="#141414" strokeWidth="2" />
      <path d="M16 52h8v2.5a4 4 0 0 1-8 0Z" fill="#141414" />
    </svg>
  );
}

/**
 * "Who's joining": one bulb per seat, lit for every founder already registered,
 * the next open seat glowing. The count runs up and the bulbs light in turn
 * when the section scrolls into view; Replay runs it again. Counts are the
 * server's (HostedSeatStats, refreshed every 30 s); LIVE shows only while that
 * refresh is succeeding. Up to 60 bulbs, as in the design.
 */
export function FoundersJoining({ preview = false }: { preview?: boolean }) {
  const { hosted, live } = useHostedSeatStats();
  const reduce = useReducedMotion();
  const n = Math.max(0, hosted.registeredCount);
  const capacity = Math.max(1, hosted.capacity);
  const slots = Math.min(60, Math.max(Math.min(60, capacity), n));
  const lit = Math.min(n, slots);
  const open = Math.max(0, capacity - n);
  const step = lit > 0 ? Math.min(110, 2200 / lit) : 0;
  const [run, setRun] = useState(0);
  const [shown, setShown] = useState(0);
  const animation = useRef<number | null>(null);
  useEffect(() => () => { if (animation.current !== null) cancelAnimationFrame(animation.current); }, []);

  function start() {
    if (animation.current !== null) cancelAnimationFrame(animation.current);
    setRun((r) => r + 1);
    if (reduce || n === 0) { setShown(n); return; }
    const duration = Math.max(500, lit * step + 250);
    const t0 = performance.now();
    setShown(0);
    const tick = () => {
      const p = Math.min(1, (performance.now() - t0) / duration);
      setShown(Math.round(n * p));
      if (p < 1) animation.current = requestAnimationFrame(tick);
    };
    animation.current = requestAnimationFrame(tick);
  }

  // Before it has run once (or with reduced motion), show the real count, never a 0 that isn't true.
  const count = reduce || run === 0 ? n : shown;
  const sentence = n === 0 ? "Nobody has registered yet. Be the first to register." : `${n} ${n === 1 ? "founder" : "founders"} already in. ${open} ${open === 1 ? "seat" : "seats"} open.`;

  return (
    <motion.section
      aria-labelledby="adda-joining"
      onViewportEnter={() => { if (run === 0) start(); }}
      viewport={{ once: true, amount: 0.4 }}
      className="adda-j adda-j-card mx-auto box-border flex w-full max-w-[1240px] flex-col gap-9 rounded-3xl p-[clamp(24px,4.5vw,56px)] text-[#141414] shadow-[0_30px_80px_rgba(0,0,0,0.35)]"
      style={{ fontFamily: "'Inter Variable', Inter, system-ui, sans-serif" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="adda-joining" className="adda-m m-0 whitespace-nowrap text-base font-semibold uppercase tracking-[0.16em]">Who&apos;s joining</h2>
        <div className="flex items-center gap-4">
          {n > 0 && (
            <button type="button" onClick={start} className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[rgba(20,20,20,0.25)] bg-white/60 px-3.5 text-sm font-semibold text-[#141414]">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 3v6h6" /></svg>
              Replay
            </button>
          )}
          {preview ? <span className="adda-m text-sm font-semibold tracking-[0.12em]">SAMPLE SEATS</span> : live && (
            <span className="adda-m inline-flex items-center gap-2 text-base font-semibold tracking-[0.16em]">
              <span className="size-3 rounded-full bg-[#D23B26]" style={{ animation: "adda-j-live 2s ease-in-out infinite" }} />
              LIVE
            </span>
          )}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{sentence}</p>
      <div aria-hidden="true" className="flex flex-wrap items-center gap-x-12 gap-y-3">
        {n > 0 && (
          <span className="adda-bg min-w-[1ch] text-[clamp(110px,12vw,168px)] font-extrabold leading-[0.8] tracking-[-0.05em] tabular-nums [text-shadow:0_14px_30px_rgba(178,107,18,0.18)]">{count}</span>
        )}
        <span className="adda-bg flex flex-col text-[clamp(32px,3.4vw,46px)] font-[750] leading-[1.05] tracking-[-0.02em]">
          <span>{n === 0 ? "Be the first" : n === 1 ? "founder" : "founders"}</span>
          <span className="text-[#B26B12]">{n === 0 ? "to register." : "already in."}</span>
        </span>
      </div>

      {/* One shelf on wider screens; rows of ten on phones so each bulb stays readable. */}
      <div aria-hidden="true" className="hidden sm:block">
        <BulbShelf key={run} from={0} to={slots} lit={lit} open={open} step={step} run={run} reduce={Boolean(reduce)} />
      </div>
      <div aria-hidden="true" className="flex flex-col gap-4 sm:hidden">
        {Array.from({ length: Math.ceil(slots / 10) }, (_, row) => (
          <BulbShelf key={`${run}-${row}`} from={row * 10} to={Math.min(slots, row * 10 + 10)} lit={lit} open={open} step={step} run={run} reduce={Boolean(reduce)} />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 text-[17px] font-medium">
        <span className="inline-flex items-center gap-2.5"><span className="h-5 w-3.5 rounded border-[1.5px] border-[#141414] bg-gradient-to-b from-[#FAC775] to-[#E9A94A]" />{n} registered</span>
        <span className="inline-flex items-center gap-2.5"><span className="h-5 w-3.5 rounded border-[1.5px] border-dashed border-[#A8987C]" />{open === 0 ? "Fully booked" : `${open} ${open === 1 ? "seat" : "seats"} open`}</span>
      </div>
    </motion.section>
  );
}

/** Bulbs `from`–`to` on one shelf. Delays run across shelves, so rows light in reading order. */
function BulbShelf({ from, to, lit, open, step, run, reduce }: { from: number; to: number; lit: number; open: number; step: number; run: number; reduce: boolean }) {
  // Fixed ten-wide rows keep phone bulbs the same size even on a short last row.
  const columns = to - from < 10 && from > 0 ? 10 : to - from;
  return (
    <div className="flex flex-col">
      <div className="flex items-end px-1.5">
        {Array.from({ length: columns }, (_, k) => {
          const i = from + k;
          if (i >= to) return <div key={i} className="min-w-0 flex-1 basis-0 px-[3px]" />;
          const isLit = i < lit && (run > 0 || reduce);
          const latest = i === lit - 1 && run > 0;
          return (
            <div key={i} className="flex min-w-0 flex-1 basis-0 justify-center px-[3px]">
              <div className="relative w-full max-w-[44px]">
                <OpenBulb next={i === lit && open > 0} />
                {isLit && (
                  <div className="absolute inset-0 origin-bottom" style={{ animation: `adda-j-pop 480ms cubic-bezier(.23,1,.32,1) ${Math.round(i * step)}ms both` }}>
                    <LitBulb />
                  </div>
                )}
                {latest && (
                  <svg className="absolute left-0 top-0 h-auto w-full overflow-visible" style={{ transformOrigin: "50% 32%", animation: `adda-j-rays 420ms cubic-bezier(.23,1,.32,1) ${Math.round((lit - 1) * step + 360)}ms both` }} viewBox="0 0 40 60" aria-hidden="true">
                    <g stroke="#B26B12" strokeWidth="2.6" strokeLinecap="round"><path d="M20 -3v-6" /><path d="M35 2.5l4-4" /><path d="M5 2.5l-4-4" /><path d="M41 18h6" /><path d="M-1 18h-6" /></g>
                  </svg>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="h-3 rounded bg-gradient-to-b from-[#2A2A2A] to-[#141414] shadow-[0_8px_16px_rgba(20,20,20,0.18)]" />
    </div>
  );
}
