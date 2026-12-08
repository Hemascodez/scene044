import { pool, query } from "@/lib/db";
import { randomUUID } from "node:crypto";
import {
  MissingSearchCredentialsError,
  SearchRateLimitedError,
  runSearchQuery,
  selectSearchProvider,
  type SearchProvider,
} from "@/lib/search";
import { normalizeDomain, normalizeUrl } from "@/lib/domain";
import { classifyEventUrl } from "@/lib/eventUrlPatterns";
import { routeDiscoveryItem } from "@/lib/discoveryRouting";
import { extractFromUrl, validateExtractedEvent } from "@/lib/extract";
import { categorizeEvent } from "@/lib/categorize";
import {
  findDuplicateEvent,
  DEDUP_HIGH_CONFIDENCE_THRESHOLD,
  DEDUP_LOW_CONFIDENCE_THRESHOLD,
} from "@/lib/dedup";
import { importPosterFromUrl } from "@/lib/posterStore";
import { summarizeEvent } from "@/lib/summarize";
import { ASSUMED_DURATION_MS, EVENT_END_GRACE_MS, snippetLooksPast, stripSnippetMetadataPrefix } from "@/lib/eventDates";
import { safeFetchText } from "@/lib/safeFetch";
import type { ExtractionMeta } from "@/lib/types";
import { eventCityError } from "@/lib/eventLocations";
import { EVENT_DISCOVERY_FEED_CONFIG, EVENT_DISCOVERY_FEEDS, eventIngestionMarket, ingestionMarkets } from "./eventIngestionScope";
import { automaticCategoryPublicationIssue, automaticPublicationIssue, publicationLimit, retryDelayMs } from "./eventIngestionQuality";

/**
 * The discovery pipeline, independent of any HTTP runtime.
 *
 * This lives here rather than inside the route handlers because the production
 * trigger is a scheduled container that runs `scripts/run-pipeline.ts` and
 * exits — no request, no response, and crucially no function timeout. A full
 * sweep of the active queries takes ~98 seconds, which exceeds the function
 * limit on most hosts; running it as a plain process sidesteps that entirely
 * and keeps the app host swappable.
 *
 * The API routes remain as thin wrappers so a run can still be triggered by
 * hand, and so both paths can never drift apart.
 */

export const DEFAULT_QUERY_LIMIT = 20;
export const MAX_QUERY_LIMIT = 100;
export const EXTRACT_BATCH_LIMIT = 25;

interface SearchQueryRow {
  id: number;
  query_text: string;
  site_filter: string | null;
  discovery_market: string | null;
}

interface PendingDiscoveryItemRow {
  id: number;
  url: string;
  source_domain: string;
  title: string | null;
  snippet: string | null;
}

interface DiscoveryItemRow {
  id: number;
  url: string;
  source_domain: string;
  query_id: number | null;
  attempt_count: number;
  discovery_market: string | null;
}

/** One scheduled run shares these counters across politeness waits/passes.
 * Processed counts are real claims by scheduling hint; published counts use
 * the detail's actual location (online is its own bucket). */
export interface ExtractionRunState {
  processedByMarket: Record<string, number>;
  publishedByMarket: Record<string, number>;
  skippedItemIds: number[];
}
export function createExtractionRunState(): ExtractionRunState {
  return { processedByMarket: {}, publishedByMarket: {}, skippedItemIds: [] };
}
export interface IngestionFilter {
  markets?: readonly string[];
  itemIds?: readonly number[];
}
interface ExtractionOptions extends IngestionFilter {
  batchLimit?: number;
  maxPublish?: number;
  runState?: ExtractionRunState;
}
function itemIdFilter(ids?: readonly number[]): number[] {
  if (ids?.some(id => !Number.isSafeInteger(id) || id < 1)) throw new Error("itemIds must contain positive integers");
  return [...new Set(ids ?? [])];
}

interface SourceRateLimitRow {
  rate_limit_per_hour: number;
  last_fetched_at: string | null;
}

export interface DiscoveryResult {
  provider: string;
  queriesRun: number;
  queryLimit: number;
  siteFilter: string | null;
  creditsUsed: number;
  stoppedEarly: string | null;
  routed: {
    auto_processing: number;
    curator_pending: number;
    rejected: number;
    /** Dropped from the search snippet alone — no fetch, no model. */
    past_from_snippet: number;
    listing_pages_seen: number;
  };
}

export interface ExtractionResult {
  processed: number;
  extracted: number;
  merged: number;
  needsReview: number;
  rejected: number;
  expandedListings: number;
  enqueuedFromLists: number;
  /** Dropped before any model call because the page's own date had passed. */
  pastEvents: number;
  /** No readable date anywhere, including from the model — a human decides. */
  needsDateReview: number;
  /** Items remain, but every eligible domain is inside its politeness window. */
  rateLimited: boolean;
  retryScheduled: number;
  publicationLimitReached: boolean;
  nextRetryAt: string | null;
}

