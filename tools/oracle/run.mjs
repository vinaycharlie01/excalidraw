// Runs the original TypeScript in Chromium and records its results as the
// fixtures the Go port is tested against. Chromium rather than Node: the two
// ship different Math functions, and drawings are made in browsers.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");

const { outputFiles } = await build({
  entryPoints: [join(here, "cases.ts")],
  bundle: true,
  write: false,
  format: "iife",
  conditions: ["excalidraw-source"],
  define: {
    "import.meta.env": JSON.stringify({ MODE: "production", PROD: true }),
  },
  logLevel: "warning",
});

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {},
);
try {
  const page = await browser.newPage({ timezoneId: "UTC" });
  await page.addScriptTag({ content: outputFiles[0].text });
  const fixtures = await page.evaluate("globalThis.oracle()");
  for (const [name, json] of Object.entries(fixtures)) {
    const file = join(root, `internal/domain/${name}/testdata/parity.json`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, json);
    console.log(`${name}: ${(json.length / 1024).toFixed(0)} kB`);
  }
  console.log(`Chromium ${browser.version()}`);
} finally {
  await browser.close();
}
