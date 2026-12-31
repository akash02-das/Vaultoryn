GRANT SELECT, INSERT, UPDATE, DELETE ON "goals" TO vaultoryn_app;
--> statement-breakpoint
ALTER TABLE "goals" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "goals" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY goals_isolation ON "goals"
  USING (vault_id = app_vault_id()) WITH CHECK (vault_id = app_vault_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "goal_contributions" TO vaultoryn_app;
--> statement-breakpoint
ALTER TABLE "goal_contributions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "goal_contributions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY goal_contributions_isolation ON "goal_contributions"
  USING (vault_id = app_vault_id()) WITH CHECK (vault_id = app_vault_id());