async function markDiscoveryItem(
  id: number,
  status: string,
  rejectionReason: string | null,
  extractionMeta: ExtractionMeta | null,
  eventId: number | null,
  leaseToken: string,
) {
  await query(
    `UPDATE discovery_items
     SET status = $1, rejection_reason = $2, extraction_meta = $3, event_id = $4,
         next_attempt_at = CASE WHEN $1 = 'expanded' THEN now() + interval '6 hours' ELSE NULL END,
         lease_token = NULL
     WHERE id = $5 AND status = 'auto_processing' AND lease_token = $6`,
    [status, rejectionReason, extractionMeta ? JSON.stringify(extractionMeta) : null, eventId, id, leaseToken],
  );
}

/** Explicit public feeds are re-expanded, so ON CONFLICT doesn't make a
 * calendar a one-time import. Respect manual source settings on every run. */
export async function refreshDiscoveryFeeds(opts: Pick<IngestionFilter, "markets"> = {}): Promise<number> {
  const markets = ingestionMarkets(opts.markets);
  let refreshed = 0;
  for (const { url, market } of EVENT_DISCOVERY_FEED_CONFIG) {
    if (markets.length && (!market || !markets.includes(market))) continue;
    const domain = normalizeDomain(url);
    const route = await routeDiscoveryItem(domain);
    if (route.status !== "auto_processing") continue;
    const result = await query(
      `INSERT INTO discovery_items (url, source_domain, title, status, origin, discovery_market)
       VALUES ($1,$2,'Public event feed','auto_processing','search',$3)
       ON CONFLICT (url) DO UPDATE SET status = 'auto_processing', rejection_reason = NULL, attempt_count = 0
       WHERE discovery_items.status = 'expanded' AND discovery_items.next_attempt_at <= now()`, [url, domain, market]);
    refreshed += result.rowCount ?? 0;
  }
  return refreshed;
}

/**
 * Runs search queries and routes whatever they surface.
 *
 * Throws MissingSearchCredentialsError when no provider is configured, so the
 * caller can report a setup problem once instead of failing every query
 * identically.
 */
export async function runDiscovery(opts: {
  limit?: number;
  site?: string;
  provider?: SearchProvider;
  markets?: readonly string[];
} = {}): Promise<DiscoveryResult> {
  const markets = ingestionMarkets(opts.markets);
  const provider = opts.provider ?? selectSearchProvider();

  // Free tiers differ by an order of magnitude (Google ~100/day, Firecrawl
  // ~350 searches/month), so the default comes from the provider itself.
  const limit =
    Number.isInteger(opts.limit) && (opts.limit as number) > 0
      ? Math.min(opts.limit as number, MAX_QUERY_LIMIT)
      : Math.min(provider.suggestedQueriesPerRun, DEFAULT_QUERY_LIMIT);

  const site = (opts.site ?? "").trim().toLowerCase();

  // Rotate: never-run queries (including newly seeded ones) go first, then the
  // least recently run. A full sweep therefore happens across several runs
  // without burning a whole day's quota at once.
  const { rows: queries } = await query<SearchQueryRow>(
    `SELECT id, query_text, site_filter, discovery_market FROM search_queries
     WHERE active = true
       AND ($2 = '' OR COALESCE(site_filter, '') ILIKE '%' || $2 || '%')
       AND (cardinality($3::text[]) = 0 OR discovery_market = ANY($3::text[]))
     ORDER BY CASE WHEN priority > 0 AND (last_run_at IS NULL OR last_run_at < now() - interval '20 hours') THEN 0 ELSE 1 END,
              last_run_at ASC NULLS FIRST, id ASC
     LIMIT $1`,
    [limit, site, markets],
  );

  let creditsUsed = 0;
  let queriesRun = 0;
  let stoppedEarly: string | null = null;

  for (const row of queries) {
    try {
      const { results, creditsUsed: cost } = await runSearchQuery(
        row.query_text,
        row.site_filter,
        provider,
      );
      creditsUsed += cost ?? 0;

      for (const result of results) {
        const source_domain = normalizeDomain(result.link);
        await query(
          "INSERT INTO discovery_items (query_id, title, snippet, url, source_domain, discovery_market) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (url) DO NOTHING",
          [row.id, result.title, result.snippet, result.link, source_domain, row.discovery_market],
        );
      }

      await query("UPDATE search_queries SET last_run_at = now() WHERE id = $1", [row.id]);
      queriesRun++;
    } catch (err) {
      if (err instanceof MissingSearchCredentialsError) throw err;
      // Quota or rate limit: every remaining query fails the same way, so stop
      // and still route whatever was already collected.
      if (err instanceof SearchRateLimitedError) {
        stoppedEarly = err.message;
        break;
      }
      console.error(`discover: search query ${row.id} failed`, err);
      continue;
    }
  }

  const { rows: pending } = await query<PendingDiscoveryItemRow>(
    `SELECT id, url, source_domain, title, snippet FROM discovery_items WHERE status = 'new'
       AND (cardinality($1::text[]) = 0 OR discovery_market = ANY($1::text[]))`, [markets],
  );

  let autoProcessing = 0;
  let curatorPending = 0;
  let rejected = 0;
  let hubPages = 0;
  let snippetRejected = 0;

  for (const row of pending) {
    /*
     * Listing pages are NOT rejected, despite looking like they should be.
     * Meetup group roots and Eventbrite feeds advertise their upcoming events
     * in JSON-LD, and lib/extract.ts expands them into individual items. An
     * earlier version rejected them outright and destroyed the only working
     * discovery path. This classification is a diagnostic signal only.
     */
    const urlKind = classifyEventUrl(row.url);

    /*
     * Cheapest possible gate: the search snippet, before a single HTTP request.
     * Only fires when EVERY date in the snippet is past — snippets routinely
     * mention an unrelated date alongside the real one, and a wrong rejection
     * here is silent and permanent, so one future date anywhere keeps the
     * candidate.
     */
    /*
     * The metadata-date prefix (see stripSnippetMetadataPrefix) belongs to the
     * SNIPPET field specifically — that is where search engines put it — so it
     * must be stripped before concatenating with the title. Stripping the
     * combined string instead puts the prefix mid-string, past where the
     * anchor can match, and silently changes nothing. This exact ordering
     * mistake shipped once already.
     */
    const cleanedSnippet = stripSnippetMetadataPrefix(row.snippet ?? "");
    if (snippetLooksPast(`${row.title ?? ""} ${cleanedSnippet}`)) {
      await query(
        "UPDATE discovery_items SET status = 'rejected', rejection_reason = 'past_event_snippet' WHERE id = $1 AND status = 'new'",
        [row.id],
      );
      snippetRejected++;
      rejected++;
      continue;
    }

    const { status, rejectionReason } = await routeDiscoveryItem(row.source_domain);

    await query("UPDATE discovery_items SET status = $1, rejection_reason = $2 WHERE id = $3 AND status = 'new'", [
      status,
      rejectionReason,
      row.id,
    ]);

    if (urlKind === "hub") hubPages++;
    if (status === "auto_processing") autoProcessing++;
    else if (status === "curator_pending") curatorPending++;
    else if (status === "rejected") rejected++;
  }

  return {
    provider: provider.name,
    queriesRun,
    queryLimit: limit,
    siteFilter: site || null,
    creditsUsed,
    stoppedEarly,
    routed: {
      auto_processing: autoProcessing,
      curator_pending: curatorPending,
      rejected,
      past_from_snippet: snippetRejected,
      listing_pages_seen: hubPages,
    },
  };
}

