ALTER TABLE "supplier_receipts" ADD COLUMN "delivered_by_name" text;--> statement-breakpoint
ALTER TABLE "supplier_receipts" ADD COLUMN "signed_by" integer;--> statement-breakpoint
ALTER TABLE "supplier_receipts" ADD CONSTRAINT "supplier_receipts_signed_by_users_user_id_fk" FOREIGN KEY ("signed_by") REFERENCES "public"."users"("user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "supplier_receipts_signed_by_idx" ON "supplier_receipts" USING btree ("signed_by");