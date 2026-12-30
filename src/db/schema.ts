import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Todas las tablas tienen RLS activado y sin políticas: la API pública de Supabase
// (clave publishable) no puede leerlas ni escribirlas. La web accede por conexión
// directa a Postgres, que no pasa por RLS.

export const SECTIONS = ["juegos-de-mesa", "juegos-de-rol", "magic", "pokemon", "accesorios"] as const;
export type Section = (typeof SECTIONS)[number];

export const SECTION_LABELS: Record<Section, string> = {
  "juegos-de-mesa": "Juegos de mesa",
  "juegos-de-rol": "Juegos de rol",
  magic: "Magic",
  pokemon: "Pokémon",
  accesorios: "Accesorios",
};

// Secciones de juegos: llevan jugadores, edad, duración y editorial (en el formulario
// del panel y en los filtros de la tienda). Magic, Pokémon y Accesorios no.
export const GAME_SECTIONS: readonly Section[] = ["juegos-de-mesa", "juegos-de-rol"];
export const isGameSection = (s: Section | undefined) => !!s && GAME_SECTIONS.includes(s);

export const sectionEnum = pgEnum("section", SECTIONS);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    section: sectionEnum("section").notNull(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("categories_section_slug_idx").on(t.section, t.slug)],
).enableRLS();

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description").notNull(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    // Precio de venta en pesos argentinos, sin centavos. Se calcula al guardar:
    // costo + marginPercent% (sin redondeo). Los productos cargados antes de que
    // existiera el costo lo tienen vacío y conservan su precio hasta que se editen.
    price: integer("price").notNull(),
    // Precio de adquisición (pesos) y porcentaje de ganancia sobre el costo.
    cost: integer("cost"),
    marginPercent: integer("margin_percent"),
    stock: integer("stock").notNull().default(0),
    minPlayers: integer("min_players"),
    maxPlayers: integer("max_players"),
    minAge: integer("min_age"),
    // Duración de una partida en minutos (opcional; rango como los jugadores).
    minDuration: integer("min_duration"),
    maxDuration: integer("max_duration"),
    publisher: text("publisher"),
    // Paquete para cotizar envíos (Correo Argentino): peso en gramos y medidas en cm.
    // Opcionales; sin ellos el producto no se puede cotizar.
    weightGrams: integer("weight_grams"),
    heightCm: integer("height_cm"),
    widthCm: integer("width_cm"),
    lengthCm: integer("length_cm"),
    // Oculto = no se muestra en la tienda (baja lógica).
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("products_category_idx").on(t.categoryId),
    index("products_created_at_idx").on(t.createdAt),
    check("products_price_positive", sql`${t.price} > 0`),
    check("products_stock_non_negative", sql`${t.stock} >= 0`),
    check("products_cost_positive", sql`${t.cost} is null or ${t.cost} > 0`),
    check(
      "products_margin_range",
      sql`${t.marginPercent} is null or ${t.marginPercent} between 0 and 1000`,
    ),
    check(
      "products_players_range",
      sql`${t.minPlayers} is null or ${t.maxPlayers} is null or ${t.minPlayers} <= ${t.maxPlayers}`,
    ),
    check(
      "products_duration_range",
      sql`${t.minDuration} is null or ${t.maxDuration} is null or ${t.minDuration} <= ${t.maxDuration}`,
    ),
    check("products_weight_range", sql`${t.weightGrams} is null or ${t.weightGrams} between 1 and 50000`),
    check(
      "products_size_range",
      sql`(${t.heightCm} is null or ${t.heightCm} between 1 and 200) and (${t.widthCm} is null or ${t.widthCm} between 1 and 200) and (${t.lengthCm} is null or ${t.lengthCm} between 1 and 200)`,
    ),
  ],
).enableRLS();

// Editoriales: lista para elegir en el producto y % de ganancia por defecto. El
// producto guarda el nombre (products.publisher); al renombrar se actualiza.
export const publishers = pgTable(
  "publishers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    marginPercent: integer("margin_percent").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("publishers_name_idx").on(sql`lower(${t.name})`),
    check("publishers_margin_range", sql`${t.marginPercent} between 0 and 1000`),
  ],
).enableRLS();

