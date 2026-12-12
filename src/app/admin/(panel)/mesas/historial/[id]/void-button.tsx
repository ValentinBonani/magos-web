"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { voidSession } from "../../actions";

// Anular una mesa ya cobrada (se cargó mal): deja de contar en ventas y estadísticas.
export function VoidButton({ sessionId, backTo }: { sessionId: string; backTo: string }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-1">
      <Button
        variant="destructive"
        disabled={pending}
        onClick={() => {
          const reason = prompt("¿Por qué se anula esta mesa? Deja de contar en las ventas y estadísticas.");
          if (!reason?.trim()) return;
          startTransition(async () => {
            const r = await voidSession(sessionId, reason, backTo);
            if (r?.error) setError(r.error);
          });
        }}
      >
        Anular mesa
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
