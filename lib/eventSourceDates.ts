import { eventAddressRegion } from "./eventLocations";

/** Source clocks are not server clocks. Preserve explicit offsets, use IST
 * only with an explicit Indian venue/timezone, and leave ambiguity for review. */
export function sourceEventTimeZone(input: {
  isOnline: boolean; city?: string | null; venueAddress?: string | null;
  country?: unknown; timeZone?: unknown;
}): string | null {
  if (typeof input.timeZone === "string" && input.timeZone.trim()) return input.timeZone.trim();
  if (input.isOnline) return null;
  const country = typeof input.country === "object" && input.country
    ? (input.country as Record<string, unknown>).name : input.country;
  if (typeof country === "string" && country.trim() && !/^(?:in|ind|india)$/i.test(country.trim())) return null;
  if ((typeof country === "string" && /^(?:in|ind|india)$/i.test(country.trim()))
    || eventAddressRegion(input.city ?? "") || /(?:^|[,;\n])\s*India\s*$/i.test(input.venueAddress ?? "")) return "Asia/Kolkata";
  return null;
}

export function parseSourceEventDate(value: unknown, timeZone: string | null = null): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/i);
  if (!match) return null;
  const [, y, m, d, hour, minute, second, fraction, offset] = match;
  const civil = new Date(`${y}-${m}-${d}T00:00:00Z`);
  if (!Number.isFinite(civil.getTime()) || civil.toISOString().slice(0, 10) !== `${y}-${m}-${d}`) return null;
  // A date alone is useful for curator review, but never invent its clock.
  if (hour === undefined) return `${y}-${m}-${d}`;
  if (Number(hour) > 23 || Number(minute) > 59 || Number(second ?? 0) > 59) return null;
  const zone = offset ?? (/^(?:Asia\/(?:Kolkata|Calcutta)|\+05:30)$/i.test(timeZone ?? "") ? "+05:30"
    : /^(?:UTC|Etc\/UTC|GMT|Z)$/i.test(timeZone ?? "") ? "Z" : null);
  if (!zone) return null;
  const instant = Date.parse(`${y}-${m}-${d}T${hour}:${minute}:${second ?? "00"}${fraction ?? ""}${zone.toUpperCase()}`);
  return Number.isFinite(instant) ? new Date(instant).toISOString() : null;
}

export function parseSourceEventDates(start: unknown, end: unknown, timeZone: string | null = null) {
  const startAt = parseSourceEventDate(start, timeZone);
  const parsedEnd = parseSourceEventDate(end, timeZone);
  // Eventbrite often publishes a timed start and date-only end. That is an
  // unknown end time, not midnight before the start or an assumed duration.
  return { startAt, endAt: parsedEnd?.includes("T") ? parsedEnd : null };
}

/** A model's high confidence is not date evidence. For prose-only sources,
 * check the actual calendar day AND clock against its verbatim schedule.
 * Unrecognised formats stay in review instead of becoming confident guesses. */
export function sourceScheduleSupports(instant: string, evidence: string, timeZone: string | null): boolean {
  const text = evidence.normalize("NFKC").replace(/\s+/g, " ").trim();
  const timed = instant.includes("T");
  for (const match of text.matchAll(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})/gi)) {
    if (timed && parseSourceEventDate(match[0]) === instant) return true;
  }
  // An explicit source timezone takes priority over venue locality.
  const zone = /(?:Asia\/(?:Kolkata|Calcutta)|(?:UTC|GMT)\s*\+0?5:30)/i.test(text) ? "Asia/Kolkata"
    : /\b(?:UTC|GMT)\b(?!\s*[+-])/i.test(text) ? "UTC" : timeZone;
  if (timed && !zone) return false;
  const parts = timed ? Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: zone!, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(instant)).map(part => [part.type, part.value]))
    : { year: instant.slice(0, 4), month: instant.slice(5, 7), day: instant.slice(8, 10), hour: "", minute: "" };
  const month = ["Jan(?:uary)?", "Feb(?:ruary)?", "Mar(?:ch)?", "Apr(?:il)?", "May", "Jun(?:e)?",
    "Jul(?:y)?", "Aug(?:ust)?", "Sep(?:t|tember)?", "Oct(?:ober)?", "Nov(?:ember)?", "Dec(?:ember)?"][Number(parts.month) - 1];
  const day = Number(parts.day), year = parts.year;
  const hasDay = new RegExp(`\\b(?:${year}-${parts.month}-${parts.day}|${day}(?:st|nd|rd|th)?\\s+${month}\\.?[,]?\\s+${year}|${month}\\.?\\s+${day}(?:st|nd|rd|th)?[,]?\\s+${year})(?=T|\\b)`, "i").test(text);
  if (!hasDay || !timed) return hasDay;
  const hour = Number(parts.hour), minute = parts.minute;
  const meridiem = hour >= 12 ? "p" : "a";
  const clock12 = `0?${hour % 12 || 12}${minute === "00" ? "(?::00)?" : `:${minute}`}\\s*${meridiem}\\.?m\\.?`;
  const clock24 = `0?${hour}:${minute}(?::\\d{2})?(?!\\d|\\s*[ap]\\.?m)`;
  return new RegExp(`\\b(?:${clock12}|${clock24})(?=\\b|\\s|$)`, "i").test(text);
}
