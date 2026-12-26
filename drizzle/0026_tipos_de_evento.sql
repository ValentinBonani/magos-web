CREATE TABLE "event_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_types_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "event_types" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "type_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "game_system" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "host" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "seats" integer;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "price" integer;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_type_id_event_types_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."event_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
-- Tipos iniciales (después se manejan desde el panel). Los eventos que ya estaban
-- cargados quedan como "Evento general".
INSERT INTO "event_types" ("name", "color", "created_at") VALUES
  ('Evento general', '#f2b632', now()),
  ('Mesa de Rol', '#2fb5a8', now() + interval '1 second');--> statement-breakpoint
UPDATE "events" SET "type_id" = (SELECT "id" FROM "event_types" WHERE "name" = 'Evento general');
