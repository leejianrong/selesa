/** Accounts and sessions are Better Auth's: no password or OAuth code of our own. */
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import type { Kysely } from "kysely";
import type { Config } from "./config.ts";
import type { Database } from "./db.ts";

export function createAuth(config: Config, db: Kysely<Database>, type: "sqlite" | "postgres") {
  const { apple, ...others } = config.providers;
  return betterAuth({
    appName: "Selesa",
    baseURL: config.url,
    secret: config.secret,
    database: { db, type },
    emailAndPassword: { enabled: true, minPasswordLength: 10 },
    socialProviders: { ...others, ...(apple && { apple }) },
    // Apple posts back from its own address.
    trustedOrigins: apple ? ["https://appleid.apple.com"] : [],
    telemetry: { enabled: false },
    user: {
      additionalFields: {
        adult: { type: "boolean", required: false, defaultValue: false },
        designer: { type: "boolean", required: false, defaultValue: false },
      },
      deleteUser: {
        enabled: true,
        // Files are not covered by the database's cascade.
        async beforeDelete(user) {
          const designs = await db.selectFrom("design").select("id").where("user_id", "=", user.id).execute();
          await Promise.all(designs.map(({ id }) => rm(join(config.dataDir, "uploads", id), { force: true })));
          await db.deleteFrom("design").where("user_id", "=", user.id).execute();
          await db.deleteFrom("body").where("user_id", "=", user.id).execute();
        },
      },
    },
  });
}
export type Auth = ReturnType<typeof createAuth>;

export async function migrateAuth(auth: Auth) {
  await (await getMigrations(auth.options)).runMigrations();
}
