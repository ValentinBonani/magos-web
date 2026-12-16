CREATE TABLE "featured_products" (
	"product_id" uuid PRIMARY KEY NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "featured_products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "featured_products" ADD CONSTRAINT "featured_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "featured_products_position_idx" ON "featured_products" USING btree ("position");--> statement-breakpoint
-- Arranca con los 8 que hoy muestra "Últimos ingresos" (visibles; con stock primero y
-- lo último cargado primero), así la home no cambia hasta que se elijan otros.
INSERT INTO "featured_products" ("product_id", "position")
SELECT id, (row_number() OVER (ORDER BY (stock > 0) DESC, created_at DESC) - 1)::int
FROM (
  SELECT p.id, p.stock, p.created_at FROM "products" p
  JOIN "categories" c ON c.id = p.category_id
  WHERE p.active
  ORDER BY (p.stock > 0) DESC, p.created_at DESC
  LIMIT 8
) latest;
