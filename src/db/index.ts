import "server-only";

import type { PgDatabase } from "drizzle-orm/pg-core";
import { drizzle, type PostgresJsQueryResultHKT } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to connect to the database.");
}

// prepare: false is required by the Supabase pooler in transaction mode.
// The timeout options stop a long-lived dev server from reusing a connection
// the pooler has already dropped: without them the query waits until
// statement_timeout and the page never finishes loading.
//
// query_timeout also covers a reply the transaction pooler loses after the
// query was sent. Without it the promise never settles and the page loads
// forever; with it the query rejects with QUERY_TIMEOUT and the pool
// reconnects. queue_timeout is the same guard while a query waits for a
// connection, and cancel_timeout bounds the cancel request that follows.
const clientOptions = {
  prepare: false,
  connect_timeout: 10,
  idle_timeout: 20,
  max_lifetime: 60 * 5,
  // Supavisor's transaction pooler can stall when several queries are
  // pipelined onto one connection; keep one query in flight per connection.
  // max_pipeline: 0 is not used because it breaks sql.begin() transactions.
  max_pipeline: 1,
  query_timeout: 20,
  queue_timeout: 15,
  cancel_timeout: 5,
} as const;

const globalForDb = globalThis as unknown as {
  pgClient?: ReturnType<typeof postgres>;
};

// Dev HMR re-evaluates this module. Reuse one client per process so editing a
// file does not leak a fresh connection pool on every reload.
const client = globalForDb.pgClient ?? postgres(connectionString, clientOptions);

if (process.env.NODE_ENV !== "production") {
  globalForDb.pgClient = client;
}

export const db = drizzle({ client, schema });

// The root client or an open transaction. Repositories take this so they can
// join the caller's transaction.
export type Tx = PgDatabase<PostgresJsQueryResultHKT, typeof schema>;
