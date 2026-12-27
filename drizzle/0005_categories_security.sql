GRANT SELECT, INSERT, UPDATE, DELETE ON "categories" TO vaultoryn_app;
--> statement-breakpoint
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "categories" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY categories_isolation ON "categories"
  USING (vault_id = app_vault_id()) WITH CHECK (vault_id = app_vault_id());
