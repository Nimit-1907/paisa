/**
 * A read, tried once more if it fails.
 *
 * Home asks a dozen questions at once, so one dropped connection between
 * the gateway and the database would take the whole landing page with it.
 * For reads only: asking twice changes nothing, which is not true of a
 * write. And never around a query wrapped in React's `cache()`: that hands
 * back the same rejected promise, so nothing would be asked again. Put the
 * retry inside the memo there.
 */
export async function readAgain<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    // Said out loud, or a fault that happens every time would only ever
    // look like a slow page. The name alone: a message can carry data.
    console.warn(
      "[read] failed once, asking again:",
      error instanceof Error ? error.name : "unknown error",
    );
    return await read();
  }
}
