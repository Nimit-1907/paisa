import { expect, test } from "@playwright/test";

import { deleteDemoRows, demoClient } from "./cleanup";
import { signIn } from "./sign-in";

/*
 * A category with one record merges into Food from its own sheet: the
 * record moves and the category goes. Anything left half way is removed
 * afterwards.
 */
const NAME = `E2E Eats ${Date.now().toString(36).slice(-5)}`;
const PAYEE = `E2E merge ${NAME}`;

test.afterAll(async () => {
  await deleteDemoRows([
    { table: "transactions", column: "payee", pattern: "E2E merge%" },
    { table: "categories", column: "name", pattern: "E2E Eats%" },
  ]);
});

test("a category merges into another, records and all", async ({ page }) => {
  const supabase = await demoClient();
  const { data: user } = await supabase.auth.getUser();
  const userId = user.user!.id;
  const { data: category } = await supabase
    .from("categories")
    .insert({ user_id: userId, kind: "expense", name: NAME })
    .select("id")
    .single();
  const { data: account } = await supabase
    .from("accounts")
    .select("id")
    .eq("archived", false)
    .limit(1)
    .single();
  await supabase.from("transactions").insert({
    user_id: userId,
    type: "expense",
    amount: 4200,
    account_id: account!.id,
    category_id: category!.id,
    payee: PAYEE,
  });

  try {
    await signIn(page);
    await page.goto("/categories");
    await page.waitForFunction(() => {
      const node = document.querySelector("main button");
      return node
        ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
        : false;
    });

    await page.getByRole("button", { name: new RegExp(NAME) }).click();
    await page
      .getByRole("button", { name: "Merge into another category" })
      .click();
    const sheet = page.getByRole("dialog", { name: `Merge ${NAME}` });
    await sheet.getByRole("radio", { name: "Food", exact: true }).click();
    await sheet.getByRole("button", { name: "Merge into Food" }).click();
    await expect(
      page.getByText(`${NAME} merged into Food: 1 record moved`),
    ).toBeVisible();

    const { data: moved } = await supabase
      .from("transactions")
      .select("category:categories(name)")
      .eq("payee", PAYEE)
      .single();
    expect((moved?.category as unknown as { name: string } | null)?.name).toBe(
      "Food",
    );
    const { data: left } = await supabase
      .from("categories")
      .select("id")
      .eq("name", NAME);
    expect(left).toHaveLength(0);
  } finally {
    await supabase.auth.signOut({ scope: "local" });
  }
});