export const productImages = pgTable(
  "product_images",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    // Ruta dentro del bucket "product-images" de Supabase Storage.
    path: text("path").notNull(),
    // Orden de las fotos; la 0 es la principal.
    position: integer("position").notNull(),
  },
  (t) => [index("product_images_product_idx").on(t.productId, t.position)],
).enableRLS();

// ---------- Pedidos ----------

// "tarjeta" es solo para ventas del mostrador (posnet). "giftcard": se paga con saldo de una
// gift card; no entra plata (entró al venderla), así que no cuenta en caja, banco ni ventas.
export const PAYMENT_METHODS = ["transferencia", "efectivo", "mercadopago", "tarjeta", "giftcard"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const paymentMethodEnum = pgEnum("payment_method", PAYMENT_METHODS);

export const COUNTER_PAYMENT_METHODS = ["efectivo", "transferencia", "tarjeta", "giftcard"] as const satisfies readonly PaymentMethod[];
export type CounterPaymentMethod = (typeof COUNTER_PAYMENT_METHODS)[number];

// Pedidos de la web o ventas registradas en el mostrador del local.
export const CHANNELS = ["web", "mostrador"] as const;
export type Channel = (typeof CHANNELS)[number];
export const channelEnum = pgEnum("channel", CHANNELS);

// Por ahora solo retiro en el local; "envio" llega cuando se elija la empresa de correo.
// "digital": compra de una gift card en la web (llega por email, no se retira nada).
export const DELIVERY_METHODS = ["retiro", "digital"] as const;
export const deliveryMethodEnum = pgEnum("delivery_method", DELIVERY_METHODS);

export const ORDER_STATUSES = [
  "pendiente_pago", // transferencia: esperando comprobante (reserva 2 hs)
  "comprobante_recibido", // transferencia: comprobante subido, falta que el admin lo revise
  "pendiente_confirmacion", // efectivo: esperando que el cliente escriba por WhatsApp (sin reserva)
  "pendiente_mp", // Mercado Pago: el cliente está pagando (reserva 30 min)
  "confirmado", // efectivo: confirmado por el admin, stock reservado, paga al retirar
  "pagado",
  "listo_para_retirar",
  "entregado",
  "cancelado",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const orderStatusEnum = pgEnum("order_status", ORDER_STATUSES);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Número visible para el cliente: #1001, #1002...
    number: integer("number").notNull().unique().generatedAlwaysAsIdentity({ startWith: 1001 }),
    // Token secreto del link único al pedido (/pedido/<token>).
    token: text("token").notNull().unique(),
    channel: channelEnum("channel").notNull().default("web"),
    status: orderStatusEnum("status").notNull(),
    paymentMethod: paymentMethodEnum("payment_method").notNull(),
    deliveryMethod: deliveryMethodEnum("delivery_method").notNull(),
    // En las ventas del mostrador el nombre es opcional ("Mostrador") y el email y el
    // teléfono quedan vacíos.
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email").notNull(),
    customerPhone: text("customer_phone").notNull(),
    // Montos en pesos. total = subtotal - discountAmount + shippingCost + adjustment.
    subtotal: integer("subtotal").notNull(),
    discountPercent: integer("discount_percent").notNull().default(0),
    discountAmount: integer("discount_amount").notNull().default(0),
    shippingCost: integer("shipping_cost").notNull().default(0),
    // Ajuste manual del precio final en el mostrador (redondeo, precio a un amigo):
    // negativo = se cobró menos que lo calculado.
    adjustment: integer("adjustment").notNull().default(0),
    total: integer("total").notNull(),
    // Parte del total que se pagó con gift card. En plata se cobra total - giftCardAmount
    // (ver amountDue). El detalle por medio está en order_payments.
    giftCardAmount: integer("gift_card_amount").notNull().default(0),
    // true mientras el pedido tiene descontado el stock de sus productos.
    stockReserved: boolean("stock_reserved").notNull().default(false),
    // Si no avanza antes de esta fecha, se cancela solo (null = no vence).
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    // Comprobante de transferencia (bucket privado "receipts").
    receiptPath: text("receipt_path"),
    receiptUploadedAt: timestamp("receipt_uploaded_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    // Cuándo se cobró: al registrar la venta del mostrador, al confirmar la
    // transferencia, al pagar en Mercado Pago o al entregar un pedido en efectivo (la
    // plata entra a la caja). Vacío en pedidos anteriores a este campo.
    paidAt: timestamp("paid_at", { withTimezone: true }),
    // Número de la factura (se carga a mano desde el detalle, después de la venta).
    invoiceNumber: text("invoice_number"),
    customerIp: text("customer_ip"),
    // Mercado Pago: link de pago (Checkout Pro) y último pago informado.
    mpInitPoint: text("mp_init_point"),
    mpPaymentId: text("mp_payment_id"),
    mpPaymentStatus: text("mp_payment_status"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("orders_status_idx").on(t.status),
    index("orders_created_at_idx").on(t.createdAt),
    index("orders_email_idx").on(t.customerEmail),
    check("orders_gift_card_amount", sql`${t.giftCardAmount} between 0 and greatest(${t.total}, 0)`),
  ],
).enableRLS();

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    // Si el producto se borra, el pedido conserva el nombre y el precio.
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    unitPrice: integer("unit_price").notNull(),
    // Precio de adquisición del producto al momento de la venta (para calcular la
    // ganancia). Vacío en ventas de productos sin costo cargado.
    unitCost: integer("unit_cost"),
    quantity: integer("quantity").notNull(),
    // Consumible (bebida, café...) vendido en el mostrador: no lleva descuento por medio
    // de pago ni stock. consumableId queda vacío si el consumible se borra.
    isConsumable: boolean("is_consumable").notNull().default(false),
    consumableId: uuid("consumable_id").references((): AnyPgColumn => consumables.id, { onDelete: "set null" }),
    // Venta de una gift card. Va también con isConsumable (sin descuento ni stock). No
    // cuenta en la ganancia: se gana cuando se usa.
    isGiftCard: boolean("is_gift_card").notNull().default(false),
  },
  (t) => [
    index("order_items_order_idx").on(t.orderId),
    check("order_items_quantity_positive", sql`${t.quantity} > 0`),
  ],
).enableRLS();

