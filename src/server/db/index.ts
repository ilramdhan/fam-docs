import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "@/env";
import * as schema from "./schema";

type Db = PostgresJsDatabase<typeof schema>;
const g = globalThis as unknown as { __famdocsDb?: Db };

/** Lazy: no connection at import/build time. max 5: Promise.all queries run in parallel instead of queueing on one socket; the Neon pooler absorbs it. */
export function getDb(): Db {
  const make = () =>
    drizzle(postgres(getEnv().DATABASE_URL, { prepare: false, max: 5 }), { schema });
  return (g.__famdocsDb ??= make()); // globalThis cache survives dev HMR
}
