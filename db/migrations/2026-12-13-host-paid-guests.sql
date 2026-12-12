BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE hosted_events ADD COLUMN IF NOT EXISTS registration_closes_at TIMESTAMPTZ;
ALTER TABLE hosted_events ADD COLUMN IF NOT EXISTS manual_price_options_paise INTEGER[] NOT NULL DEFAULT '{}';
ALTER TABLE event_registrations ADD COLUMN IF NOT EXISTS recorded_by_user_id INTEGER REFERENCES venue_users(id) ON DELETE SET NULL;

-- One-time owner instruction. Subsequent restarts preserve deliberate host/curator changes.
UPDATE hosted_events h SET registration_closes_at='2026-12-13T18:30:00Z',
  manual_price_options_paise=ARRAY[59900,49900], registration_state='open', updated_at=now()
FROM events e WHERE e.id=h.event_id AND e.id=358
  AND e.title='Sell Before the Money Runs Out' AND e.start_at='2026-12-13T10:30:00Z'
  AND e.status IN ('live','updated') AND h.registration_closes_at IS NULL;
COMMIT;
