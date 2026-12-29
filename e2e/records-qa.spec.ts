import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

test("search shows matches as you type, without pressing Enter", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("button", { name: "Search records" }).click();
  const search = page.getByRole("search");
  await search.getByRole("searchbox").pressSequentially("swiggy");

  // The demo data has "Swiggy, biryani" every month.
  await expect(search.getByText("Swiggy, biryani").first()).toBeVisible();
});

test("the share target names its encoding, so Chrome stops warning", async ({
  request,
}) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  // The one encoding that can carry a picture.
  expect(manifest.share_target.enctype).toBe("multipart/form-data");
});
