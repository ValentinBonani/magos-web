CREATE TABLE "consumables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"price" integer NOT NULL,
	"cost" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consumables_price_range" CHECK ("consumables"."price" between 1 and 10000000),
	CONSTRAINT "consumables_cost_range" CHECK ("consumables"."cost" is null or "consumables"."cost" between 1 and 10000000)
);
--> statement-breakpoint
ALTER TABLE "consumables" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "play_tables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "play_tables" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "turn_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"minutes" integer NOT NULL,
	"price" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "turn_types_minutes_range" CHECK ("turn_types"."minutes" between 1 and 1440),
	CONSTRAINT "turn_types_price_range" CHECK ("turn_types"."price" between 0 and 10000000)
);
--> statement-breakpoint
ALTER TABLE "turn_types" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "consumables_name_idx" ON "consumables" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "play_tables_name_idx" ON "play_tables" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "turn_types_name_idx" ON "turn_types" USING btree (lower("name"));--> statement-breakpoint
-- Datos iniciales: las 4 mesas del local y los dos turnos.
INSERT INTO "play_tables" ("name") VALUES ('Mesa 1'), ('Mesa 2'), ('Mesa 3'), ('Mesa 4');--> statement-breakpoint
INSERT INTO "turn_types" ("name", "minutes", "price") VALUES ('2 horas', 120, 6000), ('4 horas', 240, 10000);
