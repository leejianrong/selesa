/** Every shipped or committed asset needs a licence row in ASSETS.md (PLAN R8). */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const ASSET = /^(public|tests\/fixtures)\/|\.(png|jpe?g|webp|avif|gif|svg|ico|bin|glb|gltf|obj|fbx|hdr|exr|ktx2|woff2?|ttf|otf|mp3|mp4|webm|wasm|pdf|zip|gz)$/i;

test("every asset has a licence row", () => {
  // Untracked files count too, so a new asset fails before it is committed.
  const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
    .split("\0")
    .filter((path) => ASSET.test(path) && existsSync(path));
  const dependencies = Object.keys(JSON.parse(readFileSync("package.json", "utf8")).dependencies);
  const listed = new Set(
    readFileSync("ASSETS.md", "utf8")
      .split("\n")
      .filter((line) => line.startsWith("|"))
      .flatMap((line) => [...line.split("|")[1].matchAll(/`([^`]+)`/g)].map((match) => match[1])),
  );
  expect(files).toContain("public/model/body.bin");
  expect([...files, ...dependencies].filter((name) => !listed.has(name))).toEqual([]);
});
