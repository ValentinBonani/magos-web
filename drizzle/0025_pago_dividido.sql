CREATE TABLE "order_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"method" "payment_method" NOT NULL,
	"amount" integer NOT NULL,
	"discount_percent" integer DEFAULT 0 NOT NULL,
	"discount_amount" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "order_payments_amounts" CHECK ("order_payments"."amount" >= 0 and "order_payments"."discount_amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "order_payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "order_payments" ADD CONSTRAINT "order_payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_payments_order_idx" ON "order_payments" USING btree ("order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "order_payments_order_method_idx" ON "order_payments" USING btree ("order_id","method");--> statement-breakpoint
-- Ventas del mostrador ya existentes: una sola parte con su medio, total y descuento.
INSERT INTO "order_payments" ("order_id", "method", "amount", "discount_percent", "discount_amount")
SELECT "id", "payment_method", "total", "discount_percent", "discount_amount"
FROM "orders" o
WHERE "channel" = 'mostrador'
  AND NOT EXISTS (SELECT 1 FROM "order_payments" p WHERE p."order_id" = o."id");
