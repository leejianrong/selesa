/** One set of queries for SQLite and Postgres. */
import { join } from "node:path";
import SQLite from "better-sqlite3";
import { type Generated, Kysely, PostgresDialect, SqliteDialect } from "kysely";
import { type Migration, Migrator } from "kysely/migration";
import pg from "pg";
import type { Config } from "./config.ts";

export interface Database {
  body: { id: string; user_id: string; name: string; link: string; created_at: string };
  /** A whole look: a body link, and the designs worn on it by part (JSON), kept in a collection (a name, or empty). */
  look: { id: string; user_id: string; name: string; collection: string; link: string; art: string; created_at: string };
  design: {
    id: string; user_id: string; name: string; kind: string; mime: string; bytes: number; created_at: string;
    /** How the artwork sits on the bra: the width of one copy in cm, and 1 to repeat it. */
    size: Generated<number>; repeat: Generated<number>;
    /** Where it goes (a part of the garment) and how it is placed: moved x and y cm, turned degrees, 1 to mirror it on the other cup. */
    part: Generated<string>; x: Generated<number>; y: Generated<number>; turn: Generated<number>; mirror: Generated<number>;
  };
}

export function openDatabase({ databaseUrl, dataDir }: Config) {
  const type = databaseUrl ? ("postgres" as const) : ("sqlite" as const);
  const dialect = databaseUrl
    ? new PostgresDialect({ pool: new pg.Pool({ connectionString: databaseUrl }) })
    : new SqliteDialect({ database: new SQLite(join(dataDir, "selesa.db")) });
  return { db: new Kysely<Database>({ dialect }), type };
}

/** Our tables; the account tables are Better Auth's and are made first. Add, never edit. */
const migrations: Record<string, Migration> = {
  "0001_bodies_and_designs": {
    async up(db) {
      const owned = (table: string) => db.schema.createTable(table)
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("user_id", "text", (c) => c.notNull().references("user.id").onDelete("cascade"))
        .addColumn("name", "text", (c) => c.notNull())
        // Text, so both databases return the same thing.
        .addColumn("created_at", "text", (c) => c.notNull());
      await owned("body").addColumn("link", "text", (c) => c.notNull()).execute();
      await owned("design")
        .addColumn("kind", "text", (c) => c.notNull())
        .addColumn("mime", "text", (c) => c.notNull())
        .addColumn("bytes", "integer", (c) => c.notNull())
        .execute();
    },
  },
  "0002_artwork_layout": {
    async up(db) {
      // One column at a time: SQLite takes no more.
      await db.schema.alterTable("design").addColumn("size", "integer", (c) => c.notNull().defaultTo(8)).execute();
      await db.schema.alterTable("design").addColumn("repeat", "integer", (c) => c.notNull().defaultTo(1)).execute();
    },
  },
  "0003_artwork_placement": {
    async up(db) {
      await db.schema.alterTable("design").addColumn("part", "text", (c) => c.notNull().defaultTo("all")).execute();
      await db.schema.alterTable("design").addColumn("x", "integer", (c) => c.notNull().defaultTo(0)).execute();
      await db.schema.alterTable("design").addColumn("y", "integer", (c) => c.notNull().defaultTo(0)).execute();
      await db.schema.alterTable("design").addColumn("turn", "integer", (c) => c.notNull().defaultTo(0)).execute();
      await db.schema.alterTable("design").addColumn("mirror", "integer", (c) => c.notNull().defaultTo(0)).execute();
    },
  },
  "0004_looks": {
    async up(db) {
      await db.schema.createTable("look")
        .addColumn("id", "text", (c) => c.primaryKey())
        .addColumn("user_id", "text", (c) => c.notNull().references("user.id").onDelete("cascade"))
        .addColumn("name", "text", (c) => c.notNull())
        .addColumn("collection", "text", (c) => c.notNull().defaultTo(""))
        .addColumn("link", "text", (c) => c.notNull())
        .addColumn("art", "text", (c) => c.notNull().defaultTo("[]"))
        .addColumn("created_at", "text", (c) => c.notNull())
        .execute();
    },
  },
};

export async function migrate(db: Kysely<Database>) {
  const { error } = await new Migrator({ db, provider: { getMigrations: async () => migrations } }).migrateToLatest();
  if (error) throw error;
}
