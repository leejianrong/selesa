/** Everything the server reads from the environment (see .env.example). */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface Provider { clientId: string; clientSecret: string; tenantId?: string }
export interface Config {
  url: string; // where people reach the app; sign-in providers redirect back to it
  dataDir: string;
  databaseUrl?: string; // Postgres; SQLite in `dataDir` when unset
  secret: string;
  providers: Partial<Record<"google" | "microsoft" | "apple", Provider>>;
}

/** A secret kept beside the local data, so sessions survive a restart. */
function localSecret(dataDir: string): string {
  const file = join(dataDir, "secret");
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 });
  return readFileSync(file, "utf8").trim();
}

export function readConfig(env: NodeJS.ProcessEnv, port: number): Config {
  const dataDir = env.DATA_DIR ?? "data";
  mkdirSync(join(dataDir, "uploads"), { recursive: true });
  const url = env.APP_URL ?? `http://localhost:${port}`;
  if (!env.AUTH_SECRET && !url.startsWith("http://localhost")) throw new Error("Set AUTH_SECRET before serving anyone else.");
  const providers: Config["providers"] = {};
  for (const name of ["google", "microsoft", "apple"] as const) {
    const prefix = name.toUpperCase();
    const clientId = env[`${prefix}_CLIENT_ID`];
    const clientSecret = env[`${prefix}_CLIENT_SECRET`];
    if (clientId && clientSecret) providers[name] = { clientId, clientSecret, tenantId: env[`${prefix}_TENANT_ID`] };
  }
  return { url, dataDir, databaseUrl: env.DATABASE_URL, secret: env.AUTH_SECRET ?? localSecret(dataDir), providers };
}
