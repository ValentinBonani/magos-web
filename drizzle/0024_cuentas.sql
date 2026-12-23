CREATE TYPE "public"."expense_category" AS ENUM('proveedores', 'alquiler', 'servicios', 'sueldos', 'otro');--> statement-breakpoint
CREATE TYPE "public"."fund_account_kind" AS ENUM('socio', 'banco');--> statement-breakpoint
CREATE TYPE "public"."fund_movement_kind" AS ENUM('gasto', 'traspaso', 'retiro_ganancia', 'ajuste');--> statement-breakpoint
CREATE TABLE "fund_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"kind" "fund_account_kind" NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"opening_balance" integer DEFAULT 0 NOT NULL,
	"opening_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fund_accounts_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "fund_accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "fund_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "fund_movement_kind" NOT NULL,
	"account_id" uuid NOT NULL,
	"to_account_id" uuid,
	"amount" integer NOT NULL,
	"category" "expense_category",
	"description" text DEFAULT '' NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fund_movements_shape" CHECK ((("fund_movements"."kind" = 'ajuste' and "fund_movements"."amount" <> 0) or ("fund_movements"."kind" <> 'ajuste' and "fund_movements"."amount" > 0))
        and ("fund_movements"."kind" = 'gasto') = ("fund_movements"."category" is not null)
        and ("fund_movements"."kind" = 'traspaso') = ("fund_movements"."to_account_id" is not null)
        and ("fund_movements"."to_account_id" is null or "fund_movements"."to_account_id" <> "fund_movements"."account_id"))
);
--> statement-breakpoint
ALTER TABLE "fund_movements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cash_movements" ADD COLUMN "account_id" uuid;--> statement-breakpoint
ALTER TABLE "cash_shifts" ADD COLUMN "taken_amount" integer;--> statement-breakpoint
ALTER TABLE "cash_shifts" ADD COLUMN "taken_account_id" uuid;--> statement-breakpoint
ALTER TABLE "fund_movements" ADD CONSTRAINT "fund_movements_account_id_fund_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."fund_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fund_movements" ADD CONSTRAINT "fund_movements_to_account_id_fund_accounts_id_fk" FOREIGN KEY ("to_account_id") REFERENCES "public"."fund_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fund_accounts_one_bank_idx" ON "fund_accounts" USING btree ("kind") WHERE "fund_accounts"."kind" = 'banco';--> statement-breakpoint
CREATE INDEX "fund_movements_account_idx" ON "fund_movements" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "fund_movements_to_account_idx" ON "fund_movements" USING btree ("to_account_id");--> statement-breakpoint
CREATE INDEX "fund_movements_occurred_at_idx" ON "fund_movements" USING btree ("occurred_at");--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_account_id_fund_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."fund_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_shifts" ADD CONSTRAINT "cash_shifts_taken_account_id_fund_accounts_id_fk" FOREIGN KEY ("taken_account_id") REFERENCES "public"."fund_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_shifts" ADD CONSTRAINT "cash_shifts_taken" CHECK (("cash_shifts"."taken_amount" is null) = ("cash_shifts"."taken_account_id" is null)
        and ("cash_shifts"."taken_amount" is null or ("cash_shifts"."taken_amount" > 0 and "cash_shifts"."taken_amount" <= "cash_shifts"."counted_amount")));--> statement-breakpoint
-- Cuentas iniciales: arrancan en $0 desde ahora; el saldo real se carga desde el panel.
INSERT INTO "fund_accounts" ("name", "kind", "sort_order") VALUES
  ('Magos', 'banco', 0),
  ('Sofi', 'socio', 1),
  ('Valen', 'socio', 2),
  ('Maty', 'socio', 3);
