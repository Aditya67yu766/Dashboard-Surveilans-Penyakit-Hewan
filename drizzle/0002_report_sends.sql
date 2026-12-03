CREATE TABLE "report_sends" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investigation_id" uuid NOT NULL,
	"sent_by" uuid,
	"recipients" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"subject" varchar(240) NOT NULL,
	"outcome" varchar(16) NOT NULL,
	"provider" varchar(16) DEFAULT 'none' NOT NULL,
	"attachment_name" varchar(255),
	"report_url" text NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_sends_outcome_check" CHECK ("report_sends"."outcome" in ('delivered', 'not_configured', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "report_sends" ADD CONSTRAINT "report_sends_investigation_id_investigations_id_fk" FOREIGN KEY ("investigation_id") REFERENCES "public"."investigations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "report_sends_investigation_idx" ON "report_sends" USING btree ("investigation_id");--> statement-breakpoint
CREATE INDEX "report_sends_created_at_idx" ON "report_sends" USING btree ("created_at");