/** The API and the built app. Every body and design belongs to one account. */
import { randomUUID } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { csrf } from "hono/csrf";
import { sql } from "kysely";
import { decodeSpec, encodeSpec } from "../src/model/spec.ts";
import { type Auth, createAuth, migrateAuth } from "./auth.ts";
import type { Config } from "./config.ts";
import { migrate, openDatabase } from "./db.ts";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Per account, so one person cannot fill the disk or the database. */
const MAX_ITEMS = 100;
export const DESIGN_KINDS = ["bra", "lingerie", "bikini", "other"];
const SIZES = [2, 30]; // cm
export const DESIGN_PARTS = ["all", "cups", "band", "straps"];
const MOVES = [-20, 20]; // cm, across and up
const TURNS = [-180, 180]; // degrees

/** The type is read from the file itself, never from what the browser claims. */
function imageType(bytes: Uint8Array): string | null {
  const starts = (at: number, ...expected: number[]) => expected.every((byte, i) => bytes[at + i] === byte);
  if (starts(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (starts(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

const json = (c: Context): Promise<Record<string, unknown>> => c.req.json<Record<string, unknown>>().catch(() => ({}));
const cleanName = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 80) : "");

type User = Auth["$Infer"]["Session"]["user"];
type Env = { Variables: { user: User } };

export async function createApp(config: Config, dist?: string) {
  const { db, type } = openDatabase(config);
  const auth = createAuth(config, db, type);
  await migrateAuth(auth);
  await migrate(db);
  const upload = (id: string) => join(config.dataDir, "uploads", id);

  const app = new Hono<Env>();
  app.use(async (c, next) => {
    await next();
    // The same headers the static site sends (public/_headers).
    c.res.headers.set("Content-Security-Policy", "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    c.res.headers.set("X-Content-Type-Options", "nosniff");
    c.res.headers.set("Referrer-Policy", "no-referrer");
  });
  // For the cluster: answers only while the database does.
  app.get("/healthz", async (c) => {
    await sql`select 1`.execute(db);
    return c.text("ok");
  });
  app.get("/api/config", (c) => c.json({ providers: Object.keys(config.providers) }));
  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  app.use("/api/*", csrf({ origin: new URL(config.url).origin }));
  const account = new Hono<Env>();
  account.use(async (c, next) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return c.json({ error: "Sign in first." }, 401);
    if (!session.user.adult) return c.json({ error: "Confirm that you are 18 or older first." }, 403);
    c.set("user", session.user);
    c.header("Cache-Control", "no-store");
    await next();
  });

  const count = async (table: "body" | "design" | "look", userId: string) =>
    Number((await db.selectFrom(table).select((eb) => eb.fn.countAll().as("n")).where("user_id", "=", userId).executeTakeFirstOrThrow()).n);
  const full = (c: Context) => c.json({ error: `You have reached the limit of ${MAX_ITEMS}. Delete one first.` }, 409);
  const missing = (c: Context) => c.json({ error: "Not found." }, 404);

  account.get("/bodies", async (c) =>
    c.json(await db.selectFrom("body").select(["id", "name", "link"]).where("user_id", "=", c.var.user.id).orderBy("created_at", "desc").execute()));

  account.post("/bodies", bodyLimit({ maxSize: 4096 }), async (c) => {
    const input = await json(c);
    const name = cleanName(input.name);
    const spec = typeof input.link === "string" ? decodeSpec(input.link) : "none";
    if (!name || typeof spec === "string") return c.json({ error: "A saved body needs a name and a valid link." }, 400);
    if ((await count("body", c.var.user.id)) >= MAX_ITEMS) return full(c);
    // Stored as we would write it, so nothing else travels along.
    const row = { id: randomUUID(), name, link: encodeSpec(spec) };
    await db.insertInto("body").values({ ...row, user_id: c.var.user.id, created_at: new Date().toISOString() }).execute();
    return c.json(row, 201);
  });

  account.patch("/bodies/:id", bodyLimit({ maxSize: 4096 }), async (c) => {
    const name = cleanName((await json(c)).name);
    if (!name) return c.json({ error: "A saved body needs a name." }, 400);
    const done = await db.updateTable("body").set({ name }).where("id", "=", c.req.param("id")).where("user_id", "=", c.var.user.id).executeTakeFirst();
    return done.numUpdatedRows ? c.body(null, 204) : missing(c);
  });

  account.delete("/bodies/:id", async (c) => {
    const done = await db.deleteFrom("body").where("id", "=", c.req.param("id")).where("user_id", "=", c.var.user.id).executeTakeFirst();
    return done.numDeletedRows ? c.body(null, 204) : missing(c);
  });

  // A look is a body link and the designs worn on it, by part, kept under a collection name.
  const readArt = async (value: unknown, userId: string): Promise<{ part: string; design: string }[] | null> => {
    if (!Array.isArray(value) || value.length > DESIGN_PARTS.length) return null;
    const art: { part: string; design: string }[] = [];
    for (const entry of value) {
      const { part, design } = (entry ?? {}) as Record<string, unknown>;
      if (typeof part !== "string" || !DESIGN_PARTS.includes(part) || typeof design !== "string" || art.some((a) => a.part === part)) return null;
      // Only the account's own designs: another account's file is never named here.
      const owned = await db.selectFrom("design").select("id").where("id", "=", design).where("user_id", "=", userId).executeTakeFirst();
      if (!owned) return null;
      art.push({ part, design });
    }
    return art;
  };
  const cleanCollection = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 80) : "");

  account.get("/looks", async (c) =>
    c.json((await db.selectFrom("look").select(["id", "name", "collection", "link", "art"]).where("user_id", "=", c.var.user.id).orderBy("created_at", "desc").execute())
      .map((row) => ({ ...row, art: JSON.parse(row.art) }))));

  account.post("/looks", bodyLimit({ maxSize: 4096 }), async (c) => {
    const input = await json(c);
    const name = cleanName(input.name);
    const spec = typeof input.link === "string" ? decodeSpec(input.link) : "none";
    const art = await readArt(input.art ?? [], c.var.user.id);
    if (!name || typeof spec === "string" || !art) return c.json({ error: "A look needs a name, a valid link and designs of your own." }, 400);
    if ((await count("look", c.var.user.id)) >= MAX_ITEMS) return full(c);
    const row = { id: randomUUID(), name, collection: cleanCollection(input.collection), link: encodeSpec(spec), art };
    await db.insertInto("look").values({ ...row, art: JSON.stringify(art), user_id: c.var.user.id, created_at: new Date().toISOString() }).execute();
    return c.json(row, 201);
  });

  account.patch("/looks/:id", bodyLimit({ maxSize: 4096 }), async (c) => {
    const input = await json(c);
    const name = cleanName(input.name);
    if (!name) return c.json({ error: "A look needs a name." }, 400);
    const done = await db.updateTable("look").set({ name, collection: cleanCollection(input.collection) }).where("id", "=", c.req.param("id")).where("user_id", "=", c.var.user.id).executeTakeFirst();
    return done.numUpdatedRows ? c.body(null, 204) : missing(c);
  });

  account.delete("/looks/:id", async (c) => {
    const done = await db.deleteFrom("look").where("id", "=", c.req.param("id")).where("user_id", "=", c.var.user.id).executeTakeFirst();
    return done.numDeletedRows ? c.body(null, 204) : missing(c);
  });

  account.use("/designs/*", async (c, next) => {
    if (!c.var.user.designer) return c.json({ error: "Turn on designer in your account first." }, 403);
    await next();
  });
  const design = (c: Context<Env>) =>
    db.selectFrom("design").selectAll().where("id", "=", c.req.param("id")!).where("user_id", "=", c.var.user.id).executeTakeFirst();

  account.get("/designs", async (c) =>
    c.json((await db.selectFrom("design").select(["id", "name", "kind", "bytes", "size", "repeat", "part", "x", "y", "turn", "mirror"]).where("user_id", "=", c.var.user.id).orderBy("created_at", "desc").execute())
      .map((row) => ({ ...row, repeat: !!row.repeat, mirror: !!row.mirror }))));

  account.post("/designs", bodyLimit({ maxSize: MAX_UPLOAD_BYTES + 4096 }), async (c) => {
    const form = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
    const name = cleanName(form.name);
    const kind = String(form.kind);
    if (!name || !DESIGN_KINDS.includes(kind) || !(form.file instanceof File)) return c.json({ error: "A design needs a name, a kind and an image." }, 400);
    const bytes = new Uint8Array(await form.file.arrayBuffer());
    const mime = imageType(bytes);
    if (!mime || bytes.length > MAX_UPLOAD_BYTES) return c.json({ error: "Use a PNG, JPEG or WebP image of 5 MB or less." }, 400);
    if ((await count("design", c.var.user.id)) >= MAX_ITEMS) return full(c);
    const id = randomUUID();
    await writeFile(upload(id), bytes);
    await db.insertInto("design").values({ id, user_id: c.var.user.id, name, kind, mime, bytes: bytes.length, created_at: new Date().toISOString() }).execute();
    return c.json({ id, name, kind, bytes: bytes.length }, 201);
  });

  account.get("/designs/:id/file", async (c) => {
    const found = await design(c);
    if (!found) return missing(c);
    return c.body(new Uint8Array(await readFile(upload(found.id))), 200, { "Content-Type": found.mime });
  });

  account.patch("/designs/:id", bodyLimit({ maxSize: 4096 }), async (c) => {
    const { size, repeat, part, x, y, turn, mirror } = await json(c);
    const within = (n: unknown, [low, high]: number[]) => typeof n === "number" && Number.isInteger(n) && n >= low && n <= high;
    if (!within(size, SIZES) || typeof repeat !== "boolean") return c.json({ error: `Size is ${SIZES[0]} to ${SIZES[1]} cm, and repeat is yes or no.` }, 400);
    if (!DESIGN_PARTS.includes(part as string) || !within(x, MOVES) || !within(y, MOVES) || !within(turn, TURNS) || typeof mirror !== "boolean")
      return c.json({ error: `Part is one of ${DESIGN_PARTS.join(", ")}; move is ${MOVES[0]} to ${MOVES[1]} cm; turn is ${TURNS[0]} to ${TURNS[1]} degrees; mirror is yes or no.` }, 400);
    const done = await db.updateTable("design").set({ size: size as number, repeat: repeat ? 1 : 0, part: part as string, x: x as number, y: y as number, turn: turn as number, mirror: mirror ? 1 : 0 }).where("id", "=", c.req.param("id")).where("user_id", "=", c.var.user.id).executeTakeFirst();
    return done.numUpdatedRows ? c.body(null, 204) : missing(c);
  });

  account.delete("/designs/:id", async (c) => {
    const found = await design(c);
    if (!found) return missing(c);
    await db.deleteFrom("design").where("id", "=", found.id).execute();
    // A look that wore it keeps its body and the rest.
    for (const look of await db.selectFrom("look").select(["id", "art"]).where("user_id", "=", c.var.user.id).execute()) {
      const kept = (JSON.parse(look.art) as { design: string }[]).filter((a) => a.design !== found.id);
      if (kept.length !== JSON.parse(look.art).length) await db.updateTable("look").set({ art: JSON.stringify(kept) }).where("id", "=", look.id).execute();
    }
    await rm(upload(found.id), { force: true });
    return c.body(null, 204);
  });

  app.route("/api", account);
  if (dist) app.use("*", serveStatic({ root: dist }));
  return { app, close: () => db.destroy() };
}
