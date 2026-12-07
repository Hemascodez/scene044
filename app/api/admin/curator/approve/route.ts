import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import type { PoolClient } from 'pg';
import { checkCuratorAccess } from "@/lib/auth";
import { normalizeUrl } from "@/lib/domain";
import { findDuplicateEvent, DEDUP_HIGH_CONFIDENCE_THRESHOLD } from "@/lib/dedup";
import { CATEGORIES, type Category, type EventStatus, type PriceType } from "@/lib/types";
import { eventCityError, normalizeEventCity } from "@/lib/eventLocations";
import { parseSourceEventDate } from "@/lib/eventSourceDates";

/** Lifecycle states a curator may publish into. `expired` is excluded — there
 *  is no reason to publish something already over. */
const PUBLISHABLE_STATUSES: EventStatus[] = ["live", "postponed", "cancelled", "expired"];

/** Items open for review. `needs_correction` is included so a parked draft can
 *  be finished and published without being reopened first. */
const REVIEWABLE_ITEM_STATUSES = ["curator_pending", "needs_correction"];

interface ApproveBody {
  discoveryItemId: number;
  title: string;
  summary: string | null;
  /** One scannable sentence for "At a glance". Optional: older callers and a
   *  curator who skipped it publish exactly as before — the page falls back
   *  to the summary's first sentence (lib/client/sceneEvent.ts). */
  gist?: string | null;
  /** Up to 3 short attendee outcomes for the "What you'll get" list. */
  highlights?: string[];
  tags?: string[];
  isPromoted?: boolean;
  category: Category;
  startAt: string | null;
  endAt: string | null;
  isOnline: boolean;
  venueName: string | null;
  venueAddress: string | null;
  city?: string;
  organizerName: string | null;
  posterImageUrl: string | null;
  priceType?: PriceType | null;
  priceNote?: string | null;
  chennaiRelevanceScore: number;
  /** Optional lifecycle override; defaults to `live`. */
  status?: EventStatus;
  /** Optional outbound destination override (a registration page that differs
   *  from the page the candidate was discovered on). Defaults to the item URL. */
  primarySourceUrl?: string | null;
}

/** Only absolute http(s) URLs are storable — anything else could produce a
 *  `javascript:` or `data:` destination on a public "View event" link. */
/** Absolute http(s) URL, unchanged. Reused for primarySourceUrl, which is
 *  always an external link and never one of ours. */
