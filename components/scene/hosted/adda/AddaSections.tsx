"use client";

// Section typography from the supplied designs: Bricolage Grotesque (already
// global), Inter, IBM Plex Mono, and Kalam for the handwritten shop notice.
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "@fontsource/kalam/700.css";
import { useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { AddaPageCopy } from "@/lib/addaEvents";
import "./adda-illustrations.css";
import { TAKEAWAY_ART } from "./TakeawayArt";
import { WHO_FOR_ART } from "./WhoForArt";
import { FoldMotion } from './FoldMotion';

/*
 * "The problem" (two plans), "How the game works", "What founders take away"
 * (six objects) and "Who it's for", built from the owner's designs. Each illustration loops on its own clock; the Pause motion
 * button stops them all (WCAG 2.2.2), and reduced motion never starts them.
 */

const sans = "'Inter Variable', Inter, system-ui, sans-serif";

function PauseButton({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={paused}
      className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-white/35 bg-transparent px-[18px] text-base font-semibold text-white transition-colors"
      style={{ fontFamily: sans }}
    >
      {paused ? (
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 2l9 5-9 5z" fill="currentColor" /></svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="3" y="2" width="3" height="10" fill="currentColor" /><rect x="8" y="2" width="3" height="10" fill="currentColor" /></svg>
      )}
      <span>{paused ? "Play motion" : "Pause motion"}</span>
    </button>
  );
}

function Section({ id, eyebrow, title, children, gap = 64 }: { id: string; eyebrow: string; title: ReactNode; children: ReactNode; gap?: number }) {
  const [paused, setPaused] = useState(false);
  return (
    <section aria-labelledby={id} className={`adda-tk ${paused ? "paused" : ""} text-white`} style={{ fontFamily: sans }}>
      <div className="mx-auto flex max-w-[1240px] flex-col gap-14">
        <header className="flex flex-wrap items-end justify-between gap-6">
          <FoldMotion className="flex max-w-[900px] flex-col gap-[18px]">
            <p className="adda-m m-0 text-sm font-medium uppercase tracking-[0.12em] text-[#FAC775]">{eyebrow}</p>
            <h2 id={id} className="adda-bg m-0 text-balance text-white">{title}</h2>
          </FoldMotion>
          <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} />
        </header>
        <div className="grid gap-x-8" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 340px), 1fr))", rowGap: gap }}>
          {children}
        </div>
      </div>
    </section>
  );
}

function ObjectCard({ index, title, detail, children }: { index: number; title: string; detail?: string; children: ReactNode }) {
  return (
    <article className="flex min-w-0 flex-col gap-[22px]">
      <FoldMotion>{children}</FoldMotion>
      <div className="flex flex-col gap-2.5 px-1">
        <span className="adda-m text-sm font-semibold tracking-[0.06em] text-[#FAC775]">{String(index + 1).padStart(2, "0")}</span>
        <h3 className="adda-bg m-0 text-[23px] font-bold leading-[1.15] tracking-[-0.01em] text-white">{title}</h3>
        {detail && <p className="m-0 text-base leading-[1.6] text-white/[0.72]">{detail}</p>}
      </div>
    </article>
  );
}

export function AddaTakeaways({ items }: { items: AddaPageCopy["takeaways"] }) {
  return (
    <Section
      id="adda-takeaways"
      eyebrow="What founders take away"
      title={
        <span className="block text-[clamp(40px,5.4vw,72px)] font-[750] leading-[1.02] tracking-[-0.035em]">
          Learn it in a room, not from your{" "}
          <span style={{ textDecoration: "underline wavy #FAC775", textDecorationThickness: 3, textUnderlineOffset: 10 }}>bank account</span>.
        </span>
      }
    >
      {items.map((item, i) => {
        const art = TAKEAWAY_ART[i];
        return (
          <ObjectCard key={item.title} index={i} title={item.title} detail={item.detail}>
            {art && <art.Art />}
          </ObjectCard>
        );
      })}
    </Section>
  );
}

const NO_PREP_ICONS = [
  // No prep needed: a struck-through sheet.
  <svg key="prep" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="4" width="12" height="16" rx="2" /><path d="M9 9h6M9 13h4" /><path d="M3.5 3.5l17 17" /></svg>,
  // We hand you a startup: a box.
  <svg key="box" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8l8-4 8 4v8l-8 4-8-4z" /><path d="M4 8l8 4 8-4M12 12v8" /></svg>,
  // Come alone or bring your cofounder: the second figure fades in and out.
  <svg key="duo" width="28" height="26" viewBox="0 0 26 24" fill="none" stroke="#141414" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><g style={{ animation: "adda-duo 4s ease-in-out infinite" }}><circle cx="18" cy="8" r="2.6" /><path d="M16.5 14.2c3 .6 5.5 3 5.5 5.8" /></g></svg>,
];

