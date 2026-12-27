-- Published rates are shared reference data, written only by the downloader.
GRANT SELECT, INSERT, UPDATE ON "exchange_rates" TO vaultoryn_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "rate_overrides" TO vaultoryn_app;
--> statement-breakpoint
ALTER TABLE "rate_overrides" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "rate_overrides" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY rate_overrides_isolation ON "rate_overrides"
  USING (vault_id = app_vault_id()) WITH CHECK (vault_id = app_vault_id());
