import assert from "node:assert/strict";
import { POSTER_RUNWAY, runwayBlocks } from "../lib/client/runway";
import { ADDA_EDITIONS, addaPageFor, SELL_BEFORE_MONEY_RUNS_OUT } from "../lib/addaEvents";
import { CHAPTER_LOUNGE_FIXTURE } from "../lib/hostedEvents";
import { PRINTER_PALETTES } from "../lib/client/printerPalettes";

const count = (blocks: string[], kind: string) => blocks.filter((b) => b === kind).length;

// The poster's bar: seven full, two fading, two spent, then red.
assert.deepEqual(POSTER_RUNWAY, ["full", "full", "full", "full", "full", "full", "full", "low", "low", "spent", "spent", "end"]);

// Seats: an empty room is a full runway, no fading; red end always there.
const empty = runwayBlocks(30, 30);
assert.equal(empty.length, 12);
assert.equal(count(empty, "full"), 11);
assert.equal(empty.at(-1), "end");
// A full room burns every block.
assert.equal(count(runwayBlocks(0, 30), "spent"), 11);
// The last seat still shows one block of runway.
assert.equal(count(runwayBlocks(1, 30), "full"), 1);
// Bad inputs never throw or overflow.
assert.equal(runwayBlocks(50, 30).length, 12);
assert.equal(count(runwayBlocks(-4, 30), "spent"), 11);
assert.equal(count(runwayBlocks(5, 0), "spent"), 11);

// The Madras Adda design applies to the Adda edition, matched on host + IST date.
const stored = { startAt: SELL_BEFORE_MONEY_RUNS_OUT.startAt, hosted: { hostName: "Madras Adda" } };
assert.equal(addaPageFor(stored), SELL_BEFORE_MONEY_RUNS_OUT.page);
// A curator retitling it, or a late-night time shift within the IST day, keeps the design.
assert.equal(addaPageFor({ ...stored, startAt: "2026-12-13T17:00:00.000Z" }), SELL_BEFORE_MONEY_RUNS_OUT.page);
// Chapter Lounge (also at Madras Adda, different host) keeps its own page.
assert.equal(addaPageFor(CHAPTER_LOUNGE_FIXTURE), null);
// Another Adda date without its own copy falls back to the standard hosted page.
assert.equal(addaPageFor({ ...stored, startAt: "2026-12-14T10:30:00.000Z" }), null);
assert.equal(addaPageFor({ ...stored, startAt: null }), null);

// Each edition passes what the curator save path enforces (lib/hostedEventAdmin.ts).
for (const [date, event] of Object.entries(ADDA_EDITIONS)) {
  const h = event.hosted;
  assert.ok(event.gist && event.gist.length <= 140, `${date}: gist ≤ 140 characters`);
  assert.ok(h.description.length >= 10 && h.description.length <= 20000, `${date}: description length`);
  assert.ok(h.terms.length >= 1 && h.terms.length <= 40, `${date}: terms`);
  assert.ok(h.pricePaise >= 100 && Number.isSafeInteger(h.pricePaise), `${date}: price`);
  assert.equal(event.category, "startups");
  assert.equal(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(event.startAt!)), date);
  assert.equal(event.page.takeaways.length, 6);
}
// 13 Dec 2026, 4 PM to 7 PM IST.
assert.equal(SELL_BEFORE_MONEY_RUNS_OUT.startAt, "2026-12-13T10:30:00.000Z");
assert.equal(SELL_BEFORE_MONEY_RUNS_OUT.endAt, "2026-12-13T13:30:00.000Z");
assert.equal(SELL_BEFORE_MONEY_RUNS_OUT.hosted.pricePaise, 59900);

// Each "who it's for" group and takeaway has its illustrated card (three and six objects).
assert.equal(SELL_BEFORE_MONEY_RUNS_OUT.page.whoFor.groups.length, 3);
assert.equal(SELL_BEFORE_MONEY_RUNS_OUT.page.whoFor.noPrep.length, 3);
// "How the game works" in three steps, with no game jargon the reader has to know.
assert.equal(SELL_BEFORE_MONEY_RUNS_OUT.page.howItPlays.steps.length, 3);
assert.doesNotMatch(JSON.stringify(SELL_BEFORE_MONEY_RUNS_OUT.page), /curveball/i);
assert.equal(SELL_BEFORE_MONEY_RUNS_OUT.page.story.plans.length, 2);
// Conversion: booking strips mid-page, a named host, and what the seat includes beside the price.
assert.equal(SELL_BEFORE_MONEY_RUNS_OUT.page.bookStrips.length, 2);
assert.ok(SELL_BEFORE_MONEY_RUNS_OUT.page.host.name.length > 0);
// The host card shows public links only: no phone numbers or email addresses.
assert.doesNotMatch(JSON.stringify(SELL_BEFORE_MONEY_RUNS_OUT.page.host), /@|\+91|\d{10}/);
assert.ok(SELL_BEFORE_MONEY_RUNS_OUT.page.host.links.every((link) => link.href.startsWith("https://")));
assert.ok(SELL_BEFORE_MONEY_RUNS_OUT.page.seatIncludes.length >= 3);

// The ticket printer: Chapter Lounge keeps its poster colours; Madras Adda prints in the organiser's palette.
assert.equal(PRINTER_PALETTES.poster.accent, "#9a4f1f");
assert.equal(PRINTER_PALETTES.adda.ink, "#141414");
assert.equal(PRINTER_PALETTES.adda.accent, "#FAC775");

console.log("adda event: ok");
