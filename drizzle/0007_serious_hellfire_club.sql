CREATE TABLE "supplier_quote_lines" (
	"quote_line_id" serial PRIMARY KEY NOT NULL,
	"quote_id" integer NOT NULL,
	"purchase_requisition_line_id" integer NOT NULL,
	"quoted_qty" numeric(14, 3) NOT NULL,
	"unit_price" numeric(12, 2) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "supplier_quote_lines" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "supplier_quotes" (
	"quote_id" serial PRIMARY KEY NOT NULL,
	"purchase_requisition_id" integer NOT NULL,
	"supplier_id" integer NOT NULL,
	"version_no" integer DEFAULT 1 NOT NULL,
	"delivery_terms" text,
	"lead_time_days" integer,
	"expected_delivery_date" date,
	"availability_note" text,
	"recorded_by" integer NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "supplier_quotes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "purchase_order_revisions" ADD COLUMN "source_quote_id" integer;--> statement-breakpoint
ALTER TABLE "supplier_quote_lines" ADD CONSTRAINT "supplier_quote_lines_quote_id_supplier_quotes_quote_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."supplier_quotes"("quote_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_quote_lines" ADD CONSTRAINT "supplier_quote_lines_purchase_requisition_line_id_purchase_requisition_lines_purchase_requisition_line_id_fk" FOREIGN KEY ("purchase_requisition_line_id") REFERENCES "public"."purchase_requisition_lines"("purchase_requisition_line_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_quotes" ADD CONSTRAINT "supplier_quotes_purchase_requisition_id_purchase_requisitions_purchase_requisition_id_fk" FOREIGN KEY ("purchase_requisition_id") REFERENCES "public"."purchase_requisitions"("purchase_requisition_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_quotes" ADD CONSTRAINT "supplier_quotes_supplier_id_suppliers_supplier_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("supplier_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_quotes" ADD CONSTRAINT "supplier_quotes_recorded_by_users_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "supplier_quote_lines_quote_idx" ON "supplier_quote_lines" USING btree ("quote_id");--> statement-breakpoint
CREATE INDEX "supplier_quote_lines_purchase_requisition_line_idx" ON "supplier_quote_lines" USING btree ("purchase_requisition_line_id");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_quote_lines_quote_line_unique" ON "supplier_quote_lines" USING btree ("quote_id","purchase_requisition_line_id");--> statement-breakpoint
CREATE INDEX "supplier_quotes_purchase_requisition_idx" ON "supplier_quotes" USING btree ("purchase_requisition_id");--> statement-breakpoint
CREATE INDEX "supplier_quotes_supplier_idx" ON "supplier_quotes" USING btree ("supplier_id");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_quotes_pr_supplier_version_unique" ON "supplier_quotes" USING btree ("purchase_requisition_id","supplier_id","version_no");--> statement-breakpoint
ALTER TABLE "purchase_order_revisions" ADD CONSTRAINT "purchase_order_revisions_source_quote_id_supplier_quotes_quote_id_fk" FOREIGN KEY ("source_quote_id") REFERENCES "public"."supplier_quotes"("quote_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "purchase_order_revisions_source_quote_idx" ON "purchase_order_revisions" USING btree ("source_quote_id");