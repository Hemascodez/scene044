-- Additive pricing history: existing paid tickets retain their original amount.
ALTER TABLE event_registrations ADD COLUMN IF NOT EXISTS base_amount_paise INTEGER;
ALTER TABLE event_registrations ADD COLUMN IF NOT EXISTS discount_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE event_registrations ADD COLUMN IF NOT EXISTS coupon_code TEXT;

CREATE TABLE IF NOT EXISTS event_coupons (
  event_id INTEGER NOT NULL REFERENCES hosted_events(event_id),
  code TEXT NOT NULL CHECK (code ~ '^[A-Z0-9_-]{1,32}$'),
  discount_paise INTEGER NOT NULL CHECK (discount_paise > 0),
  enabled BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(event_id,code)
);

-- Keep every issued order. Changing a coupon must not orphan an older checkout.
CREATE TABLE IF NOT EXISTS event_registration_orders (
  order_id TEXT PRIMARY KEY,
  registration_id INTEGER NOT NULL REFERENCES event_registrations(id),
  base_amount_paise INTEGER NOT NULL CHECK (base_amount_paise > 0),
  discount_paise INTEGER NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  coupon_code TEXT,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0 AND amount_paise = base_amount_paise-discount_paise),
  currency TEXT NOT NULL CHECK (currency='INR'),
  receipt TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS event_registration_orders_registration ON event_registration_orders(registration_id);
INSERT INTO event_registration_orders(order_id,registration_id,base_amount_paise,discount_paise,coupon_code,amount_paise,currency,created_at)
SELECT order_id,id,COALESCE(base_amount_paise,amount_paise+discount_paise),discount_paise,coupon_code,amount_paise,currency,created_at
FROM event_registrations WHERE order_id IS NOT NULL
ON CONFLICT(order_id) DO NOTHING;

ALTER TABLE event_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_registration_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON event_coupons,event_registration_orders FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON event_coupons,event_registration_orders FROM anon;
  END IF;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON event_coupons,event_registration_orders FROM authenticated;
  END IF;
END $$;
