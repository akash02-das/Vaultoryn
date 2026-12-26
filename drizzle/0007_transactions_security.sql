GRANT SELECT, INSERT, UPDATE, DELETE ON "splits" TO vaultoryn_app;
--> statement-breakpoint
ALTER TABLE "splits" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "splits" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY splits_isolation ON "splits"
  USING (vault_id = app_vault_id()) WITH CHECK (vault_id = app_vault_id());
