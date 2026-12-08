"use client";

import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import type { CSSProperties } from "react";
import { useStageScale } from "@/lib/client/useStageScale";
import "./adda-illustrations.css";
import "./adda-ticket.css";

/**
 * Madras Adda's "after registration" moment, from the owner's "ticket prints"
 * design: a card machine approves the payment and prints the event ticket,
 * which tears off and lifts up. Only the machine and ticket are taken from the
 * design; the ticket page supplies its own heading and buttons.
 *
 * One 5 s pass (CARD_PRINT_MS). The stage is laid out at the design size
 * (420 × 560) and scaled to the column, as the Chapter Lounge printer does.
 * Every element's resting style is its final frame, so reduced motion (which
 * removes the animations in adda-ticket.css) shows the lifted, ready ticket.
 */

export const CARD_PRINT_MS = 5000;
/** When the paper starts feeding (26% of the pass): the moment for the print sound. */
export const CARD_FEED_AT_MS = 1300;

const STAGE_W = 420;
const STAGE_H = 560;

export interface CardTicketDetails {
  title: string;
  date: string;
  length: string;
  venue: string;
  name: string;
}

function TicketStub({ ticket, shadow }: { ticket: CardTicketDetails; shadow: string }) {
  return (
    <div style={{ width: "140px", height: "210px", boxSizing: "border-box", padding: "10px 12px 12px", background: "#FFFFFF", borderTop: "5px solid #FAC775", boxShadow: shadow, display: "flex", flexDirection: "column", gap: "7px", color: "#141414" }}>
      <div className="adda-m" style={{ display: "flex", justifyContent: "space-between", fontSize: "7.5px", fontWeight: 600, letterSpacing: "0.16em" }}>
        <span>ADMIT ONE</span>
        <span>PAID</span>
      </div>
      <div className="adda-bg" style={{ fontSize: "16px", fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.01em" }}>{ticket.title}</div>
      <div style={{ borderTop: "1px dashed #A8A8A8" }} />
      <div className="adda-m" style={{ display: "grid", gridTemplateColumns: "44px 1fr", rowGap: "4px", fontSize: "7.5px", lineHeight: "10px" }}>
        {([["DATE", ticket.date], ["LENGTH", ticket.length], ["VENUE", ticket.venue], ["NAME", ticket.name]] as const).map(([k, v]) => (
          <span key={k} style={{ display: "contents" }}>
            <span style={{ color: "#6A6A6A" }}>{k}</span>
            <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.toUpperCase()}</span>
          </span>
        ))}
      </div>
      <div style={{ borderTop: "1px dashed #A8A8A8", marginTop: "auto" }} />
      <div className="adda-tp-bars" style={{ height: "22px" }} />
    </div>
  );
}

export function CardMachinePrinter({ ticket }: { ticket: CardTicketDetails }) {
  const { frameRef, scale } = useStageScale<HTMLDivElement>(STAGE_W);
  return (
    <div ref={frameRef} className="adda-tp relative mx-auto w-full max-w-[420px]" style={{ height: STAGE_H * scale }} aria-hidden="true">
      <div style={{ position: "absolute", left: 0, top: 0, width: STAGE_W, height: STAGE_H, transform: `scale(${scale})`, transformOrigin: "0 0", visibility: scale ? "visible" : "hidden", color: "#141414" } as CSSProperties}>
        {/* The paper feeding out of the machine's slot. */}
        <div className="adda-a" style={{ left: "140px", top: "60px", width: "140px", height: "243px", overflow: "hidden", zIndex: 1 }}>
          <div className="adda-a" style={{ left: "0", bottom: "0", width: "140px", height: "210px", opacity: 0, animation: "adda-tp-feed 5s linear both, adda-tp-hideA 5s linear both" }}>
            <TicketStub ticket={ticket} shadow="0 0 0 1px rgba(20,20,20,0.12)" />
          </div>
        </div>
        {/* The torn-off ticket, lifting up and tilting (its resting style is the final frame). */}
        <div className="adda-a" style={{ left: "140px", top: "93px", width: "140px", height: "210px", zIndex: 6, opacity: 1, translate: "-22px -52px", rotate: "-7deg", animation: "adda-tp-lift 5s linear both" }}>
          <TicketStub ticket={ticket} shadow="0 0 0 1px rgba(20,20,20,0.12), 0 22px 36px rgba(20,20,20,0.28)" />
        </div>
        {/* The card machine. */}
        <div className="adda-a" style={{ left: "110px", top: "290px", width: "200px", height: "262px", zIndex: 2, animation: "adda-tp-buzz 5s linear both" }}>
        <div className="adda-a" style={{ left: "14px", top: "0", width: "172px", height: "34px", borderRadius: "14px 14px 6px 6px", background: "#262626" }}></div>
        <div className="adda-a" style={{ left: "28px", top: "10px", width: "144px", height: "6px", borderRadius: "3px", background: "#000000" }}></div>
        <div className="adda-a" style={{ left: "0", top: "10px", width: "200px", height: "252px", borderRadius: "30px", background: "linear-gradient(160deg, #343434, #141414 60%)", boxShadow: "0 30px 50px rgba(20,20,20,0.35), inset 0 1px 0 rgba(255,255,255,0.12)" }}>
        <div className="adda-a" style={{ left: "172px", top: "16px", width: "8px", height: "8px", borderRadius: "50%", background: "#FAC775", boxShadow: "0 0 10px #FAC775", opacity: "0.25", animation: "adda-tp-led 5s linear both" }}></div>
        <div className="adda-a" style={{ left: "18px", top: "26px", width: "164px", height: "96px", boxSizing: "border-box", border: "3px solid #0B0B0B", borderRadius: "10px", background: "#F7F5EF", overflow: "hidden" }}>
        <div className="adda-a adda-m" style={{ inset: "0", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "8px", fontSize: "10px", fontWeight: "600", letterSpacing: "0.14em", opacity: "0", animation: "adda-tp-s1 5s linear both" }}>PROCESSING<span style={{ display: "flex", gap: "5px" }}><span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#141414", animation: "adda-tp-dot 0.9s ease-in-out infinite" }}></span><span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#141414", animation: "adda-tp-dot 0.9s ease-in-out 0.15s infinite" }}></span><span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#141414", animation: "adda-tp-dot 0.9s ease-in-out 0.3s infinite" }}></span></span></div>
        <div className="adda-a adda-m" style={{ inset: "0", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "5px", opacity: "0", animation: "adda-tp-s2 5s linear both" }}>
        <span style={{ width: "30px", height: "30px", borderRadius: "50%", background: "#FAC775", border: "2px solid #141414", display: "grid", placeItems: "center", animation: "adda-tp-chk 5s cubic-bezier(.23,1,.32,1) both" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg></span>
        <span style={{ fontSize: "11px", fontWeight: "600", letterSpacing: "0.14em" }}>APPROVED</span>
        <span style={{ fontSize: "8.5px", color: "#5A5A5A", letterSpacing: "0.06em" }}>Printing your ticket…</span>
        </div>
        <div className="adda-a adda-m" style={{ inset: "0", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "5px", animation: "adda-tp-s3 5s linear both" }}>
        <span style={{ fontSize: "11px", fontWeight: "600", letterSpacing: "0.14em" }}>TICKET READY</span>
        <span style={{ fontSize: "8.5px", color: "#5A5A5A", letterSpacing: "0.06em" }}>Tear it off. Keep it.</span>
        </div>
        </div>
        <div className="adda-a" style={{ left: "33px", top: "134px", width: "134px", display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "7px" }}>
        <span className="adda-tp-key">1</span><span className="adda-tp-key">2</span><span className="adda-tp-key">3</span><span className="adda-tp-key">4</span><span className="adda-tp-key">5</span><span className="adda-tp-key">6</span><span className="adda-tp-key">7</span><span className="adda-tp-key">8</span><span className="adda-tp-key">9</span>
        <span className="adda-tp-key" style={{ background: "#D23B26" }}>✕</span><span className="adda-tp-key">0</span><span className="adda-tp-key" style={{ background: "#FAC775", color: "#141414" }}>✓</span>
        </div>
        <div className="adda-a adda-m" style={{ left: "0", top: "230px", width: "200px", textAlign: "center", fontSize: "8px", letterSpacing: "0.2em", color: "rgba(255,255,255,0.45)" }}>TAP · INSERT · SWIPE</div>
        </div>
        </div>

      </div>
    </div>
  );
}
