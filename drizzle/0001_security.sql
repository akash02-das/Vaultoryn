-- The application connects as vaultoryn_app: data access only, never DDL.
GRANT USAGE ON SCHEMA public TO vaultoryn_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "user", "session", "account", "verification", "rate_limit",
  "vaults", "vault_members", "user_preferences"
  TO vaultoryn_app;
--> statement-breakpoint
GRANT SELECT ON "currencies" TO vaultoryn_app;
--> statement-breakpoint

-- Every NEW domain table needs its own GRANT, ENABLE, FORCE and policy.
-- tests/integration/isolation.test.ts fails if one is missed.
CREATE FUNCTION app_user_id() RETURNS text LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.user_id', true), '') $$;
--> statement-breakpoint
CREATE FUNCTION app_vault_id() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.vault_id', true), '')::uuid $$;
--> statement-breakpoint

ALTER TABLE "vaults" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "vaults" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY vaults_isolation ON "vaults"
  USING (id = app_vault_id()) WITH CHECK (id = app_vault_id());
--> statement-breakpoint

ALTER TABLE "vault_members" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "vault_members" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Keyed on the user, because this is how the current vault is discovered.
CREATE POLICY vault_members_isolation ON "vault_members"
  USING (user_id = app_user_id())
  WITH CHECK (user_id = app_user_id() AND vault_id = app_vault_id());
--> statement-breakpoint

ALTER TABLE "user_preferences" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "user_preferences" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY user_preferences_isolation ON "user_preferences"
  USING (user_id = app_user_id()) WITH CHECK (user_id = app_user_id());
--> statement-breakpoint

INSERT INTO "currencies" (code, name, symbol, decimals) VALUES
  ('BDT', 'Bangladeshi Taka', '৳', 2),
  ('INR', 'Indian Rupee', '₹', 2),
  ('LKR', 'Sri Lankan Rupee', 'Rs', 2),
  ('NPR', 'Nepalese Rupee', 'Rs', 2),
  ('USD', 'US Dollar', '$', 2),
  ('GBP', 'British Pound', '£', 2),
  ('EUR', 'Euro', '€', 2),
  ('THB', 'Thai Baht', '฿', 2),
  ('AED', 'UAE Dirham', 'AED', 2),
  ('SAR', 'Saudi Riyal', 'SAR', 2),
  ('QAR', 'Qatari Riyal', 'QAR', 2),
  ('OMR', 'Omani Rial', 'OMR', 3),
  ('KWD', 'Kuwaiti Dinar', 'KWD', 3),
  ('MYR', 'Malaysian Ringgit', 'RM', 2),
  ('SGD', 'Singapore Dollar', '$', 2),
  ('AUD', 'Australian Dollar', '$', 2),
  ('CAD', 'Canadian Dollar', '$', 2),
  ('CHF', 'Swiss Franc', 'CHF', 2),
  ('JPY', 'Japanese Yen', '¥', 0),
  ('CNY', 'Chinese Yuan', '¥', 2);
