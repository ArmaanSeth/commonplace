// Runs the app on the demo account's own data, at http://localhost:3001.
//   npm run demo
// It creates the demo login if needed (see scripts/seed-demo.ts), builds the app if it has
// not been built yet, and never touches the real words in .data/.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";

const PORT = 3001;

// Sign-in only accepts the addresses the app expects, so list every way this machine can be reached.
const lan = Object.values(networkInterfaces()).flat().filter((a) => a?.family === "IPv4").map((a) => a.address);
const origins = ["localhost", "127.0.0.1", "[::1]", ...lan].map((host) => `http://${host}:${PORT}`);

Object.assign(process.env, {
  MEMWORD_DATA_DIR: ".data-demo",
  BETTER_AUTH_URL: `http://localhost:${PORT}`,
  BETTER_AUTH_TRUSTED_ORIGINS: origins.join(","),
  // Only for this local demo. It signs sessions for an account that holds sample words.
  BETTER_AUTH_SECRET: "demo-only-secret-not-for-real-use-0123456789",
});

function run(script, args = []) {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: "inherit" });
  if (result.status) process.exit(result.status);
}

run("node_modules/tsx/dist/cli.mjs", ["scripts/seed-demo.ts"]);
if (!existsSync(".next/BUILD_ID")) run("node_modules/next/dist/bin/next", ["build"]);

// Served from this one process, so stopping it stops the app.
const { default: next } = await import("next");
const app = next({ dev: false, dir: process.cwd(), hostname: "0.0.0.0", port: PORT });
await app.prepare();
createServer(app.getRequestHandler()).listen(PORT, "0.0.0.0", () => {
  console.log(`\nDemo app: http://localhost:${PORT}  (user@example.test / pwd12345)\n`);
});
