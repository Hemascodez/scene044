"use client";

import { useEffect, useId, useState, type PointerEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { toDataURL } from "qrcode";
import type { AddaPageCopy } from "@/lib/addaEvents";
import "./adda-illustrations.css";

/*
 * "Your host" as a dropdown that opens onto the host's digital visiting card,
 * from the owner's "Host — digital visiting card" design: a gold foil front
 * with a passing sheen, an ink back with her public links and a QR code. The
 * card tilts toward a fine pointer and swaps faces at the flip midpoint. Only
 * one face is mounted, including during the animation. Under reduced
 * motion it neither tilts nor animates; the flip is instant.
 */

const sans = "'Inter Variable', Inter, system-ui, sans-serif";
const BULB = "M20 4C10.6 4 4 11 4 19.5c0 6 3.2 10 6.2 13.2 2 2.1 3.3 4.3 3.3 7.3v2h13v-2c0-3 1.3-5.2 3.3-7.3C32.8 29.5 36 25.5 36 19.5 36 11 29.4 4 20 4Z";

function initialsOf(name: string) {
  return name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

function LinkIcon({ kind }: { kind: "linkedin" | "web" }) {
  return kind === "linkedin" ? (
    <svg style={{ width: "2.6cqw", height: "auto", flex: "none" }} viewBox="0 0 24 24" fill="none" stroke="#FAC775" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7" /></svg>
  ) : (
    <svg style={{ width: "2.6cqw", height: "auto", flex: "none" }} viewBox="0 0 24 24" fill="none" stroke="#FAC775" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>
  );
}

function VisitingCard({ host, dateLine }: { host: AddaPageCopy["host"]; dateLine: string }) {
  const reduce = useReducedMotion();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 30, active: false });
  const [flipped, setFlipped] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const linkedin = host.links.find((link) => link.kind === "linkedin") ?? host.links[0];

  useEffect(() => {
    if (!linkedin) return;
    let live = true;
    void toDataURL(linkedin.href, { margin: 1, width: 240, color: { dark: "#141414", light: "#FFFFFF" } }).then((url) => { if (live) setQr(url); });
    return () => { live = false; };
  }, [linkedin]);

  function move(e: PointerEvent<HTMLDivElement>) {
    if (reduce || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    setTilt({ rx: (0.5 - py) * 14, ry: (px - 0.5) * 18 * (flipped ? -1 : 1), gx: px * 100, gy: py * 100, active: true });
  }

  return (
    <div className="adda-hc flex flex-col items-center gap-6">
      <div className="w-full max-w-[600px]" style={{ perspective: 1400 }}>
        <div
          onPointerMove={move}
          onPointerLeave={() => setTilt((t) => ({ ...t, rx: 0, ry: 0, active: false }))}
          style={{ transformStyle: "preserve-3d", transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`, transition: tilt.active ? "transform 120ms ease-out" : "transform 700ms cubic-bezier(.23,1,.32,1)" }}
        >
          <div className="relative w-full" style={{ aspectRatio: "5 / 3" }}>
            {/* One surface at a time: mobile browsers must never composite the
                hidden face's photo, text or QR through the visible face. */}
            <AnimatePresence initial={false} mode="wait">
              <motion.div
                key={flipped ? "back" : "front"}
                data-card-side={flipped ? "back" : "front"}
                className={`adda-hc-face ${flipped ? "adda-hc-ink" : "adda-hc-gold"}`}
                initial={reduce ? false : { rotateY: -90 }}
                animate={{ rotateY: 0 }}
                exit={reduce ? { opacity: 0 } : { rotateY: 90 }}
                transition={{ duration: reduce ? 0 : 0.24, ease: [0.45, 0, 0.55, 1] }}
                style={{ boxShadow: flipped
                  ? "inset 0 0 0 1px rgba(250,199,117,0.45), 0 36px 60px rgba(0,0,0,0.55)"
                  : "inset 0 0 0 1px rgba(255,255,255,0.55), inset 0 -2px 0 rgba(178,107,18,0.35), 0 36px 60px rgba(0,0,0,0.55), 0 0 60px rgba(250,199,117,0.18)" }}
              >
                {flipped ? <>
                  <div className="adda-hc-grain absolute inset-0 opacity-35" />
                  <div className="relative z-[2] box-border flex h-full flex-col justify-between" style={{ padding: "6cqw 6.5cqw" }}>
                    <div className="flex items-start justify-between" style={{ gap: "4cqw" }}>
                      <div className="flex min-w-0 flex-col" style={{ gap: "2.6cqw" }}>
                        <span className="adda-bg adda-hc-foil font-extrabold" style={{ fontSize: "6cqw", lineHeight: 1, letterSpacing: "-0.03em" }}>Let&apos;s talk.</span>
                        <div className="adda-m flex flex-col" style={{ gap: "1.6cqw", fontSize: "2.2cqw", color: "#F4E4C4" }}>
                          {host.links.map((link) => (
                            <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" className="adda-hc-profile-link flex min-w-0 items-center text-[#F4E4C4] underline-offset-4 hover:underline" style={{ gap: "1.6cqw" }}>
                              <LinkIcon kind={link.kind} />
                              <span className="truncate">{link.label}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                      {qr && (
                        <div className="flex flex-none flex-col items-center" style={{ gap: "1.4cqw" }}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
                          <img src={qr} alt={`QR code for ${host.name}'s LinkedIn`} className="block bg-white" style={{ width: "20cqw", aspectRatio: "1 / 1", borderRadius: "2cqw", padding: "1cqw" }} />
                          <span className="adda-m tracking-[0.16em]" style={{ fontSize: "1.6cqw", color: "rgba(244,228,196,0.75)" }}>SCAN TO CONNECT</span>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col" style={{ gap: "1.8cqw" }}>
                      <div className="h-px" style={{ background: "linear-gradient(90deg, rgba(250,199,117,0), #FAC775, rgba(250,199,117,0))" }} />
                      <div className="adda-m flex justify-between font-semibold tracking-[0.16em]" style={{ gap: "2cqw", fontSize: "1.7cqw" }}>
                        <span className="adda-hc-foil">SELL BEFORE THE MONEY RUNS OUT</span>
                        <span className="adda-hc-foil">HOST</span>
                      </div>
                    </div>
                  </div>
                  <div className="adda-hc-gloss pointer-events-none absolute inset-0 z-[3] opacity-35" />
                  <div className="adda-hc-sheen pointer-events-none absolute left-0 z-[4] w-full opacity-35" style={{ top: "-20%", height: "140%" }} />
                </> : <>
                  <div className="adda-hc-grain absolute inset-0 opacity-60" />
                  <div className="relative z-[2] box-border flex h-full flex-col justify-between text-[#141414]" style={{ padding: "6cqw 6.5cqw" }}>
                    <div className="flex items-center justify-between" style={{ gap: "2cqw" }}>
                      <span className="adda-m inline-flex items-center font-semibold tracking-[0.16em]" style={{ gap: "1.4cqw", fontSize: "1.75cqw" }}>
                        <svg style={{ width: "3cqw", height: "auto" }} viewBox="0 0 40 60" aria-hidden="true"><path d={BULB} fill="#141414" /><rect x="12.5" y="44" width="15" height="9" rx="2" fill="#141414" /></svg>
                        SELL BEFORE THE MONEY RUNS OUT
                      </span>
                      <span className="adda-m rounded-full bg-[#141414] font-semibold tracking-[0.2em] text-[#FAC775]" style={{ padding: "0.8cqw 2.2cqw", fontSize: "1.75cqw" }}>HOST</span>
                    </div>
                    <div className="flex items-center" style={{ gap: "4.5cqw" }}>
                      {host.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element -- small local square inside a fixed-ratio card.
                        <img src={host.photo} alt={host.name} className="flex-none rounded-full object-cover" style={{ width: "21cqw", aspectRatio: "1 / 1", border: "0.6cqw solid rgba(255,255,255,0.75)", boxShadow: "0 1.5cqw 3cqw rgba(120,70,0,0.25)" }} />
                      ) : (
                        <span className="adda-bg grid flex-none place-items-center rounded-full font-extrabold" style={{ width: "21cqw", aspectRatio: "1 / 1", background: "rgba(20,20,20,0.12)", border: "0.6cqw solid rgba(255,255,255,0.75)", boxShadow: "0 1.5cqw 3cqw rgba(120,70,0,0.25)", fontSize: "7cqw", color: "rgba(20,20,20,0.78)" }}>{initialsOf(host.name)}</span>
                      )}
                      <div className="flex min-w-0 flex-col" style={{ gap: "1.1cqw" }}>
                        <span className="adda-bg font-extrabold" style={{ fontSize: "5.6cqw", lineHeight: 0.98, letterSpacing: "-0.03em", textShadow: "0 1px 0 rgba(255,255,255,0.45)" }}>{host.name}</span>
                        <span className="font-semibold" style={{ fontSize: "2.5cqw", lineHeight: 1.25 }}>{host.role} · {host.building}</span>
                        <span className="adda-hc-proof" style={{ fontSize: "2.1cqw", lineHeight: 1.4, color: "rgba(20,20,20,0.75)" }}>{host.proof}</span>
                      </div>
                    </div>
                    <div className="flex items-end justify-between" style={{ gap: "2cqw" }}>
                      <span className="adda-m font-semibold tracking-[0.16em]" style={{ fontSize: "1.75cqw", color: "rgba(20,20,20,0.78)" }}>{dateLine}</span>
                      <svg className="adda-hc-emb" style={{ width: "7cqw", height: "auto" }} viewBox="0 0 40 60" aria-hidden="true"><path d={BULB} fill="#F2B95A" /><path d="M16.5 42v-8.5M23.5 42v-8.5M14.5 27c1.8 4 3.7 4 5.5 0s3.7-4 5.5 0" fill="none" stroke="#E2A443" strokeWidth="2.2" strokeLinecap="round" /><rect x="12.5" y="43" width="15" height="10" rx="2" fill="#F2B95A" /></svg>
                    </div>
                  </div>
                  <div className="adda-hc-gloss pointer-events-none absolute inset-0 z-[3]" />
                  <div className="adda-hc-sheen pointer-events-none absolute left-0 z-[4] w-full" style={{ top: "-20%", height: "140%", mixBlendMode: "soft-light" }} />
                  <div className="pointer-events-none absolute inset-0 z-[5]" style={{ background: `radial-gradient(circle at ${Math.round(tilt.gx)}% ${Math.round(tilt.gy)}%, rgba(255,255,255,0.5), rgba(255,255,255,0) 42%)`, opacity: tilt.active ? 1 : 0, transition: "opacity 300ms ease" }} />
                </>}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* On narrow cards the proof line would be too small inside the card; it reads here instead. */}
      <p className="m-0 max-w-[600px] text-center text-base leading-relaxed text-white/80 sm:hidden">{host.proof}</p>

      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-pressed={flipped}
          className="adda-hc-btn inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-white/35 bg-transparent px-5 text-base font-semibold text-white"
          style={{ fontFamily: sans }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3" /><path d="M18 3v4h-4M6 21v-4h4" /></svg>
          {flipped ? "See the front" : "Flip the card"}
        </button>
        <span className="adda-m hidden text-sm tracking-[0.1em] text-white/60 [@media(hover:hover)_and_(pointer:fine)]:inline">HOVER TO TILT</span>
      </div>
    </div>
  );
}

/** The host block: a summary row that drops down onto her visiting card. */
export function AddaHostCard({ host, dateLine }: { host: AddaPageCopy["host"]; dateLine: string }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const panelId = useId();
  return (
    <section aria-labelledby="adda-host" className="text-white" style={{ fontFamily: sans }}>
      <div className="adda-card mx-auto max-w-[1240px] rounded-[20px]">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className="flex w-full cursor-pointer items-center gap-5 rounded-[20px] p-5 text-left sm:gap-7 sm:p-8"
        >
          {host.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- small local square, fixed size.
            <img src={host.photo} alt="" width={80} height={80} className="size-16 shrink-0 rounded-full object-cover ring-2 ring-[#FAC775] sm:size-20" />
          ) : (
            <span aria-hidden="true" className="adda-bg grid size-16 shrink-0 place-items-center rounded-full bg-[#FAC775] text-2xl font-extrabold text-[#141414] sm:size-20 sm:text-[28px]">{initialsOf(host.name)}</span>
          )}
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="adda-m text-sm font-medium uppercase tracking-[0.12em] text-[#FAC775]">Your host</span>
            <span id="adda-host" className="adda-bg text-[clamp(22px,2.6vw,34px)] font-[750] leading-[1.1] tracking-[-0.02em]">{host.name}</span>
            <span className="text-base leading-snug text-white/75">{host.role} · {host.building}</span>
          </span>
          <span className="hidden shrink-0 items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-base font-semibold sm:inline-flex">
            {open ? "Hide card" : "See her card"}
          </span>
          <motion.svg
            width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FAC775" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
            className="shrink-0"
            animate={{ rotate: open ? 180 : 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.25 }}
          >
            <path d="m6 9 6 6 6-6" />
          </motion.svg>
        </button>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              id={panelId}
              key="card"
              initial={reduce ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="px-5 pb-8 pt-2 sm:px-8 sm:pb-12" style={{ background: "radial-gradient(42% 48% at 50% 46%, rgba(250,199,117,0.14), rgba(250,199,117,0) 70%)" }}>
                <motion.div
                  initial={reduce ? false : { y: 18, rotateX: 14, opacity: 0 }}
                  animate={{ y: 0, rotateX: 0, opacity: 1 }}
                  transition={{ duration: reduce ? 0 : 0.55, ease: [0.22, 1, 0.36, 1], delay: reduce ? 0 : 0.08 }}
                  style={{ transformPerspective: 1200 }}
                >
                  <VisitingCard host={host} dateLine={dateLine} />
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
