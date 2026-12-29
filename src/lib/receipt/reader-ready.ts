import { isIosDevice } from "@/lib/is-ios";

/** The reader's version, as in public/ocr and package.json. */
export const READER_VERSION = "7.0.0";
const KEY = "paisa.reader";

/** Whether this phone has downloaded the reader, as far as it knows. */
export function readerReady(): boolean {
  try {
    return window.localStorage.getItem(KEY) === READER_VERSION;
  } catch {
    return false;
  }
}

export function markReaderReady() {
  try {
    window.localStorage.setItem(KEY, READER_VERSION);
  } catch {
    // Without storage it is fetched again, from the browser's cache.
  }
}

/**
 * Only the installed app is in the share sheet, so only it needs one. An
 * iPhone never lists web apps there, so it would download it for nothing.
 */
export function wantsReader(): boolean {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean };
  };
  return (
    window.matchMedia("(display-mode: standalone)").matches &&
    !isIosDevice() &&
    !connection?.saveData &&
    !readerReady()
  );
}