/** Fetches, extracts, categorises and dedups one batch of queued items. */
export async function runExtraction(opts: ExtractionOptions = {}): Promise<ExtractionResult> {
  ingestionMarkets(opts.markets);
  itemIdFilter(opts.itemIds);
  const lock = await pool.connect();
  let held = false;
  try {
    const result = await lock.query<{ held: boolean }>("SELECT pg_try_advisory_lock(440044, 23) AS held");
    held = Boolean(result.rows[0]?.held);
    if (!held) return { processed: 0, extracted: 0, merged: 0, needsReview: 0, rejected: 0,
      expandedListings: 0, enqueuedFromLists: 0, pastEvents: 0, needsDateReview: 0,
      rateLimited: false, retryScheduled: 0, publicationLimitReached: false, nextRetryAt: null };
    return await runExtractionUnlocked(opts);
  } finally {
    try { if (held) await lock.query("SELECT pg_advisory_unlock(440044, 23)"); }
    catch (error) { lock.release(true); throw error; }
    lock.release();
  }
}

async function runExtractionUnlocked(opts: ExtractionOptions): Promise<ExtractionResult> {
  const batchLimit = opts.batchLimit ?? EXTRACT_BATCH_LIMIT;
  if (!Number.isInteger(batchLimit) || batchLimit < 1 || batchLimit > 100) throw new Error("batchLimit must be 1..100");
  const maxPublish = publicationLimit(opts.maxPublish);
  const markets = ingestionMarkets(opts.markets);
  const itemIds = itemIdFilter(opts.itemIds);
  const state = opts.runState ?? createExtractionRunState();
  const usedDomains: string[] = [];

  const { rows: allowedSources } = await query<{ domain: string }>(
    "SELECT domain FROM sources WHERE trust_tier = 'auto_fetch' AND active = true",
  );
  const allowedDomains = allowedSources.map((s) => s.domain);

  let processed = 0;
  let extracted = 0;
  let merged = 0;
  let needsReview = 0;
  let rejected = 0;
  let expandedListings = 0;
  let enqueuedFromLists = 0;
  let pastEvents = 0;
  let needsDateReview = 0;
  let retryScheduled = 0;

  // Re-select after each real claim, so counts affect this pass as well as
  // subsequent passes. Keep one fetch/domain/pass and the existing SQL and
  // per-item politeness checks. Within a market, refresh configured due feeds
  // before old unattempted children can consume the publication budget.
  for (let n = 0; n < batchLimit && extracted < maxPublish; n++) {
    const { rows: [item] } = await query<DiscoveryItemRow>(
      `SELECT di.id, di.url, di.source_domain, di.query_id, di.attempt_count,
              COALESCE(di.discovery_market, sq.discovery_market) AS discovery_market
         FROM discovery_items di
         JOIN sources s ON s.domain = di.source_domain
         LEFT JOIN search_queries sq ON sq.id = di.query_id
        WHERE di.status = 'auto_processing' AND s.trust_tier = 'auto_fetch' AND s.active = true
          AND (cardinality($1::text[]) = 0 OR COALESCE(di.discovery_market, sq.discovery_market) = ANY($1::text[])
               OR cardinality($2::int[]) > 0)
          AND (cardinality($2::int[]) = 0 OR di.id = ANY($2::int[]))
          AND NOT (di.id = ANY($3::int[])) AND NOT (di.source_domain = ANY($6::text[]))
          AND (di.next_attempt_at IS NULL OR di.next_attempt_at <= now())
          AND (s.last_fetched_at IS NULL OR now() - s.last_fetched_at >
               (interval '1 hour' / GREATEST(COALESCE(s.rate_limit_per_hour, 30), 1)))
        ORDER BY COALESCE(($4::jsonb ->> COALESCE(di.discovery_market, sq.discovery_market, 'Unknown'))::int, 0),
                 COALESCE(($5::jsonb ->> COALESCE(di.discovery_market, sq.discovery_market, 'Unknown'))::int, 0),
                 CASE WHEN di.url = ANY($7::text[]) THEN 0 ELSE 1 END,
                 di.last_attempt_at ASC NULLS FIRST, di.discovered_at ASC, di.id ASC
        LIMIT 1`,
      [markets, itemIds, state.skippedItemIds, JSON.stringify(state.processedByMarket),
        JSON.stringify(state.publishedByMarket), usedDomains, EVENT_DISCOVERY_FEEDS],
    );
    if (!item) break;
    usedDomains.push(item.source_domain);
    const leaseToken = randomUUID();
    try {

      const { rows: srcRows } = await query<SourceRateLimitRow>(
        "SELECT rate_limit_per_hour, last_fetched_at FROM sources WHERE domain = $1",
        [item.source_domain],
      );
      const src = srcRows[0];

      // Politeness: one fetch per domain per (3600 / rate_limit) seconds. The
      // item keeps its status and is retried on the next run.
      if (src?.last_fetched_at) {
        const minGapMs = 3_600_000 / (src.rate_limit_per_hour || 30);
        if (Date.now() - new Date(src.last_fetched_at).getTime() < minGapMs) continue;
      }

      // Claim a time-limited lease before the network call. Another cron/API
      // invocation cannot process the same row, and crashes recover later.
      const claim = await query(`UPDATE discovery_items SET last_attempt_at = now(),
        attempt_count = attempt_count + 1, next_attempt_at = now() + interval '15 minutes', lease_token = $2
        WHERE id = $1 AND status = 'auto_processing'
          AND (next_attempt_at IS NULL OR next_attempt_at <= now()) RETURNING id`, [item.id, leaseToken]);
      if (!claim.rowCount) continue;
      processed++;
      const scheduledMarket = item.discovery_market ?? "Unknown";
      state.processedByMarket[scheduledMarket] = (state.processedByMarket[scheduledMarket] ?? 0) + 1;

      const outcome = await extractFromUrl(item.url, allowedDomains);
      await query("UPDATE sources SET last_fetched_at = now() WHERE domain = $1", [
        item.source_domain,
      ]);

      /*
       * Listing page: enqueue each advertised event as its own discovery item
       * rather than squeezing one event out of a page describing several. The
       * children route by the same rules as a search hit, and ON CONFLICT makes
       * re-expansion idempotent, so the same calendar can be re-read daily.
       */
      if (outcome.kind === "event_list") {
        for (const link of outcome.links) {
          let childDomain: string;
          try {
            const childUrl = new URL(link.url);
            if (childUrl.protocol !== "https:" || childUrl.username || childUrl.password) continue;
            childDomain = normalizeDomain(link.url);
          } catch {
            continue;
          }
          const route = await routeDiscoveryItem(childDomain);
          const inserted = await query(
            `INSERT INTO discovery_items (query_id, title, snippet, url, source_domain, status, rejection_reason, origin, discovery_market)
             VALUES ($1,$2,$3,$4,$5,$6,$7,'search',$8)
             ON CONFLICT (url) DO NOTHING`,
            [item.query_id, link.title, null, link.url, childDomain, route.status, route.rejectionReason, item.discovery_market],
          );
          if (inserted.rowCount) enqueuedFromLists++;
        }
        await markDiscoveryItem(item.id, "expanded", null, null, null, leaseToken);
        expandedListings++;
        continue;
      }

      // The page told us it is over, and it cost nothing to find out.
      if (outcome.kind === "past_event") {
        await markDiscoveryItem(item.id, "rejected", "past_event", null, null, leaseToken);
        pastEvents++;
        continue;
      }

      const extractedEvent = outcome.kind === "event" ? outcome.event : null;
      const supportingText = outcome.kind === "event" ? outcome.supportingText : null;

      // Search/feed hints can be wrong (including global recommendations).
      // A scoped run must prove its actual city before classification/dedup/
      // editorial/publication. Leave mismatches for a later unrestricted run,
      // without exhausting retry attempts or reopening any curator state.
      const detailMarket = extractedEvent ? eventIngestionMarket(extractedEvent) : null;
      if (extractedEvent && markets.length && (!detailMarket || !markets.includes(detailMarket))) {
        state.skippedItemIds.push(item.id);
        await query(`UPDATE discovery_items SET lease_token = NULL, next_attempt_at = NULL,
          attempt_count = GREATEST(attempt_count - 1, 0)
          WHERE id = $1 AND status = 'auto_processing' AND lease_token = $2`, [item.id, leaseToken]);
        continue;
      }

      if (!extractedEvent) {
        const reason = outcome.kind === "none" ? outcome.reason ?? "extraction_failed" : "extraction_failed";
        if (outcome.kind === "none" && outcome.retryable && item.attempt_count < 3) {
          await query(`UPDATE discovery_items SET status = 'auto_processing', rejection_reason = $2,
            next_attempt_at = now() + ($3::bigint * interval '1 millisecond'), lease_token = NULL
            WHERE id = $1 AND status = 'auto_processing' AND lease_token = $4`,
          [item.id, reason, retryDelayMs(item.attempt_count + 1), leaseToken]);
          retryScheduled++;
        } else {
          await markDiscoveryItem(item.id, "curator_pending", reason, null, null, leaseToken);
          needsReview++;
        }
        continue;
      }

      const validation = validateExtractedEvent(extractedEvent);
      if (!validation.valid) {
        const meta: ExtractionMeta = {
          sourceMethod: extractedEvent.sourceMethod,
          confidence: extractedEvent.confidence,
          dateEvidence: extractedEvent.dateEvidence,
          venueEvidence: extractedEvent.venueEvidence,
        };
        if (validation.reason === "no_event_date" || validation.reason === "suspicious_date_range") {
          // Unknown is not past. Someone should look rather than the pipeline
          // guessing, so this gets its own queue instead of a rejection.
          await markDiscoveryItem(item.id, "needs_date_review", validation.reason, meta, null, leaseToken);
          needsDateReview++;
        } else if (validation.reason === "past_event") {
          await markDiscoveryItem(item.id, "rejected", "past_event", meta, null, leaseToken);
          pastEvents++;
        } else if (validation.reason === "low_extraction_confidence") {
          await markDiscoveryItem(item.id, "curator_pending", validation.reason, meta, null, leaseToken);
          needsReview++;
        } else {
          await markDiscoveryItem(item.id, "rejected", validation.reason ?? "invalid_extraction", meta, null, leaseToken);
          rejected++;
        }
        continue;
      }

      const cityError = eventCityError(extractedEvent);
      if (cityError) {
        await markDiscoveryItem(item.id, "curator_pending", cityError, {
          sourceMethod: extractedEvent.sourceMethod, confidence: extractedEvent.confidence,
          dateEvidence: extractedEvent.dateEvidence, venueEvidence: extractedEvent.venueEvidence,
        }, null, leaseToken);
        needsReview++;
        continue;
      }

      const qualityIssue = automaticPublicationIssue(extractedEvent, supportingText);
      if (qualityIssue) {
        await markDiscoveryItem(item.id, "curator_pending", qualityIssue, {
          sourceMethod: extractedEvent.sourceMethod, confidence: extractedEvent.confidence,
          dateEvidence: extractedEvent.dateEvidence, venueEvidence: extractedEvent.venueEvidence,
        }, null, leaseToken);
        needsReview++;
        continue;
      }

      const cat = await categorizeEvent({
        title: extractedEvent.title,
        summary: extractedEvent.summary,
        venueAddress: extractedEvent.venueAddress,
        isOnline: extractedEvent.isOnline,
      });
      if (cat.classificationError) throw new Error("ClassificationUnavailable");

      const categoryIssue = automaticCategoryPublicationIssue(cat.category);
      if (!cat.category || categoryIssue) {
        await markDiscoveryItem(item.id, "curator_pending", categoryIssue ?? "no_confident_category", null, null, leaseToken);
        needsReview++;
        continue;
      }

      const dup = await findDuplicateEvent({
        title: extractedEvent.title,
        startAt: extractedEvent.startAt,
        isOnline: extractedEvent.isOnline,
        venueName: extractedEvent.venueName,
        city: extractedEvent.city,
        organizerName: extractedEvent.organizerName,
        category: cat.category,
        url: item.url,
      });

      if (dup && dup.score >= DEDUP_HIGH_CONFIDENCE_THRESHOLD) {
        await query(
          `INSERT INTO event_sources (event_id, source_url, source_domain, discovery_item_id)
           VALUES ($1,$2,$3,$4) ON CONFLICT (event_id, source_url) DO NOTHING`,
          [dup.eventId, normalizeUrl(item.url), item.source_domain, item.id],
        );
        await markDiscoveryItem(item.id, "duplicate", null, null, dup.eventId, leaseToken);
        merged++;
        continue;
      }

      if (dup && dup.score >= DEDUP_LOW_CONFIDENCE_THRESHOLD) {
        const meta: ExtractionMeta = {
          sourceMethod: extractedEvent.sourceMethod,
          confidence: extractedEvent.confidence,
          possibleDuplicate: {
            eventId: dup.eventId,
            score: dup.score,
            reason: "medium_confidence_dedup_match",
          },
        };
        await markDiscoveryItem(item.id, "curator_pending", "possible_duplicate", meta, null, leaseToken);
        needsReview++;
        continue;
      }

      /*
       * Rewrite the organizer's description into something scannable.
       * JSON-LD `description` arrives verbatim — averaging ~950 characters and
       * running to 4,600, with markdown and boilerplate intact. Done here
       * rather than at render time so the cost is paid once per event, not
       * once per page view.
       */
      const editorial = await summarizeEvent({
        title: extractedEvent.title,
        rawSummary: extractedEvent.summary,
        category: cat.category,
        organizerName: extractedEvent.organizerName,
        startAt: extractedEvent.startAt,
        endAt: extractedEvent.endAt,
        isOnline: extractedEvent.isOnline,
        venueName: extractedEvent.venueName,
        venueAddress: extractedEvent.venueAddress,
        priceType: extractedEvent.priceType,
        priceNote: extractedEvent.priceNote,
        registrationDeadline: extractedEvent.registrationDeadline ?? null,
        supportingText,
      });
      if (editorial.generationStatus === "error") throw new Error("EditorialUnavailable");
      if (!editorial.eventIntro) {
        await markDiscoveryItem(item.id, "curator_pending", "source_copy_review", {
          sourceMethod: extractedEvent.sourceMethod, confidence: extractedEvent.confidence,
        }, null, leaseToken);
        needsReview++;
        continue;
      }

      // Re-host the poster rather than hotlinking: source URLs rot, and
      // hotlinking leaks every visitor's IP and referrer to that CDN.
      // Best-effort — a failed download falls back to the category Scene image.
      let posterImageUrl = extractedEvent.posterImageUrl;
      if (posterImageUrl) {
        const rehosted = await importPosterFromUrl(posterImageUrl, "auto");
        if (rehosted.ok) {
          posterImageUrl = rehosted.url;
        } else {
          console.warn(`extract: poster re-host failed for ${item.url}: ${rehosted.error}`);
          posterImageUrl = null;
        }
      }

      const tx = await pool.connect();
      try {
      await tx.query("BEGIN");
      // Lock/recheck the lease at the publication boundary. A curator may
      // reject/edit the item while a slow provider request is in flight.
      const owns = await tx.query(`SELECT di.id FROM discovery_items di JOIN sources s ON s.domain = di.source_domain
        WHERE di.id = $1 AND di.status = 'auto_processing' AND di.lease_token = $2
          AND s.active = true AND s.trust_tier = 'auto_fetch' FOR UPDATE OF di`, [item.id, leaseToken]);
      if (!owns.rows.length) { await tx.query("ROLLBACK"); continue; }
      const {
        rows: [eventRow],
      } = await tx.query<{ id: number }>(
        `INSERT INTO events (title, summary, highlights, registration_deadline, registration_note, gist, category, start_at, end_at, is_online, venue_name, venue_address, organizer_name, poster_image_url, price_type, price_note, primary_source_url, source_type, chennai_relevance_score, status, city, last_verified_at)
         VALUES ($1,$2,$15,$16,$17,$18,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'auto',$14,'live',$19, now()) RETURNING id`,
        [
          extractedEvent.title,
          editorial.eventIntro,
          cat.category,
          extractedEvent.startAt,
          extractedEvent.endAt,
          extractedEvent.isOnline,
          extractedEvent.venueName,
          extractedEvent.venueAddress,
          extractedEvent.organizerName,
          posterImageUrl,
          extractedEvent.priceType,
          extractedEvent.priceNote,
          normalizeUrl(item.url),
          cat.chennaiRelevanceScore,
          editorial.whyAttend,
          extractedEvent.registrationDeadline ?? null,
          editorial.registrationNote,
          editorial.gist,
          extractedEvent.city ?? "",
        ],
      );

      await tx.query(
        `INSERT INTO event_sources (event_id, source_url, source_domain, discovery_item_id)
         VALUES ($1,$2,$3,$4) ON CONFLICT (event_id, source_url) DO NOTHING`,
        [eventRow.id, normalizeUrl(item.url), item.source_domain, item.id],
      );
      await tx.query(`UPDATE discovery_items SET status = 'auto_extracted', rejection_reason = NULL,
        event_id = $2, next_attempt_at = NULL, extraction_meta = $3, lease_token = NULL WHERE id = $1`,
      [item.id, eventRow.id, JSON.stringify({ sourceMethod: extractedEvent.sourceMethod, confidence: extractedEvent.confidence,
        dateEvidence: extractedEvent.dateEvidence, venueEvidence: extractedEvent.venueEvidence })]);
      await tx.query("COMMIT");
      } catch (error) { await tx.query("ROLLBACK"); throw error; }
      finally { tx.release(); }
      extracted++;
      const actualMarket = extractedEvent.isOnline ? "Online"
        : eventIngestionMarket(extractedEvent)!;
      state.publishedByMarket[actualMarket] = (state.publishedByMarket[actualMarket] ?? 0) + 1;
    } catch (err) {
      // Never log scraped content, credentials or provider response bodies.
      console.warn(`extract: item ${item.id} failed (${err instanceof Error ? err.name : "unknown"})`);
      if (item.attempt_count < 3) {
        await query(`UPDATE discovery_items SET status = 'auto_processing', rejection_reason = 'pipeline_stage_error',
          next_attempt_at = now() + ($2::bigint * interval '1 millisecond'), lease_token = NULL
          WHERE id = $1 AND status = 'auto_processing' AND lease_token = $3`,
        [item.id, retryDelayMs(item.attempt_count + 1), leaseToken]);
        retryScheduled++;
      } else {
        await markDiscoveryItem(item.id, "curator_pending", "pipeline_stage_error", null, null, leaseToken);
        needsReview++;
      }
    }
  }

  // Use the same scope for drain/wait decisions, including newly expanded
  // children. Other markets or excluded recommendations cannot keep it alive.
  const { rows: pendingRows } = await query<{ pending: boolean; next_retry_at: string | null }>(
    `SELECT count(*) > 0 AS pending, min(COALESCE(di.next_attempt_at, now())) AS next_retry_at
       FROM discovery_items di JOIN sources s ON s.domain = di.source_domain
       LEFT JOIN search_queries sq ON sq.id = di.query_id
      WHERE di.status = 'auto_processing' AND s.active = true AND s.trust_tier = 'auto_fetch'
        AND (cardinality($1::text[]) = 0 OR COALESCE(di.discovery_market, sq.discovery_market) = ANY($1::text[])
             OR cardinality($2::int[]) > 0)
        AND (cardinality($2::int[]) = 0 OR di.id = ANY($2::int[]))
        AND NOT (di.id = ANY($3::int[]))`, [markets, itemIds, state.skippedItemIds],
  );
  const rateLimited = processed === 0 && Boolean(pendingRows[0]?.pending);

  return {
    processed, extracted, merged, needsReview, rejected,
    expandedListings, enqueuedFromLists, pastEvents, needsDateReview, rateLimited, retryScheduled,
    publicationLimitReached: extracted >= maxPublish,
    nextRetryAt: pendingRows[0]?.next_retry_at ?? null,
  };
}

