/** The API on SQLite, or on Postgres when TEST_DATABASE_URL is set. */
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createApp, MAX_UPLOAD_BYTES } from "../server/app.ts";
import { readConfig } from "../server/config.ts";

const URL_ = "http://localhost:3000";
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0];
const dataDir = mkdtempSync(join(tmpdir(), "selesa-"));
let server: Awaited<ReturnType<typeof createApp>>;

beforeAll(async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (databaseUrl) {
    // Each run starts from an empty database.
    const client = new pg.Client({ connectionString: databaseUrl });
    await client.connect();
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
    await client.end();
  }
  server = await createApp(readConfig({ DATA_DIR: dataDir, DATABASE_URL: databaseUrl }, 3000));
});
afterAll(async () => {
  await server.close();
  rmSync(dataDir, { recursive: true, force: true });
});

/** A browser: keeps its cookies and sends its own origin. */
function visitor() {
  let cookie = "";
  return async (path: string, init: { method?: string; json?: unknown; form?: FormData; origin?: string } = {}) => {
    const headers: Record<string, string> = { origin: init.origin ?? URL_ };
    if (cookie) headers.cookie = cookie;
    if (init.json !== undefined) headers["content-type"] = "application/json";
    const response = await server.app.request(URL_ + path, {
      method: init.method ?? (init.json !== undefined || init.form ? "POST" : "GET"),
      headers,
      body: init.form ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined),
    });
    const set = response.headers.getSetCookie();
    if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
    return response;
  };
}
async function signUp(email: string, extra: object = { adult: true }) {
  const as = visitor();
  const response = await as("/api/auth/sign-up/email", { json: { email, password: "correct horse battery", name: "A", ...extra } });
  expect(response.status).toBe(200);
  return as;
}
const upload = (bytes: number[] | Uint8Array, fields: Record<string, string> = { name: "Balcony", kind: "bra" }) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  form.set("file", new File([new Uint8Array(bytes)], "x.png", { type: "image/png" }));
  return form;
};
const files = () => readdirSync(join(dataDir, "uploads"));

