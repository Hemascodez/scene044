import { CATEGORIES, type Category, type EventStatus, type PriceType } from "@/lib/types";
import { eventCityError } from "@/lib/eventLocations";
import { parseSourceEventDate } from "@/lib/eventSourceDates";

/**
 * The shape a curator edits and the server persists to
 * `discovery_items.curator_draft`.
 *
 * Dates are kept as separate date/time strings because that's what the form's
 * native `<input type="date">` / `<input type="time">` pair produces; they're
 * combined into an IST instant only at the boundary (see `draftToInstant`).
 * Storing a half-typed ISO string would mean persisting invalid timestamps.
 */
export interface CuratorDraft {
  title: string;
  summary: string;
  /** One scannable sentence for the event page's "At a glance" block. Same
   *  field the extraction pipeline writes via lib/summarize.ts — a curator-
   *  entered event skips that pass, so this is how it gets one too, either
   *  typed by hand or filled by "Ask AI to draft this". */
  gist: string;
  /** Up to 3 short, concrete attendee outcomes — the "What you'll get" list
   *  under the glance. Empty renders nothing, which is the honest default for
   *  an event nobody has written outcomes for yet. */
  highlights: string[];
  tags: string[];
  isPromoted: boolean;
  category: Category | "";
  startDate: string; // yyyy-mm-dd (IST)
  startTime: string; // HH:mm (IST)
  endDate: string;
  endTime: string;
  isOnline: boolean;
  venueName: string;
  venueAddress: string;
  /** Optional only for drafts saved before city selection was introduced. */
  city?: string;
  organizerName: string;
  /** The outbound "View event" destination. Falls back to the source URL. */
  registrationUrl: string;
  posterImageUrl: string;
  /** "" means the source never stated a price — stored as NULL, shown as nothing. */
  priceType: PriceType | "";
  priceNote: string;
  status: Extract<EventStatus, "live" | "postponed" | "cancelled" | "expired">;
}

export function emptyCuratorDraft(): CuratorDraft {
  return {
    title: "",
    summary: "",
    gist: "",
    highlights: [],
    tags: [],
    isPromoted: false,
    category: "",
    startDate: "",
    startTime: "",
    endDate: "",
    endTime: "",
    isOnline: false,
    venueName: "",
    venueAddress: "",
    city: "",
    organizerName: "",
    registrationUrl: "",
    posterImageUrl: "",
    priceType: "",
    priceNote: "",
    status: "live",
  };
}

/** IST is a fixed UTC+05:30 offset with no DST, so this conversion is exact. */
const IST_OFFSET = "+05:30";

export function draftToInstant(date: string, time: string): string | null {
  if (!date || !time) return null;
  return parseSourceEventDate(`${date}T${time}:00${IST_OFFSET}`);
}

/** Splits a stored UTC instant back into the IST date/time the form expects. */
export function instantToDraftParts(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { date: iso, time: "" };
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return { date: "", time: "" };
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(ms));
  const map: Record<string, string> = {};
  for (const p of parts) if (p.type !== "literal") map[p.type] = p.value;
  const hour = String(Number(map.hour) % 24).padStart(2, "0");
  return { date: `${map.year}-${map.month}-${map.day}`, time: `${hour}:${map.minute}` };
}

/** Blocking problems only — anything that would publish a misleading card. */
export function validateDraftForPublish(draft: CuratorDraft): string[] {
  const errors: string[] = [];
  if (!draft.title.trim()) errors.push("Title required");
  if (!draft.category) errors.push("Category required");
  else if (!(CATEGORIES as readonly string[]).includes(draft.category)) errors.push("Unknown category");
  if (!draft.startDate) errors.push("Start date required");
  if (!draft.startTime) errors.push("Start time required — check the organizer’s schedule");
  if (draft.endDate && !draft.endTime) errors.push("End time required when an end date is entered");
  if (draft.endTime && !draft.endDate) errors.push("End date required when an end time is entered");
  if (!draft.isOnline && !draft.venueName.trim() && !draft.venueAddress.trim()) {
    errors.push("Venue or address required for in-person events");
  }
  const cityError = eventCityError(draft);
  if (cityError) errors.push(cityError);
  const start = draftToInstant(draft.startDate, draft.startTime);
  const end = draftToInstant(draft.endDate, draft.endTime);
  if (draft.startDate && !start) errors.push("Start date is not a valid date");
  if (draft.endDate && !end) errors.push("End date is not a valid date");
  if (start && end && Date.parse(end) <= Date.parse(start)) errors.push("End must be after start");
  if (draft.registrationUrl.trim() && !/^https?:\/\/\S+$/i.test(draft.registrationUrl.trim())) {
    errors.push("Registration URL must be http(s)");
  }
  /*
   * Poster URL has a second valid shape: /api/poster/<id>, which is exactly
   * what every curator upload produces (lib/posterStore.ts) — the image is
   * re-hosted on our own origin rather than linked externally. The plain
   * http(s)-only check rejected that shape outright, so this ran before the
   * publish request even reached the server and blocked every uploaded poster
   * with this exact message, regardless of the same fix already made in
   * app/api/admin/curator/approve/route.ts.
   */
  const poster = draft.posterImageUrl.trim();
  if (poster && !/^https?:\/\/\S+$/i.test(poster) && !/^\/api\/poster\/\d+$/.test(poster)) {
    errors.push("Poster URL must be http(s)");
  }
  if (draft.highlights.length > 3) errors.push("At most 3 perks allowed");
  const highlights = draft.highlights.map((perk) => perk.trim()).filter(Boolean);
  if (highlights.some((perk) => perk.length > 72)) errors.push("Perks must be 72 characters or fewer");
  if (new Set(highlights.map((perk) => perk.toLowerCase())).size !== highlights.length) {
    errors.push("Perks must be unique");
  }
  if (highlights.length > 0 && !draft.summary.trim()) {
    errors.push("Perks require a summary");
  }
  const summaryWords = draft.summary.trim().split(/\s+/).filter(Boolean).length;
  if (summaryWords > 100) errors.push("Description must be 100 words or fewer");
  const tags = draft.tags.map((tag) => tag.trim().replace(/^#+/, "")).filter(Boolean);
  if (draft.tags.length > 6) errors.push("At most 6 tags allowed");
  if (tags.some((tag) => tag.length > 24)) errors.push("Tags must be 24 characters or fewer");
  if (new Set(tags.map((tag) => tag.toLowerCase())).size !== tags.length) {
    errors.push("Tags must be unique");
  }
  return errors;
}

/** Non-blocking things a curator should look at before publishing. */
export function draftWarnings(draft: CuratorDraft): string[] {
  const warnings: string[] = [];
  if (!draft.startTime) warnings.push("No start time — confirm it with the organizer before publishing");
  if (!draft.summary.trim()) warnings.push("No summary — the detail view will look bare");
  if (!draft.gist.trim()) warnings.push("No gist — “At a glance” will fall back to the summary's first sentence");
  if (draft.highlights.filter((h) => h.trim()).length === 0) {
    warnings.push("No highlights — the “What you'll get” list will be empty");
  }
  if (!draft.organizerName.trim()) warnings.push("No organizer — card shows “Organizer not available”");
  if (!draft.posterImageUrl.trim()) warnings.push("No poster — a category Scene image will be used");
  if (!draft.priceType) warnings.push("Price not stated — no Free/Paid chip will show, and it won't appear under “Free to attend”");
  if (!draft.endDate && !draft.endTime) warnings.push("No end time — calendar entries assume 2 hours");
  return warnings;
}
