CREATE TABLE "person_reminder_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"user_id" uuid NOT NULL,
	"occurs_on" date NOT NULL,
	"days_before" integer NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "person_reminders" (
	"person_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"month_day" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "person_reminders_person_id_kind_pk" PRIMARY KEY("person_id","kind"),
	CONSTRAINT "person_reminders_kind_valid" CHECK ("person_reminders"."kind" IN ('birthday', 'death')),
	CONSTRAINT "person_reminders_month_day_valid" CHECK ("person_reminders"."month_day" ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$')
);
--> statement-breakpoint
ALTER TABLE "person_reminder_logs" ADD CONSTRAINT "person_reminder_logs_person_id_persons_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."persons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_reminder_logs" ADD CONSTRAINT "person_reminder_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_reminders" ADD CONSTRAINT "person_reminders_person_id_persons_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."persons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_reminders" ADD CONSTRAINT "person_reminders_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "person_reminder_logs_uq" ON "person_reminder_logs" USING btree ("person_id","kind","user_id","occurs_on","days_before");--> statement-breakpoint
CREATE INDEX "person_reminder_logs_user_id_idx" ON "person_reminder_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "person_reminders_month_day_idx" ON "person_reminders" USING btree ("month_day");--> statement-breakpoint
CREATE INDEX "person_reminders_family_id_idx" ON "person_reminders" USING btree ("family_id");