describe("accounts", () => {
  test("the health check reaches the database", async () => {
    expect(await (await visitor()("/healthz")).text()).toBe("ok");
  });

  test("guests and unconfirmed people cannot save", async () => {
    expect((await visitor()("/api/bodies")).status).toBe(401);
    const young = await signUp("unconfirmed@example.com", {});
    expect((await young("/api/bodies")).status).toBe(403);
    expect((await young("/api/auth/update-user", { json: { adult: true } })).status).toBe(200);
    expect((await young("/api/bodies")).status).toBe(200);
  });

  test("sign out, then back in, with the right password only", async () => {
    const as = await signUp("back@example.com");
    expect((await as("/api/auth/sign-out", { json: {} })).status).toBe(200);
    expect((await as("/api/bodies")).status).toBe(401);
    expect((await as("/api/auth/sign-in/email", { json: { email: "back@example.com", password: "wrong wrong wrong" } })).status).toBe(401);
    expect((await as("/api/auth/sign-in/email", { json: { email: "back@example.com", password: "correct horse battery" } })).status).toBe(200);
    expect((await as("/api/bodies")).status).toBe(200);
  });

  test("a provider is offered only when its keys are set", async () => {
    const keyed = await createApp(readConfig({ DATA_DIR: dataDir, DATABASE_URL: process.env.TEST_DATABASE_URL, GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" }, 3000));
    expect(await (await keyed.app.request(`${URL_}/api/config`)).json()).toEqual({ providers: ["google"] });
    const response = await keyed.app.request(`${URL_}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { origin: URL_, "content-type": "application/json" },
      body: JSON.stringify({ provider: "google", callbackURL: "/" }),
    });
    expect((await response.json()).url).toContain("accounts.google.com");
    await keyed.close();
    expect(await (await visitor()("/api/config")).json()).toEqual({ providers: [] });
  });

  test("another site cannot write with your cookie", async () => {
    const as = await signUp("csrf@example.com");
    const response = await as("/api/designs", { form: upload(PNG), origin: "https://evil.example" });
    expect(response.status).toBe(403);
  });
});

describe("bodies and designs belong to one account", () => {
  test("save, list, rename and delete a body; others cannot touch it", async () => {
    const [mine, other] = [await signUp("mine@example.com"), await signUp("other@example.com")];
    for (const link of ["", "v=9", "nonsense"]) expect((await mine("/api/bodies", { json: { name: "x", link } })).status).toBe(400);
    const saved = await (await mine("/api/bodies", { json: { name: " Me ", link: "v=1&underbust=75&bust=93&junk=1" } })).json();
    expect(saved).toMatchObject({ name: "Me", link: "v=1&underbust=75&bust=93" });
    expect(await (await other("/api/bodies")).json()).toEqual([]);
    expect((await other(`/api/bodies/${saved.id}`, { method: "PATCH", json: { name: "Theirs" } })).status).toBe(404);
    expect((await other(`/api/bodies/${saved.id}`, { method: "DELETE" })).status).toBe(404);
    expect((await mine(`/api/bodies/${saved.id}`, { method: "PATCH", json: { name: "Summer" } })).status).toBe(204);
    expect(await (await mine("/api/bodies")).json()).toMatchObject([{ name: "Summer" }]);
    expect((await mine(`/api/bodies/${saved.id}`, { method: "DELETE" })).status).toBe(204);
  });

  test("designs need the designer switch and a real image, and stay private", async () => {
    const mine = await signUp("designer@example.com");
    expect((await mine("/api/designs", { form: upload(PNG) })).status).toBe(403);
    await mine("/api/auth/update-user", { json: { designer: true } });
    expect((await mine("/api/designs", { form: upload([...Buffer.from("<svg onload=alert(1)>")]) })).status).toBe(400);
    expect((await mine("/api/designs", { form: upload(PNG, { name: "x", kind: "hat" }) })).status).toBe(400);
    const big = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    big.set(PNG);
    expect((await mine("/api/designs", { form: upload(big) })).status).toBe(400);
    const saved = await (await mine("/api/designs", { form: upload(PNG) })).json();
    const file = await mine(`/api/designs/${saved.id}/file`);
    expect(file.headers.get("content-type")).toBe("image/png");
    expect([...new Uint8Array(await file.arrayBuffer())]).toEqual(PNG);

    const other = await signUp("nosy@example.com", { adult: true, designer: true });
    expect((await other(`/api/designs/${saved.id}/file`)).status).toBe(404);
    expect((await other(`/api/designs/${saved.id}`, { method: "DELETE" })).status).toBe(404);
    const PLACED = { part: "cups", x: 3, y: -2, turn: 30, mirror: true };
    const layout = (as: typeof mine, json: object) => as(`/api/designs/${saved.id}`, { method: "PATCH", json });
    expect((await layout(other, { size: 20, repeat: false, ...PLACED })).status).toBe(404);
    expect((await layout(mine, { size: 200, repeat: false, ...PLACED })).status).toBe(400);
    expect((await layout(mine, { size: 12, repeat: "no", ...PLACED })).status).toBe(400);
    const listed = async () => (await (await mine("/api/designs")).json())[0];
    expect(await listed()).toMatchObject({ size: 8, repeat: true, part: "all", x: 0, y: 0, turn: 0, mirror: false });
    for (const bad of [{ part: "feet" }, { x: 21 }, { y: -21 }, { turn: 181 }, { turn: 1.5 }, { mirror: "yes" }]) expect((await layout(mine, { size: 12, repeat: false, ...PLACED, ...bad })).status, JSON.stringify(bad)).toBe(400);
    expect((await layout(other, { size: 12, repeat: false, ...PLACED })).status).toBe(404);
    expect((await layout(mine, { size: 12, repeat: false, ...PLACED })).status).toBe(204);
    expect(await listed()).toMatchObject({ size: 12, repeat: false, ...PLACED });
    expect((await visitor()(`/api/designs/${saved.id}/file`)).status).toBe(401);
    expect((await mine(`/api/designs/${saved.id}`, { method: "DELETE" })).status).toBe(204);
    expect(existsSync(join(dataDir, "uploads", saved.id))).toBe(false);
  });

  test("deleting an account removes what it kept", async () => {
    const as = await signUp("leaving@example.com", { adult: true, designer: true });
    await as("/api/bodies", { json: { name: "a", link: "v=1&underbust=75&bust=93" } });
    await as("/api/designs", { form: upload(PNG) });
    expect(files()).toHaveLength(1);
    expect((await as("/api/auth/delete-user", { json: { password: "correct horse battery" } })).status).toBe(200);
    expect(files()).toEqual([]);
    expect((await as("/api/bodies")).status).toBe(401);
    expect((await as("/api/auth/sign-in/email", { json: { email: "leaving@example.com", password: "correct horse battery" } })).status).toBe(401);
  });
});
