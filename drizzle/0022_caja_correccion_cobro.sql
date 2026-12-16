-- Un pedido web en efectivo "listo para retirar" todavía no se cobró (se cobra al
-- entregarlo): corrige el relleno de paid_at de 0021.
UPDATE "orders" SET "paid_at" = NULL
WHERE "channel" = 'web' AND "payment_method" = 'efectivo' AND "status" <> 'entregado';
