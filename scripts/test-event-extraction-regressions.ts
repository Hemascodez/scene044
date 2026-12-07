import assert from "node:assert/strict";
import { load } from "cheerio";
import { extractEventDocument, validateExtractedEvent } from "../lib/extract";
import { findCheapEventDate } from "../lib/eventDates";
import { instantToDraftParts } from "../lib/curatorDraft";
import { sourceScheduleSupports } from "../lib/eventSourceDates";

const url = "https://luma.com/current-session";
const schema = (changes = {}) => ({
  "@type": "Event", name: "Current session", url,
  startDate: "2099-12-06T11:00:00+05:30", endDate: "2099-12-06T13:00:00+05:30",
  location: { "@type": "Place", name: "Reading Hall", address: { addressLocality: "Chennai", addressCountry: "IN" } },
  ...changes,
});
const html = (value: unknown) => `<script type="application/ld+json">${JSON.stringify(value)}</script><body>Current session details</body>`;
async function event(value: unknown) {
  const result = await extractEventDocument(html(value), url);
  assert.equal(result.kind, "event");
  if (result.kind !== "event") throw new Error("Expected event");
  return result.event;
}

async function main() {
  assert.equal(sourceScheduleSupports("2099-12-06T05:30:00.000Z", "6 December 2099, 11 AM", "Asia/Kolkata"), true);
  assert.equal(sourceScheduleSupports("2099-12-06T05:30:00.000Z", "December 6, 2099, 11:00 AM – 1:00 PM", "Asia/Kolkata"), true);
  assert.equal(sourceScheduleSupports("2099-12-06T05:30:00.000Z", "December 6, 2099, 11 PM", "Asia/Kolkata"), false, "AM/PM mistakes need review");
  assert.equal(sourceScheduleSupports("2099-12-06T11:00:00.000Z", "6 December 2099, 11 AM", "Asia/Kolkata"), false, "a model must not relabel IST as UTC");
  assert.equal(sourceScheduleSupports("2099-12-06T05:30:00.000Z", "6 December 2098, 11 AM", "Asia/Kolkata"), false, "wrong years need review");
  assert.equal(sourceScheduleSupports("2099-12-06T05:30:00.000Z", "6 December, 11 AM", "Asia/Kolkata"), false, "missing years are not guessed from today's date");
  // Real Eventbrite shape: an end DATE is not a midnight end TIME.
  const dateOnlyEnd = await event(schema({ endDate: "2099-12-06" }));
  assert.equal(dateOnlyEnd.endAt, null);
  assert.equal(validateExtractedEvent(dateOnlyEnd).valid, true);
  assert.equal((await event(schema({ startDate: "2099-12-06T11:00:00", endDate: "2099-12-06T13:00:00" }))).startAt,
    "2099-12-06T05:30:00.000Z", "an explicitly Indian venue uses IST, never the server timezone");
  assert.equal((await event(schema({ startDate: "2099-12-06T11:00:00Z" }))).startAt,
    "2099-12-06T11:00:00.000Z", "an explicit source offset always wins");
  assert.equal((await event(schema({ startDate: "2099-02-30T11:00:00+05:30" }))).startAt, null,
    "impossible civil dates must not roll into March");
  const unzoned = await event(schema({ startDate: "2099-12-06T11:00:00", location: { name: "Unspecified venue" } }));
  assert.equal(unzoned.startAt, null, "unknown timezone must not silently become UTC or IST");
  assert.equal(validateExtractedEvent({ ...dateOnlyEnd, startAt: null, endAt: "2099-12-06T10:00:00Z" }).valid, false,
    "an end time cannot stand in for a missing start");

  const related = schema({ name: "Old related event", url: "https://luma.com/old-session", startDate: "2020-01-01T09:00:00Z", endDate: "2020-01-01T10:00:00Z" });
  assert.equal((await event([related, schema()])).title, "Current session", "select this URL's event rather than the first Event node");
  assert.equal((await event([{ ...related, "@id": "#recommendation" }, schema()])).title, "Current session", "a local recommendation ID cannot override the main event URL");
  const mixed = html({ "@graph": [{ "@type": "Product", startDate: "2020-01-01" }, related, schema({ endDate: undefined })] });
  assert.deepEqual(findCheapEventDate(load(mixed), url), {
    startAt: "2099-12-06T05:30:00.000Z", endAt: null, source: "json_ld",
  }, "the cheap gate must use the same event and never borrow another node's end date");
  const ambiguous = await extractEventDocument(html([schema({ url: undefined }), schema({ url: undefined, name: "Another session" })]), url);
  assert.equal(ambiguous.kind, "none", "multiple unidentifiable events require review rather than an arbitrary choice");
  assert.deepEqual(instantToDraftParts("2099-12-06"), { date: "2099-12-06", time: "" }, "a date-only source must not appear as 5:30am in curator");
  const savedFetch = globalThis.fetch, savedKey = process.env.OPENAI_API_KEY;
  try {
    process.env.OPENAI_API_KEY = "fixture-no-real-key";
    let prompt = "";
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input), "https://api.openai.com/v1/responses");
      prompt = JSON.parse(String(init?.body)).input[0].content;
      return Response.json({ output: [{ type: "function_call", name: "extract_event", call_id: "fixture", arguments: JSON.stringify({
        is_event: true, title: "Current session", is_online: false, city: "Chennai", confidence: .99,
        start_at: "2099-01-01T10:00:00Z", end_at: "2099-01-01T11:00:00Z",
      }) }] });
    };
    const prose = `<meta property="event:start_time" content="2099-12-06T11:00:00+05:30"><meta property="event:end_time" content="2099-12-06T13:00:00+05:30"><body><nav>${"NOISY_NAV ".repeat(1000)}</nav><main><h1>Current session</h1><p>December 6, 2099</p><p>11:00 AM</p><p>Build projects with Chennai developers, share progress, get feedback and discuss practical engineering decisions together.</p></main></body>`;
    const fallback = await extractEventDocument(prose, url, "fixture");
    assert.equal(fallback.kind, "event");
    if (fallback.kind === "event") {
      assert.equal(fallback.event.startAt, "2099-12-06T05:30:00.000Z", "explicit metadata beats the model's wrong year/date/time");
      assert.equal(fallback.event.endAt, "2099-12-06T07:30:00.000Z");
    }
    assert.ok(prompt.includes("December 6, 2099 11:00 AM"), "adjacent blocks retain date/time boundaries");
    assert.ok(!prompt.includes("NOISY_NAV"), "navigation cannot consume the model's source budget");
  } finally {
    globalThis.fetch = savedFetch;
    if (savedKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = savedKey;
  }
  console.log("PASS source-date regressions: Eventbrite, timezone, civil dates, main-event identity and curator date precision");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
