import { type ExternalToast, toast as sonner } from "sonner";

/** Long enough to read a line. */
const READ = 5_000;
/** Long enough to read it, think, and reach for the button. */
const REACH = 10_000;

/** One line has no full stop; two sentences keep the one between them. */
export function toastText<T>(message: T): T | string {
  return typeof message === "string" && !message.endsWith("..")
    ? message.replace(/\.$/, "")
    : message;
}

function settled(options?: ExternalToast): ExternalToast {
  return {
    duration: options?.action ? REACH : READ,
    ...options,
    ...(options?.description
      ? {
          description:
            typeof options.description === "string"
              ? toastText(options.description)
              : options.description,
        }
      : {}),
  };
}

type Message = Parameters<typeof sonner>[0];

/**
 * The app's one way to say something happened.
 *
 * Sonner with two rules settled in one place, so no caller has to remember
 * them: a toast with a button stays twice as long as one without, and a
 * toast does not end in a full stop. Many of these sentences are the server's
 * and are shown under a field as well, where the full stop belongs.
 */
export const toast = Object.assign(
  (message: Message, options?: ExternalToast) =>
    sonner.success(toastText(message), settled(options)),
  {
    success: (message: Message, options?: ExternalToast) =>
      sonner.success(toastText(message), settled(options)),
    error: (message: Message, options?: ExternalToast) =>
      sonner.error(toastText(message), settled(options)),
    info: (message: Message, options?: ExternalToast) =>
      sonner.info(toastText(message), settled(options)),
    warning: (message: Message, options?: ExternalToast) =>
      sonner.warning(toastText(message), settled(options)),
    dismiss: sonner.dismiss,
  },
);
