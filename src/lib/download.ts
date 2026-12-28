/**
 * Hands a fetched file to the browser as a download.
 *
 * Exports go through fetch rather than a plain link so a failure can be
 * noticed (a navigation to a 500 would replace the page), and this is the
 * half that turns the answer into a file on disk.
 */
export function saveBlob(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Released on the next tick: revoking it immediately races the click in
  // some browsers and the download arrives empty.
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

/** The file name a response's Content-Disposition gives, or a fallback. */
export function fileNameOf(response: Response, fallback: string): string {
  return (
    /filename="([^"]+)"/.exec(
      response.headers.get("content-disposition") ?? "",
    )?.[1] ?? fallback
  );
}
