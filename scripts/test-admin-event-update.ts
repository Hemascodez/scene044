import { normalizeAdminEventRename, normalizeAdminEventUpdate } from "../lib/adminEventUpdate";

let pass = 0;
let fail = 0;

function check(name: string, condition: boolean) {
  if (condition) pass += 1;
  else fail += 1;
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}`);
}

const valid = {
  eventId: 44,
  title: "Scene Event",
  summary: "A clear, source-backed description of the event.",
  highlights: ["Meet local peers", "Explore practical examples"],
  tags: ["Community", "Hands-on"],
  isPromoted: true,
  category: "tech",
  startAt: "2026-09-20T04:30:00.000Z",
  endAt: "2026-09-20T06:30:00.000Z",
  isOnline: false,
  city: "Chennai",
  venueName: "Chennai Trade Centre",
  venueAddress: "Nandambakkam, Chennai",
  organizerName: "Scene 044",
  posterImageUrl: "/api/poster/12",
  priceType: "paid",
  priceNote: "₹499",
  primarySourceUrl: "https://example.com/event?utm_source=test#tickets",
  status: "updated",
};

const normalized = normalizeAdminEventUpdate(valid);
const rename = { eventId: 164, title: 'Chapter Lounge - Sunday Reads', expectedTitle: "Let's do more reading" };
check('accepts a guarded title-only rename', normalizeAdminEventRename(rename).ok);
check('rename cannot change pricing or registration settings', !normalizeAdminEventRename({ ...rename, pricePaise: 100 }).ok);
check('rename requires the exact current title', !normalizeAdminEventRename({ ...rename, expectedTitle: undefined }).ok);
check('rename rejects unsafe IDs', !normalizeAdminEventRename({ ...rename, eventId: '164' }).ok);
check('rename rejects control characters and oversized titles', !normalizeAdminEventRename({ ...rename, title: 'bad\ntitle' }).ok && !normalizeAdminEventRename({ ...rename, title: 'x'.repeat(201) }).ok);
check("accepts a complete published-event update", normalized.ok);
check("strips tracking parameters and fragments", normalized.ok && normalized.value.primarySourceUrl === "https://example.com/event");
check("keeps self-hosted poster URLs", normalized.ok && normalized.value.posterImageUrl === "/api/poster/12");
const editionPoster = "/events/chapter-lounge/2026-12-20/poster.png";
const editionUpdate = normalizeAdminEventUpdate({ ...valid, posterImageUrl: editionPoster });
check("retains edition artwork paths for responsive posters", editionUpdate.ok && editionUpdate.value.posterImageUrl === editionPoster);
const addaPoster = '/events/madras-adda/2026-12-13/poster.webp';
const addaUpdate = normalizeAdminEventUpdate({ ...valid, posterImageUrl: addaPoster });
check('retains the supplied Adda edition poster when a curator edits the event', addaUpdate.ok && addaUpdate.value.posterImageUrl === addaPoster);
for (const posterImageUrl of ['/events/madras-adda/../poster.webp', '/events/madras-adda/%2e%2e/poster.webp', '/events/madras-adda/2026-12-13/poster.webp?x=1']) {
  check('rejects altered Adda poster paths: ' + posterImageUrl, !normalizeAdminEventUpdate({ ...valid, posterImageUrl }).ok);
}
for (const posterImageUrl of ["/events/chapter-lounge/../poster.png", "/events/chapter-lounge/%2e%2e/poster.png", "//example.com/poster.png", "/events/chapter-lounge/2026-12-20/poster.png?other=1", "/private/poster.png"]) {
  check(`rejects unexpected local artwork path ${posterImageUrl}`, !normalizeAdminEventUpdate({ ...valid, posterImageUrl }).ok);
}
check("keeps curator tags", normalized.ok && normalized.value.tags.join(",") === "Community,Hands-on");
check("keeps promoted placement", normalized.ok && normalized.value.isPromoted === true);
check("rejects four perks", !normalizeAdminEventUpdate({ ...valid, highlights: ["One", "Two", "Three", "Four"] }).ok);
check("rejects perks without a description", !normalizeAdminEventUpdate({ ...valid, summary: null }).ok);
check("rejects duplicate perks", !normalizeAdminEventUpdate({ ...valid, highlights: ["Meet peers", "meet peers"] }).ok);
check("rejects more than six tags", !normalizeAdminEventUpdate({ ...valid, tags: ["1", "2", "3", "4", "5", "6", "7"] }).ok);
check("rejects duplicate tags", !normalizeAdminEventUpdate({ ...valid, tags: ["Community", "community"] }).ok);
check("rejects an invalid source URL", !normalizeAdminEventUpdate({ ...valid, primarySourceUrl: "javascript:alert(1)" }).ok);
check("rejects an end before the start", !normalizeAdminEventUpdate({ ...valid, endAt: "2026-09-19T06:30:00.000Z" }).ok);
check("requires a venue for in-person events", !normalizeAdminEventUpdate({ ...valid, venueName: null, venueAddress: null }).ok);

const zonedEdit = {
  ...valid, startAt: "2026-12-20T10:00:00+05:30", endAt: "2026-12-20T12:00:00+0530",
};
const beforeZonedEdit = JSON.stringify(zonedEdit);
const zoned = normalizeAdminEventUpdate(zonedEdit);
check("normalizes explicit offsets without inventing a clock", zoned.ok
  && zoned.value.startAt === "2026-12-20T04:30:00.000Z"
  && zoned.value.endAt === "2026-12-20T06:30:00.000Z");
check("date normalization does not mutate the submitted edit", JSON.stringify(zonedEdit) === beforeZonedEdit);
const yearRollover = normalizeAdminEventUpdate({
  ...valid, startAt: "2026-12-31T23:30-04:00", endAt: "2027-01-01T01:30-04:00",
});
check("preserves negative offsets across a year boundary", yearRollover.ok
  && yearRollover.value.startAt === "2027-01-01T03:30:00.000Z"
  && yearRollover.value.endAt === "2027-01-01T05:30:00.000Z");
check("accepts an actual leap day with an explicit UTC time", normalizeAdminEventUpdate({
  ...valid, startAt: "2028-02-29T10:00Z", endAt: null,
}).ok);

for (const date of [
  "2027-12-20", // A date alone must not become 5:30 am IST.
  "2027-12-20T10:00:00", "2027-12-20 10:00:00", // No offset.
  "2027-02-29T10:00:00+05:30", "2027-02-30T10:00:00Z", "2027-04-31T10:00:00Z",
  "2027-13-01T10:00:00Z", "2027-12-20T24:00:00Z", "2027-12-20T10:60:00Z",
  "2027-12-20T10:00:60Z", "2027-12-20T10:00:00+24:00", "2027-12-20T10:00:00+05:99",
  "December 20, 2027 10:00:00 GMT+0530",
]) {
  check(`rejects ambiguous or impossible start ${date}`, !normalizeAdminEventUpdate({ ...valid, startAt: date, endAt: null }).ok);
  // All dates are later than the valid start: failure cannot be explained by ordering.
  check(`rejects ambiguous or impossible end ${date}`, !normalizeAdminEventUpdate({ ...valid, endAt: date }).ok);
}
for (const endAt of [null, undefined, "", "   "]) {
  const noEnd = normalizeAdminEventUpdate({ ...valid, endAt });
  check(`keeps an optional end absent: ${JSON.stringify(endAt)}`, noEnd.ok && noEnd.value.endAt === null);
}
check("rejects a non-string end instead of silently clearing it", !normalizeAdminEventUpdate({ ...valid, endAt: 42 }).ok);
check("compares instants when end and start use different offsets", !normalizeAdminEventUpdate({
  ...valid, endAt: "2026-09-20T10:00:00+05:30",
}).ok);

const online = normalizeAdminEventUpdate({ ...valid, isOnline: true });
check("online edits clear stale venue data", online.ok && online.value.venueName === null && online.value.venueAddress === null);

const free = normalizeAdminEventUpdate({ ...valid, priceType: "free" });
check("non-paid edits clear stale price notes", free.ok && free.value.priceNote === null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