// Cómo se cobró una venta del mostrador: una fila por medio (puede pagarse con varios).
// Cada parte lleva el descuento de su medio sobre la porción de productos. Las ventas
// web solo tienen filas si se usó una gift card (si no, orders.paymentMethod alcanza).
export const orderPayments = pgTable(
  "order_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    method: paymentMethodEnum("method").notNull(),
    // Lo cobrado con este medio (con su descuento y, en la última parte, el ajuste).
    amount: integer("amount").notNull(),
    discountPercent: integer("discount_percent").notNull().default(0),
    discountAmount: integer("discount_amount").notNull().default(0),
  },
  (t) => [
    index("order_payments_order_idx").on(t.orderId),
    uniqueIndex("order_payments_order_method_idx").on(t.orderId, t.method),
    check("order_payments_amounts", sql`${t.amount} >= 0 and ${t.discountAmount} >= 0`),
  ],
).enableRLS();

// ---------- Configuración (una sola fila, id = 1) ----------

export const settings = pgTable(
  "settings",
  {
    id: integer("id").primaryKey().default(1),
    transferDiscountPercent: integer("transfer_discount_percent").notNull().default(10),
    cashDiscountPercent: integer("cash_discount_percent").notNull().default(15),
    // Botón flotante de WhatsApp en la tienda.
    whatsappButton: boolean("whatsapp_button").notNull().default(true),
    // Franja "Web en construcción" arriba de todo en la tienda.
    constructionBanner: boolean("construction_banner").notNull().default(true),
    // Gift cards: montos sugeridos (los botones) y límites del monto libre, en pesos.
    giftCardAmounts: integer("gift_card_amounts").array().notNull().default(sql`'{20000,50000,100000}'::integer[]`),
    giftCardMin: integer("gift_card_min").notNull().default(10000),
    giftCardMax: integer("gift_card_max").notNull().default(300000),
    // Email diario de stock bajo: último día enviado (AAAA-MM-DD, hora de Argentina) y
    // productos que figuraban, para avisar solo cuando hay alguno nuevo.
    lowStockReportDay: text("low_stock_report_day"),
    lowStockReportIds: uuid("low_stock_report_ids").array().notNull().default(sql`'{}'::uuid[]`),
  },
  (t) => [
    check("settings_single_row", sql`${t.id} = 1`),
    check(
      "settings_discounts_range",
      sql`${t.transferDiscountPercent} between 0 and 90 and ${t.cashDiscountPercent} between 0 and 90`,
    ),
    check("settings_gift_card_range", sql`${t.giftCardMin} > 0 and ${t.giftCardMin} <= ${t.giftCardMax}`),
  ],
).enableRLS();

