GRANT SELECT, INSERT, UPDATE, DELETE ON "accounts", "transactions", "entries" TO vaultoryn_app;
--> statement-breakpoint
ALTER TABLE "accounts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "accounts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY accounts_isolation ON "accounts"
  USING (vault_id = app_vault_id()) WITH CHECK (vault_id = app_vault_id());
--> statement-breakpoint
ALTER TABLE "transactions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "transactions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY transactions_isolation ON "transactions"
  USING (vault_id = app_vault_id()) WITH CHECK (vault_id = app_vault_id());
--> statement-breakpoint
ALTER TABLE "entries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "entries" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY entries_isolation ON "entries"
  USING (vault_id = app_vault_id()) WITH CHECK (vault_id = app_vault_id());
