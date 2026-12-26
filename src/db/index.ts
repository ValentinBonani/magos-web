import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Supabase Transaction pooler: no soporta prepared statements ni "pipelining" (mandar una
// consulta sin esperar la respuesta de la anterior en la misma conexión): se cuelga y
// termina en "statement timeout". max_pipeline existe en postgres.js pero falta en sus tipos.
function createClient(options: { max_pipeline: number; max: number }) {
  return postgres(process.env.DATABASE_URL!, { prepare: false, ...options });
}

function createClients() {
  return {
    // 0 apaga el pipelining, pero también rompe sql.begin (UNSAFE_TRANSACTION)...
    queries: createClient({ max_pipeline: 0, max: 10 }),
    // ...por eso las transacciones van por otro cliente. Cada una reserva su conexión.
    transactions: createClient({ max_pipeline: 1, max: 5 }),
  };
}

// En desarrollo se reutilizan: cada recarga de código abriría otras conexiones sin cerrar
// las anteriores.
const globalForDb = globalThis as unknown as { dbClients?: ReturnType<typeof createClients> };
const clients = globalForDb.dbClients ?? createClients();
if (process.env.NODE_ENV !== "production") globalForDb.dbClients = clients;

export const db = drizzle(clients.queries, { schema });
const transactionDb = drizzle(clients.transactions, { schema });
db.transaction = transactionDb.transaction.bind(transactionDb);