// ---------- Eventos y mesas del local (torneos, noches de juego, mesas de rol...) ----------

// Tipos de evento, configurables en /admin/eventos/tipos. El color (#rrggbb) es el del
// puntito que los distingue en el calendario de la tienda.
export const eventTypes = pgTable("event_types", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  color: text("color").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    // Para la URL de su página (/eventos/<slug>): título + fecha, ej.
    // "torneo-commander-2026-12-14". Se arma al crearlo y no cambia (links compartidos).
    slug: text("slug").notNull().unique(),
    description: text("description").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    // Obligatorio en el formulario del panel; un tipo con eventos no se puede borrar.
    typeId: uuid("type_id").references(() => eventTypes.id, { onDelete: "restrict" }),
    // Datos opcionales, pensados para las mesas de rol. Precio en pesos (0 = gratis).
    gameSystem: text("game_system"),
    host: text("host"),
    seats: integer("seats"),
    price: integer("price"),
    // Foto opcional, en el bucket "product-images". Los eventos creados con "repetir cada
    // semana" comparten la misma: se borra del bucket cuando ya no la usa ninguno.
    imagePath: text("image_path"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("events_starts_at_idx").on(t.startsAt)],
).enableRLS();

// ---------- Analytics propia (ver requerimientos: "Analytics") ----------

export const ANALYTICS_KINDS = ["pagina", "carrito", "pedido", "busqueda", "encargo", "contacto"] as const;
export type AnalyticsKind = (typeof ANALYTICS_KINDS)[number];
export const analyticsKindEnum = pgEnum("analytics_kind", ANALYTICS_KINDS);

// Una fila por acción en la tienda. Sin datos personales: ni IP, ni contacto, ni el link
// privado de los pedidos. El inicio del checkout es la página "/checkout".
export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // Al azar, por pestaña: no permite reconocer a alguien que vuelve otro día.
    visitId: uuid("visit_id").notNull(),
    kind: analyticsKindEnum("kind").notNull(),
    // Página donde pasó, sin parámetros.
    path: text("path").notNull(),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    // Página de producto: si estaba agotado en ese momento.
    soldOut: boolean("sold_out"),
    // Búsqueda: texto (en minúsculas) y cantidad de resultados.
    query: text("query"),
    results: integer("results"),
    // Pedido: total en pesos.
    amount: integer("amount"),
    // Contacto: whatsapp, instagram, mapa o email. Pedido: medio de pago.
    detail: text("detail"),
    // De dónde llegó la visita ("instagram", "google", "directo"...) y utm_campaign.
    source: text("source").notNull(),
    campaign: text("campaign"),
    mobile: boolean("mobile").notNull(),
  },
  (t) => [index("analytics_events_created_at_idx").on(t.createdAt), index("analytics_events_visit_idx").on(t.visitId)],
).enableRLS();

// Totales por día de lo que ya se borró de analytics_events (detalle: 90 días). Un día está
// en una tabla o en la otra, nunca en las dos. Qué es cada fila: src/lib/analytics-stats.ts.
export const analyticsDaily = pgTable(
  "analytics_daily",
  {
    day: date("day", { mode: "string" }).notNull(),
    kind: text("kind").notNull(),
    key: text("key").notNull(),
    visits: integer("visits").notNull(),
    extra: integer("extra"),
  },
  (t) => [primaryKey({ columns: [t.day, t.kind, t.key] })],
).enableRLS();

// ---------- Contactos bloqueados (no pueden hacer pedidos en la web) ----------

