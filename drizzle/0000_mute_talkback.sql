CREATE TABLE "case_calculations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investigation_id" uuid NOT NULL,
	"morbiditas_pct" numeric(8, 4),
	"mortalitas_pct" numeric(8, 4),
	"cfr_pct" numeric(8, 4),
	"per_spesies_json" jsonb,
	"r0_estimate" numeric(8, 4),
	"sir_data_json" jsonb,
	"peak_infected" integer,
	"peak_date_estimate" timestamp,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "case_calculations_peak_nonnegative" CHECK ("case_calculations"."peak_infected" is null or "case_calculations"."peak_infected" >= 0)
);
--> statement-breakpoint
CREATE TABLE "investigation_tables" (
	"investigation_id" uuid NOT NULL,
	"table_key" varchar(64) NOT NULL,
	"rows" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "investigation_tables_investigation_id_table_key_pk" PRIMARY KEY("investigation_id","table_key")
);
--> statement-breakpoint
CREATE TABLE "investigations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nomor_formulir" varchar(32) NOT NULL,
	"status" varchar(16) DEFAULT 'draft' NOT NULL,
	"fields" jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"validated_at" timestamp with time zone,
	CONSTRAINT "investigations_status_check" CHECK ("investigations"."status" in ('draft', 'validated', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "report_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investigation_id" uuid NOT NULL,
	"token" varchar(32) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"view_count" integer DEFAULT 0 NOT NULL,
	"last_viewed_at" timestamp with time zone,
	"is_revoked" boolean DEFAULT false NOT NULL,
	CONSTRAINT "report_links_view_count_nonnegative" CHECK ("report_links"."view_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "case_calculations" ADD CONSTRAINT "case_calculations_investigation_id_investigations_id_fk" FOREIGN KEY ("investigation_id") REFERENCES "public"."investigations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investigation_tables" ADD CONSTRAINT "investigation_tables_investigation_id_investigations_id_fk" FOREIGN KEY ("investigation_id") REFERENCES "public"."investigations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_links" ADD CONSTRAINT "report_links_investigation_id_investigations_id_fk" FOREIGN KEY ("investigation_id") REFERENCES "public"."investigations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "case_calculations_investigation_uq" ON "case_calculations" USING btree ("investigation_id");--> statement-breakpoint
CREATE INDEX "investigation_tables_key_idx" ON "investigation_tables" USING btree ("table_key");--> statement-breakpoint
CREATE UNIQUE INDEX "investigations_form_number_uq" ON "investigations" USING btree ("nomor_formulir");--> statement-breakpoint
CREATE INDEX "investigations_status_idx" ON "investigations" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "report_links_token_uq" ON "report_links" USING btree ("token");--> statement-breakpoint
CREATE INDEX "report_links_investigation_idx" ON "report_links" USING btree ("investigation_id");