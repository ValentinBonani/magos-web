# Plan de implementación — Magos del Sur

Basado en `docs/requerimientos.md`. Cada etapa termina con algo funcionando y publicado
en Vercel para probar. Se marca el estado de cada etapa a medida que avanza.

## Primera versión (lanzamiento)

### Etapa 0 — Base del proyecto · ✅ lista
- ✅ Proyecto Next.js 16 + TypeScript + Tailwind + shadcn/ui.
- ✅ Proyecto en Supabase (región us-east-1, igual que Vercel) y Drizzle conectado
  (`src/db/`, `drizzle.config.ts`, scripts `db:generate` / `db:migrate` / `db:studio`).
- ✅ Publicado en Vercel: https://magos-web.vercel.app (deploy automático desde `main`).
- ✅ Colores de marca y logo web; página provisoria "Próximamente".
- ✅ Variables de entorno cargadas en Vercel.

### Etapa 1 — Productos y panel básico · ✅ lista (probada por el dueño)
- ✅ Modelo de datos (`src/db/schema.ts`, migración `drizzle/0000_inicial.sql`):
  categorías por sección, productos, fotos. RLS activado en todas las tablas.
- ✅ Bucket `product-images` y categorías iniciales (`scripts/setup.mjs`).
- ✅ Login del admin (Supabase Auth; admin = `app_metadata.role = "admin"`, se asigna
  con `scripts/make-admin.mjs`).
- ✅ Panel: listado con búsqueda y filtro, alta/edición/borrado de productos,
  categorías, subida de fotos (achicadas en el navegador y re-procesadas con sharp).
- ✅ Prueba del dueño con su cuenta de admin.
- Más adelante, si hay tiempo: mejorar el diseño del panel.
- Pendiente menor: fotos subidas en un formulario que no se guardó quedan huérfanas
  en el storage (limpieza automática más adelante).

### Etapa 2 — Tienda pública · ✅ lista (probada por el dueño)
- ✅ Layout (`src/app/(tienda)/layout.tsx`): cabecera con menú y buscador, pie, botón
  de WhatsApp. Datos del local en `src/lib/site.ts` (**provisorios**).
- ✅ Inicio, listados por sección (`/[seccion]`), ficha (`/producto/[slug]`), búsqueda
  (`/buscar`). Consultas en `src/lib/catalog.ts`.
- ✅ Orden: con stock primero, después agotados (banner "Agotado"); último cargado primero.
- ✅ Filtros: categoría en todas las secciones; jugadores, edad y editorial solo en
  Juegos de mesa. Los productos sin el dato no aparecen al filtrar por ese dato.
- ✅ Buscador con sugerencias desde 3 caracteres, sin distinguir acentos (`unaccent`).
- ✅ Contacto con datos del local; Nosotros y Eventos con texto provisorio.
- Mientras no haya carrito, la ficha tiene "Consultar por WhatsApp".
- ✅ Tarjetas uniformes (cuadrado fijo, foto entera sobre blanco) y fuente Geist.
- Más adelante, si hay tiempo: pulir el diseño de la tienda.

### Etapa 3 — Carrito, checkout y pedidos · ✅ lista (probada por el dueño con emails)
- ✅ Esquema: `orders`, `order_items`, `settings` (migración `0002_pedidos`). Bucket
  privado `receipts` para comprobantes.
- ✅ Lógica en `src/lib/orders.ts`: el stock de `products` es el disponible; reservar lo
  descuenta (UPDATE ... WHERE stock >= cantidad, en transacción) y cancelar lo devuelve.
  Reglas y textos en `src/lib/order-rules.ts`.
- ✅ Carrito en localStorage (`src/components/store/cart/`), máximo 6 unidades.
- ✅ Checkout como invitado, retiro en el local, transferencia y efectivo con descuento.
- ✅ Página del pedido `/pedido/[token]` (subida de comprobante) y `/mi-pedido`.
- ✅ Emails (`src/lib/order-emails.ts`, vía API de Resend).
- ✅ Tareas automáticas: pg_cron en Supabase llama a `/api/cron/orders` cada 5 min
  (`scripts/setup-cron.mjs`). Vencimientos y recordatorio a la hora.
- ✅ Panel: pedidos (lista, detalle, acciones, comprobante) y configuración de descuentos.
- ✅ Prueba automática de la lógica (29 casos, incluida concurrencia) contra la base.
- ✅ `RESEND_API_KEY` y `CRON_SECRET` en `.env.local` (email de prueba enviado OK).
- ✅ `RESEND_API_KEY` y `CRON_SECRET` en Vercel (cron responde 200).
- ✅ Prueba del dueño con emails (2026-10-18): funciona todo.