export const BLOCK_KINDS = ["email", "phone"] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];
export const blockKindEnum = pgEnum("block_kind", BLOCK_KINDS);

export const blockedContacts = pgTable(
  "blocked_contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: blockKindEnum("kind").notNull(),
    // Normalizado: email en minúsculas; teléfono = últimos 8 dígitos (ver contactKey).
    value: text("value").notNull(),
    // Lo que se ve en el panel (el email o teléfono como se cargó) y el motivo.
    display: text("display").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("blocked_contacts_kind_value_idx").on(t.kind, t.value)],
).enableRLS();

export type EventType = typeof eventTypes.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Publisher = typeof publishers.$inferSelect;
export type ProductImage = typeof productImages.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type BlockedContact = typeof blockedContacts.$inferSelect;
export type Event = typeof events.$inferSelect;

// ---------- Mesas de juego del local ----------

// Mesas donde la gente se sienta a jugar con la ludoteca. Sin capacidad máxima.
export const playTables = pgTable(
  "play_tables",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("play_tables_name_idx").on(sql`lower(${t.name})`)],
).enableRLS();

// Tipos de turno (por persona): "2 horas" $6.000, "4 horas" $10.000...
export const turnTypes = pgTable(
  "turn_types",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    minutes: integer("minutes").notNull(),
    price: integer("price").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("turn_types_name_idx").on(sql`lower(${t.name})`),
    check("turn_types_minutes_range", sql`${t.minutes} between 1 and 1440`),
    check("turn_types_price_range", sql`${t.price} between 0 and 10000000`),
  ],
).enableRLS();

// Consumibles (bebidas, café, medialunas...): se venden en las mesas y en el mostrador,
// no aparecen en la tienda online. Sin stock. El costo (opcional) es para la ganancia.
export const consumables = pgTable(
  "consumables",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    price: integer("price").notNull(),
    cost: integer("cost"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("consumables_name_idx").on(sql`lower(${t.name})`),
    check("consumables_price_range", sql`${t.price} between 1 and 10000000`),
    check("consumables_cost_range", sql`${t.cost} is null or ${t.cost} between 1 and 10000000`),
  ],
).enableRLS();

// Cada vez que se usa una mesa: se abre con "Empezar" y se cierra al liberarla (cobrada)
// o se anula. Una mesa tiene a lo sumo una sesión abierta.
export const TABLE_SESSION_STATUSES = ["abierta", "cerrada", "anulada"] as const;
export type TableSessionStatus = (typeof TABLE_SESSION_STATUSES)[number];
export const tableSessionStatusEnum = pgEnum("table_session_status", TABLE_SESSION_STATUSES);

export const tableSessions = pgTable(
  "table_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Si la mesa se borra, la sesión conserva el nombre.
    tableId: uuid("table_id").references(() => playTables.id, { onDelete: "set null" }),
    tableName: text("table_name").notNull(),
    // Para ubicar al grupo ("Juan +3"). Puede quedar vacío.
    name: text("name").notNull().default(""),
    status: tableSessionStatusEnum("status").notNull().default("abierta"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    // Total cobrado (turnos + consumos), fijado al liberar la mesa.
    total: integer("total"),
    voidReason: text("void_reason"),
  },
  (t) => [
    uniqueIndex("table_sessions_one_open_idx").on(t.tableId).where(sql`${t.status} = 'abierta'`),
    index("table_sessions_closed_at_idx").on(t.closedAt),
  ],
).enableRLS();

// Personas de la mesa, cada una con su turno (nombre, minutos y precio copiados del
// tipo de turno) y su hora de inicio.
export const sessionPlayers = pgTable(
  "session_players",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => tableSessions.id, { onDelete: "cascade" }),
    turnTypeId: uuid("turn_type_id").references(() => turnTypes.id, { onDelete: "set null" }),
    turnName: text("turn_name").notNull(),
    minutes: integer("minutes").notNull(),
    price: integer("price").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("session_players_session_idx").on(t.sessionId)],
).enableRLS();

