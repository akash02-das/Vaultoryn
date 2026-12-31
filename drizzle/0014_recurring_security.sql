GRANT SELECT, INSERT, UPDATE, DELETE ON "recurring_rules" TO vaultoryn_app;
--> statement-breakpoint
ALTER TABLE "recurring_rules" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "recurring_rules" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY recurring_rules_isolation ON "recurring_rules"
  USING (vault_id = app_vault_id()) WITH CHECK (vault_id = app_vault_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "recurring_occurrences" TO vaultoryn_app;
--> statement-breakpoint
ALTER TABLE "recurring_occurrences" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "recurring_occurrences" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY recurring_occurrences_isolation ON "recurring_occurrences"
  USING (vault_id = app_vault_id()) WITH CHECK (vault_id = app_vault_id());
--> statement-breakpoint
-- A transaction removed for good leaves the due date recorded as dealt with. Only the link is
-- emptied, not the vault, which drizzle cannot express.
ALTER TABLE "recurring_occurrences" ADD CONSTRAINT "recurring_occurrences_transaction_fk"
  FOREIGN KEY ("transaction_id","vault_id") REFERENCES "transactions"("id","vault_id")
  ON DELETE SET NULL ("transaction_id");
