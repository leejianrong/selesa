/** Serves the built site for the browser scripts. */
import { preview } from "vite";
import { chromium } from "playwright";

export async function openApp(viewport = { width: 900, height: 900 }) {
  const server = await preview({ preview: { port: 0 }, logLevel: "warn" });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(server.resolvedUrls!.local[0]);
  await page.waitForSelector("#result[data-bust]");
  const close = async () => {
    await browser.close();
    await server.close();
  };
  return { page, errors, close };
}
