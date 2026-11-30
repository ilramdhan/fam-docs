ALTER TABLE "family_key_grants" ADD COLUMN "signature" "bytea";--> statement-breakpoint
ALTER TABLE "user_keys" ADD COLUMN "signing_public_key" "bytea";--> statement-breakpoint
ALTER TABLE "user_keys" ADD COLUMN "wrapped_signing_key" "bytea";--> statement-breakpoint
ALTER TABLE "user_keys" ADD CONSTRAINT "user_keys_signing_pair" CHECK (("user_keys"."signing_public_key" IS NULL) = ("user_keys"."wrapped_signing_key" IS NULL));