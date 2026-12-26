import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function createClient() {
  const options = {
    // Supabase Transaction pooler: no soporta prepared statements.
    prepare: false,
    // Tampoco soporta "pipelining" (mandar una consulta sin esperar la respuesta de la
    // anterior en la misma conexión): se cuelga y termina en "statement timeout". 0 lo
    // apaga. La opción existe en postgres.js pero falta en sus tipos.
    max_pipeline: 0,
  };
  return postgres(process.env.DATABASE_URL!, options);
}

// En desarrollo se reutiliza el cliente: cada recarga de código abriría otras conexiones
// sin cerrar las anteriores.
const globalForDb = globalThis as unknown as { dbClient?: ReturnType<typeof createClient> };
const client = globalForDb.dbClient ?? createClient();
if (process.env.NODE_ENV !== "production") globalForDb.dbClient = client;

export const db = drizzle(client, { schema });
