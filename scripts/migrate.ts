import { readFileSync } from "node:fs";
import path from "node:path";
import { pool } from "../lib/db";

async function main() {
  const sql = readFileSync(
    path.join(__dirname, "..", "db", "schema.sql"),
    "utf-8",
  );
  await pool.query(sql);
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-10-20-private-booking-duration.sql'), 'utf8'));
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-10-08-multi-venue-host-access.sql'), 'utf8'));
  // New transactional triggers are kept in one migration source, not duplicated
  // in schema.sql. Re-applying is safe and never backfills historical messages.
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-10-08-venue-notifications.sql'), 'utf8'));
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-10-08-host-venue-changes.sql'), 'utf8'));
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-10-08-time-cafe-rooms.sql'), 'utf8'));
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-10-08-host-space-editor.sql'), 'utf8'));
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-10-12-venue-package-pricing.sql'), 'utf8'));
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-10-26-madras-adda-pricing.sql'), 'utf8'));
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-10-13-event-canonicals.sql'), 'utf8'));
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-11-12-hosted-events.sql'), 'utf8'));
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-11-21-offline-event-registrations.sql'), 'utf8'));
  await pool.query(readFileSync(path.join(__dirname, '..', 'db', 'migrations', '2026-11-23-event-ingestion.sql'), 'utf8'));
  await pool.query(readFileSync(path.join(__dirname, "..", "db", "migrations", "2026-12-09-event-coupons.sql"), "utf8"));
  await pool.query(readFileSync(path.join(__dirname, "..", "db", "migrations", "2026-12-13-host-paid-guests.sql"), "utf8"));
  console.log("Schema applied.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => pool.end());
