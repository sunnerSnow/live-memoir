CREATE TABLE "scan_usage" (
	"user_id" uuid NOT NULL,
	"month" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scan_usage_user_id_month_pk" PRIMARY KEY("user_id","month"),
	CONSTRAINT "scan_usage_month_format" CHECK ("scan_usage"."month" ~ '^[0-9]{4}-[0-9]{2}$'),
	CONSTRAINT "scan_usage_count_nonnegative" CHECK ("scan_usage"."count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "scan_usage" ADD CONSTRAINT "scan_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;