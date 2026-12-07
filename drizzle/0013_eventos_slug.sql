ALTER TABLE "events" ADD COLUMN "slug" text;--> statement-breakpoint
-- Eventos existentes: título sin acentos ni signos + fecha (hora argentina); si se
-- repite, se le agrega -2, -3...
WITH base AS (
  SELECT
    id,
    trim(both '-' from regexp_replace(lower(extensions.unaccent(title)), '[^a-z0-9]+', '-', 'g'))
      || '-' || to_char(starts_at AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') AS slug
  FROM "events"
),
numbered AS (
  SELECT id, slug, row_number() OVER (PARTITION BY slug ORDER BY id) AS n FROM base
)
UPDATE "events" e
SET slug = CASE WHEN numbered.n = 1 THEN numbered.slug ELSE numbered.slug || '-' || numbered.n END
FROM numbered
WHERE e.id = numbered.id;--> statement-breakpoint
ALTER TABLE "events" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_slug_unique" UNIQUE("slug");