// Consumos de la mesa (nombre, precio y costo copiados del consumible).
export const sessionItems = pgTable(
  "session_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => tableSessions.id, { onDelete: "cascade" }),
    consumableId: uuid("consumable_id").references(() => consumables.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    unitPrice: integer("unit_price").notNull(),
    unitCost: integer("unit_cost"),
    quantity: integer("quantity").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("session_items_session_idx").on(t.sessionId),
    check("session_items_quantity_positive", sql`${t.quantity} > 0`),
  ],
).enableRLS();

// Pagos de la mesa: a cuenta (alguien que se va antes) o al liberarla. Puede haber
// varios, con medios distintos (efectivo, transferencia, tarjeta, gift card).
export const sessionPayments = pgTable(
  "session_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => tableSessions.id, { onDelete: "cascade" }),
    method: paymentMethodEnum("method").notNull(),
    amount: integer("amount").notNull(),
    // Con qué gift card se pagó (para devolverle el saldo si se borra el pago).
    giftCardId: uuid("gift_card_id").references((): AnyPgColumn => giftCards.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("session_payments_session_idx").on(t.sessionId),
    check("session_payments_amount_positive", sql`${t.amount} > 0`),
    check("session_payments_gift_card", sql`(${t.method}::text = 'giftcard') = (${t.giftCardId} is not null)`),
  ],
).enableRLS();

// ---------- Ingresos destacados (home) ----------

// Productos elegidos a mano para la sección "Ingresos destacados" de la home, en orden
// (position 0 = primero). Si un producto se borra, sale de la lista.
export const MAX_FEATURED = 8;

