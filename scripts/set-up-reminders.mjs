/**
 * Makes the pair of keys bill reminders are sent with and gives them to
 * Vercel's production environment, without printing the private one.
 *
 *     node scripts/set-up-reminders.mjs
 *
 * Once only. New keys end the reminders of every device until it opens
 * Paisa again, so it stops if there are keys already.
 */
import { spawnSync } from "node:child_process";

import { generateVAPIDKeys } from "web-push";

const vercel = (args, input) =>
  spawnSync("npx", ["vercel", ...args], { input, encoding: "utf8" });

const listed = vercel(["env", "ls", "production"]);
if (listed.status !== 0) {
  console.error("Could not ask Vercel. Run `npx vercel login`, then again.");
  process.exit(1);
}
if (/VAPID_(PUBLIC|PRIVATE)_KEY/.test(listed.stdout + listed.stderr)) {
  console.log("The keys are there already. Nothing changed.");
  process.exit(0);
}

const { publicKey, privateKey } = generateVAPIDKeys();
for (const [name, value, ...flags] of [
  ["VAPID_PUBLIC_KEY", publicKey, "--no-sensitive"],
  ["VAPID_PRIVATE_KEY", privateKey, "--sensitive"],
]) {
  const added = vercel(
    ["env", "add", name, "production", "--yes", ...flags],
    value,
  );
  if (added.status !== 0) {
    console.error(`Vercel did not take ${name}:\n${added.stderr}`);
    process.exit(1);
  }
  console.log(`${name} saved`);
}
console.log("Done. They are used from the next deployment on.");
