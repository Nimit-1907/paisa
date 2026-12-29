/**
 * Where a share lands when the worker (public/sw.js) is not there to catch
 * it, such as the first one after installing.
 *
 * Text goes on to the page that reads it. A picture is dropped unread and
 * the person is asked to share it again: receipts are read on the phone,
 * and are not something this server should ever hold.
 */
export async function POST(request: Request) {
  let next = "/share?again=1";
  try {
    const form = await request.formData();
    const text = ["title", "text", "url"]
      .flatMap((key) => form.getAll(key))
      .filter((part): part is string => typeof part === "string")
      .filter((part) => part.trim() !== "")
      .join(" ")
      .slice(0, 2000);
    const picture = form.get("receipt");
    if (text && !(picture instanceof File && picture.size > 0)) {
      next = `/share?${new URLSearchParams({ text })}`;
    }
  } catch (thrown) {
    // Not a form, or one cut short: it asks for the share again. The reason
    // is logged, never what was shared.
    console.error(
      "[share] unreadable form",
      thrown instanceof Error ? thrown.name : "unknown",
    );
  }
  return new Response(null, { status: 303, headers: { Location: next } });
}