export function AddaWhoFor({ whoFor }: { whoFor: AddaPageCopy["whoFor"] }) {
  return (
    <Section
      id="adda-who"
      eyebrow="Who it's for"
      gap={56}
      title={
        <span className="block text-[clamp(36px,4.8vw,64px)] font-[750] leading-[1.06] tracking-[-0.03em]">
          If you&apos;ve ever said{" "}
          <span className="text-[#FAC775]">
            &ldquo;we&apos;ll figure out marketing{" "}
            <span className="relative inline-block">
              later
              <span
                aria-hidden="true"
                className="adda-a"
                style={{ left: "-4%", top: "50%", width: "108%", height: 6, borderRadius: 3, background: "#D23B26", rotate: "-4deg", animation: "adda-strike 6s cubic-bezier(.23,1,.32,1) infinite" }}
              />
            </span>
            &rdquo;
          </span>
          , this one&apos;s for you.
        </span>
      }
    >
      {whoFor.groups.map((group, i) => {
        const art = WHO_FOR_ART[i];
        return (
          <ObjectCard key={group} index={i} title={group}>
            {art && <art.Art />}
          </ObjectCard>
        );
      })}
      <ul
        className="m-0 flex list-none flex-wrap gap-x-8 gap-y-5 rounded-2xl border border-white/10 bg-[#1C1C1C] px-7 py-6"
        style={{ gridColumn: "1 / -1" }}
      >
        {whoFor.noPrep.map((item, i) => (
          <li key={item} className="flex flex-[1_1_260px] items-center gap-4">
            <span className="grid size-[52px] flex-none place-items-center rounded-full bg-[#FAC775]"><FoldMotion>{NO_PREP_ICONS[i]}</FoldMotion></span>
            <span className="adda-bg text-xl font-bold leading-[1.2]">{item}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ── The problem: two plans, same ending (the owner's "story" design) ───── */

const mono = "adda-m";
const PERSON = (
  <svg className="shrink-0" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FAC775" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7" /></svg>
);

/** The plan's cash bar: full until it scrolls into view, then drains to empty. */
function CashBar() {
  const reduce = useReducedMotion();
  return (
    <div className="flex items-center gap-3">
      <span className={`${mono} text-sm tracking-[0.14em] text-white/60`}>CASH</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
        <motion.div
          className="h-full origin-left rounded-full bg-[#D23B26]"
          initial={reduce ? false : { scaleX: 1 }}
          whileInView={{ scaleX: 0.03 }}
          style={reduce ? { scaleX: 0.03 } : undefined}
          viewport={{ once: true, amount: 0.8 }}
          transition={{ duration: 1.6, ease: [0.4, 0, 0.2, 1], delay: 0.2 }}
        />
      </div>
      <span className={`${mono} text-sm font-semibold text-[#F0765F]`}>EMPTY</span>
    </div>
  );
}

function PlanPanel({ plan }: { plan: AddaPageCopy["story"]["plans"][number] }) {
  return (
    <article className="adda-card flex flex-col gap-5 rounded-[20px] p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <span className={`${mono} text-sm font-semibold uppercase tracking-[0.14em] text-[#FAC775]`}>{plan.label}</span>
        <span className={`${mono} rounded-full border border-white/[0.18] px-2.5 py-1 text-sm uppercase tracking-[0.08em] text-white/75`}>{plan.tag}</span>
      </div>
      <p className="m-0 text-[19px] leading-[1.5] text-white/[0.88]">
        {plan.lead} <span className="font-semibold text-white">{plan.emphasis}</span>
      </p>
      {plan.bills && (
        <ul className={`${mono} m-0 flex list-none flex-col p-0 text-base`}>
          {plan.bills.map((bill, i) => (
            <li key={bill} className={`flex items-center justify-between border-t border-dashed border-white/[0.14] py-[11px] ${i === plan.bills!.length - 1 ? "border-b" : ""}`}>
              <span>{bill}</span>
              <span className="text-[#F0765F]">+ bill</span>
            </li>
          ))}
        </ul>
      )}
      {plan.team && (
        <ul className="m-0 grid list-none grid-cols-2 gap-2.5 p-0">
          {plan.team.map((role) => (
            <li key={role} className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/5 px-3.5 py-3 text-base font-medium">
              {PERSON}
              {role}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto flex flex-col gap-3 pt-2">
        <CashBar />
        <p className="adda-bg m-0 text-[22px] font-bold leading-[1.25]">{plan.ending}</p>
      </div>
    </article>
  );
}

export function AddaStory({ story }: { story: AddaPageCopy["story"] }) {
  const [a, b] = story.plans;
  return (
    <section aria-labelledby="adda-story" className="text-white" style={{ fontFamily: sans }}>
      <div className="adda-panel mx-auto flex max-w-[1240px] flex-col gap-12 rounded-[28px] p-[clamp(24px,5vw,64px)]">
        <div className="flex max-w-[860px] flex-col gap-4">
          <p className={`${mono} m-0 text-sm font-medium uppercase tracking-[0.12em] text-[#FAC775]`}>{story.eyebrow}</p>
          <h2 id="adda-story" className="adda-bg m-0 text-balance text-[clamp(36px,4.6vw,64px)] font-[750] leading-[1.04] tracking-[-0.03em]">
            {story.verdict.lead} <span className="text-[#FAC775]">{story.verdict.accent}</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-x-2 min-[900px]:grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)]">
          {a && <PlanPanel plan={a} />}
          <div aria-hidden="true" className="flex flex-row items-center justify-center py-1 min-[900px]:flex-col min-[900px]:justify-between min-[900px]:pb-[30px] min-[900px]:pt-6">
            <span className="adda-bg grid size-11 place-items-center rounded-full border border-white/[0.18] bg-[#141414] text-[22px] font-bold text-white/80">≠</span>
            <span className="mx-2.5 h-px w-10 bg-gradient-to-r from-white/[0.18] to-[rgba(250,199,117,0.6)] min-[900px]:mx-0 min-[900px]:my-2.5 min-[900px]:h-auto min-[900px]:w-px min-[900px]:flex-1 min-[900px]:bg-gradient-to-b" />
            <span className="adda-bg grid size-11 place-items-center rounded-full bg-[#FAC775] text-[22px] font-extrabold text-[#141414]">=</span>
          </div>
          {b && <PlanPanel plan={b} />}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-6 border-t border-white/10 pt-8">
          <p className="adda-bg m-0 max-w-[820px] flex-[1_1_560px] text-[clamp(22px,2.2vw,30px)] font-semibold leading-[1.3] tracking-[-0.01em] text-white/[0.88]">
            <span className="font-extrabold text-[#FAC775]">{story.close.name}</span> {story.close.rest}
          </p>
          <div className="flex flex-wrap gap-2.5">
            {story.chips.map((chip, i) => (
              <span
                key={chip}
                className={`${mono} inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold tracking-[0.04em] ${i === 0 ? "bg-[#FAC775] text-[#141414]" : "border border-white/25 text-white"}`}
              >
                {i === 0 ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V9l7-5 7 5v12" /><path d="M10 21v-6h4v6" /></svg>
                )}
                {chip}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── How the game works ───────────────────────────────────────────────── */

const STEP_ICONS = [
  // You get a startup: a sealed box handed over.
  <svg key="startup" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8l8-4 8 4v8l-8 4-8-4z" /><path d="M4 8l8 4 8-4M12 12v8" /></svg>,
  // Sell to the other teams: two speech bubbles, back and forth.
  <svg key="sell" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z" /><path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1" /></svg>,
  // Something changes: a bolt.
  <svg key="change" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M13 2 3 14h9l-1 8 10-12h-9z" /></svg>,
];

export function AddaHowItPlays({ how }: { how: AddaPageCopy["howItPlays"] }) {
  return (
    <section aria-labelledby="adda-how" className="text-white" style={{ fontFamily: sans }}>
      <div className="mx-auto flex max-w-[1240px] flex-col gap-12">
        <header className="flex max-w-[860px] flex-col gap-[18px]">
          <p className={`${mono} m-0 text-sm font-medium uppercase tracking-[0.12em] text-[#FAC775]`}>How the game works</p>
          <h2 id="adda-how" className="adda-bg m-0 text-balance text-[clamp(36px,4.6vw,64px)] font-[750] leading-[1.04] tracking-[-0.03em]">
            Three hours. One startup. <span className="text-[#FAC775]">Not your money.</span>
          </h2>
          <p className="m-0 max-w-[680px] text-[19px] leading-[1.5] text-white/[0.88]">{how.intro}</p>
        </header>

        <ol className="m-0 grid list-none gap-4 p-0 min-[900px]:grid-cols-3 min-[900px]:gap-5">
          {how.steps.map((step, i) => (
            <li key={step.title} className="adda-card flex flex-col gap-4 rounded-[20px] p-6 sm:p-7">
              <div className="flex items-center justify-between">
                <span className="grid size-[52px] place-items-center rounded-full bg-[#FAC775]">{STEP_ICONS[i]}</span>
                <span className={`${mono} text-sm font-semibold tracking-[0.14em] text-white/60`}>STEP {String(i + 1).padStart(2, "0")}</span>
              </div>
              <h3 className="adda-bg m-0 text-[23px] font-bold leading-[1.15] tracking-[-0.01em]">{step.title}</h3>
              <p className="m-0 text-base leading-[1.6] text-white/[0.72]">{step.detail}</p>
            </li>
          ))}
        </ol>

        <p className="adda-bg m-0 border-t border-white/10 pt-8 text-[clamp(22px,2.2vw,30px)] font-semibold leading-[1.3] tracking-[-0.01em] text-white/[0.88]">
          {how.outro}
        </p>
      </div>
    </section>
  );
}
