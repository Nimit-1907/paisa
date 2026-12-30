import { spawn } from "node:child_process";
import fs from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import path from "node:path";

import { test as base } from "@playwright/test";

import { anonClient } from "./cleanup";
import { DEMO_PASSWORD } from "./sign-in";

/**
 * A test on which it is always the same day.
 *
 * Three clocks decide what a screen says, and each is dealt with once:
 *
 *  - the server's: this starts the built app a second time, on a port of its
 *    own, with `new Date()` standing still (fixed-day-server.cjs);
 *  - the browser's: the same, before any of the page's own scripts;
 *  - the database's, which is left alone. The day is years ahead, so to the
 *    database nothing on this account is due and nothing on it is old.
 *
 * The account is one of its own, seeded around the same day, so no other
 * suite can change what is on it.
 */

/** The day in supabase/seed.sql for this account. Change both together. */
const FIXED_DAY = "2035-06-20";
const FIXED_TIME = Date.parse(`${FIXED_DAY}T12:00:00+05:30`);

export const FIXED_EMAIL = "screens@example.com";

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

/** Said here in words, or it is a sign-in that times out a minute later. */
async function checkReady() {
  if (!fs.existsSync(path.join(".next", "BUILD_ID"))) {
    throw new Error("There is no build to start. Run `npm run build` first.");
  }
  const { error } = await anonClient().auth.signInWithPassword({
    email: FIXED_EMAIL,
    password: DEMO_PASSWORD,
  });
  if (error) {
    throw new Error(
      `${FIXED_EMAIL} could not sign in (${error.message}). ` +
        "`npm run db:reset` creates it.",
    );
  }
}

async function startServer() {
  const port = await freePort();
  const url = `http://localhost:${port}`;
  let output = "";

  const server = spawn(
    process.execPath,
    [
      "--require",
      path.resolve("e2e/fixed-day-server.cjs"),
      path.resolve("node_modules/next/dist/bin/next"),
      "start",
      "--port",
      String(port),
    ],
    { env: { ...process.env, FIXED_TIME: String(FIXED_TIME) } },
  );
  server.stdout.on("data", (chunk) => (output += chunk));
  server.stderr.on("data", (chunk) => (output += chunk));

  const stop = () =>
    new Promise<void>((resolve) => {
      if (server.exitCode !== null || server.signalCode !== null)
        return resolve();
      server.once("exit", () => resolve());
      server.kill();
    });

  const deadline = Date.now() + 60_000;
  while (
    Date.now() < deadline &&
    server.exitCode === null &&
    server.signalCode === null
  ) {
    const answered = await fetch(`${url}/login`).then(
      (response) => response.ok,
      () => false,
    );
    if (answered) return { url, stop };
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  await stop();
  throw new Error(`The app did not start on the fixed day:\n${output}`);
}

export const test = base.extend<object, { fixedServer: string }>({
  fixedServer: [
    async ({}, provide) => {
      await checkReady();
      const server = await startServer();
      await provide(server.url);
      await server.stop();
    },
    { scope: "worker", timeout: 90_000 },
  ],

  baseURL: async ({ fixedServer }, provide) => provide(fixedServer),

  context: async ({ context }, provide) => {
    await context.addInitScript((fixed) => {
      window.Date = new Proxy(Date, {
        construct: (target, args, newTarget) =>
          Reflect.construct(target, args.length ? args : [fixed], newTarget),
      });
    }, FIXED_TIME);
    await provide(context);
  },
});