### Etapa 4 — Mercado Pago · 🟡 código listo, sin publicar
- ✅ Checkout Pro por API REST (`src/lib/mercadopago.ts`): preferencia con vencimiento
  igual a la reserva (30 min), solo medios instantáneos (sin ticket/atm), hasta 12
  cuotas con interés a cargo del comprador.
- ✅ Estado `pendiente_mp` + columnas `mp_*` (migración `0003_mercadopago`, **sin
  aplicar todavía**).
- ✅ Webhook `/api/mercadopago/webhook` con verificación de firma (igual que el SDK
  oficial; comparada en 7 casos). La vuelta del cliente (`/pedido/[token]?payment_id=`)
  también verifica el pago contra la API.
- ✅ `processMercadoPagoPayment` (idempotente): aprobado → pagado; en revisión → no
  vence; pago tardío → re-reserva o devolución automática (si falla, email al admin).
- ✅ Vencimiento a los 30 min en la tarea automática.
- ✅ Migración aplicada y publicado.
- ✅ Claves de prueba en `.env.local` y Vercel (aplicación creada en la cuenta vendedor
  de prueba; webhook en modo productivo a `www.magosdelsur.com.ar`).
- ✅ Compra de prueba del dueño (2026-10-21, pedido #1003, dinero en cuenta): pagado
  automáticamente, emails OK.
- ⬜ Opcional: probar con tarjeta de prueba (cuotas) y el vencimiento a los 30 min.
- ✅ Aplicación creada en la cuenta de Mercado Pago de la hermana del dueño (titular de
  los cobros); `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET` de producción cargados en Vercel
  (2026-12-08) y webhook en modo productivo. `.env.local` no tiene claves de MP (en local
  la opción no aparece); para probar en local, cargar las de prueba.
- ✅ Compra real con la cuenta definitiva: llegó (probado por el dueño, 2026-12-08).

### Etapa 5 — Mostrador y protección · ✅ lista (probada por el dueño, 2026-10-21)
- ✅ Migración `0004_mostrador` (aplicada): `orders.channel` (web/mostrador), medio de
  pago `tarjeta`, tabla `blocked_contacts`, `settings.whatsapp_button`.
- ✅ Mostrador (`/admin/mostrador`): buscador (Enter agrega), cantidades, medio de pago
  con los mismos descuentos, cliente opcional. Descuenta stock y queda como venta
  "Vendido" en Pedidos → Mostrador. Ventas de hoy con totales por medio de pago.
  Anular venta devuelve el stock. Se pueden vender productos ocultos en la web.
- ✅ Protección (`checkCustomerLimits` en `src/lib/orders.ts`): bloqueados, 1 pedido sin
  pagar por email/teléfono (teléfono = últimos 8 dígitos), 3 por IP. Un Mercado Pago
  sin terminar de la misma persona se cancela solo al hacer otro pedido.
- ✅ El cliente puede cancelar su pedido sin pagar desde `/pedido/<token>`.
- ✅ Bloquear email y teléfono desde el detalle del pedido; lista y desbloqueo en
  Configuración. Botón de WhatsApp activable desde Configuración.
- ✅ Captcha Cloudflare Turnstile (`src/lib/turnstile.ts`): **inactivo hasta cargar**
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY` y `TURNSTILE_SECRET_KEY` en Vercel.
- ✅ Prueba automática (20 casos) contra la base.
- ✅ Claves de Turnstile en Vercel (widget invisible, cuenta de Cloudflare del dueño);
  pedido de prueba en producción OK (2026-10-21).
- ✅ Prueba del dueño: mostrador, pedido pendiente, bloqueos y botón de WhatsApp.

### Etapa 6 — Marca y lanzamiento · ⬜ pendiente
- Aplicar logo y colores; páginas Nosotros y Contacto.
- ✅ Carga del catálogo real con las categorías definitivas (dueño, 2026-12).
- ✅ Dominio propio `magosdelsur.com.ar` (2026-10-21): comprado en nic.ar y delegado a
  Vercel DNS. Resend verificado; emails desde `contacto@magosdelsur.com.ar` (casilla en
  Google Workspace, también recibe los avisos de pedidos).
- ✅ Pedidos y ventas de prueba borrados; ya hay pedidos reales (dueño, 2026-12).
- ✅ Datos bancarios reales (2026-12-16): alias `magosdelsur`, titular Sofia Bonani;
  falta el nombre del banco (no se muestra mientras esté vacío).
- Revisión final. (Mercado Pago ya está en la cuenta definitiva, ver Etapa 4.)

### Etapa 7 — Funcionalidades del tintero · 🟡 en curso (adelantadas antes del lanzamiento)
Orden acordado: Excel → eventos → stock bajo → estadísticas → clientes → envíos.
- 🟡 **Importar/exportar catálogo** (`src/lib/catalog-sheet.ts`, exceljs 4.4.0 con
  override de uuid 11.1.1): exportar en Productos (`/admin/productos-excel`, sirve de
  plantilla, con desplegables y hoja "Listas"); importar en `/admin/productos/importar`
  con vista previa de cambios, errores por fila y avisos; aplica todo o nada. Fila sin
  ID = nuevo (se crea oculto, sin fotos). Stock: columna oculta "Stock al exportar"; si
  no se editó, se respeta el de la base. Prueba automática (16 casos) OK.
  (2026-12-08) Una fila nueva con el nombre de un producto existente, o repetida en la
  planilla, es **error** (antes era aviso: el 4/12 se importó dos veces la misma planilla
  y quedaron 57 duplicados, ya borrados). Las descripciones ya no figuran como
  cambiadas por los saltos de línea (
 del formulario vs 
 del Excel).
  ⬜ Prueba del dueño.
- ✅ **Eventos** (migración `0005_eventos`, aplicada): panel `/admin/eventos` (título,
  fecha y hora, descripción, imagen opcional en el bucket de fotos) y tienda `/eventos`
  (próximos arriba en orden de fecha, pasados abajo; un evento sigue "próximo" hasta 6 hs
  después de empezar). Fechas en hora de Argentina (`src/lib/format.ts`).
  ✅ Probado por el dueño (2026-10-21). Más adelante: retoques visuales (no lo convence
  del todo cómo se ven).
- 🟡 **Stock bajo** (`src/lib/low-stock.ts`, migración `0006_stock_bajo`, aplicada):
  productos visibles con 1 unidad o menos. Panel: contador naranja en el menú
  Productos y filtro "Stock bajo" (`/admin/productos?stock=bajo`). Email a
  `contacto@` una vez por día desde las 9 hs (lo dispara la tarea automática de
  pedidos), solo si hay productos nuevos con stock bajo desde el aviso anterior; lista
  los nuevos y los que siguen así. Prueba automática (8 casos) OK.
  ⬜ Prueba del dueño.
- ✅ **Estadísticas** (`/admin/estadisticas`, consultas en `src/lib/stats.ts`): total,
  cantidad y ticket promedio (web/mostrador) con comparación contra el período anterior,
  gráfico de barras apiladas (`sales-chart.tsx`, sin librerías) y top 10 por unidades y
  por plata. Prueba automática (22 casos) OK.
  ✅ Probado por el dueño (2026-11-24).
- 🟡 **Clientes** (`/admin/clientes`, consultas en `src/lib/customers.ts`): listado por
  email con buscador, orden y páginas de 50; ficha `/admin/clientes/ficha?email=` con
  pedidos y bloqueo. Link desde el detalle del pedido. Prueba automática (13 casos) OK.
  ⬜ Prueba del dueño.
- ⬜ Envíos por Correo Argentino (ver requerimientos y `docs/envios-correo.md`).
  - 🟡 (2026-12-08) Peso (g) y medidas (cm) del paquete en cada producto (migración
    `0014_peso_medidas`, aplicada): opcionales, en el formulario ("Paquete para envíos",
    todas las secciones) y en el Excel. Sin ellos el producto no se puede cotizar.
    ⬜ Prueba del dueño y carga de pesos/medidas.
  Esperando credenciales de la API MiCorreo (test y producción) que pide el dueño.
- Contacto con mapa, WhatsApp, email y horarios: ✅ (2026-10-21).
- ✅ (2026-11-24) Aviso "Web en construcción" fijo arriba (activable en Configuración,
  migración `0007`); nuevo número de WhatsApp; sección **Juegos de rol** (migración
  `0008`, mismos filtros que juegos de mesa, categorías copiadas de juegos de mesa).
- 🟡 (2026-11-30) **Precio de adquisición + % de ganancia y Editoriales** (migración
  `0009_editoriales`, aplicada; arrancó con Devir al 30%): `/admin/editoriales` con %
  por defecto; en el producto, editorial de la lista, costo y % (precio de venta
  calculado en `src/lib/pricing.ts`). Excel con columnas "Precio de adquisición" y
  "% ganancia" (el precio de venta se calcula; solo se usa en productos sin costo) y
  editoriales en la hoja "Listas". Prueba automática de la importación (5 casos) OK.
  ✅ Probado por el dueño (2026-11-30).
- 🟡 (2026-11-30) **Ganancia en Estadísticas** (migración `0010_costo_en_ventas`,
  aplicada: `order_items.unit_cost` se guarda al vender). Tarjeta "Ganancia" con
  comparación y web/mostrador (`profitSummary` en `src/lib/stats.ts`); descuenta el
  descuento por medio de pago; avisa lo vendido sin costo. ⬜ Prueba del dueño.
- 🟡 (2026-12-06) **Modo oscuro** (tienda y panel): clase `dark` en <html> puesta por
  un script en <head> (`src/components/theme.tsx`) antes de pintar; botón en
  `theme-toggle.tsx`; paleta en `globals.css` (`.dark`); logo claro
  `public/logo-dark.png` (`scripts/make-logo-dark.mjs`). ⬜ Prueba del dueño.
- 🟡 (2026-12-06) **Sección Accesorios** (migración `0011_accesorios`, aplicada): en el
  menú después de Pokémon, filtra solo por categoría. ✅ Categorías creadas por el
  dueño (2026-12-08). ⬜ Prueba del dueño.
- 🟡 (2026-12-06) **Menú de la tienda con grupos**: "Juegos ▾" y "TCG ▾" (`nav.ts`,
  `main-nav.tsx`). **Panel con barra lateral** (`admin/(panel)/sidebar.tsx`): fija a la
  izquierda en escritorio, agrupada en Ventas / Catálogo / Web; en celular, detrás del
  botón de tres rayitas. ⬜ Prueba del dueño.
- 🟡 (2026-12-07) **Duración de partida** (migración `0012_duracion`, aplicada):
  duración mín./máx. en minutos, opcional, en el formulario del producto, la ficha
  ("Duración: 30 a 60 min") y el Excel (columnas "Duración mín/máx (minutos)").
  Filtro "Duración" en juegos de mesa y de rol (`src/lib/duration.ts`). En el
  formulario, jugadores/edad/duración solo para esas secciones (`isGameSection` en el
  esquema). ⬜ Prueba del dueño.
- 🟡 (2026-12-07) **Panel › Productos: filtro por editorial y orden** (A→Z por defecto,
  Z→A, más recientes). El orden alfabético ignora mayúsculas, acentos y signos del
  principio. Se combinan con buscador, sección y stock bajo (el de stock bajo ya no
  ordena por stock). (2026-12-08) Tocando el título "Stock" de la tabla ordena de menor
  a mayor y, de nuevo, al revés; lo mismo con "Estado" (visibles u ocultos primero).
  También en el desplegable de orden. ⬜ Prueba del dueño.
- 🟡 (2026-12-07) **Página de cada evento** `/eventos/[slug]` (migración
  `0013_eventos_slug`, aplicada: `events.slug` = título + fecha, se arma al crear en
  `src/lib/events.ts`). El listado linkea a cada evento; el panel tiene "Ver en la web".
  ⬜ Prueba del dueño.
- 🟡 (2026-12-08) **Precios por medio de pago**: en la ficha del producto y en el
  carrito, el precio con transferencia es el principal (con el %) y abajo, más chico,
  el de Mercado Pago. Tarjetas de la tienda (secciones, búsqueda, inicio): precio con
  transferencia y "con transferencia" abajo. Checkout: transferencia primera y elegida por defecto; efectivo
  "al retirar por el local" con "No hacemos pago a contra entrega". ⬜ Prueba del dueño.

### Etapa 8 — Mesas de juego · 🟡 en curso (requerimientos: "Mesas de juego")
Datos propuestos (tablas nuevas, todas con RLS):
- `play_tables` (mesas: nombre), `turn_types` (tipos de turno: nombre,
  minutos, precio por persona), `consumables` (nombre, precio, costo opcional).
- `table_sessions` (cada vez que se usa una mesa: mesa, nombre, inicio, cierre,
  estado abierta/cerrada/anulada, total), `session_players` (persona: tipo de turno,
  con nombre, minutos y precio copiados, e inicio propio), `session_items` (consumos:
  nombre, precio y costo copiados, cantidad), `session_payments` (pagos: medio, monto,
  fecha; pagos a cuenta y pagos del cierre).

Pasos:
- 🟡 8a. Configuración (migración `0015_mesas`, aplicada, con las 4 mesas y los turnos
  de 2 hs $6.000 y 4 hs $10.000): `/admin/mesas/configuracion` (mesas: agregar,
  renombrar, borrar; tipos de turno: nombre, minutos y precio por persona) y
  `/admin/consumibles` (nombre, precio y costo opcional). Grupo "Local" en la barra
  lateral; a la configuración se entra desde "Mesas y turnos" en Mesas. ⬜ Prueba del
  dueño.
- 🟡 8b. Pantalla Mesas (migración `0016_mesas_sesiones`, aplicada; lógica en
  `src/lib/table-sessions.ts`). `/admin/mesas`: una tarjeta por mesa (libre / ocupada /
  roja con "Tiempo cumplido" si a alguien se le terminó el turno), con inicio, tiempo
  transcurrido, próximo fin de turno y total; se actualiza sola. `/admin/mesas/[id]`:
  Empezar (nombre opcional y cantidad de personas por turno; sin personas = solo
  consumir); sumar persona (su turno arranca en ese momento), cambiar el turno de cada
  persona (conserva su hora de inicio), sacar persona; consumos con botones (mismo
  consumible = misma línea) y cantidades; pagos (vacío = todo lo que falta; pago a
  cuenta = un monto parcial; no se puede pagar de más); Liberar mesa solo con todo
  pagado; Anular mesa con motivo. No se puede borrar una mesa ocupada. Prueba automática
  (21 casos) OK. ⬜ Prueba del dueño.
- 🟡 8c. Historial (`/admin/mesas/historial`): mesas cerradas y anuladas por día (por la
  hora en que se liberaron), con día anterior/siguiente y selector de fecha; total del
  día y por medio de pago. Detalle (`/admin/mesas/historial/[id]`) con personas,
  consumos, pagos y botón para anular una mesa cobrada (con motivo). ⬜ Prueba del
  dueño.
- 🟡 8d. Integración (migración `0017_consumibles_mostrador`, aplicada:
  `order_items.is_consumable` y `consumable_id`).
  - **Mostrador:** el buscador también encuentra consumibles (sin stock); el descuento
    por medio de pago se aplica solo a los productos. Debajo de "Ventas de hoy": "Mesas
    de hoy" (cobradas, total y por medio de pago) y "Total del día (mostrador +
    mesas)" por medio de pago, para facturar.
  - **Estadísticas:** canal "Mesas" (mesas cobradas, por la hora en que se liberaron)
    en total, ganancia (turnos completos; consumos, precio − costo), ventas y ticket
    promedio, y tercera serie en el gráfico (aqua #00b894, validada para daltonismo).
    "Más vendidos" sigue siendo solo de productos.
  - Prueba automática (12 casos: mesas, consumibles en mostrador, estadísticas) OK.
- ✅ Prueba del dueño en local (2026-12-12): OK. Subido a GitHub (deploy a producción).

### Número de factura en los pedidos · 🟡 (2026-12-16)
- Migración `0018_numero_factura` (aplicada): `orders.invoice_number` (texto, opcional).
  Editable en el detalle del pedido (campo directo si está vacío; "Editar" si ya
  tiene). Columna "Factura" y búsqueda en Pedidos; "Sin factura" / "Factura N" en
  Ventas de hoy del Mostrador. ✅ Probado por el dueño (2026-12-16).

### Precio final editable en el mostrador · 🟡 (2026-12-16)
- Migración `0019_ajuste_precio` (aplicada): `orders.adjustment` (total = subtotal −
  descuento + envío + ajuste). En el mostrador, con el medio de pago elegido, "A cobrar"
  es un campo (se descarta si cambia el ticket o el medio de pago; "Volver al precio
  calculado"). El detalle del pedido muestra el ajuste; la ganancia de estadísticas lo
  suma. Prueba automática (5 casos) OK. (Arreglado: el precio final editado se leía como $0; con el campo vacío no se puede registrar.) ✅ Probado por el dueño (2026-12-16).

### Ingresos destacados en la home · 🟡 (2026-12-16)
- Migración `0020_destacados` (aplicada, cargada con los 8 últimos ingresos de ese
  momento): tabla `featured_products` (producto + posición). Panel
  `/admin/destacados` (Web → Destacados): buscar y agregar (hasta 8), subir/bajar,
  quitar y Guardar. Home: "Ingresos destacados" con `featuredProductsForHome` (elegidos
  visibles en orden + últimos cargados para completar). ✅ Probado por el dueño (2026-12-16).

### Caja: apertura y cierre · 🟡 en curso (2026-12-16; requerimientos: "Caja")
- ✅ Migraciones `0021_caja` y `0022_caja_correccion_cobro` (aplicadas): tablas
  `cash_shifts` (turnos) y `cash_movements` (ingresos/retiros); `orders.paid_at`
  (cuándo se cobró: al registrar en el mostrador, al confirmar la transferencia, al
  pagar en Mercado Pago o al entregar un pedido en efectivo), rellenado en los pedidos
  existentes. Lógica en `src/lib/cash.ts`.
- ✅ `/admin/caja` (Ventas → Caja): abrir (propone lo contado en el último cierre),
  ingresos/retiros con motivo (borrables con el turno abierto), "debería haber" con el
  desglose, cobros del turno, referencia de transferencias/tarjeta, cerrar con lo
  contado (muestra la diferencia antes de confirmar). Aviso "Caja cerrada" en Mostrador
  y Mesas.
- ✅ Historial por día (`/admin/caja/historial`): totales del día por medio de pago,
  turnos con esperado/contado/diferencia y "fuera de turno". Detalle de cada turno
  (`/admin/caja/[id]`).
- Prueba automática (9 casos) OK. ⬜ Prueba del dueño.

### Encargos · 🟡 (2026-12-20; requerimientos: "Encargos")
- ✅ Tabla `product_requests` (migración `0023_encargos`, aplicada). Lógica en
  `src/lib/product-requests.ts`; link de WhatsApp al cliente en
  `src/lib/request-whatsapp.ts` (sin código de área asume 11).
- ✅ Página `/encargar` (`?producto=<slug>` desde un agotado, `?q=` desde la búsqueda) y
  botones en búsqueda sin resultados (página y desplegable del buscador), producto
  agotado ("Avisame cuando llegue"; el
  WhatsApp queda como link secundario), final de cada sección y pie. Captcha, campo
  trampa, contactos bloqueados y límite de 5 por contacto / 10 por IP en 24 hs. Email
  de confirmación.
- ✅ Panel `/admin/encargos` (Catálogo → Encargos, contador de pendientes): pendientes
  agrupados por editorial y producto; "Ya lo tenemos" (producto del catálogo opcional,
  WhatsApp por persona, email opcional) y "Descartar" (motivo interno), para todo el
  grupo o los tildados. Avisados y Descartados en tabla, con "Volver a pendiente".
- Prueba automática (lógica, límites, WhatsApp, consulta del panel) OK.
- ✅ Prueba del dueño en local (2026-12-20): OK. Subido a GitHub (deploy a producción).
- ✅ Cargar encargos desde el panel ("+ Cargar encargo" en Encargos): contacto opcional
  (vacío = no se cargó), sin límites anti-spam; email de confirmación solo si hay email.
  Sin nombre/teléfono/email se muestra "Sin nombre"/"sin contacto" y no se ofrece
  WhatsApp o email al avisar (2026-12-23). Probado (3 casos). ⬜ Prueba del dueño.

### Reposición · 🟡 (2026-12-20; requerimientos: "Reposición")
- ✅ Panel `/admin/reposicion` (Catálogo → Reposición; sin cambios en la base). Cálculo
  en `src/lib/restock.ts` (`buildRestock`, separado de las consultas). Selector de
  1/2/3/6 meses, grupos por editorial o sección (Magic, Pokémon, Accesorios), cantidad
  sugerida y costo del pedido sugerido por grupo, encargos pendientes por producto y
  los de productos que no tenemos.
- Prueba automática (criterio, sugerido, orden, encargos, datos reales) OK.
- Filtro por editorial (`?grupo=`), agregado después de la prueba del dueño. Subido (2026-12-20).
- ✅ Prueba del dueño en local (2026-12-20): OK. Subido a GitHub (deploy a producción).
### Cuentas: plata por persona, banco y gastos · 🟡 en curso (2026-12-23; requerimientos: "Cuentas")
- ✅ Migración `0024_cuentas` (aplicada): `fund_accounts` (Magos = banco, Sofi, Valen,
  Maty; saldo inicial y desde cuándo, arrancan en $0) y `fund_movements` (gasto con
  categoría, traspaso, retiro de ganancia, ajuste con signo); `cash_movements.account_id`
  (quién se lleva o pone la plata) y `cash_shifts.taken_amount/taken_account_id` (lo que
  se llevó alguien al cerrar).
- ✅ Lógica en `src/lib/funds.ts`: saldo = saldo inicial + todo lo posterior (movimientos
  a mano, retiros/ingresos de caja con titular, lo llevado al cerrar y, en el banco, los
  cobros no efectivo agrupados por día).
- ✅ `/admin/cuentas` (Ventas → Cuentas): saldos y total, cargar movimiento, movimientos
  del mes (borrables) y gastos del mes por categoría. Detalle `/admin/cuentas/[id]` con
  cada línea y el saldo después de cada una, y "Fijar saldo".
- ✅ Caja: "Se lo lleva / Lo pone" en retiros e ingresos; al cerrar, "¿alguien se lleva
  efectivo?" (lo que queda se propone como apertura del turno siguiente). Se ve en el
  detalle del turno y en el historial.
- Prueba automática (19 casos) OK. ⬜ Cargar los saldos reales. ⬜ Prueba del dueño.

### Pago con varios medios en el mostrador · 🟡 en curso (2026-12-23)
- ✅ Migración `0025_pago_dividido` (aplicada): tabla `order_payments` (una fila por
  medio, con su monto y descuento) para las ventas del mostrador; las existentes se
  cargaron con su único medio. `orders.payment_method` queda como el medio principal
  (la parte más grande).
- ✅ `splitPayment` (`src/lib/order-rules.ts`, lo usan el formulario y el servidor): cada
  parte lleva el descuento de su medio sobre la porción de productos; la última paga el
  resto y se lleva el ajuste del precio final.
- ✅ Mostrador: "Pagar con varios medios" (se eligen en orden, monto en todos menos el
  último). Caja (solo la parte en efectivo), Cuentas (el resto al banco), resumen del
  día, Pedidos (lista y detalle con cada parte) y estadísticas (el descuento se reparte
  entre los productos por monto, ya no por %).
- Prueba automática (10 casos) OK. ⬜ Prueba del dueño. ✅ Al publicar se volvió a correr
  la carga de `0025` para las ventas registradas entre la migración y el deploy.

### Eventos y mesas: tipos y calendario · 🟡 en curso (2026-12-26; requerimientos: "Eventos y mesas")
- ✅ Migración `0026_tipos_de_evento` (aplicada): tabla `event_types` (Evento general y
  Mesa de Rol) y en `events` el tipo, sistema, quién dirige, cupos y precio.
- ✅ Panel: `/admin/eventos/tipos` (agregar, editar, borrar si no tiene eventos), campos
  nuevos en el formulario y "Repetir cada semana" al crear. Los repetidos comparten la foto:
  se borra del bucket cuando ya no la usa ninguno.
- ✅ Tienda: `/eventos` pasa a "Eventos y mesas", con calendario de dos meses
  (`event-calendar.tsx`), miniatura al pasar el mouse o tocar, y filtro por tipo.
- Calendario probado en Chrome (escritorio y celular) con datos de prueba. ✅ Publicado (2026-12-26).
  ⬜ Prueba del dueño (cargar, repetir y borrar desde el panel).

### Analytics propia · 🟡 en curso (2026-12-26; requerimientos: "Analytics")
1. 🟡 **Registrar** (se publica primero, para juntar datos). ✅ Migración `0027_analytics`
   (aplicada): tabla `analytics_events`. ✅ `src/lib/track.ts` y `tracker.tsx` (navegador)
   avisan a `/api/visitas`, que valida y guarda (`src/lib/analytics.ts`): solo páginas que
   existen, hasta 300 acciones por visita, sin bots ni admins, y solo en la web publicada
   (en local, con `ANALYTICS_TEST=1`). El inicio del checkout es la página `/checkout`.
   ✅ Aviso en `/privacidad` (link en el pie). Probado en Chrome, salvo un pedido y un
   encargo reales. ✅ Publicado (2026-12-26).
2. 🟡 **Panel "Visitas"** (`/admin/visitas`, consultas en `src/lib/analytics-stats.ts`): ✅
   resumen con comparación, visitas por día, camino a la compra, contacto, búsquedas (con y
   sin resultado), productos, eventos y páginas más vistos, origen y campañas. El selector de
   período es compartido con Estadísticas. Verificado con datos de prueba (ya borrados).
   ✅ Publicado (2026-12-26). ⬜ Prueba del dueño.
3. 🟡 **Cruces con el negocio:** ✅ "Muy vistos y sin ventas" en Visitas; visitas y búsquedas
   sin resultado en Reposición; resumen de 30 días en la ficha del producto del panel.
   ✅ Publicado (2026-12-26). ⬜ Revisar los topes (10 visitas, 30 días) con datos reales.
4. ✅ **Mantenimiento** (2026-12-26): la tarea automática (`/api/cron/orders`) pasa los días
   de más de 90 días a totales (`analytics_daily`) y borra su detalle; Visitas suma las dos
   tablas. Sin email semanal (decidido por el dueño). El primer archivado real será a fines
   de marzo de 2027: ⬜ revisar que haya corrido.
- Opcional más adelante: "Los más vistos" en el inicio; Microsoft Clarity (grabaciones) si
  el embudo muestra abandono y no se entiende por qué.

### Stock desde la lista de productos · 🟡 (2026-12-29; requerimientos: "Panel")
- ✅ `/admin/productos`: − / + y campo en la columna Stock (`stock-cell.tsx`), barra y
  ventana de revisión (`stock-save-bar.tsx`), cambios pendientes en sessionStorage
  (`stock-changes.ts`). `saveStock` (`actions.ts`) guarda todo o nada y devuelve los
  productos cuyo stock cambió desde que se editó. Sin cambios en la base.
- Columna del nombre un 20% más angosta (los nombres largos van en dos renglones).
- Prueba automática de la interfaz (con datos de prueba) OK.
- ✅ Prueba del dueño en local (2026-12-29): OK. Subido a GitHub (deploy a producción).

### Gift cards · 🟡 en curso (2026-12-30; requerimientos: "Gift cards")
- ✅ 1. Base y panel (migración `0029_gift_cards`, aplicada): `gift_cards` y
  `gift_card_movements` (el saldo es la suma de los movimientos); lógica en
  `src/lib/gift-cards.ts` (todo recibe la transacción de quien llama y bloquea la gift card).
  `/admin/gift-cards`: buscar, filtrar, ver saldo y movimientos, mandar por email, anular si
  no se usó. Montos y límites en Configuración. Prueba automática (20 casos y
  usos simultáneos) OK. ✅ Prueba del dueño en local (2026-12-30).
- ✅ 2. Local (migración `0030_gift_cards_local`, aplicada): medio de pago `giftcard`,
  `order_items.is_gift_card` y `session_payments.gift_card_id`.
  - **Mostrador:** "Vender una gift card" (monto, de/para, email y dedicatoria opcionales) y
    pagar con una (código + "Ver saldo"; si no alcanza, pasa a varios medios). Con una gift
    card en la venta no se cambia el precio final ni se paga con otra. Una por venta como
    medio de pago (en Mesas, las que quieran).
  - **Anular:** la venta y sus gift cards se anulan juntas (no se puede si alguna se usó);
    anular una venta o mesa, o borrar un pago de mesa, devuelve el saldo.
  - **Caja, Cuentas y Estadísticas:** lo pagado con gift card no suma en ventas, caja ni
    banco; la ganancia cuenta al usarla. En Mostrador e Historial de mesas va aparte.
  - Prueba automática (15 casos) OK. ✅ Prueba del dueño en local (2026-12-30).
- 🟡 3. Venta web (migración `0031_gift_cards_web`, aplicada; se publica junto con la 4):
  - `/gift-card`: monto, para quién, email y día de envío (sale 9:00), dedicatoria, datos y
    pago (Mercado Pago o transferencia). Es un pedido con entrega "digital"
    (`createGiftCardOrder`): al acreditarse se activa y queda entregado. Link en el menú (en
    escritorio desde 1280 px) y en el pie.
  - `/regalo/<token>`: la gift card con código, dedicatoria y saldo. No se registra el link en
    Visitas ni lo indexan los buscadores.
  - **Emails:** al comprador siempre; al agasajado al activarse o en su fecha (tarea de cada 5
    minutos; si falla reintenta durante un día).
  - **Anular:** una compra web paga se anula desde el pedido si no se usó (la plata se devuelve
    a mano). Si Mercado Pago devuelve el pago, se anula sola; si ya se usó, queda igual y hay
    que resolverlo a mano.
  - Prueba automática (14 casos, con Mercado Pago y emails simulados) OK. ✅ Prueba del dueño en local (2026-12-30).
- 🟡 4. Uso en la web (migración `0032_gift_cards_checkout`, aplicada; se publica junto con la 3):
  - **Checkout:** "¿Tenés una gift card?" (código + "Aplicar"). Si alcanza, el pedido queda
    pagado en el momento; si no, se usa entera y el resto va por el medio elegido, cada parte
    con su descuento (`splitWebPayment`). Una por pedido. Si cambia el saldo o un precio
    antes de confirmar, hay que volver a aplicarla.
  - `orders.gift_card_amount`: la parte del total pagada con gift card; lo que se cobra en
    plata es `amountDue(order)`. Mercado Pago cobra solo ese resto.
  - **Saldo:** se toma al hacer el pedido y vuelve si vence, se cancela o falla Mercado Pago.
    Si un pago de Mercado Pago llega tarde y el saldo ya se gastó, se devuelve la plata.
  - **Límite:** 10 códigos equivocados por hora y conexión (`gift_card_attempts`, se borran al
    día siguiente) y captcha en cada consulta.
  - Prueba automática (16 casos, cuentas al azar y checkout en el navegador) OK. ✅ Prueba del
    dueño en local (2026-12-30).
- ⬜ Prueba del dueño con Mercado Pago en la web publicada.

## Después del lanzamiento
- Envíos a todo el país (cuando se elija la empresa de correo).
- Eventos (próximos arriba, pasados abajo).
- Importar/exportar catálogo en Excel. (Si conviene para la carga inicial de los ~100
  productos, se puede adelantar a la etapa 6.)
- Alertas de stock bajo, estadísticas, listado de clientes.
- Ideas a futuro: cuotas, cupones, cuentas de cliente, lista de deseos, newsletter,
  preventa / aviso de stock, lector de código de barras.
