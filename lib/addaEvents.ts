import type { HostedEventDetail } from "@/lib/hostedEvents";
import { CHAPTER_LOUNGE_FIXTURE } from "@/lib/hostedEvents";

/**
 * Events Madras Adda hosts itself (Yoga Lakshmi), on SCENE's hosted-event
 * backend. Same shape and booking flow as Chapter Lounge; each edition also
 * carries its own page copy (`page`), which the Madras Adda page design renders
 * (components/scene/hosted/adda/AddaEventView.tsx).
 *
 * Draft copy is adapted from the supplied designs. Capacity, the game examples
 * and policies still need the host's approval; this fixture is not publication.
 */

export const ADDA_HOST_NAME = "Madras Adda";
/** Theme class beside `.hosted-theme` (app/globals.css) for every Madras Adda page, dialog and ticket. */
export const ADDA_THEME_CLASS = "adda-theme";
const POSTERS = "/events/madras-adda";

const SHORT =
  "A 3 hour startup survival game for founders. Every team runs a different startup, your customers are the other teams, and the money runs out fast. Find out where startup money really goes before it's your own.";

/** Stored as the event's About (curators can edit it); also what search engines read. */
const DESCRIPTION = [
  SHORT,
  "Most founders put everything into the product. Then the other bills show up. Market research. Marketing. Tools. The CA. By then the money is gone.",
  "One founder we worked with did the opposite. They hired the full team before launch: dev, design, finance, marketing. They also ran out of money before launch.",
  "Two very different plans. Same ending.",
  "Sell Before the Money Runs Out is a 3 hour game where you learn this in a room, not from your bank account.",
  "What founders take away: the full cost of launching, not just building; what to spend on first, and what can wait; why selling can't wait until launch day; a pitch tested on real buyers; practice making calls under pressure; and ideas from other founders, and a room full of them.",
  "Who it's for: founders before launch or in their first year, people about to put money into an idea, and early teams figuring out where to spend. If you've ever said \"we'll figure out marketing later\", this one's for you.",
  "No prep needed. You don't need your own idea, we hand you a startup. Come alone or bring your cofounder. Teams are made in the room.",
].join("\n\n");

export interface AddaPageCopy {
  eyebrow: string;
  lede: string;
  /** Headline in three runs; `money` is drawn in the accent colour. */
  title: { lead: string; money: string; tail: string };
  short: string;
  /** "The problem": the two plans that both ran out (from the owner's story design). */
  story: {
    eyebrow: string;
    verdict: { lead: string; accent: string };
    plans: {
      label: string;
      tag: string;
      lead: string;
      emphasis: string;
      /** Plan A lists the bills that show up; Plan B the roles it hired. */
      bills?: string[];
      team?: string[];
      ending: string;
    }[];
    close: { name: string; rest: string };
    chips: string[];
  };
  /** How the game works, in plain words for someone who has never played one. */
  howItPlays: { intro: string; steps: { title: string; detail: string }[]; outro: string };
  takeaways: { title: string; detail: string }[];
  /** `groups` are the three kinds of founder, one illustrated card each. */
  whoFor: { line: string; groups: string[]; callout: string; noPrep: string[] };
  /**
   * Who runs the room, from the host's own LinkedIn profile (Dec 2026). Only
   * what helps someone decide to book: role, what she has done, public links.
   * No phone or email. `photo` stays null until she sends one (initials show).
   */
  host: {
    name: string;
    role: string;
    building: string;
    /** One line of proof, from her profile. */
    proof: string;
    photo: string | null;
    links: { kind: "linkedin" | "web"; label: string; href: string }[];
  };
  /** What a seat gets you, shown beside the price. Facts only: add refreshments etc. once confirmed. */
  seatIncludes: string[];
  /** Mid-page booking strips, in page order. */
  bookStrips: { lead: string; line: string }[];
}

export type AddaEditionDetail = HostedEventDetail & { page: AddaPageCopy };

