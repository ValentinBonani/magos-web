ALTER TYPE "public"."payment_method" ADD VALUE 'giftcard';--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "is_gift_card" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "session_payments" ADD COLUMN "gift_card_id" uuid;--> statement-breakpoint
ALTER TABLE "session_payments" ADD CONSTRAINT "session_payments_gift_card_id_gift_cards_id_fk" FOREIGN KEY ("gift_card_id") REFERENCES "public"."gift_cards"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_payments" ADD CONSTRAINT "session_payments_gift_card" CHECK (("session_payments"."method"::text = 'giftcard') = ("session_payments"."gift_card_id" is not null));