/** Real PostgreSQL fixtures; no production data or external services. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { NextRequest } from 'next/server';
import { getPublicEvents, getPublicEventById } from '../lib/events';
import { GET } from '../app/api/events/route';
import { deriveSceneStatus, isHiddenFromFeed } from '../lib/client/sceneEvent';
import { eventsForCollection, getEventCollection } from '../lib/eventDiscovery';
import { eventsForCityHub } from '../lib/cityEvents';

async function main() {
  const db = new PGlite(); const previous = globalThis.__pgPool;
  const query = async (sql: string, params?: unknown[]) => {
    const result = await db.query(sql, params); return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
  };
  globalThis.__pgPool = { query } as unknown as NonNullable<typeof globalThis.__pgPool>;
  try {
    await db.exec(readFileSync('db/schema.sql', 'utf8'));
    await db.exec(readFileSync('db/migrations/2026-11-12-hosted-events.sql', 'utf8'));
    await db.exec(readFileSync('db/migrations/2026-12-09-event-coupons.sql', 'utf8'));
    await db.exec(readFileSync('db/migrations/2026-12-13-host-paid-guests.sql', 'utf8'));
    await db.exec(`INSERT INTO events(id,title,category,status,start_at,end_at,primary_source_url,source_type,city)
      VALUES(1,'Future event','tech','live',now()+interval '1 hour',now()+interval '3 hours','https://example.com/1','curator','Chennai'),
      (2,'Already started','tech','live',now()-interval '1 minute',now()+interval '2 hours','https://example.com/2','curator','Chennai'),
      (3,'Ended inside cleanup grace','tech','live',now()-interval '3 hours',now()-interval '1 hour','https://example.com/3','curator','Chennai'),
      (4,'Unknown end and already started','tech','live',now()-interval '1 minute',NULL,'https://example.com/4','curator','Chennai'),
      (5,'Multi-day already started','tech','live',now()-interval '1 day',now()+interval '1 day','https://example.com/5','curator','Bengaluru'),
      (6,'Future unknown end','tech','updated',now()+interval '1 day',NULL,'https://example.com/6','curator','Bengaluru'),
      (7,'Date needs confirmation','tech','live',NULL,NULL,'https://example.com/7','curator','Chennai'),
      (8,'Old postponed event','tech','postponed',now()-interval '1 minute',now()+interval '1 hour','https://example.com/8','curator','Chennai'),
      (9,'Future cancelled warning','tech','cancelled',now()+interval '2 hours',now()+interval '4 hours','https://example.com/9','curator','Chennai');`);
    assert.deepEqual((await getPublicEvents(null)).map(e => e.id), [1,9,6,7]);
    const response = await GET(new NextRequest('https://scene044.in/api/events'));
    assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual((await response.json()).events.map((e: {id: number}) => e.id), [1,9,6,7]);
    assert.deepEqual((await getPublicEvents(['arts'])).map(e => e.id), []);
    const event = (await getPublicEventById(2))!;
    assert.equal(event.title, 'Already started', 'shared detail URLs remain available');
    assert.equal(deriveSceneStatus(event), 'confirmed', 'visibility does not falsify an ongoing event as expired');
    assert.equal(isHiddenFromFeed(event), true);
    const beforeStart = new Date('2026-12-13T18:29:59.999Z');
    const boundary = new Date('2026-12-13T18:30:00.000Z'); // Midnight IST.
    const upcoming = { ...event, startAt: boundary.toISOString(), endAt: '2026-12-14T03:30:00Z' };
    assert.equal(isHiddenFromFeed(upcoming, beforeStart), false);
    assert.equal(isHiddenFromFeed(upcoming, boundary), true, 'hidden exactly at start, not hours after');
    for (const key of ['today', 'this-week', 'upcoming']) {
      assert.equal(eventsForCollection([upcoming], getEventCollection(key)!, boundary).length, 0);
    }
    assert.equal(eventsForCityHub([upcoming], { city: 'Chennai', slug: 'chennai' }, boundary).length, 0);
    const undated = { ...event, startAt: null, endAt: null };
    assert.equal(isHiddenFromFeed(undated, boundary), false);
    assert.equal(deriveSceneStatus(undated, boundary), 'uncertain');
    console.log('PASS upcoming discovery: SQL/API exclude started, ended, multi-day and old warnings; future/undated rules, exact IST start boundary, city/collection parity, no-store and preserved detail history');
  } finally { globalThis.__pgPool = previous; await db.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