export const SELL_BEFORE_MONEY_RUNS_OUT: AddaEditionDetail = {
  ...CHAPTER_LOUNGE_FIXTURE,
  id: 9101,
  title: "Sell Before the Money Runs Out",
  summary: SHORT,
  category: "startups",
  // Sunday 13 December 2026, 4 to 7 PM IST.
  startAt: "2026-12-13T10:30:00.000Z",
  endAt: "2026-12-13T13:30:00.000Z",
  organizerName: ADDA_HOST_NAME,
  posterImageUrl: `${POSTERS}/2026-12-13/poster.webp`,
  priceNote: "₹599",
  discoveredAt: "2026-12-08T00:00:00.000Z",
  updatedAt: "2026-12-08T00:00:00.000Z",
  gist: "A 3 hour startup survival game: run a startup, sell to the other teams, and see where the money really goes.",
  hosted: {
    hostName: ADDA_HOST_NAME,
    hostPerson: "Yoga Lakshmi",
    pricePaise: 59900,
    // The poster says "Limited seats" without a number. Confirm with Yoga Lakshmi
    // and set the real figure in Curator → Event hosting before opening registration.
    capacity: 30,
    registeredCount: 0,
    registrationState: "open",
    description: DESCRIPTION,
    gallery: [],
    quote: null,
    goodToKnow: [
      {
        group: "Before you come",
        note: "No prep needed",
        items: [
          { icon: "sparkle", text: "You don't need your own idea. We hand you a startup" },
          { icon: "users", text: "Come alone or bring your cofounder. Teams are made in the room" },
        ],
      },
      {
        group: "In the room",
        note: "Three hours, one startup",
        items: [
          { icon: "clock", text: "4 PM to 7 PM, Sunday 13 December" },
          { icon: "seating", text: "Every team runs a different startup" },
        ],
      },
      {
        group: "Getting in",
        note: "Arrival and entry",
        items: [
          { icon: "pin", text: "Madras Adda, Mylapore" },
          { icon: "qr", text: "Show your QR ticket at the door" },
        ],
      },
    ],
    refundPolicy: "Tickets once booked cannot be exchanged or refunded.",
    // Standard SCENE ticket terms, adapted from Chapter Lounge. Confirm with the organiser before opening registration.
    terms: [
      "Tickets once booked cannot be exchanged or refunded.",
      "An internet handling fee per ticket may be levied. Please check the total amount payable before completing your payment.",
      "We recommend arriving at least 30 minutes prior to the event for a smooth and seamless entry.",
      "Unlawful resale (or attempted unlawful resale) of a ticket will result in the seizure or cancellation of the ticket without refund or other compensation.",
      "Rights of admission are reserved, even for valid ticket holders.",
      "Photography and videography may take place during the event for documentation, promotional and social media purposes. By purchasing a ticket and attending the event, you acknowledge and agree that you may appear in photographs or videos captured during the event and that Madras Adda may use such content on its social media and other promotional platforms.",
      "Madras Adda is not responsible for the loss, theft, or damage of any personal belongings brought to the event.",
      "These Terms & Conditions are subject to change from time to time at the discretion of the organiser.",
    ],
  },
  page: {
    eyebrow: "A startup survival game",
    lede: "Every team gets a different startup.",
    title: { lead: "Sell Before the", money: "Money", tail: "Runs Out" },
    short: SHORT,
    story: {
      eyebrow: "The problem",
      verdict: { lead: "Two very different plans.", accent: "Same ending." },
      plans: [
        {
          label: "Plan A",
          tag: "Product first",
          lead: "Most founders put everything into the product.",
          emphasis: "Then the other bills show up.",
          bills: ["Market research", "Marketing", "Tools", "The CA"],
          ending: "By then the money is gone.",
        },
        {
          label: "Plan B",
          tag: "Team first",
          lead: "One founder we worked with did the opposite.",
          emphasis: "They hired the full team before launch:",
          team: ["Dev", "Design", "Finance", "Marketing"],
          ending: "They also ran out of money before launch.",
        },
      ],
      close: { name: "Sell Before the Money Runs Out", rest: "is a 3 hour game where you learn this in a room, not from your bank account." },
      chips: ["3 hours", "In a room"],
    },
    // Written to explain the game to someone who has never played one. Rules
    // beyond the organiser's own description are kept out; confirm with her if
    // the game works differently.
    howItPlays: {
      intro: "For three hours, your team runs a startup. The money runs out fast, so you have to sell.",
      steps: [
        {
          title: "You get a startup",
          detail: "No idea of your own needed. Every team gets a different startup to run, and teams are made in the room. Come alone or bring your cofounder.",
        },
        {
          title: "Sell it to the other teams",
          detail: "Your job is to sell your startup's product, and your buyers are the other teams: founders and builders like you. They'll push back, ask hard questions and say no. They'll be pitching their startups to you too.",
        },
        {
          title: "Something changes. Decide fast.",
          detail: "When you least expect it, the game throws a surprise at you, like a supplier doubling their price. Your team decides what to do, with little time and half the information.",
        },
      ],
      outro: "Keep selling, keep deciding, and sell before the money runs out.",
    },
    takeaways: [
      {
        title: "The full cost of launching, not just building",
        detail: "You'll run into the costs that come after the product: research, marketing, tools, the CA, people. Most first budgets miss half of these. You'll leave knowing which ones to plan for before you spend.",
      },
      {
        title: "What to spend on first, and what can wait",
        detail: "Building first ran out of money. Hiring first ran out of money too. You'll feel that tradeoff yourself and walk out with a clearer sense of what order to spend in.",
      },
      {
        title: "Why selling can't wait until launch day",
        detail: "The name says it. You'll see why sales need to start long before the product feels ready, not after.",
      },
      {
        title: "A pitch tested on real buyers",
        detail: "Your customers are the other teams, and they're founders and builders too. They'll push back, ask hard questions and say no. You'll find out fast what makes people buy and what makes them walk away.",
      },
      {
        title: "Practice making calls under pressure",
        detail: "Surprises land when you least expect them. You'll make decisions with your team, with little time and half the information, the way real startups do. Better to practise here than with your own money.",
      },
      {
        title: "Ideas from other founders, and a room full of them",
        detail: "Every team runs a different startup, so you'll see how others pitch, sell and make their calls. Take what works back to your own plan, and meet founders in Chennai working through the same problems.",
      },
    ],
    whoFor: {
      line: "Founders before launch or in their first year, people about to put money into an idea, and early teams figuring out where to spend.",
      groups: [
        "Founders before launch or in their first year",
        "People about to put money into an idea",
        "Early teams figuring out where to spend",
      ],
      callout: "If you've ever said “we'll figure out marketing later”, this one's for you.",
      noPrep: ["No prep needed", "We hand you a startup", "Come alone or bring your cofounder"],
    },
    host: {
      name: "Yogalakshmi Gunasekaran",
      role: "Founder, PMF Company",
      building: "Building Madras Adda in Mylapore",
      proof: "Has worked with 20+ early-stage startups on product-market fit and go-to-market, and runs PMF Circle, a community of 200+ founders.",
      // Supplied by the host (cropped inside her photo's own green ring).
      photo: "/events/madras-adda/yogalakshmi.jpg",
      links: [
        { kind: "linkedin", label: "LinkedIn profile", href: "https://www.linkedin.com/in/yogalakshmigunasekaran-104449bb" },
        { kind: "web", label: "Portfolio and case studies", href: "https://yogalakshmiportfolio.my.canva.site/" },
      ],
    },
    seatIncludes: [
      "3 hours of the game, 4 to 7 PM",
      "A startup to run. No idea of your own needed",
      "A team, made in the room",
      "A room of founders to sell to, and learn from",
    ],
    bookStrips: [
      { lead: "Ready to play?", line: "One seat, one startup, three hours." },
      { lead: "Learn it here,", line: "not with your own money." },
    ],
  },
};

/** Every Madras Adda edition, keyed by its IST date. Each date is its own event. */
export const ADDA_EDITIONS = {
  "2026-12-13": SELL_BEFORE_MONEY_RUNS_OUT,
} as const satisfies Record<string, AddaEditionDetail>;

export type AddaEdition = keyof typeof ADDA_EDITIONS;
export const LATEST_ADDA_EDITION: AddaEdition = "2026-12-13";

export function isAddaEdition(value: unknown): value is AddaEdition {
  return typeof value === "string" && Object.hasOwn(ADDA_EDITIONS, value);
}

const istDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

/**
 * The page copy for a stored hosted event, or null when the event is not a
 * known Madras Adda edition. Matched on host and IST date, the same identity
 * the curator draft uses, so a curator retitling the event or replacing its
 * poster keeps the design.
 */
export function addaPageFor(event: { startAt: string | null; hosted: { hostName: string } }): AddaPageCopy | null {
  if (event.hosted.hostName !== ADDA_HOST_NAME || !event.startAt) return null;
  const key = istDate.format(new Date(event.startAt));
  return isAddaEdition(key) ? ADDA_EDITIONS[key].page : null;
}
