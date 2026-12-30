/*
 * Loaded into the app's server before it starts, by e2e/fixed-day.ts.
 *
 * `new Date()` is how the app asks what day it is, so that is what stands
 * still. `Date.now()` stays real: it is how a session's end is worked out,
 * and to a clock years ahead every sign-in is long over.
 */
const fixed = Number(process.env.FIXED_TIME);
if (!Number.isFinite(fixed)) throw new Error("FIXED_TIME is not a time");

globalThis.Date = new Proxy(Date, {
  construct: (target, args, newTarget) =>
    Reflect.construct(target, args.length ? args : [fixed], newTarget),
});
