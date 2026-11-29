-- No sender existed before Phase 7, so reminder_logs is empty; clear it anyway so NOT NULL user_id can be added.
DELETE FROM "reminder_logs";--> statement-breakpoint
DROP INDEX "reminder_logs_doc_days_exp_uq";--> statement-breakpoint
ALTER TABLE "notification_prefs" ADD COLUMN "reminder_days" integer[] DEFAULT '{90,30,7,1,0}' NOT NULL;--> statement-breakpoint
ALTER TABLE "reminder_logs" ADD COLUMN "user_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "reminder_logs" ADD CONSTRAINT "reminder_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reminder_logs_doc_user_days_exp_uq" ON "reminder_logs" USING btree ("document_id","user_id","days_before","expires_at");--> statement-breakpoint
CREATE INDEX "reminder_logs_user_id_idx" ON "reminder_logs" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "notification_prefs" ADD CONSTRAINT "notification_prefs_reminder_days_valid" CHECK (cardinality("notification_prefs"."reminder_days") <= 10
    AND array_position("notification_prefs"."reminder_days", NULL) IS NULL AND 0 <= ALL("notification_prefs"."reminder_days") AND 365 >= ALL("notification_prefs"."reminder_days"));