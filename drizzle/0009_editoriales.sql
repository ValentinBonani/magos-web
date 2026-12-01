CREATE TABLE "publishers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"margin_percent" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "publishers_margin_range" CHECK ("publishers"."margin_percent" between 0 and 1000)
);
--> statement-breakpoint
ALTER TABLE "publishers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "cost" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "margin_percent" integer;--> statement-breakpoint
CREATE UNIQUE INDEX "publishers_name_idx" ON "publishers" USING btree (lower("name"));--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_cost_positive" CHECK ("products"."cost" is null or "products"."cost" > 0);--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_margin_range" CHECK ("products"."margin_percent" is null or "products"."margin_percent" between 0 and 1000);--> statement-breakpoint
-- Editoriales ya usadas en productos (hoy: Devir), con 30% por defecto.
INSERT INTO "publishers" ("name", "margin_percent")
SELECT DISTINCT ON (lower(trim("publisher"))) trim("publisher"), 30
FROM "products"
WHERE "publisher" IS NOT NULL AND trim("publisher") <> ''
ORDER BY lower(trim("publisher")), trim("publisher");
