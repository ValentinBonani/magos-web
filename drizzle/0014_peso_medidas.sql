ALTER TABLE "products" ADD COLUMN "weight_grams" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "height_cm" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "width_cm" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "length_cm" integer;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_weight_range" CHECK ("products"."weight_grams" is null or "products"."weight_grams" between 1 and 50000);--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_size_range" CHECK (("products"."height_cm" is null or "products"."height_cm" between 1 and 200) and ("products"."width_cm" is null or "products"."width_cm" between 1 and 200) and ("products"."length_cm" is null or "products"."length_cm" between 1 and 200));