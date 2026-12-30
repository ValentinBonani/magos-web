export type NavLink = { href: string; label: string };
// wideOnly: en escritorio aparece solo si hay ancho para todo el menú (sigue en el pie y en
// el menú de celular).
export type NavItem = (NavLink & { wideOnly?: boolean }) | { label: string; children: NavLink[] };

// Menú principal de la cabecera. Los grupos se despliegan (hover en escritorio).
export const NAV_MENU: NavItem[] = [
  {
    label: "Juegos",
    children: [
      { href: "/juegos-de-mesa", label: "Juegos de mesa" },
      { href: "/juegos-de-rol", label: "Juegos de rol" },
    ],
  },
  {
    label: "TCG",
    children: [
      { href: "/magic", label: "Magic" },
      { href: "/pokemon", label: "Pokémon" },
    ],
  },
  { href: "/accesorios", label: "Accesorios" },
  { href: "/gift-card", label: "Gift cards", wideOnly: true },
  { href: "/eventos", label: "Eventos y mesas" },
  { href: "/nosotros", label: "Nosotros" },
  { href: "/contacto", label: "Contacto" },
];

// Todos los links sueltos (footer).
export const NAV_LINKS: NavLink[] = NAV_MENU.flatMap((item) =>
  "children" in item ? item.children : [item],
);
