import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHAPTER_LOUNGE_FIXTURE, seatSummary } from "../lib/hostedEvents";
import { mergeHostedSeatStats } from "../lib/client/hostedSeatStats";
import { flowReducer, initialFlow } from "../lib/client/registrationFlow";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getImageProps } from "next/image";
import { hostedPosterArtDirection } from "../components/scene/hosted/hostedPosterArtDirection";
import { EventPosterImage } from "../components/scene/EventPosterImage";
import {
  HostedSeatBadge,
  HostedSeatStatsProvider,
  useHostedSeatStats,
} from "../components/scene/hosted/HostedSeatStats";

const seed = CHAPTER_LOUNGE_FIXTURE.hosted;
const first = mergeHostedSeatStats(seed, { registeredCount: 1, capacity: 20 })!;
assert.equal(first.registeredCount, 1);
assert.equal(
  seed.registeredCount,
  0,
  "never mutate the event fixture or invent registrations",
);
assert.equal(seatSummary(first, null, new Date("2026-11-12")).spotsLeft, 19);
assert.equal(mergeHostedSeatStats(first, null), null);
assert.equal(
  mergeHostedSeatStats(first, { registeredCount: -1, capacity: 20 }),
  null,
);
assert.equal(
  mergeHostedSeatStats(first, { registeredCount: NaN, capacity: 20 }),
  null,
);
assert.equal(
  mergeHostedSeatStats(first, { registeredCount: 1, capacity: 0 }),
  null,
);
const full = mergeHostedSeatStats(first, {
  registeredCount: 20,
  capacity: 20,
})!;
assert.equal(seatSummary(full, null).state, "sold_out");
assert.equal(
  seatSummary(
    mergeHostedSeatStats(full, { registeredCount: 19, capacity: 20 })!,
    null,
  ).spotsLeft,
  1,
  "cancellations release a displayed spot",
);
const idle = initialFlow({ state: "open" }, null);
const sold = flowReducer(idle, { type: "seat_changed", state: "sold_out" });
assert.equal(sold.step, "sold_out");
assert.equal(
  flowReducer(sold, { type: "seat_changed", state: "open" }).step,
  "idle",
);
for (const step of ["details", "paying", "confirming", "confirmed"] as const) {
  const state = { ...idle, step };
  assert.equal(
    flowReducer(state, { type: "seat_changed", state: "sold_out" }),
    state,
    "live counters never interrupt owned holds or tickets",
  );
}
const page = readFileSync(
  "components/scene/hosted/HostedEventView.tsx",
  "utf8",
);
assert.match(page, /HostedSeatStatsProvider/);
assert.match(page, /HostedSeatBadge/);
assert.match(page, /hostedPosterArtDirection\(event.posterImageUrl\)/);
assert.match(page, /min-width: 640px/);
assert.match(page, /<EventPosterImage/);
assert.match(renderToStaticMarkup(React.createElement(EventPosterImage, { src: '/api/poster/1', alt: 'Original artwork' })), /object-fit:contain/);
const novemberPoster = hostedPosterArtDirection("/events/chapter-lounge/poster.jpg")!;
assert.deepEqual(novemberPoster.desktop, { src: "/events/chapter-lounge/poster-landscape.png", width: 2880, height: 1280 });
assert.deepEqual(novemberPoster.portrait, { width: 1120, height: 1400 });
assert.equal(novemberPoster.frameClassName, "aspect-[4/5] sm:aspect-[9/4]");
const decemberPortrait = "/events/chapter-lounge/2026-12-06/poster.jpg";
const decemberPoster = hostedPosterArtDirection(decemberPortrait)!;
assert.deepEqual(decemberPoster.desktop, { src: "/events/chapter-lounge/2026-12-06/poster-landscape.png", width: 3200, height: 1800 });
assert.deepEqual(decemberPoster.portrait, { width: 1117, height: 1408 });
assert.equal(decemberPoster.frameClassName, "aspect-[1117/1408] sm:aspect-video");
const png = readFileSync(`public${decemberPoster.desktop.src}`);
assert.equal(png.readUInt32BE(16), 3200);
assert.equal(png.readUInt32BE(20), 1800);
const desktopImage = getImageProps({ alt: "Event poster", ...decemberPoster.desktop }).props;
const mobileImage = getImageProps({ alt: "Event poster", src: decemberPortrait, ...decemberPoster.portrait }).props;
assert.ok(decodeURIComponent(desktopImage.srcSet!).includes(decemberPoster.desktop.src));
assert.ok(decodeURIComponent(mobileImage.srcSet!).includes(decemberPortrait));
assert.ok(!decodeURIComponent(mobileImage.srcSet!).includes("landscape"), "phones retain the December portrait");
const festivePortrait = "/events/chapter-lounge/2026-12-20/poster.png";
const festivePoster = hostedPosterArtDirection(festivePortrait)!;
assert.deepEqual(festivePoster.desktop, { src: "/events/chapter-lounge/2026-12-20/poster-landscape.png", width: 1672, height: 941 });
assert.deepEqual(festivePoster.portrait, { width: 1080, height: 1350 });
for (const [path, width, height] of [[festivePortrait, 1080, 1350], [festivePoster.desktop.src, 1672, 941]] as const) {
  const data = readFileSync(`public${path}`);
  assert.equal(data.readUInt32BE(16), width);
  assert.equal(data.readUInt32BE(20), height);
}
const festiveMobile = getImageProps({ alt: "20 December event poster", src: festivePortrait, ...festivePoster.portrait }).props;
assert.ok(decodeURIComponent(festiveMobile.srcSet!).includes(festivePortrait));
assert.ok(!decodeURIComponent(festiveMobile.srcSet!).includes("landscape"));
assert.equal(hostedPosterArtDirection("/events/another-event.jpg"), null, "never reuse Chapter Lounge artwork for another event");
assert.equal(hostedPosterArtDirection(null), null);
assert.ok(readFileSync('next.config.ts','utf8').includes("pathname: '/events/chapter-lounge/**'"), 'optimized art-direction assets are explicitly allowed');
const reader = readFileSync(
  "components/scene/hosted/ReadersEnrolled.tsx",
  "utf8",
);
const registration = readFileSync(
  "components/scene/hosted/HostedRegistration.tsx",
  "utf8",
);
assert.match(reader, /useHostedSeatStats/);
assert.match(registration, /useHostedSeatStats/);
assert.match(registration, /await api\.verify[\s\S]*void refresh\(\)/);
function SharedCounter() {
  return React.createElement(
    "span",
    null,
    `${useHostedSeatStats().hosted.registeredCount} enrolled`,
  );
}
const event = {
  ...CHAPTER_LOUNGE_FIXTURE,
  // This assertion tests shared counts, not whether the November edition ended.
  // Keep its clock-independent open state separate from the archived real date.
  startAt: "2999-01-01T05:30:00.000Z",
  endAt: "2999-01-01T07:30:00.000Z",
  hosted: { ...seed, capacity: 20, registeredCount: 3 },
};
const counterProps = {
  event,
  api: "mock" as const,
  children: React.createElement(
    React.Fragment,
    null,
    React.createElement(HostedSeatBadge, { event }),
    React.createElement(SharedCounter),
  ),
};
const markup = renderToStaticMarkup(React.createElement(HostedSeatStatsProvider, counterProps));
assert.ok(
  markup.includes("17 spots left") && markup.includes("3 enrolled"),
  "SSR badge and shared stats start from the same actual server count",
);
const endedEvent = { ...event, endAt: "2000-01-01T07:30:00.000Z" };
const endedCounterProps = {
  event: endedEvent,
  api: "mock" as const,
  children: React.createElement(HostedSeatBadge, { event: endedEvent }),
};
const endedMarkup = renderToStaticMarkup(React.createElement(HostedSeatStatsProvider, endedCounterProps));
assert.ok(endedMarkup.includes("This event has ended"), "archived editions must not advertise available seats");
console.log(
  "PASS shared registration-derived counts, failure retention, sold-out/reopen safety, owned-payment isolation and responsive original posters",
);
