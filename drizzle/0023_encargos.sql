CREATE TYPE "public"."product_request_status" AS ENUM('pendiente', 'avisado', 'descartado');--> statement-breakpoint
CREATE TABLE "product_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"publisher_id" uuid,
	"publisher_name" text,
	"product_name" text NOT NULL,
	"comment" text,
	"product_id" uuid,
	"customer_name" text NOT NULL,
	"customer_email" text NOT NULL,
	"customer_phone" text NOT NULL,
	"customer_ip" text,
	"status" "product_request_status" DEFAULT 'pendiente' NOT NULL,
	"notified_at" timestamp with time zone,
	"notified_product_id" uuid,
	"notified_by_email" boolean DEFAULT false NOT NULL,
	"discarded_at" timestamp with time zone,
	"discard_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "product_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "product_requests" ADD CONSTRAINT "product_requests_publisher_id_publishers_id_fk" FOREIGN KEY ("publisher_id") REFERENCES "public"."publishers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_requests" ADD CONSTRAINT "product_requests_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_requests" ADD CONSTRAINT "product_requests_notified_product_id_products_id_fk" FOREIGN KEY ("notified_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_requests_status_idx" ON "product_requests" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "product_requests_email_idx" ON "product_requests" USING btree ("customer_email");