function safeHttpUrl(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * A poster is either a full external URL, or one of ours — `/api/poster/<id>`,
 * which is what lib/posterStore.ts hands back from every curator upload.
 *
 * `new URL("/api/poster/7")` with no base throws: it has no scheme to parse,
 * so safeHttpUrl alone rejected every self-hosted poster as invalid, even
 * though it is exactly the correct, expected shape. This was blocking
 * publishing on every curator-uploaded poster with a misleading error.
 */
function safePosterUrl(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  if (/^\/api\/poster\/\d+$/.test(raw)) return raw;
  return safeHttpUrl(raw);
}

export async function POST(request: Request) {
  if (!(await checkCuratorAccess(request))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: ApproveBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }

  const discoveryItemId = Number(body.discoveryItemId);
  if (!Number.isInteger(discoveryItemId) || discoveryItemId <= 0) {
    return NextResponse.json({ error: "invalid discoveryItemId" }, { status: 400 });
  }
  if (!(CATEGORIES as readonly string[]).includes(body.category)) {
    return NextResponse.json({ error: "invalid category" }, { status: 400 });
  }
  if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }
  const city = normalizeEventCity(body.city);
  const cityError = eventCityError(body);
  if (cityError) return NextResponse.json({ error: cityError }, { status: 400 });
  const eventStatus: EventStatus = body.status ?? "live";
  if (!PUBLISHABLE_STATUSES.includes(eventStatus)) {
    return NextResponse.json(
      { error: "invalid status", allowed: PUBLISHABLE_STATUSES },
      { status: 400 },
    );
  }
  if (body.primarySourceUrl && !safeHttpUrl(body.primarySourceUrl)) {
    return NextResponse.json({ error: "primarySourceUrl must be an http(s) URL" }, { status: 400 });
  }
  if (body.posterImageUrl && !safePosterUrl(body.posterImageUrl)) {
    return NextResponse.json(
      { error: "posterImageUrl must be an http(s) URL or /api/poster/<id>" },
      { status: 400 },
    );
  }
  if (body.priceType != null && body.priceType !== "free" && body.priceType !== "paid") {
    return NextResponse.json({ error: "priceType must be 'free', 'paid' or null" }, { status: 400 });
  }
  if (body.highlights && (!Array.isArray(body.highlights) || body.highlights.some((value) => typeof value !== "string"))) {
    return NextResponse.json({ error: "highlights must be an array of strings" }, { status: 400 });
  }
  if ((body.highlights?.length ?? 0) > 3) {
    return NextResponse.json({ error: "at most 3 highlights allowed" }, { status: 400 });
  }
  const highlights = (body.highlights ?? []).map((value) => value.trim()).filter(Boolean);
  if (highlights.length > 0 && !body.summary?.trim()) {
    return NextResponse.json({ error: "highlights require a summary" }, { status: 400 });
  }
  if (highlights.some((perk) => perk.length > 72)) {
    return NextResponse.json({ error: "highlights must be 72 characters or fewer" }, { status: 400 });
  }
  if (new Set(highlights.map((perk) => perk.toLowerCase())).size !== highlights.length) {
    return NextResponse.json({ error: "highlights must be unique" }, { status: 400 });
  }
  const summaryWords = body.summary?.trim().split(/\s+/).filter(Boolean).length ?? 0;
  if (summaryWords > 100) {
    return NextResponse.json({ error: "summary must be 100 words or fewer" }, { status: 400 });
  }
  if (body.tags && (!Array.isArray(body.tags) || body.tags.some((value) => typeof value !== "string"))) {
    return NextResponse.json({ error: "tags must be an array of strings" }, { status: 400 });
  }
  if ((body.tags?.length ?? 0) > 6) {
    return NextResponse.json({ error: "at most 6 tags allowed" }, { status: 400 });
  }
  const tags = (body.tags ?? []).map((tag) => tag.trim().replace(/^#+/, "")).filter(Boolean);
  if (tags.some((tag) => tag.length > 24)) {
    return NextResponse.json({ error: "tags must be 24 characters or fewer" }, { status: 400 });
  }
  if (new Set(tags.map((tag) => tag.toLowerCase())).size !== tags.length) {
    return NextResponse.json({ error: "tags must be unique" }, { status: 400 });
  }
  if (body.isPromoted != null && typeof body.isPromoted !== "boolean") {
    return NextResponse.json({ error: "isPromoted must be a boolean" }, { status: 400 });
  }
  const startAt = parseSourceEventDate(body.startAt);
  const endAt = parseSourceEventDate(body.endAt);
  if (!startAt?.includes("T")) {
    return NextResponse.json({ error: "A valid start date, time and timezone are required" }, { status: 400 });
  }
  if (body.endAt && (!endAt?.includes("T") || Date.parse(endAt) <= Date.parse(startAt))) {
    return NextResponse.json({ error: "The end must include a valid time and timezone after the start" }, { status: 400 });
  }
  body.startAt = startAt;
  body.endAt = endAt;

  let client: PoolClient | undefined;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const query = client.query.bind(client);
    // Hold the current review state through every publication write. A stale
    // preview cannot publish after another curator rejects the candidate.
    const { rows } = await query<{ id: number; url: string; source_domain: string; status: string; event_id: number | null }>(
      "SELECT id, url, source_domain, status, event_id FROM discovery_items WHERE id = $1 FOR UPDATE",
      [discoveryItemId],
    );
    const item = rows[0];
    if (!item) {
      await query('ROLLBACK');
      return NextResponse.json({ error: "not found" }, { status: 404 });
    }
    if (!REVIEWABLE_ITEM_STATUSES.includes(item.status) || item.event_id != null) {
      await query('ROLLBACK');
      return NextResponse.json(
        { error: "not open for curator review", status: item.status },
        { status: 409 },
      );
    }

    // The curator can point "View event" at a registration page that differs
    // from where the candidate was found; the discovery URL is still recorded
    // in event_sources below either way.
    const destinationUrl = safeHttpUrl(body.primarySourceUrl) ?? item.url;

    const relevance = Math.min(1, Math.max(0, Number(body.chennaiRelevanceScore) || 0));

    // A human already vetted this specific item — only a HIGH-confidence dedup
    // match short-circuits to a merge. Anything below that creates a new event
    // rather than bouncing back into curator review a second time.
    const dup = await findDuplicateEvent({
      title: body.title,
      startAt: body.startAt ?? null,
      isOnline: !!body.isOnline,
      venueName: body.venueName ?? null,
      city,
      organizerName: body.organizerName ?? null,
      category: body.category,
      url: item.url,
    });

    if (dup && dup.score >= DEDUP_HIGH_CONFIDENCE_THRESHOLD) {
      await query(
        `INSERT INTO event_sources (event_id, source_url, source_domain, discovery_item_id)
         VALUES ($1,$2,$3,$4) ON CONFLICT (event_id, source_url) DO NOTHING`,
        [dup.eventId, normalizeUrl(item.url), item.source_domain, item.id],
      );
      await query(
        "UPDATE discovery_items SET status = 'duplicate', event_id = $1, curator_draft = NULL WHERE id = $2",
        [dup.eventId, item.id],
      );
      await query('COMMIT');
      return NextResponse.json({ ok: true, status: "duplicate", eventId: dup.eventId });
    }

    const {
      rows: [eventRow],
    } = await query<{ id: number }>(
      `INSERT INTO events (title, summary, gist, highlights, tags, is_promoted, category, start_at, end_at, is_online, venue_name, venue_address, organizer_name, poster_image_url, price_type, price_note, primary_source_url, source_type, chennai_relevance_score, status, city, last_verified_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'curator',$18,$19,$20, now()) RETURNING id`,
      [
        body.title.trim(),
        body.summary ?? null,
        (body.gist ?? "").toString().trim().slice(0, 140) || null,
        highlights.slice(0, 3),
        tags,
        body.isPromoted === true,
        body.category,
        body.startAt ?? null,
        body.endAt ?? null,
        !!body.isOnline,
        body.venueName ?? null,
        body.venueAddress ?? null,
        body.organizerName ?? null,
        body.posterImageUrl ?? null,
        body.priceType ?? null,
        (body.priceNote ?? "").trim() || null,
        normalizeUrl(destinationUrl),
        relevance,
        eventStatus,
        city ?? "",
      ],
    );

    await query(
      `INSERT INTO event_sources (event_id, source_url, source_domain, discovery_item_id)
       VALUES ($1,$2,$3,$4) ON CONFLICT (event_id, source_url) DO NOTHING`,
      [eventRow.id, normalizeUrl(item.url), item.source_domain, item.id],
    );
    await query(
      "UPDATE discovery_items SET status = 'curator_approved', event_id = $1, curator_draft = NULL WHERE id = $2",
      [eventRow.id, item.id],
    );
    await query('COMMIT');
    return NextResponse.json({ ok: true, status: "created", eventId: eventRow.id });
  } catch (err) {
    await client?.query('ROLLBACK').catch(() => {});
    return NextResponse.json({ ok: false, error: String(err).slice(0, 500) }, { status: 500 });
  } finally {
    client?.release();
  }
}
