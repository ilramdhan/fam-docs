import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "@/env";
import * as schema from "./schema";

type Db = PostgresJsDatabase<typeof schema>;
const g = globalThis as unknown as { __famdocsDb?: Db };

/** Lazy: no connection at import/build time. ponytail: max 1 suits serverless + Neon pooler; raise for a long-lived server. */
export function getDb(): Db {
  const make = () =>
    drizzle(postgres(getEnv().DATABASE_URL, { prepare: false, max: 1 }), { schema });
  return (g.__famdocsDb ??= make()); // globalThis cache survives dev HMR
}