export const featuredProducts = pgTable(
  "featured_products",
  {
    productId: uuid("product_id")
      .primaryKey()
      .references(() => products.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (t) => [uniqueIndex("featured_products_position_idx").on(t.position)],
).enableRLS();

// ---------- Cuentas (plata de Magos por persona y en el banco) ----------

// Dónde está la plata de Magos: el efectivo que tiene cada socio y la cuenta bancaria
// (donde caen transferencias, tarjeta y Mercado Pago). El saldo de cada cuenta es su
// saldo inicial más los movimientos desde esa fecha (ver src/lib/funds.ts).
export const FUND_ACCOUNT_KINDS = ["socio", "banco"] as const;
export type FundAccountKind = (typeof FUND_ACCOUNT_KINDS)[number];
export const fundAccountKindEnum = pgEnum("fund_account_kind", FUND_ACCOUNT_KINDS);

export const fundAccounts = pgTable(
  "fund_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull().unique(),
    kind: fundAccountKindEnum("kind").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    // Saldo real cargado a mano y desde cuándo vale: lo anterior no cuenta.
    openingBalance: integer("opening_balance").notNull().default(0),
    openingAt: timestamp("opening_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("fund_accounts_one_bank_idx").on(t.kind).where(sql`${t.kind} = 'banco'`)],
).enableRLS();

// gasto, traspaso y retiro de ganancia: sale `amount` de accountId (y en el traspaso
// entra en toAccountId). ajuste: suma `amount` (puede ser negativo) en accountId.
export const FUND_MOVEMENT_KINDS = ["gasto", "traspaso", "retiro_ganancia", "ajuste"] as const;
export type FundMovementKind = (typeof FUND_MOVEMENT_KINDS)[number];
export const fundMovementKindEnum = pgEnum("fund_movement_kind", FUND_MOVEMENT_KINDS);

export const EXPENSE_CATEGORIES = ["proveedores", "alquiler", "servicios", "sueldos", "otro"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export const expenseCategoryEnum = pgEnum("expense_category", EXPENSE_CATEGORIES);

export const fundMovements = pgTable(
  "fund_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: fundMovementKindEnum("kind").notNull(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => fundAccounts.id, { onDelete: "restrict" }),
    toAccountId: uuid("to_account_id").references(() => fundAccounts.id, { onDelete: "restrict" }),
    amount: integer("amount").notNull(),
    category: expenseCategoryEnum("category"),
    description: text("description").notNull().default(""),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("fund_movements_account_idx").on(t.accountId),
    index("fund_movements_to_account_idx").on(t.toAccountId),
    index("fund_movements_occurred_at_idx").on(t.occurredAt),
    check(
      "fund_movements_shape",
      sql`((${t.kind} = 'ajuste' and ${t.amount} <> 0) or (${t.kind} <> 'ajuste' and ${t.amount} > 0))
        and (${t.kind} = 'gasto') = (${t.category} is not null)
        and (${t.kind} = 'traspaso') = (${t.toAccountId} is not null)
        and (${t.toAccountId} is null or ${t.toAccountId} <> ${t.accountId})`,
    ),
  ],
).enableRLS();

// ---------- Caja (turnos de apertura y cierre) ----------

// Cada turno de caja: se abre con el efectivo inicial y se cierra con lo contado. Puede
// haber varios por día; a lo sumo uno abierto.
export const CASH_SHIFT_STATUSES = ["abierta", "cerrada"] as const;
export const cashShiftStatusEnum = pgEnum("cash_shift_status", CASH_SHIFT_STATUSES);

export const cashShifts = pgTable(
  "cash_shifts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    status: cashShiftStatusEnum("status").notNull().default("abierta"),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
    openingAmount: integer("opening_amount").notNull(),
    openingNote: text("opening_note").notNull().default(""),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    // Al cerrar: lo que debería haber (calculado en ese momento), lo contado y la nota.
    expectedAmount: integer("expected_amount"),
    countedAmount: integer("counted_amount"),
    closingNote: text("closing_note").notNull().default(""),
    // Al cerrar, efectivo que se llevó alguien (suma en su cuenta); el resto queda en la
    // caja para el turno siguiente.
    takenAmount: integer("taken_amount"),
    takenAccountId: uuid("taken_account_id").references(() => fundAccounts.id, { onDelete: "restrict" }),
  },
  (t) => [
    uniqueIndex("cash_shifts_one_open_idx").on(t.status).where(sql`${t.status} = 'abierta'`),
    index("cash_shifts_opened_at_idx").on(t.openedAt),
    check("cash_shifts_amounts", sql`${t.openingAmount} >= 0 and (${t.countedAmount} is null or ${t.countedAmount} >= 0)`),
    check(
      "cash_shifts_taken",
      sql`(${t.takenAmount} is null) = (${t.takenAccountId} is null)
        and (${t.takenAmount} is null or (${t.takenAmount} > 0 and ${t.takenAmount} <= ${t.countedAmount}))`,
    ),
  ],
).enableRLS();

// Ingresos y retiros de efectivo cargados a mano (pago a proveedor, plata al banco...).
export const CASH_MOVEMENT_KINDS = ["ingreso", "retiro"] as const;
export type CashMovementKind = (typeof CASH_MOVEMENT_KINDS)[number];
export const cashMovementKindEnum = pgEnum("cash_movement_kind", CASH_MOVEMENT_KINDS);

export const cashMovements = pgTable(
  "cash_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shiftId: uuid("shift_id")
      .notNull()
      .references(() => cashShifts.id, { onDelete: "cascade" }),
    kind: cashMovementKindEnum("kind").notNull(),
    amount: integer("amount").notNull(),
    reason: text("reason").notNull(),
    // Quién se lleva la plata (retiro) o la pone (ingreso): mueve el saldo de su cuenta.
    accountId: uuid("account_id").references(() => fundAccounts.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("cash_movements_shift_idx").on(t.shiftId),
    check("cash_movements_amount_positive", sql`${t.amount} > 0`),
  ],
).enableRLS();

// ---------- Encargos (productos que piden los clientes y no tenemos) ----------

export const PRODUCT_REQUEST_STATUSES = ["pendiente", "avisado", "descartado"] as const;
export type ProductRequestStatus = (typeof PRODUCT_REQUEST_STATUSES)[number];
export const productRequestStatusEnum = pgEnum("product_request_status", PRODUCT_REQUEST_STATUSES);

export const productRequests = pgTable(
  "product_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Editorial elegida de la lista (si se borra, queda el nombre en publisherName).
    publisherId: uuid("publisher_id").references(() => publishers.id, { onDelete: "set null" }),
    // Nombre de la editorial: el de la lista al momento de encargar, o el que escribió
    // el cliente en "Otra". Vacío = sin editorial.
    publisherName: text("publisher_name"),
    productName: text("product_name").notNull(),
    comment: text("comment"),
    // Producto agotado desde el que se hizo el encargo ("Avisame cuando llegue").
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email").notNull(),
    customerPhone: text("customer_phone").notNull(),
    customerIp: text("customer_ip"),
    status: productRequestStatusEnum("status").notNull().default("pendiente"),
    // Aviso de "ya lo tenemos": producto del catálogo que se le ofreció (opcional) y si
    // se le mandó email (el WhatsApp se manda a mano desde el panel).
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    notifiedProductId: uuid("notified_product_id").references(() => products.id, { onDelete: "set null" }),
    notifiedByEmail: boolean("notified_by_email").notNull().default(false),
    discardedAt: timestamp("discarded_at", { withTimezone: true }),
    // Motivo del descarte: nota interna, el cliente no se entera.
    discardReason: text("discard_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("product_requests_status_idx").on(t.status, t.createdAt),
    index("product_requests_email_idx").on(t.customerEmail),
  ],
).enableRLS();

export type ProductRequest = typeof productRequests.$inferSelect;

// ---------- Gift cards ----------

// Se compran por un monto y valen lo mismo; no vencen. La fila se crea con la compra (para
// guardar la dedicatoria y a quién se manda) y se activa al acreditarse el pago: recién ahí
// tiene código y saldo. El saldo es la suma de sus movimientos (ver src/lib/gift-cards.ts).
export const giftCards = pgTable(
  "gift_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Código para usarla, normalizado (sin guiones). Vacío hasta que se activa.
    code: text("code").unique(),
    // Token secreto del link para verla.
    token: text("token").notNull().unique(),
    amount: integer("amount").notNull(),
    // Pedido o venta del mostrador con que se compró.
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    // En el mostrador, los datos de quién compra y quién recibe son opcionales.
    buyerName: text("buyer_name").notNull().default(""),
    buyerEmail: text("buyer_email").notNull().default(""),
    recipientName: text("recipient_name").notNull().default(""),
    recipientEmail: text("recipient_email").notNull().default(""),
    message: text("message").notNull().default(""),
    // Cuándo mandársela al agasajado (vacío = apenas se activa) y cuándo se le mandó.
    sendAt: timestamp("send_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    voidReason: text("void_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("gift_cards_order_idx").on(t.orderId),
    index("gift_cards_created_at_idx").on(t.createdAt),
    check("gift_cards_amount_positive", sql`${t.amount} > 0`),
    check("gift_cards_code_when_active", sql`(${t.code} is null) = (${t.activatedAt} is null)`),
  ],
).enableRLS();

// amount con signo: la carga y las devoluciones suman; los usos y la anulación restan.
export const GIFT_CARD_MOVEMENT_KINDS = ["carga", "uso", "devolucion", "anulacion"] as const;
export type GiftCardMovementKind = (typeof GIFT_CARD_MOVEMENT_KINDS)[number];
export const giftCardMovementKindEnum = pgEnum("gift_card_movement_kind", GIFT_CARD_MOVEMENT_KINDS);

export const giftCardMovements = pgTable(
  "gift_card_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    giftCardId: uuid("gift_card_id")
      .notNull()
      .references(() => giftCards.id, { onDelete: "restrict" }),
    kind: giftCardMovementKindEnum("kind").notNull(),
    amount: integer("amount").notNull(),
    // Dónde se usó (o de dónde volvió): un pedido o venta, o una mesa.
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    sessionId: uuid("session_id").references(() => tableSessions.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("gift_card_movements_card_idx").on(t.giftCardId),
    index("gift_card_movements_order_idx").on(t.orderId),
    index("gift_card_movements_session_idx").on(t.sessionId),
    check("gift_card_movements_sign", sql`(${t.kind} in ('carga', 'devolucion')) = (${t.amount} > 0) and ${t.amount} <> 0`),
  ],
).enableRLS();

// Códigos equivocados que se probaron en la web, para limitar los intentos por conexión.
// Se borran al día siguiente.
export const giftCardAttempts = pgTable(
  "gift_card_attempts",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    ip: text("ip").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("gift_card_attempts_ip_idx").on(t.ip, t.createdAt)],
).enableRLS();

export type GiftCard = typeof giftCards.$inferSelect;