// ---------------------------------------------------------------- Verification

/** How long after an event's end (or start, when no end is published) it stops
 *  being shown. Generous enough that a same-day visitor still sees it. */
const EXPIRY_GRACE_MS = 12 * 60 * 60 * 1000;

/** Events re-checked per run. Small and rotating rather than exhaustive: this
 *  is someone else's server being polled about our own listings. */
const VERIFY_BATCH_LIMIT = 20;

export interface VerificationResult {
  expired: number;
  checked: number;
  stillLive: number;
  goneStale: number;
}

/**
 * Keeps the feed honest about time.
 *
 * Two separate jobs. Expiry is arithmetic — an event whose date has passed
 * should not be on a "what's on" page, and that needs no network. Verification
 * re-fetches the source page of the least recently checked live events and
 * returns the ones that have vanished to the curator queue, which backs the
 * "freshness-checked" claim in the footer and the per-card freshness dot.
 *
 * A fetch failure is deliberately NOT treated as "gone": a timeout or a blip
 * would otherwise quietly unpublish a perfectly good event. Only an explicit
 * 404/410 counts as removed.
 */
export async function runVerification(): Promise<VerificationResult> {
  const { rowCount: expired } = await query(
    `UPDATE events
        SET status = 'expired', updated_at = now()
      WHERE status IN ('live', 'updated')
        AND COALESCE(end_at, start_at) IS NOT NULL
        AND COALESCE(end_at, start_at) < now() - ($1::bigint * interval '1 millisecond')`,
    [EXPIRY_GRACE_MS],
  );

  const { rows: allowedSources } = await query<{ domain: string }>(
    "SELECT domain FROM sources WHERE trust_tier = 'auto_fetch' AND active = true",
  );

  const { rows: due } = await query<{ id: number; primary_source_url: string }>(
    `SELECT id, primary_source_url FROM events
      WHERE status IN ('live', 'updated')
      ORDER BY last_verified_at ASC NULLS FIRST
      LIMIT $1`,
    [VERIFY_BATCH_LIMIT],
  );

  let checked = 0;
  let stillLive = 0;
  let goneStale = 0;

  for (const event of due) {
    checked++;
    let allowed = allowedSources.map((s) => s.domain);
    try {
      // The event's own host may not be an auto_fetch source (curator-added
      // events, one-off conference sites). We published this URL, so re-reading
      // it is in scope — but the SSRF guard still applies to every redirect hop.
      allowed = [...allowed, normalizeDomain(event.primary_source_url)];
    } catch {
      continue;
    }

    const result = await safeFetchText(event.primary_source_url, {
      allowedDomains: allowed,
      timeoutMs: 12_000,
    });

    // safeFetchText reports HTTP failures as `http_<status>` rather than a
    // numeric field, so match on that exact shape — a substring test would also
    // catch http_404x or a future http_4040.
    const gone = !result.ok && (result.reason === "http_404" || result.reason === "http_410");
    if (gone) {
      /*
       * The listing is gone from the source. That could mean cancelled, moved,
       * or simply reorganised — we genuinely do not know, and the old `stale`
       * label said exactly that while still showing the event publicly. It goes
       * back to the curator queue instead: out of the feed, in front of a human.
       */
      await query("UPDATE events SET status = 'pending_review', updated_at = now() WHERE id = $1", [event.id]);
      goneStale++;
      continue;
    }

    if (result.ok) {
      await query("UPDATE events SET last_verified_at = now() WHERE id = $1", [event.id]);
      stillLive++;
    }
    // Any other failure (timeout, block, network) is inconclusive — leave the
    // event alone and let the next run try again.
  }

  return { expired: expired ?? 0, checked, stillLive, goneStale };
}

