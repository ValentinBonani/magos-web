# Requerimientos — Magos del Sur (tienda online)

Documento vivo. Se va completando a medida que se definen los requerimientos.
Última actualización: 2026-12-30

## Resumen

Tienda online para vender juegos de mesa del local "Magos del Sur", con un panel de
administración para cargar juegos, stock y precios.

Referencia de diseño/funcionalidad: https://fungames.ar (hecha con Odoo; tiene Inicio,
Tienda, Eventos, Contacto, novedades, carrito, lista de deseos, cuentas de usuario,
envíos a todo el país con envío gratis local / desde cierto monto, promos de cuotas,
WhatsApp y redes, newsletter).

## Stack técnico (propuesto)

| Parte | Elección |
|---|---|
| Web + panel admin | Next.js (App Router) + TypeScript |
| Estilos | Tailwind CSS + shadcn/ui |
| Base de datos | PostgreSQL en Supabase (también auth del admin y storage de imágenes) |
| ORM | Drizzle |
| Pagos | Mercado Pago |
| Hosting | Vercel (deploy automático desde GitHub) |
| Emails transaccionales | Resend |

Repo: https://github.com/ValentinBonani/magos-web

## Requerimientos definidos

### Negocio
- **Nombre:** Magos del Sur.
- **Marca:** tiene logo y colores definidos.
  - **Logo recibido:** `assets/logo.jpg` (sombrero de mago + "MAGOS del sur", negro y
    violeta). El archivo está en **CMYK** (para imprenta): para la web hay que generar
    versiones RGB (PNG/SVG).
  - Versión web: `public/logo.png` (RGB, fondo transparente), generada desde el JPG.
  - **Colores (elegidos por el dueño: la versión fiel a imprenta, más apagada):**
    violeta **#835CA3** (C55 M68 Y0 K0), violeta claro **#A88CC0** (C33 M41 Y0 K4),
    negro **#1D1D1B**. Definidos en `src/app/globals.css`.
- **Dominio:** `magosdelsur.com.ar` (comprado en nic.ar, DNS en Vercel).
- **Email del local:** `contacto@magosdelsur.com.ar` (Google Workspace). Es el remitente
  de los emails de la tienda, recibe las respuestas de los clientes y los avisos de
  pedidos, y se muestra en Contacto y en el pie.
- **Ubicación del local:** Quilmes Centro, Provincia de Buenos Aires, Argentina.
- **Tamaño del catálogo:** ~100 juegos distintos por ahora.

### Stock
- **El stock es único y compartido entre el local físico y la web.** Una venta en el
  mostrador tiene que descontar stock de la web y viceversa.
  - Las ventas del local se registran desde el panel (ver Panel de administración).

### Ficha de producto
- **Obligatorios:** nombre, fotos (una o más), descripción, categoría, precio de
  adquisición y % de ganancia.
- **Opcionales:** jugadores mínimos, jugadores máximos, edad mínima, duración (mínima y
  máxima, en minutos; agregada 2026-12-07), editorial.
- No hacen falta por ahora: idioma, dificultad.
- **Precios en la ficha (2026-12-20):** grande el de transferencia (con su %); abajo el
  de **efectivo al retirar por el local** (con su %) y después el de débito/crédito por
  Mercado Pago (precio de lista).
- **Sin precio de oferta:** hay un solo precio por producto; para ofertas se baja el
  precio desde el panel.
- **Precio de venta calculado (2026-11-30):** en el panel se carga el **precio de
  adquisición** y el **% de ganancia**; el precio de venta = costo + % sobre el costo
  (costo $10.000 con 30% → $13.000), **sin redondeo**. No se edita a mano.
  - El % arranca con el **default de la editorial** elegida y se puede cambiar en cada
    producto. Al cambiar el default de una editorial, el panel pregunta si aplicarlo a
    los productos ya cargados (2026-12-26): si se acepta, **todos** los de esa editorial
    pasan al % nuevo (también los que tenían uno propio) y se recalcula su precio; si no,
    vale solo para los nuevos. Los que no tienen costo conservan su precio.
  - Los productos cargados antes de esto conservan su precio de venta (costo vacío);
    al editarlos se pide el costo y desde ahí el precio pasa a ser el calculado.
- **Editorial:** se elige de la lista de Editoriales del panel (no texto libre).

### Tipos de producto
- Juegos de mesa (lo principal).
- **Juegos de rol:** sección aparte para darles énfasis; mismos atributos y filtros que
  juegos de mesa (jugadores, edad, editorial). Arrancó con una copia de sus categorías.
- **Magic: The Gathering** y **Pokémon**: sobres/packs y mazos armados. Los mazos son
  siempre de Magic o Pokémon (no hay sección de mazos aparte).
- **Accesorios (2026-12-06):** sección aparte (folios, dados, protectores, etc.); las
  categorías las crea el dueño desde el panel. Filtra solo por categoría, como Magic y
  Pokémon.
- **Sin variantes:** si un juego tiene otra versión (ej. otro idioma), se carga como un
  producto aparte y la diferencia se aclara en el título o la descripción.

