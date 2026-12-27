CREATE TABLE "splits" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"vault_id" uuid NOT NULL,
	"transaction_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "original_amount_minor" bigint;--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "original_currency" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "payee" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "idempotency_key" uuid;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "splits" ADD CONSTRAINT "splits_vault_id_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."vaults"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "splits" ADD CONSTRAINT "splits_transaction_fk" FOREIGN KEY ("transaction_id","vault_id") REFERENCES "public"."transactions"("id","vault_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "splits" ADD CONSTRAINT "splits_category_fk" FOREIGN KEY ("category_id","vault_id","kind") REFERENCES "public"."categories"("id","vault_id","kind") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "splits_transaction_idx" ON "splits" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "splits_category_idx" ON "splits" USING btree ("category_id");--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_original_currency_currencies_code_fk" FOREIGN KEY ("original_currency") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_idempotency_idx" ON "transactions" USING btree ("vault_id","idempotency_key");--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_original_pair_check" CHECK (("entries"."original_amount_minor" is null) = ("entries"."original_currency" is null));