// ------------------------------------------------------------------- Cleanup

/** Queue items nobody has touched for this long stop being worth showing a
 *  curator — the event they describe has almost certainly happened. */
const QUEUE_STALE_AFTER_DAYS = 60;

export interface CleanupResult {
  eventsExpired: number;
  queueItemsExpired: number;
  orphanedPostersRemoved: number;
}

/**
 * Weekly housekeeping, so the directory stays a picture of what's next.
 *
 * Nothing is deleted. Events that have happened move to `expired`, which drops
 * them from every public query while keeping the row for auditing — and for a
 * "you missed this" surface later, which needs exactly this data.
 *
 * The one thing that IS deleted is orphaned image bytes. An upload can belong
 * to an event, a venue/space, or a venue review; all references must be gone
 * before its bytes are removed.
 */
export async function runCleanup(): Promise<CleanupResult> {
  const { rowCount: eventsExpired } = await query(
    `UPDATE events
        SET status = 'expired', updated_at = now()
      WHERE status IN ('live', 'updated', 'pending_review')
        AND COALESCE(end_at, start_at) IS NOT NULL
        AND COALESCE(end_at, start_at) < now() - ($1::bigint * interval '1 millisecond')`,
    [EVENT_END_GRACE_MS + ASSUMED_DURATION_MS],
  );

  // Queue items whose own extracted date has passed, plus anything that has
  // sat unreviewed long enough that it cannot still be upcoming.
  const { rowCount: queueItemsExpired } = await query(
    `UPDATE discovery_items
        SET status = 'expired'
      WHERE status IN ('curator_pending', 'needs_date_review', 'auto_processing', 'new')
        AND discovered_at < now() - ($1::int * interval '1 day')`,
    [QUEUE_STALE_AFTER_DAYS],
  );

  const { rowCount: orphanedPostersRemoved } = await query(
    `DELETE FROM poster_uploads pu
      WHERE pu.created_at < now() - interval '7 days'
        AND NOT EXISTS (
          SELECT 1 FROM events e WHERE e.poster_image_url = '/api/poster/' || pu.id
        )
        AND NOT EXISTS (
          SELECT 1 FROM venues v WHERE ('/api/poster/' || pu.id) = ANY(v.photos)
        )
        AND NOT EXISTS (
          SELECT 1 FROM venue_spaces vs WHERE vs.image = '/api/poster/' || pu.id
        )
        AND NOT EXISTS (
          SELECT 1 FROM venue_reviews vr WHERE pu.id = ANY(vr.photo_ids)
        )`,
  );

  return {
    eventsExpired: eventsExpired ?? 0,
    queueItemsExpired: queueItemsExpired ?? 0,
    orphanedPostersRemoved: orphanedPostersRemoved ?? 0,
  };
}
