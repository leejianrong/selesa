/** `make serve`: the app with accounts, on this computer. */
import { createServer } from "node:net";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";

const free = (port: number) => new Promise<boolean>((resolve) => {
  const probe = createServer().once("error", () => resolve(false)).listen(port, () => probe.close(() => resolve(true)));
});

// A set PORT is kept as asked: sign-in providers redirect to a fixed address.
let port = Number(process.env.PORT ?? 3000);
if (!process.env.PORT) while (!(await free(port))) port++;

const config = readConfig(process.env, port);
const { app, close } = await createApp(config, "dist");
const server = serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? "127.0.0.1" }, () => console.log(`Selesa on ${config.url}`));
// In a container nothing else stops the process when asked.
process.once("SIGTERM", () => {
  server.close();
  void close().then(() => process.exit(0));
});
