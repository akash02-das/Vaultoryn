CREATE TABLE "recurring_occurrences" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"vault_id" uuid NOT NULL,
	"rule_id" uuid NOT NULL,
	"due_date" date NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"auto" boolean NOT NULL,
	"problem" text,
	"transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_occurrences_status_check" CHECK ("recurring_occurrences"."status" in ('pending', 'posted', 'skipped'))
);
--> statement-breakpoint
CREATE TABLE "recurring_rules" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"vault_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"account_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"to_account_id" uuid,
	"to_currency" text,
	"category_id" uuid,
	"category_kind" text,
	"amount_minor" bigint NOT NULL,
	"received_minor" bigint,
	"fee_minor" bigint,
	"payee" text,
	"notes" text,
	"frequency" text NOT NULL,
	"interval" integer NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"auto_post" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recurring_rules_id_vault_key" UNIQUE("id","vault_id"),
	CONSTRAINT "recurring_rules_type_check" CHECK ("recurring_rules"."type" in ('expense', 'income', 'transfer')),
	CONSTRAINT "recurring_rules_frequency_check" CHECK ("recurring_rules"."frequency" in ('daily', 'weekly', 'monthly', 'yearly')),
	CONSTRAINT "recurring_rules_interval_check" CHECK ("recurring_rules"."interval" between 1 and 100),
	CONSTRAINT "recurring_rules_amounts_check" CHECK ("recurring_rules"."amount_minor" > 0 and coalesce("recurring_rules"."received_minor", 1) > 0 and coalesce("recurring_rules"."fee_minor", 1) > 0),
	CONSTRAINT "recurring_rules_end_check" CHECK ("recurring_rules"."end_date" >= "recurring_rules"."start_date"),
	CONSTRAINT "recurring_rules_shape_check" CHECK (("recurring_rules"."type" = 'transfer') = ("recurring_rules"."to_account_id" is not null)
        and ("recurring_rules"."to_account_id" is null) = ("recurring_rules"."to_currency" is null)
        and ("recurring_rules"."to_account_id" is null) = ("recurring_rules"."received_minor" is null)
        and ("recurring_rules"."category_id" is null) = ("recurring_rules"."category_kind" is null)
        and case when "recurring_rules"."type" = 'transfer'
          then ("recurring_rules"."fee_minor" is null) = ("recurring_rules"."category_id" is null)
            and coalesce("recurring_rules"."category_kind", 'expense') = 'expense'
          else "recurring_rules"."fee_minor" is null and coalesce("recurring_rules"."category_kind", '') = "recurring_rules"."type"
        end)
);
--> statement-breakpoint
ALTER TABLE "recurring_occurrences" ADD CONSTRAINT "recurring_occurrences_vault_id_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."vaults"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_occurrences" ADD CONSTRAINT "recurring_occurrences_rule_fk" FOREIGN KEY ("rule_id","vault_id") REFERENCES "public"."recurring_rules"("id","vault_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_rules" ADD CONSTRAINT "recurring_rules_vault_id_vaults_id_fk" FOREIGN KEY ("vault_id") REFERENCES "public"."vaults"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_rules" ADD CONSTRAINT "recurring_rules_account_fk" FOREIGN KEY ("account_id","vault_id","currency") REFERENCES "public"."accounts"("id","vault_id","currency") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_rules" ADD CONSTRAINT "recurring_rules_to_account_fk" FOREIGN KEY ("to_account_id","vault_id","to_currency") REFERENCES "public"."accounts"("id","vault_id","currency") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_rules" ADD CONSTRAINT "recurring_rules_category_fk" FOREIGN KEY ("category_id","vault_id","category_kind") REFERENCES "public"."categories"("id","vault_id","kind") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_occurrences_due_idx" ON "recurring_occurrences" USING btree ("rule_id","due_date");--> statement-breakpoint
CREATE INDEX "recurring_occurrences_transaction_idx" ON "recurring_occurrences" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "recurring_rules_vault_idx" ON "recurring_rules" USING btree ("vault_id");