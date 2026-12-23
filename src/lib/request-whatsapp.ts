import { SITE } from "@/lib/site";

// Aviso de encargos por WhatsApp. Sin acceso a la base: se usa también en el navegador.

// Teléfono de un cliente en el formato de wa.me (549 + área + número, sin el 0 ni el 15).
// Los clientes lo escriben de muchas formas: "11 4041-4118", "011 15 4041-4118",
// "+54 9 11 4041-4118". Si no se puede deducir, se devuelve con lo que haya.
export function whatsappPhone(phone: string) {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("549")) return digits;
  if (digits.startsWith("54")) digits = digits.slice(2);
  digits = digits.replace(/^0/, "");
  // 12 dígitos = área + "15" + número: se saca el 15 (área de 2, 3 o 4 dígitos).
  if (digits.length === 12) {
    for (const area of [2, 3, 4]) {
      if (digits.slice(area, area + 2) === "15") {
        digits = digits.slice(0, area) + digits.slice(area + 2);
        break;
      }
    }
  }
  // Sin código de área ("15 4041-4118" o "4041-4118"): se asume 11 (el local está en
  // Quilmes). Ningún código de área empieza con 15.
  if (digits.length === 10 && digits.startsWith("15")) digits = `11${digits.slice(2)}`;
  if (digits.length === 8) digits = `11${digits}`;
  return digits.length === 10 ? `549${digits}` : digits;
}

// Link de WhatsApp al cliente con el aviso de "ya lo tenemos" escrito. baseUrl: la URL
// pública del sitio (siteUrl(), que se calcula en el servidor).
export function requestWhatsappUrl(
  r: { customerName: string; customerPhone: string; productName: string },
  product: { name: string; slug: string } | null,
  baseUrl: string,
) {
  const firstName = r.customerName.trim().split(/\s+/)[0];
  const text =
    `¡Hola${firstName ? ` ${firstName}` : ""}! Te escribimos de ${SITE.name}: ya tenemos ${product?.name ?? r.productName}, que nos habías encargado.` +
    (product ? ` Lo podés ver acá: ${baseUrl}/producto/${product.slug}` : " Pasá por el local o avisanos y te lo guardamos.");
  return `https://wa.me/${whatsappPhone(r.customerPhone)}?text=${encodeURIComponent(text)}`;
}
