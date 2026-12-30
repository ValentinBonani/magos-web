"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { resendCard, retireCard, voidCard, type ActionResult } from "../actions";

export function CardActions({
  id,
  defaultEmail,
  canResend,
  canVoid,
  retireBalance,
}: {
  id: string;
  defaultEmail: string;
  canResend: boolean;
  canVoid: boolean;
  // Saldo que se pierde al darla de baja; null si no corresponde.
  retireBalance: number | null;
}) {
  const [result, setResult] = useState<ActionResult>({});
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<ActionResult>) => startTransition(async () => setResult(await action()));

  if (!canResend && !canVoid && retireBalance === null && !result.ok) return null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {canResend && (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => {
              const email = prompt("¿A qué email la mandamos?", defaultEmail);
              if (email?.trim()) run(() => resendCard(id, email));
            }}
          >
            Mandar por email
          </Button>
        )}
        {canVoid && (
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => {
              const reason = prompt("¿Por qué se anula? El código deja de servir y no se puede volver atrás. La plata se devuelve aparte.");
              if (reason?.trim()) run(() => voidCard(id, reason));
            }}
          >
            Anular
          </Button>
        )}
        {retireBalance !== null && (
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => {
              const reason = prompt(
                `Se pierden los ${formatPrice(retireBalance)} que le quedan y el código deja de servir. No se puede volver atrás. ¿Motivo?`,
                "Quedaba poco saldo",
              );
              if (reason?.trim()) run(() => retireCard(id, retireBalance, reason));
            }}
          >
            Dar de baja
          </Button>
        )}
      </div>
      {result.error && <p className="text-sm text-destructive">{result.error}</p>}
      {result.ok && <p className="text-sm text-green-700 dark:text-green-400">{result.ok}</p>}
    </div>
  );
}