### Estructura del sitio
- **Menú principal:** Juegos ▾ (Juegos de mesa, Juegos de rol) · TCG ▾ (Magic, Pokémon) · Accesorios · Gift cards (2026-12-30) · Eventos y mesas · Nosotros · Contacto. Los grupos se despliegan al pasar el mouse (2026-12-06).
- **Modo oscuro (2026-12-06):** en la tienda y en el panel. Sigue la preferencia del
  sistema; si no se detecta, arranca en oscuro. Botón sol/luna en la cabecera para
  cambiarlo a mano (se recuerda en el navegador). Estilo "mágico": grises oscuros con
  un toque violeta; botones y links en violeta claro (#A88CC0). Logo: el oficial para
  fondo oscuro (`assets/logo-dark.jpg`, pasado a PNG transparente en
  `public/logo-oscuro.png`, 2026-12-07). Fotos de productos: en oscuro van en un
  recuadro blanco con margen, sin borde. Los emails no cambian.
- **Favicon (2026-12-07):** sombrero con "MAGOS" (`assets/favicon-3.png`) sobre un
  cuadrado blanco con bordes redondeados (`src/app/icon.png`, `apple-icon.png`).
- **Categorías:** cada sección de productos tiene categorías, que se crean y editan desde
  el panel. Propuesta inicial:
  - Juegos de mesa: Estrategia, Familiares, Party, Cartas, Infantiles, Cooperativos
    (a confirmar).
  - Magic y Pokémon: Sobres, Mazos (propuesta).
- **Nosotros** y **Contacto**: páginas institucionales (contenido a definir).

### Eventos y mesas
- Sección para anunciar los eventos del local (torneos, noches de juego,
  presentaciones). Se cargan y editan desde el panel.
- **Datos:** título, descripción, fecha y hora (obligatorios); imagen (opcional).
- **Sin inscripción desde la web:** si hace falta, se maneja por mensajería.
- **Tipos (2026-12-26):** cada evento tiene un tipo, configurable desde el panel (nombre y
  color). Iniciales: Evento general y Mesa de Rol. Un tipo con eventos no se puede borrar.
- **Datos opcionales (2026-12-26):** sistema de juego, quién dirige, cupos y precio por
  persona (0 = gratis). Los cupos son informativos: se anotan por WhatsApp.
- **Repetición (2026-12-26):** al crear se puede repetir cada semana (hasta 26 fechas); se
  crea un evento por fecha y después cada uno se edita o borra por separado.
- **Calendario (2026-12-26, reemplaza al listado):** mes actual y siguiente, semana de lunes
  a domingo. Hoy va recuadrado y con la palabra "Hoy"; los días con eventos, en violeta (los
  ya pasados, más apagados) con un puntito del color de cada tipo. Al pasar el mouse o tocar
  un día se ve la miniatura de sus eventos, con link a cada uno. Arriba, filtro por tipo.
  No hay lista de eventos pasados; sus páginas siguen andando.
- **Página de cada evento (2026-12-07):** al hacer clic en un evento se abre su página
  (`/eventos/<título>-<fecha>`, ej. `/eventos/torneo-de-magic-2026-12-14`) con la foto
  entera, la descripción completa y, si es próximo, el lugar y "Consultar por WhatsApp".
  El link no cambia si se edita
  el evento.

### Listado, búsqueda y filtros
- **Orden por defecto:** lo último que se cargó aparece primero.
- **Agotados:** se muestran igual, pero siempre **después** de todos los productos con
  stock, con una distinción visible: un banner "Agotado" sobre la imagen.
- **Filtros:** editorial, categoría, edad, jugadores y duración (los de juego, solo en
  Juegos de mesa y Juegos de rol).
  - **Jugadores:** "¿Para cuántos jugadores?" → se ingresa un número N y se muestran los
    juegos con mínimo ≤ N ≤ máximo.
  - **Edad:** "para X años o más" → juegos cuya edad mínima es ≤ X.
  - **Duración (2026-12-07):** Hasta 30 min / Hasta 1 hora / Hasta 2 horas / Más de 2
    horas, comparando con la duración máxima (o la mínima si no hay máxima). Los juegos
    sin duración cargada no aparecen al filtrar.
- **Formulario del panel:** jugadores, edad y duración solo se muestran (y guardan)
  para productos de Juegos de mesa y Juegos de rol.
- **Buscador por nombre** en la cabecera, con **sugerencias en vivo** (autocompletado)
  a partir de los 3 caracteres escritos.

### Compra y pagos
- **Compra como invitado** (sin cuenta): el cliente deja nombre, email, teléfono y
  dirección (la dirección solo si hay envío).
- **Medios de pago (3):**
  - **Mercado Pago:** pago al instante; el pedido queda pagado automáticamente.
  - **Transferencia bancaria:** el pedido queda **pendiente** hasta que el cliente pase
    el comprobante y el admin lo confirme.
  - **Efectivo:** el pedido queda **pendiente** hasta que se retira y paga en el local.
- **Efectivo solo con retiro en el local** (no contra entrega).
- **Descuentos por medio de pago**, configurables desde el panel:
  - Transferencia: **10%** (valor inicial).
  - Efectivo: **15%** (valor inicial).
  - Se aplican solo sobre el total de productos, **no sobre el envío**.
- **Reserva de stock — transferencia:** el pedido pendiente **reserva** el stock por
  **2 hs**. Si en ese plazo el cliente no subió el comprobante, el pedido vence
  automáticamente y el stock se libera.
  - Si el cliente subió el comprobante, el pedido **no vence**; queda reservado
    esperando la revisión del admin.
- **Reserva de stock — efectivo (retiro en el local):** el pedido **NO reserva** stock
  al crearse.
  - El cliente recibe un email avisando que tiene que **contactarse por WhatsApp** para
    confirmar; si no lo hace, el producto no queda reservado y se puede vender antes.
  - Cuando el cliente se contacta y el admin **confirma el pedido** desde el panel, el
    stock se reserva y el pedido **ya no vence**.
  - Si el cliente nunca confirma, el pedido se **cancela solo a las 48 hs**.
  - Si al confirmar ya no hay stock (ej. se vendió en el mostrador), el panel avisa al
    admin y el pedido se cancela, con email al cliente.
  - El WhatsApp es el mismo número que el teléfono de contacto del local.

### Protección contra pedidos falsos (bloqueo de stock)
Riesgo detectado por el dueño: alguien malintencionado podría hacer pedidos falsos para
dejar todos los productos reservados (sin stock). Los pedidos en efectivo no reservan,
así que el riesgo está en **transferencia** (y, unos minutos, en Mercado Pago mientras
el cliente paga). Medidas:
1. **Reserva corta por transferencia:** 2 hs sin comprobante (ver Compra y pagos).
2. **Captcha invisible** en el checkout (Cloudflare Turnstile).
3. **1 solo pedido pendiente a la vez** por email / teléfono / IP.
   - Implementado (Etapa 5): 1 por email o teléfono (el teléfono se compara por los
     últimos 8 dígitos) y **3 por IP** (en los celulares muchas personas comparten IP).
     Cuenta los pedidos sin pagar (transferencia sin comprobante, efectivo sin confirmar,
     Mercado Pago en curso). Si la misma persona deja un Mercado Pago sin terminar y hace
     otro pedido, el anterior se cancela solo. El cliente puede cancelar su pedido sin
     pagar desde el link del pedido.
4. **Máximo 6 unidades en total por carrito** (sumando todos los productos, ej. 3 + 2
   + 1). Al llegar a 6 no deja agregar más.
5. **Panel:** cancelar pedido y liberar stock al instante; bloquear email/teléfono.
6. **Mercado Pago:** reservar el stock solo mientras dura el pago (~15–30 min).

### Panel de administración
- **Usuarios:** admins valentin.bonani@gmail.com y sofia@magos.com (2026-10-17). Todos
  con acceso completo, sin roles ni permisos distintos. Se agregan creando el usuario en
  Supabase y corriendo `scripts/make-admin.mjs <email>`.
- **Productos:** alta/edición/baja con fotos, stock, precio y demás campos de la ficha.
  Categorías editables.
  - **Duplicar (2026-12-26):** desde el detalle de un producto se abre el alta con todos sus
    datos y fotos, menos el stock (arranca en 0). Para el mismo juego en otro idioma. Las dos
    fichas comparten las fotos: se borran del bucket cuando ya no las usa ninguna.
- **Editoriales:** alta/edición/baja con nombre y % de ganancia por defecto. Renombrar
  actualiza sus productos; solo se borra si no tiene productos.
- **Pedidos:** ver comprobantes, confirmar pagos, confirmar pedidos en efectivo, marcar
  como preparado/enviado/entregado, cancelar (libera stock), bloquear email/teléfono.
- **Configuración:** porcentajes de descuento por medio de pago.
- **Importar/exportar el catálogo en Excel** para editar productos y precios en masa
  (las fotos se cargan desde el panel, no por Excel).
- **Registro de ventas del local (mostrador):** se carga qué se vendió, medio de pago y
  monto; descuenta stock y queda en el historial junto con las ventas online. El local
  todavía no abrió y **no tiene otro sistema de ventas: esta web va a ser su único
  registro de ventas**, así que tiene que ser rápido de usar en el mostrador.
  - Medios de pago en el mostrador: **efectivo, transferencia y tarjeta** (posnet a
    definir, probablemente del Banco Provincia).
  - **Mismos descuentos que online:** 15% efectivo, 10% transferencia, tarjeta sin
    descuento.
  - Implementado (Etapa 5): cliente opcional; la venta queda "Vendido" y se puede
    anular (devuelve el stock). Resumen de ventas del día por medio de pago (sirve
    para facturar a mano al final del día).
- **Pago con varios medios en el mostrador (definido 2026-12-23):** una venta se puede
  pagar combinando efectivo, transferencia y tarjeta (de a dos o los tres). Se carga a
  mano lo que se paga con cada medio salvo el último, que se calcula solo ("el resto").
  **Cada parte lleva el descuento de su medio** (ej.: $8.500 en efectivo equivalen a
  $10.000 de lista con 15%; el resto de la lista va por transferencia con 10%). Los
  consumibles siguen sin descuento: el de cada parte se aplica solo a la porción de
  productos. Si se cambia el precio final a mano, la diferencia va a la parte que se
  calcula sola. En la caja cuenta solo la parte en efectivo; en Cuentas, el resto va al
  banco; el resumen del día lo separa por medio.
- **Productos en la lista de pedidos (2026-12-26):** si el pedido tiene un solo producto se
  ve su nombre (con ×N si lleva varias unidades); si tiene 2 o más distintos, "N productos".
- **Notificación de pedidos nuevos al admin:** por **email** y visibles en el panel.
  (Sin WhatsApp automático.)
- **Importar/exportar catálogo (definido 2026-10-21):** exportar a Excel, importar para
  dar de alta productos nuevos **y actualizar los existentes**. Los productos que no
  están en la planilla **no se tocan** (para borrar u ocultar se usa el panel).
- **Alerta de stock bajo (1 unidad o menos):** aviso en el panel (lista/filtro). El email
  diario se sacó el 2026-12-30: no lo usaban.
- **Stock desde la lista de productos (2026-12-29):** en Productos, el stock se sube o
  baja con − / + o escribiendo el número. No se guarda hasta tocar "Revisar y guardar",
  que muestra cada cambio (antes → después) para aceptarlo o descartarlo (uno o todos).
  Los cambios sin guardar se conservan al buscar, filtrar u ordenar. Si el stock cambió
  mientras tanto (una venta), no se pisa: se recalcula y se pide confirmar de nuevo.
- **Ingresos destacados (2026-12-16):** la sección "Últimos ingresos" de la home pasa a
  ser "Ingresos destacados", con hasta 8 productos elegidos y ordenados desde el panel
  (Web → Destacados). Los ocultos no se muestran; los lugares libres se completan con
  los últimos cargados. Arranca con los 8 que se mostraban.
- **Precio final editable en el mostrador (2026-12-16):** después de elegir el medio de
  pago, el "A cobrar" se puede cambiar a mano (redondeo, precio a un amigo). La venta
  guarda la diferencia con lo calculado como "ajuste" (se ve en el detalle). Cuenta en
  ventas y en la ganancia de estadísticas; "Más vendidos" sigue con los precios por
  producto. Tope: hasta el doble de lo calculado (para frenar un cero de más).
- **Al costo para socios (2026-12-26):** en el mostrador, un botón chico debajo de los
  medios de pago deja los productos a su precio de adquisición, sin descuento por medio de
  pago (los consumibles no cambian). Se elige igual con qué se paga, así cierran la caja y
  las cuentas. La venta da $0 de ganancia y en el detalle dice "(al costo)". Un producto sin
  costo cargado no se puede dejar al costo.
- **Número de factura (2026-12-16):** cada pedido o venta del mostrador tiene un campo
  "N° de factura" opcional (texto libre), que se carga o corrige desde el detalle del
  pedido, después de registrar la venta. Se ve en el listado de Pedidos (y se puede
  buscar por él) y en "Ventas de hoy" del Mostrador ("Sin factura" si falta).
- **Estadísticas:** ventas por período (hoy, semana, mes, rango; total, cantidad, ticket
  promedio; web/mostrador), más vendidos (unidades y plata) y gráfico de ventas por día.
  (Por medio de pago no hace falta en las estadísticas.)
  - **Ganancia (2026-11-30):** lo cobrado (con el descuento por medio de pago, sin
    envío) menos el precio de adquisición que tenía el producto al venderse (queda
    guardado en cada venta). Las ventas de productos sin costo cargado no se cuentan y
    se avisa cuánto quedó afuera.
  Definido (2026-11-24): cuentan los pedidos web **cobrados** (pagado, listo para
  retirar, entregado; un efectivo confirmado cuenta recién al marcarlo pagado/entregado)
  y las ventas del mostrador no anuladas. Cada venta va por la **fecha del pedido**.
  Montos con descuento y sin envío. Períodos: hoy, esta semana (lunes a hoy), este mes,
  mes pasado y rango (hasta un año). Cada número se compara con el período anterior
  (semana/mes: los mismos días de la semana/mes pasado). Top 10 por unidades y por
  plata. Gráfico de barras por día (por mes si el rango pasa de 3 meses), web y
  mostrador apilados.
- **Listado de clientes** (de los pedidos web). Definido (2026-11-24): un cliente = un
  email (sin importar mayúsculas); incluye a quienes solo tienen pedidos cancelados.
  Columnas: nombre y teléfono del último pedido, pedidos, cobrados, gastado (cobrados,
  sin envío) y último pedido. Buscador (nombre sin acentos, email, teléfono) y orden por
  último pedido, gastado o cantidad. Ficha con sus datos (todos los teléfonos y nombres
  que usó), sus pedidos y botón para bloquear el email y los teléfonos. Sin exportar.

### Notificaciones al cliente (definidas hasta ahora)
- Confirmación de pedido (con número, link único y, si es transferencia, datos
  bancarios).
- Recordatorio de comprobante de transferencia (a la hora de hecho el pedido).
- Efectivo: aviso de que tiene que contactarse por WhatsApp para reservar.
- Cancelación de pedido (vencido o sin stock).
- **"Tu pedido está listo para retirar"** para pedidos pagados con retiro en el local,
  cuando el admin lo marca como preparado.
- **Comprobante de transferencia:** el cliente lo **sube en la web**, en la página de su
  pedido. Para que pueda volver aunque cierre la web:
  - Email de confirmación con el número de pedido, los datos bancarios y un **link
    único al pedido** para subir el comprobante.
  - Página "Mi pedido" para buscarlo con número de pedido + email.
  - Email de recordatorio **a la hora** si todavía no subió el comprobante (la reserva
    dura 2 hs). Los pedidos en efectivo no llevan recordatorio.
  - Alternativa: botón de WhatsApp en la página del pedido.
- **Datos bancarios (reales, 2026-12-16):** alias `magosdelsur`, titular Sofia
  Bonani. Falta el nombre del banco (mientras esté vacío no se muestra). Están en
  `src/lib/site.ts`.
- **Sin cuotas sin interés** en el lanzamiento.
- **Mercado Pago (Etapa 4):** Checkout Pro, sin descuento. Reserva de stock de 30 min
  mientras el cliente paga (el link de pago vence a la vez). Solo medios que acreditan al
  instante (tarjetas y dinero en cuenta; sin Rapipago/Pago Fácil). Si el pago llega
  tarde y ya no hay stock, se devuelve automáticamente.
  - **Titular de los cobros:** cuenta de Mercado Pago a nombre de la hermana del dueño
    (a crear). Las pruebas se hacen con una aplicación en la cuenta personal del dueño.
  - **Cuotas con interés a cargo del comprador:** sí, hasta 12 (definido 2026-10-18).
    No activar "cuotas sin interés" en la cuenta de Mercado Pago (las paga el vendedor).
- **Sin cupones de descuento** en el lanzamiento.

### Envíos y retiro
- **Retiro en el local:** se muestra dirección, horarios y teléfono de contacto.
- **Envíos por correo a todo el país (definido 2026-10-21):** por **Correo Argentino**.
  - Costo **calculado automático** con la tarifa de Correo Argentino (por código postal
    y peso/tamaño). Requiere credenciales de la API de Correo Argentino (MiCorreo) y
    cargar peso y medidas en cada producto.
  - **Peso y medidas (definido 2026-12-08):** peso en gramos y alto/ancho/largo en cm
    de la caja, opcionales, en el panel y en el Excel. Si un producto del carrito no los
    tiene, el pedido no cotiza envío (solo retiro en el local); no se usan valores por
    defecto.
  - **Sin envío gratis** por ahora.
  - El dueño lleva los paquetes a la sucursal.
  - **Número de seguimiento** cargado en el pedido; el cliente lo recibe por email con
    link para seguir el envío.
  - **Envío a domicilio y a sucursal de Correo: elige el cliente** (definido 2026-10-21).
  - **Con envío no se puede pagar en efectivo** (solo transferencia y Mercado Pago).
  - **Checkout:** lo primero que se elige es la entrega (retiro en el local / envío a
    domicilio / envío a sucursal de Correo); según eso se muestran los medios de pago
    que corresponden.
  - API MiCorreo (resumen en `docs/envios-correo.md`): las pruebas se hacen con una
    cuenta MiCorreo del dueño; antes del lanzamiento se pasa a la cuenta de la hermana
    (igual que Mercado Pago).
- **Sin envío propio** (moto/cadete): todo va por la empresa de correo que se elija.

### Comunicación y redes
- **Botón flotante de WhatsApp** en toda la web. El dueño puede querer sacarlo después
  → que se pueda activar/desactivar desde el panel.
- **Aviso "Web en construcción"**: franja arriba de todo en la tienda mientras la web no
  esté terminada. Se activa/desactiva desde Configuración en el panel.
- **Redes:** solo Instagram (usuario a definir). Link en la cabecera o el pie.

### Caja: apertura y cierre (definido 2026-12-16)
- **Turnos de caja:** se abre la caja con el efectivo inicial (contado) y se cierra
  cargando lo contado. Puede haber varios turnos por día (el local cierra al mediodía
  y vuelve a abrir a la tarde). Al abrir se propone lo contado en el último cierre.
- **Debería haber** = apertura + efectivo del Mostrador + efectivo de las mesas (pagos
  registrados en el turno) + pedidos web en efectivo cobrados al retirar (al marcarlos
  entregados) + ingresos − retiros. Al cerrar queda registrado: esperado, contado y
  diferencia (con nota opcional). Sin avisos extra.
- **Movimientos a mano:** ingresos y retiros de efectivo con monto y motivo (pago a
  proveedor, plata al banco, cambio...). Se pueden borrar mientras el turno está abierto.
- **Referencia:** en cada turno se ven también las transferencias y tarjetas cobradas en
  el local (Mostrador y mesas), aparte del efectivo.
- **Con la caja cerrada se puede vender** (Mostrador y mesas), con un aviso visible de
  "Caja cerrada". Esas ventas figuran en el resumen del día como "fuera de turno".
- **Historial:** turnos por día con apertura, cierre, esperado, contado y diferencia,
  más el resumen del día.

### Cuentas: plata de Magos por persona y en el banco (definido 2026-12-23)
Sección del panel donde se ve cuánta plata de Magos tiene cada uno y se cargan gastos.
La ven todos los admin.
- **Cuentas:** Sofi, Valen y Maty (el efectivo de Magos que tiene cada socio) y
  **Magos** (la cuenta bancaria). Es una lista de nombres, no está atada a los usuarios.
- **Magos (banco):** suma sola lo cobrado por transferencia, tarjeta y Mercado Pago
  (todo cae en la misma cuenta): ventas del Mostrador, pagos de mesas y pedidos web ya
  cobrados. Se registra el monto bruto; las comisiones o demoras se corrigen con un
  ajuste.
- **Saldo inicial:** cada cuenta arranca con un saldo cargado a mano ("hoy hay $X"), y
  desde ese momento se suman los movimientos. Se puede volver a fijar el saldo real
  cuando haga falta.
- **La plata que se lleva un socio es de Magos** (la tiene él). En la caja, al cargar un
  retiro se puede elegir quién se lo lleva, y al cerrar la caja se puede cargar "se lleva
  $X" con el socio; eso suma en su cuenta. Un ingreso a la caja hecho por un socio
  (por ejemplo, cambio) resta de su cuenta.
- **Movimientos a mano:** gasto (monto, descripción, fecha, categoría y qué cuenta lo
  pagó), traspaso entre cuentas (por ejemplo, un socio deposita en el banco), **retiro
  de ganancia** (un socio se queda con plata como ganancia: sale de su cuenta) y ajuste.
  Se pueden borrar.
- **Categorías de gastos:** proveedores, alquiler, servicios, sueldos y otro. Sin
  comprobante.

### Mesas de juego (definido 2026-12-12)
El local tiene mesas donde la gente juega con la ludoteca. Desde el panel se abre cada
mesa, se lleva lo que consume y los turnos de cada persona, y al liberarla se ve el
total a cobrar.
- **Mesas:** hoy son 4, pero se pueden agregar y renombrar desde el panel. Sin
  capacidad máxima (es flexible).
- **Turnos por persona.** Lista de **tipos de turno configurable** (nombre, duración y
  precio). Arranca con: 2 horas $6.000 y 4 horas $10.000.
- En una misma mesa puede haber **personas con tipos de turno distintos**. No existen
  medios turnos.
- **Se pueden sumar personas a una mesa ya abierta:** cada persona tiene su propia hora
  de inicio, y su turno vence según esa hora.
- **Sin reservas** por ahora: la mesa se abre cuando llega la gente.
- **Cambiar el turno tiene que ser fácil** desde la mesa (si se pasan de tiempo o
  cambian de idea, se le cambia el tipo de turno a la persona).
- **Si se pasan del horario:** el panel marca la mesa como "pasada de tiempo" y se
  decide a mano (por ejemplo, cambiando el tipo de turno). No hay recargo automático.
- **Se puede abrir una mesa solo para consumir**, sin turno.
- **Sin descuentos por medio de pago** en turnos ni consumibles.
- **Sin promos** (combos, socios, precio para chicos) por ahora.
- **Empezar la mesa:** cada mesa tiene un botón "Empezar" que registra la hora de
  inicio, para saber cuánto tiempo estuvieron en total (además del turno de cada
  persona).
- **Nombre en la mesa** (por ejemplo "Juan +3"), para ubicarlos.
- No se registra qué juego de la ludoteca usa cada mesa.
- **Consumibles:** lista de productos aparte (bebidas, café, medialunas, etc.), que no
  aparecen en la tienda online. Cada variante es un producto aparte (café chico, café
  grande). Llevan **precio de venta y precio de costo** (para la ganancia en
  estadísticas). **Sin stock** por ahora.
- **Consumibles sin mesa:** también se pueden vender desde el mostrador, desde un
  desplegable con un botón por consumible (2026-12-30) o desde el buscador.
- **Productos de la tienda no van a la mesa:** si se llevan un juego, se vende aparte
  desde el Mostrador.
- **Cobro:** se cobra todo junto al liberar la mesa, pero se puede pagar con **varios
  medios** (parte en efectivo y parte con transferencia).
- **Pagos a cuenta:** con la mesa abierta se puede registrar un pago (monto y medio),
  por ejemplo de alguien que se va antes. Se descuenta de lo que falta pagar. La mesa
  se libera cuando lo pagado cubre el total. (Sin "dividir entre N".)
- **Ventas y estadísticas:** lo cobrado en las mesas entra en el registro de ventas, en
  el resumen del día y en estadísticas, como un canal aparte, **"Mesas"**.
- **Historial de mesas cerradas** (día, duración, personas y turnos, consumos y total).
- **Anular:** se puede sacar un ítem cargado por error, anular una mesa abierta por
  error y anular una mesa ya cobrada (como las ventas del mostrador).
- **Uso:** desde la compu del mostrador. Cuando a alguien se le termina el turno, la
  tarjeta de la mesa **se pone roja**.
- **Consumibles en el Mostrador: sin descuento** por medio de pago (el descuento se
  aplica solo a los productos de la tienda de la venta).
- **Ganancia en estadísticas:** los turnos cuentan como **ganancia completa** (no
  tienen costo); los consumibles, precio menos costo.

### Encargos (definido 2026-12-20)
Para que los clientes pidan productos que no tenemos.
- **Dónde aparece (para empezar; el dueño los revisa y puede agregar o sacar):**
  búsqueda sin resultados (en la página y en el desplegable del buscador), producto
  agotado ("Avisame cuando llegue", con el producto y
  la editorial ya completos y vinculado al producto), al final de cada sección y en el
  pie de página.
- **Página `/encargar`:** editorial (opcional: las editoriales del panel + "Otra", que
  muestra un campo de texto), producto que busca (obligatorio), comentario (opcional),
  nombre, teléfono y email (obligatorios). Captcha invisible; los contactos bloqueados
  no pueden encargar; límite de encargos por IP y por contacto. Email de confirmación
  al cliente. **A los dueños no les llega aviso** (solo el contador del panel).
- **Panel (Catálogo → Encargos):** pestañas Pendientes / Avisados / Descartados.
  Agrupados por editorial (las de "Otra" por el texto escrito; "Sin editorial") y,
  dentro, los encargos del mismo producto juntos ("Wingspan — 3 personas").
- **Avisar que llegó:** a mano (no automático por ahora). Se elige el producto del
  catálogo (opcional) y se avisa por **email** (con link al producto) y/o por
  **WhatsApp** (mensaje ya escrito). Se puede avisar a todo un grupo junto.
- **Descartar:** con motivo opcional (nota interna); **al cliente no le llega nada**.
  Se puede volver a pendiente.
- **Cargar desde el panel** (definido 2026-12-23): por ejemplo, alguien que lo pide en
  el local. Mismos campos, pero **nombre, teléfono y email son opcionales**; sin captcha
  ni límites. Si se carga el email, le llega la confirmación. Al avisar, a los que no
  tienen email o teléfono no se les ofrece ese canal.

### Reposición (definido 2026-12-20)
Panel → Catálogo → Reposición: qué hay que volver a pedir, por proveedor.
- **Qué entra:** productos visibles (los ocultos no) con **1 unidad o menos**, o cuyo
  stock **no alcanza para un mes** al ritmo de venta del período elegido (ej.: 6
  vendidos en 2 meses = 3 por mes; con 2 en stock, entra).
- **Período:** selector de 1, 2, 3 o 6 meses (por defecto 2). Ventas como en
  Estadísticas: web y mostrador cobradas, sin consumibles.
- **Grupos:** juegos de mesa y de rol por **editorial** ("Sin editorial" si no tiene);
  **Magic, Pokémon y Accesorios** cada uno en su propio grupo. Primero los grupos que
  más vendieron (de lo que hay que reponer).
- **Dentro de cada grupo:** primero los más vendidos en el período; los que no se
  vendieron van al final, en gris. De cada uno: stock, vendidos, costo, **cantidad
  sugerida** (lo necesario para cubrir 2 meses de ventas menos el stock; al menos 1 si
  está agotado y se vendió) y link para editarlo.
- **Encargos pendientes:** al lado de cada producto ("3 encargos"); y los de productos
  que no tenemos, dentro del grupo de su editorial.
- **Filtro por editorial** (2026-12-20): selector con las editoriales y grupos que
  tienen algo para reponer (se mantiene al cambiar el período).
- Solo se ve en pantalla (sin copiar/exportar por ahora).

### Analytics: qué hace la gente en la web (2026-12-26)
Decidido: medición **propia** (base de datos + panel), sin servicios externos. Sin
publicidad paga por ahora (sin píxel de Meta ni Google Ads). No hace falta reconocer a
quien vuelve otro día. Sin email semanal.
- **Para qué, en orden de prioridad:** (1) qué reponer o traer: búsquedas sin resultado y
  agotados que la gente sigue mirando; (2) dónde se pierden ventas: embudo y productos muy
  vistos que no se venden; (3) qué publicar: lo más visto y de dónde llegan las visitas.
- **Qué se registra:** página vista (con producto o evento, y si estaba agotado), agregar
  al carrito, inicio del checkout, pedido hecho (monto y medio), búsqueda (texto y cantidad
  de resultados), encargo enviado y clic en WhatsApp, Instagram o cómo llegar (y desde qué
  página). De cada visita: origen (sitio de procedencia o `utm_source`/`utm_campaign`) y
  si es celular o computadora.
- **Visita:** identificador al azar que vive solo en esa pestaña (sessionStorage); al
  cerrarla se pierde. "Visitas" no es lo mismo que personas distintas.
- **Privacidad:** no se guarda IP, nombre, email ni teléfono. El link privado del pedido
  (`/pedido/<token>`) y los datos del checkout nunca se registran. Las búsquedas que parecen
  un email o un teléfono se descartan. Aviso de privacidad en el pie.
- **No se cuentan:** el panel, los admins con sesión iniciada, los bots conocidos ni la app
  local (usa la base real).
- **Retención:** detalle 90 días; después quedan totales por día (si una visita cruza la
  medianoche, cuenta una en cada día).
- **Panel:** Ventas → "Visitas", con los mismos períodos que Estadísticas y comparación con
  el período anterior.
- **Cruces (2026-12-26):** Reposición muestra las visitas de los últimos 30 días de cada
  producto (desempatan el orden, después de ventas y encargos) y las búsquedas sin
  resultado que siguen sin producto; Visitas lista los "muy vistos y sin ventas" (con
  stock, 10 visitas o más y 0 vendidos en el período, web y local); la ficha del producto
  en el panel resume visitas, carrito y ventas de 30 días.
- **Límite conocido:** no se puede unir una visita web con una compra en el local.

### Gift cards (definido 2026-12-30)
Para regalar: sirve para cualquier compra, en la web o en el local (Mostrador y Mesas).
- **Dónde se compra:** en la web (Mercado Pago o transferencia) y en el mostrador (efectivo,
  transferencia o tarjeta). No se puede comprar una gift card con otra.
- **Montos:** sugeridos ($20.000, $50.000 y $100.000) o libre entre $10.000 y $300.000. Se
  cambian desde Configuración.
- **Se paga $X y vale $X:** sin descuento por medio de pago al comprarla. Al usarla en
  productos, esa parte lleva el descuento de transferencia vigente; el resto, el del medio
  con que se pague. En mesas y consumibles, sin descuento.
- **No vence.** Lo que sobra queda como saldo; no se da vuelto en efectivo.
- **Entrega:** email al comprador (con link para reenviar) y, si lo carga, al agasajado, con
  dedicatoria y fecha de envío opcional. Sin tarjeta impresa.
- **Activación:** el código se genera recién con el pago acreditado (con transferencia,
  cuando se confirma el comprobante).
- **Pago combinado en la web**, también con efectivo al retirar: el saldo queda tomado al
  hacer el pedido y vuelve si el pedido vence o se cancela.
- **Cancelación:** se devuelve la plata solo si no se usó nada; si se usó, queda el saldo.
- **Dar de baja (2026-12-30):** desde el detalle en el panel, para descartar el resto de una ya
  usada en parte. La venta no cambia. Si después se cancela un pedido pagado con ella, lo
  devuelto vuelve a valer.
- **Estadísticas:** la venta cuenta al comprarla; la ganancia, al usarla. "Más vendidos" y
  Reposición cuentan el producto al usarla. La plata entra a la caja o al banco una sola vez,
  al comprarla.
- **Factura:** al comprarla. En el resumen del día, lo pagado con gift card va aparte, sin
  sumar, para no facturarlo dos veces.
- **Eventos pagos:** se cobran como un tipo de turno especial en Mesas, así que se pueden
  pagar con gift card.
- **Seguridad:** código de 12 caracteres al azar; captcha y límite de intentos en la web (10 códigos equivocados por hora y conexión).

### Funcionalidades a futuro (no para el lanzamiento)
- Aviso automático de los Encargos cuando se carga stock del producto.
- Lector de código de barras en el mostrador (campo "código de barras" en el producto).
- Lista de deseos (requiere cuentas de cliente).
- Newsletter.

### Fuera de alcance (por ahora)
- Reseñas/valoraciones de clientes.
- Facturación electrónica (ARCA): el dueño factura a mano al final del día.
- Preventa. (El "avisame cuando llegue" de los productos agotados se resolvió con los
  Encargos.)
- **Cuotas sin interés** (el dueño tiene que averiguar costos/condiciones en Mercado Pago).
- Cupones de descuento.
- Cuentas de cliente (historial de pedidos, etc.).

## Preguntas pendientes

**Catálogo y páginas**
6e. Contenido de Nosotros (texto ya definido; faltan fotos del local) y Contacto (dirección, horarios,
    mapa, teléfono/WhatsApp, ¿formulario de contacto?).

**Envíos**
15b. Empresa de correo y forma de cobrar el envío (etapa próxima).

**Comunicación**
22b. Usuario de Instagram y número de WhatsApp/teléfono (junto con logo y colores).

## Prioridades y alcance

- **Sin fecha objetivo** por ahora.
- **Primera versión (lanzamiento):**
  - Catálogo con buscador y filtros.
  - Carrito y checkout como invitado con los 3 medios de pago.
  - Retiro en el local.
  - Panel con productos, pedidos y ventas del mostrador.
- **Después del lanzamiento:** envíos (cuando se elija la empresa), eventos, Excel,
  alertas de stock, estadísticas, listado de clientes y lo que figura "a futuro".
- Plan de implementación por etapas: `docs/plan.md`.

## Material que tiene que pasar el dueño
- Logo y colores de la marca.
- Textos/fotos para Nosotros; dirección, horarios y teléfono/WhatsApp para Contacto
  y retiro (6e).
- Datos reales (hoy hay provisorios en `src/lib/site.ts`): WhatsApp, Instagram,
  dirección y datos bancarios. Horarios ya definidos (mar a jue 10–13 y 15–20; vie y
  sáb 10–13 y 15–21; domingos sujeto a eventos).
