CREATE TYPE "public"."cash_movement_kind" AS ENUM('ingreso', 'retiro');--> statement-breakpoint
CREATE TYPE "public"."cash_shift_status" AS ENUM('abierta', 'cerrada');--> statement-breakpoint
CREATE TABLE "cash_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shift_id" uuid NOT NULL,
	"kind" "cash_movement_kind" NOT NULL,
	"amount" integer NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_movements_amount_positive" CHECK ("cash_movements"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "cash_movements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cash_shifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" "cash_shift_status" DEFAULT 'abierta' NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"opening_amount" integer NOT NULL,
	"opening_note" text DEFAULT '' NOT NULL,
	"closed_at" timestamp with time zone,
	"expected_amount" integer,
	"counted_amount" integer,
	"closing_note" text DEFAULT '' NOT NULL,
	CONSTRAINT "cash_shifts_amounts" CHECK ("cash_shifts"."opening_amount" >= 0 and ("cash_shifts"."counted_amount" is null or "cash_shifts"."counted_amount" >= 0))
);
--> statement-breakpoint
ALTER TABLE "cash_shifts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_shift_id_cash_shifts_id_fk" FOREIGN KEY ("shift_id") REFERENCES "public"."cash_shifts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cash_movements_shift_idx" ON "cash_movements" USING btree ("shift_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_shifts_one_open_idx" ON "cash_shifts" USING btree ("status") WHERE "cash_shifts"."status" = 'abierta';--> statement-breakpoint
CREATE INDEX "cash_shifts_opened_at_idx" ON "cash_shifts" USING btree ("opened_at");--> statement-breakpoint
-- Pedidos ya existentes: las ventas del mostrador se cobraron al registrarlas; los web ya
-- cobrados, aproximadamente en su última actualización.
UPDATE "orders" SET "paid_at" = "created_at" WHERE "channel" = 'mostrador';--> statement-breakpoint
UPDATE "orders" SET "paid_at" = "updated_at"
WHERE "channel" = 'web' AND "status" IN ('pagado', 'listo_para_retirar', 'entregado') AND "paid_at" IS NULL;
