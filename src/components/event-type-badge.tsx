// Etiqueta del tipo de evento: su color va en el puntito, así el texto se lee siempre
// (el color lo elige el dueño en el panel).
export function EventTypeBadge({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
      {name}
    </span>
  );
}
