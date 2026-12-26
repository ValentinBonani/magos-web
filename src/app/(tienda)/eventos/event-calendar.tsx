"use client";

import { Popover } from "@base-ui/react/popover";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { EventTypeBadge } from "@/components/event-type-badge";
import { cn } from "@/lib/utils";

type EventType = { id: string; name: string; color: string };

export type CalendarEvent = {
  slug: string;
  title: string;
  day: string; // "2026-12-26" (hora argentina)
  time: string; // "18:00"
  imageUrl: string | null;
  type: EventType | null;
  details: { label: string; value: string }[];
};

type Props = {
  today: string; // "2026-12-26"
  months: string[]; // ["2026-12", "2027-01"]
  types: EventType[];
  events: CalendarEvent[];
};

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

// Los días son fechas sin hora: se manejan en UTC para que no los corra la zona del visitante.
const utcDate = (day: string) => new Date(`${day}T00:00:00Z`);
const monthFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", month: "long", year: "numeric" });
const dayFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});

function monthDays(month: string) {
  const [y, m] = month.split("-").map(Number);
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: total }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

function EventRow({ event }: { event: CalendarEvent }) {
  return (
    <Link href={`/eventos/${event.slug}`} className="group flex gap-3 rounded-lg p-2 hover:bg-muted">
      {event.imageUrl && (
        <span className="relative size-16 shrink-0 overflow-hidden rounded-md bg-muted">
          <Image src={event.imageUrl} alt="" fill sizes="64px" className="object-cover" />
        </span>
      )}
      <span className="min-w-0 flex-1 space-y-1">
        <span className="block text-sm font-medium text-primary">{event.time} hs</span>
        <span className="block leading-snug font-semibold group-hover:underline">{event.title}</span>
        {event.type && <EventTypeBadge name={event.type.name} color={event.type.color} />}
        {event.details.length > 0 && (
          <span className="block text-sm text-muted-foreground">
            {event.details.map((d) => `${d.label}: ${d.value}`).join(" · ")}
          </span>
        )}
      </span>
    </Link>
  );
}

function DayCell({ day, today, events }: { day: string; today: string; events: CalendarEvent[] }) {
  const isToday = day === today;
  const label = dayFormatter.format(utcDate(day));
  const cellClass = cn(
    "relative flex aspect-square w-full items-center justify-center rounded-lg text-sm sm:text-base",
    day < today && "text-muted-foreground",
    isToday && "font-bold ring-2 ring-foreground ring-offset-2 ring-offset-background",
  );
  const content = (
    <>
      {isToday && (
        <span className="absolute inset-x-0 top-0.5 text-center text-[10px] leading-none font-bold uppercase sm:top-1.5">
          Hoy
        </span>
      )}
      <span aria-hidden="true">{Number(day.slice(8))}</span>
    </>
  );

  if (events.length === 0) {
    return (
      <div className={cellClass} aria-current={isToday ? "date" : undefined}>
        {content}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  // Un puntito por tipo de evento.
  const colors = [...new Set(events.flatMap((e) => (e.type ? [e.type.color] : [])))].slice(0, 4);

  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={80}
        closeDelay={150}
        aria-current={isToday ? "date" : undefined}
        aria-label={`${label}: ${events.length === 1 ? "1 evento" : `${events.length} eventos`}`}
        className={cn(
          cellClass,
          "bg-primary font-semibold text-primary-foreground transition-colors outline-none hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring data-popup-open:bg-primary/85",
          day < today && "bg-primary/35 text-foreground hover:bg-primary/45 data-popup-open:bg-primary/45",
        )}
      >
        {content}
        <span className="absolute inset-x-0 bottom-1 flex justify-center gap-1 sm:bottom-2" aria-hidden="true">
          {colors.map((color) => (
            <span
              key={color}
              className="size-1.5 rounded-full ring-1 ring-white sm:size-2"
              style={{ backgroundColor: color }}
            />
          ))}
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} collisionPadding={12} className="z-50">
          <Popover.Popup className="max-h-(--available-height) w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl border bg-popover p-2 text-popover-foreground shadow-lg outline-none">
            <Popover.Title className="px-2 pt-1 pb-1 text-sm font-medium text-muted-foreground first-letter:uppercase">
              {label}
            </Popover.Title>
            {events.map((e) => (
              <EventRow key={e.slug} event={e} />
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Month({ month, today, events }: { month: string; today: string; events: CalendarEvent[] }) {
  const days = monthDays(month);
  // Semana de lunes a domingo.
  const blanks = (utcDate(days[0]).getUTCDay() + 6) % 7;
  return (
    <section className="rounded-2xl border bg-card p-3 sm:p-5">
      <h2 className="mb-3 text-center text-xl font-semibold first-letter:uppercase">
        {monthFormatter.format(utcDate(days[0]))}
      </h2>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {WEEKDAYS.map((d) => (
          <div key={d} className="pb-1 text-center text-xs font-medium text-muted-foreground" aria-hidden="true">
            {d}
          </div>
        ))}
        {days.map((day, i) => (
          <div key={day} style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}>
            <DayCell day={day} today={today} events={events.filter((e) => e.day === day)} />
          </div>
        ))}
      </div>
    </section>
  );
}

// Mes actual y siguiente. Al pasar el mouse por un día con eventos (o tocarlo) se abre
// la miniatura con links a cada uno.
export function EventCalendar({ today, months, types, events }: Props) {
  const [typeId, setTypeId] = useState<string | null>(null);
  const visible = typeId ? events.filter((e) => e.type?.id === typeId) : events;

  const chipClass = (active: boolean) =>
    cn(
      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
      active ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted",
    );

  return (
    <div className="space-y-4">
      {types.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por tipo">
          <button type="button" aria-pressed={!typeId} onClick={() => setTypeId(null)} className={chipClass(!typeId)}>
            Todos
          </button>
          {types.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={typeId === t.id}
              onClick={() => setTypeId(t.id)}
              className={chipClass(typeId === t.id)}
            >
              <span className="size-2.5 rounded-full" style={{ backgroundColor: t.color }} aria-hidden="true" />
              {t.name}
            </button>
          ))}
        </div>
      )}
      {typeId && events.length > 0 && visible.length === 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          No hay nada de este tipo en estos dos meses.
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {months.map((m) => (
          <Month key={m} month={m} today={today} events={visible} />
        ))}
      </div>
    </div>
  );
}
