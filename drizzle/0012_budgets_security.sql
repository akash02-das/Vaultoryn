GRANT SELECT, INSERT, UPDATE, DELETE ON "budgets" TO vaultoryn_app;
--> statement-breakpoint
ALTER TABLE "budgets" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "budgets" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY budgets_isolation ON "budgets"
  USING (vault_id = app_vault_id()) WITH CHECK (vault_id = app_vault_id());
