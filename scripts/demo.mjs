// Runs the app on the demo account's own data, at http://localhost:3001.
//   npm run demo
// It creates the demo login if needed (see scripts/seed-demo.ts), builds the app if it has
// not been built yet, and never touches the real words in .data/.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const env = {
  ...process.env,
  MEMWORD_DATA_DIR: ".data-demo",
  BETTER_AUTH_URL: "http://localhost:3001",
  // Only for this local demo. It signs sessions for an account that holds sample words.
  BETTER_AUTH_SECRET: "demo-only-secret-not-for-real-use-0123456789",
};

function run(script, args = []) {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: "inherit", env });
  if (result.status) process.exit(result.status);
}

run("node_modules/tsx/dist/cli.mjs", ["scripts/seed-demo.ts"]);
if (!existsSync(".next/BUILD_ID")) run("node_modules/next/dist/bin/next", ["build"]);

console.log("\nDemo app: http://localhost:3001  (user@example.test / pwd12345)\n");
spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3001"], { stdio: "inherit", env });
