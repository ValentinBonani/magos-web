ALTER TABLE "products" ADD COLUMN "min_duration" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "max_duration" integer;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_duration_range" CHECK ("products"."min_duration" is null or "products"."max_duration" is null or "products"."min_duration" <= "products"."max_duration");