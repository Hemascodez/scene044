/** Exercise the actual audit CLI against a public-data-only local HTTP fixture. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { eventPath, absoluteUrl } from '../lib/seo';
import type { PublicEvent } from '../lib/events';

const run = promisify(execFile);
const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const events: PublicEvent[] = Array.from({ length: 36 }, (_, i) => ({
  id: i + 1, title: `Fixture event ${i + 1}`, summary: `A source-backed engineering discussion for event ${i + 1}.`,
  highlights: [], tags: [], isPromoted: false, registrationNote: null, category: 'tech', status: 'live',
  startAt: new Date(Date.UTC(2099, 0, 1 + i * 7, 4)).toISOString(), endAt: null,
  isOnline: false, venueName: 'Fixture Hall', city: 'Chennai', organizerName: 'Fixture Builders',
  posterImageUrl: `/api/poster/${i + 1}`, priceType: 'free', priceNote: null,
  primarySourceDomain: 'example.com', otherSourceDomains: [],
  discoveredAt: new Date(Date.UTC(2026, 10, i + 1)).toISOString(), lastVerifiedAt: null,
}));

async function main() {
  let mode: 'pass' | 'faults' | 'rate-limit' = 'pass';
  const visited: number[] = [];
  const server = createServer((request, response) => {
    const path = new URL(request.url!, 'http://localhost').pathname;
    if (request.method !== 'GET') { response.writeHead(405).end(); return; }
    if (path === '/api/events') { response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify({ events })); return; }
    if (path === '/sitemap.xml') { response.setHeader('Content-Type', 'application/xml'); response.end(`<urlset>${events.map(e => `<url><loc>${absoluteUrl(eventPath(e))}</loc></url>`).join('')}</urlset>`); return; }
    const event = events.find(e => eventPath(e) === path);
    if (!event) { response.writeHead(404).end(); return; }
    visited.push(event.id);
    if (mode === 'rate-limit') { response.writeHead(429).end('Fixture rate limit'); return; }
    const url = absoluteUrl(path), title = `${event.title} | SCENE`;
    const description = mode === 'faults' && event.id === 2 ? 'Fixture description 1.' : `Fixture description ${event.id}.`;
    response.setHeader('Content-Type', 'text/html');
    response.end(`<!doctype html><html><head><title>${escape(title)}</title>
      <meta name="description" content="${description}"><link rel="canonical" href="${url}">
      <meta property="og:url" content="${url}"><meta property="og:title" content="${escape(title)}">
      <meta property="og:description" content="${description}">${mode === 'faults' && event.id === 1 ? '<meta name="robots" content="noindex">' : ''}
      <script type="application/ld+json">${JSON.stringify({ '@type': 'Event', name: event.title, url, startDate: event.startAt, location: { address: { streetAddress: 'Fixture Road, Chennai' } } })}</script>
      </head><body><h1>${escape(event.title)}</h1><time datetime="${event.startAt}">Published event time</time></body></html>`);
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;
  const audit = async (...args: string[]) => {
    try {
      const result = await run(process.execPath, ['--import', 'tsx', 'scripts/audit-event-seo.ts', `--base=${base}`, ...args], { maxBuffer: 4 * 1024 * 1024, timeout: 30000 });
      return { code: 0, ...result };
    } catch (error) {
      const failure = error as { code: number; stdout: string; stderr: string };
      return failure;
    }
  };
  try {
    const latest = await audit();
    assert.equal(latest.code, 0, latest.stderr);
    const preview = JSON.parse(latest.stdout);
    assert.equal(preview.selected, 30);
    assert.equal(preview.limitedSelection, true, 'the default sample must disclose omitted events');
    assert(!preview.rows.some((row: { id: number }) => row.id === 1));
    visited.length = 0;
    const full = await audit('--all');
    assert.equal(full.code, 0, full.stderr);
    const complete = JSON.parse(full.stdout);
    assert.equal(complete.selected, 36);
    assert.equal(complete.available, 36);
    assert.equal(complete.limitedSelection, false);
    assert.equal(complete.selection, 'all');
    assert.equal(complete.technicalErrors, 0);
    assert.equal(new Set(visited).size, 36, 'old uploads and later weeks must actually be requested');
    assert(complete.rows.some((row: { id: number }) => row.id === 1));
    mode = 'faults';
    const broken = await audit('--all');
    assert.equal(broken.code, 1);
    const failures = JSON.parse(broken.stdout);
    assert(failures.rows.find((row: { id: number }) => row.id === 1).errors.includes('Page is noindex.'));
    assert(failures.rows.find((row: { id: number }) => row.id === 2).errors.some((message: string) => message.startsWith('Duplicate meta description')));
    mode = 'rate-limit'; visited.length = 0;
    const limited = await audit('--all');
    assert.equal(limited.code, 1);
    assert.match(limited.stderr, /Rate limited/);
    assert.equal(visited.length, 1, 'a rate limit stops the audit without retrying or continuing');
    const invalid = await audit('--all', '--ids=1');
    assert.equal(invalid.code, 1);
    assert.match(invalid.stderr, /Choose --all alone/);
    assert.equal(visited.length, 1);
    console.log('PASS actual SEO audit CLI: 36 uploads across future weeks, disclosed samples, full coverage, noindex/duplicate detection and immediate rate-limit stop; local HTTP only');
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
