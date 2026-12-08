import { normalizeUrl } from "@/lib/domain";
import { CATEGORIES, type Category, type EventStatus, type PriceType } from "@/lib/types";
import { eventCityError, normalizeEventCity } from "@/lib/eventLocations";
import { parseSourceEventDate } from "@/lib/eventSourceDates";

const EDITABLE_STATUSES: EventStatus[] = ["live", "updated", "postponed", "cancelled", "expired"];

export interface NormalizedAdminEventUpdate {
  eventId: number;
  title: string;
  summary: string | null;
  highlights: string[];
  tags: string[];
  isPromoted: boolean;
  category: Category;
  startAt: string;
  endAt: string | null;
  isOnline: boolean;
  venueName: string | null;
  venueAddress: string | null;
  city: string | null;
  organizerName: string | null;
  posterImageUrl: string | null;
  priceType: PriceType | null;
  priceNote: string | null;
  primarySourceUrl: string;
  status: EventStatus;
}

export type AdminEventUpdateResult =
  | { ok: true; value: NormalizedAdminEventUpdate }
  | { ok: false; error: string };

/** Title-only edits cannot accidentally replace ticketing, dates or other curator content. */
export function normalizeAdminEventRename(input: unknown):
  | { ok: true; value: { eventId: number; title: string; expectedTitle: string } }
  | { ok: false; error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'invalid JSON body' };
  const body = input as Record<string, unknown>;
  if (Object.keys(body).some(key => !['eventId', 'title', 'expectedTitle'].includes(key))) return { ok: false, error: 'Only the event title can be changed here' };
  if (!Number.isSafeInteger(body.eventId) || Number(body.eventId) <= 0) return { ok: false, error: 'invalid eventId' };
  if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 200 || /[\u0000-\u001f\u007f]/.test(body.title)) return { ok: false, error: 'Enter an event title of 1–200 characters' };
  if (typeof body.expectedTitle !== 'string' || !body.expectedTitle.trim()) return { ok: false, error: 'The current title is required to prevent overwriting another edit' };
  return { ok: true, value: { eventId: Number(body.eventId), title: body.title.trim(), expectedTitle: body.expectedTitle } };
}

const fail = (error: string): AdminEventUpdateResult => ({ ok: false, error });
const cleanNullable = (value: unknown): string | null =>
  typeof value === "string" ? value.trim() || null : null;

function safeHttpUrl(value: unknown): string | null {
  const raw = cleanNullable(value);
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return normalizeUrl(parsed.toString());
  } catch {
    return null;
  }
}

function safePosterUrl(value: unknown): string | null {
  const raw = cleanNullable(value);
  if (!raw) return null;
  if (/^\/api\/poster\/\d+$/.test(raw)) return raw;
  // Edition artwork lives in public/; retain the local path used for art direction.
  if (/^\/events\/chapter-lounge\/(?:\d{4}-\d{2}-\d{2}\/)?poster\.(?:jpg|png)$/.test(raw)) return raw;
  if (/^\/events\/madras-adda\/\d{4}-\d{2}-\d{2}\/poster\.webp$/.test(raw)) return raw;
  return safeHttpUrl(raw);
}

export function normalizeAdminEventUpdate(input: unknown): AdminEventUpdateResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) return fail("invalid JSON body");
  const body = input as Record<string, unknown>;
  const eventId = Number(body.eventId);
  if (!Number.isInteger(eventId) || eventId <= 0) return fail("invalid eventId");

  const title = cleanNullable(body.title);
  if (!title) return fail("title is required");
  if (!(CATEGORIES as readonly unknown[]).includes(body.category)) return fail("invalid category");

  const startAt = parseSourceEventDate(body.startAt);
  if (!startAt?.includes("T")) return fail("start date must include a valid date, time and explicit UTC offset");
  const rawEndAt = typeof body.endAt === "string" ? body.endAt.trim() : body.endAt;
  const endAt = parseSourceEventDate(rawEndAt);
  if (rawEndAt != null && rawEndAt !== "" && !endAt?.includes("T")) {
    return fail("end date must include a valid date, time and explicit UTC offset");
  }
  if (endAt && Date.parse(endAt) <= Date.parse(startAt)) {
    return fail("end date must be after start");
  }
  if (typeof body.isOnline !== "boolean") return fail("isOnline must be a boolean");

  const venueName = cleanNullable(body.venueName);
  const venueAddress = cleanNullable(body.venueAddress);
  if (!body.isOnline && !venueName && !venueAddress) {
    return fail("venue or address required for in-person events");
  }
  const city = normalizeEventCity(body.city);
  const cityError = eventCityError({ city: body.city, isOnline: body.isOnline, venueName, venueAddress });
  if (cityError) return fail(cityError);

  const summary = cleanNullable(body.summary);
  if (summary && summary.split(/\s+/).length > 100) return fail("description must be 100 words or fewer");
  if (!Array.isArray(body.highlights) || body.highlights.some((value) => typeof value !== "string")) {
    return fail("highlights must be an array of strings");
  }
  if (body.highlights.length > 3) return fail("at most 3 perks allowed");
  const highlights = body.highlights.map((value) => value.trim()).filter(Boolean);
  if (highlights.length && !summary) return fail("perks require a summary");
  if (highlights.some((perk) => perk.length > 72)) return fail("perks must be 72 characters or fewer");
  if (new Set(highlights.map((perk) => perk.toLowerCase())).size !== highlights.length) {
    return fail("perks must be unique");
  }

  if (!Array.isArray(body.tags) || body.tags.some((value) => typeof value !== "string")) {
    return fail("tags must be an array of strings");
  }
  if (body.tags.length > 6) return fail("at most 6 tags allowed");
  const tags = body.tags.map((tag) => tag.trim().replace(/^#+/, "")).filter(Boolean);
  if (tags.some((tag) => tag.length > 24)) return fail("tags must be 24 characters or fewer");
  if (new Set(tags.map((tag) => tag.toLowerCase())).size !== tags.length) return fail("tags must be unique");
  if (typeof body.isPromoted !== "boolean") return fail("isPromoted must be a boolean");

  const status = body.status as EventStatus;
  if (!EDITABLE_STATUSES.includes(status)) return fail("invalid status");
  const primarySourceUrl = safeHttpUrl(body.primarySourceUrl);
  if (!primarySourceUrl) return fail("primarySourceUrl must be an http(s) URL");
  const posterImageUrl = safePosterUrl(body.posterImageUrl);
  if (body.posterImageUrl && !posterImageUrl) return fail("invalid poster URL");

  const priceType = body.priceType == null || body.priceType === "" ? null : body.priceType;
  if (priceType !== null && priceType !== "free" && priceType !== "paid") return fail("invalid priceType");

  return {
    ok: true,
    value: {
      eventId,
      title,
      summary,
      highlights,
      tags,
      isPromoted: body.isPromoted,
      category: body.category as Category,
      startAt,
      endAt,
      isOnline: body.isOnline,
      venueName: body.isOnline ? null : venueName,
      venueAddress: body.isOnline ? null : venueAddress,
      city,
      organizerName: cleanNullable(body.organizerName),
      posterImageUrl,
      priceType: priceType as PriceType | null,
      priceNote: priceType === "paid" ? cleanNullable(body.priceNote) : null,
      primarySourceUrl,
      status,
    },
  };
}
