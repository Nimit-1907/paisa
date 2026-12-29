import { expect, type Page, test } from "@playwright/test";

import { deleteDemoRows } from "./cleanup";
import { signIn } from "./sign-in";

/**
 * Add Record: what somebody does with it, and what went wrong while it was
 * being designed. Everything saved here is undone, so the shared demo
 * account is left as it was found.
 */
const sheet = (page: Page) =>
  page.getByRole("dialog", { name: "Add record", exact: true });
const amount = (page: Page) => page.getByLabel("Amount", { exact: true });
const status = (page: Page) => page.locator("#entry-status");
const saveNew = (page: Page) =>
  page.getByRole("button", { name: /^Save & new/ });

async function type(page: Page, digits: string) {
  const pad = page.getByRole("group", { name: "Keypad" });
  for (const digit of digits) {
    await pad
      .getByRole("button", {
        name: digit === "." ? "Decimal point" : digit,
        exact: true,
      })
      .click();
  }
}

async function openAdd(page: Page) {
  await page.getByRole("button", { name: "Add record" }).first().click();
  await expect(sheet(page)).toBeVisible();
}

const categories = (page: Page) =>
  sheet(page).getByRole("group", { name: "Category" });

test.beforeEach(async ({ page }) => {
  await signIn(page, "/home");
});

test("Back closes the panel, then the screen, and never leaves the app", async ({
  page,
}) => {
  const home = page.url();
  await openAdd(page);
  await type(page, "50");
  await page.getByRole("button", { name: /Date and time/ }).click();
  const panel = page.getByRole("dialog", { name: "When", exact: true });
  await expect(panel).toBeVisible();

  // The time and Done are both on the screen, on the smallest phone too.
  await page.setViewportSize({ width: 360, height: 640 });
  await expect(panel.getByLabel(/time/i).first()).toBeInViewport({ ratio: 1 });
  await expect(panel.getByRole("button", { name: "Done" })).toBeInViewport({
    ratio: 1,
  });

  await page.goBack();
  await expect(panel).toBeHidden();
  await expect(sheet(page)).toBeVisible();

  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  expect(page.url()).toBe(home);

  // Nothing was lost, and Resume can itself be left with Back.
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(amount(page)).toHaveValue("50");
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  expect(page.url()).toBe(home);
});

test("closing with Cancel takes back its own history step", async ({
  page,
}) => {
  await page.goto("/budgets");
  await page.goto("/home");
  await openAdd(page);
  await sheet(page).getByRole("button", { name: "Cancel" }).click();
  await expect(sheet(page)).toBeHidden();
  // Untouched, so there is nothing to keep.
  await expect(page.getByText("Your entry is kept")).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/budgets$/);
});

test("Save & new saves, says so, and Undo gives the entry back", async ({
  page,
}) => {
  await openAdd(page);
  await type(page, "50");

  // No category yet: the button says so, and nothing is saved.
  await saveNew(page).click();
  await expect(status(page)).toHaveText("Choose a category.");
  await expect(amount(page)).toHaveValue("50");

  await categories(page).getByRole("button").first().click();
  const name = (
    await categories(page).locator('[aria-pressed="true"]').innerText()
  ).trim();
  await expect(
    page.getByRole("button", { name: `Save ₹50 to ${name}` }),
  ).toBeVisible();

  // Two taps in one frame are one record.
  await saveNew(page).evaluate((node: HTMLButtonElement) => {
    node.click();
    node.click();
  });
  await expect(status(page)).toHaveText(`Saved ₹50 to ${name}`);
  await expect(amount(page)).toHaveValue("");
  await expect(categories(page).locator('[aria-pressed="true"]')).toHaveCount(
    0,
  );

  // Undo is still there while the next amount is being typed.
  await type(page, "3");
  await expect(status(page)).toHaveText(`Saved ₹50 to ${name}`);
  await page.getByRole("button", { name: "Delete last digit" }).click();

  await sheet(page).getByRole("button", { name: /^Undo/ }).click();
  await expect(amount(page)).toHaveValue("50");
  await expect(
    page.getByRole("button", { name: `Save ₹50 to ${name}` }),
  ).toBeVisible();
});

test("leaving after Save & new does not say the saved one was not", async ({
  page,
}) => {
  try {
    await openAdd(page);
    await sheet(page).getByRole("radio", { name: "Income" }).click();
    await type(page, "5");
    await page.getByLabel("Note", { exact: true }).fill("E2E run");
    await categories(page).getByRole("button").first().click();
    await saveNew(page).click();
    await expect(status(page)).toContainText("Saved ₹5");

    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(sheet(page)).toBeHidden();
    // Time for the toast to have come, and less than it would stay.
    await page.waitForTimeout(500);
    await expect(page.getByText(/^Not saved/)).toHaveCount(0, {
      timeout: 1000,
    });
  } finally {
    await deleteDemoRows([
      { table: "transactions", column: "note", pattern: "E2E run" },
    ]);
  }
});

test("an amount typed while Undo is working is not replaced", async ({
  page,
}) => {
  await openAdd(page);
  await type(page, "50");
  await categories(page).getByRole("button").first().click();
  await saveNew(page).click();
  await expect(status(page)).toContainText("Saved ₹50");

  await page.route("**/*", async (route) => {
    if (route.request().method() === "POST") {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    await route.continue();
  });
  await sheet(page).getByRole("button", { name: /^Undo/ }).click();
  await type(page, "7");
  await expect(status(page)).not.toContainText("Saved ₹50");
  await expect(amount(page)).toHaveValue("7");
});

test("a double tap on Save is one record, and Home follows it", async ({
  page,
}) => {
  const balance = page.getByRole("link", { name: /available$/ });
  // The figure as it is drawn: the exact one is beside it for a screen reader.
  const read = async () => {
    const text = await balance.innerText();
    return Number(/₹\s?([\d,]+)/.exec(text)![1]!.replaceAll(",", ""));
  };
  const before = await read();

  await openAdd(page);
  await type(page, "700");
  await categories(page).getByRole("button").first().click();
  await page
    .getByRole("button", { name: /^Save ₹700/ })
    .evaluate((node: HTMLButtonElement) => {
      node.click();
      node.click();
    });
  await expect(sheet(page)).toBeHidden();
  // Also proves the refresh after a save survives the step back in history.
  await expect.poll(read).toBe(before - 700);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(read).toBe(before);
});

test("a save that fails keeps the entry, even after leaving with Back", async ({
  page,
}) => {
  await openAdd(page);
  await type(page, "60");
  await categories(page).getByRole("button").first().click();

  // The save is a POST to the page itself.
  let held: (() => void) | null = null;
  let wait = false;
  await page.route("**/home", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    if (wait) await new Promise<void>((resolve) => (held = resolve));
    await route.abort();
  });

  await page.getByRole("button", { name: /^Save ₹60/ }).click();
  await expect(status(page)).toHaveText("Not saved. Your entry is still here.");
  await expect(amount(page)).toHaveValue("60");

  wait = true;
  await page.getByRole("button", { name: /^Save ₹60/ }).click();
  await expect.poll(() => held !== null).toBe(true);
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  held!();
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(amount(page)).toHaveValue("60");
});

test("Save & new past a budget says so, with one Undo", async ({ page }) => {
  await openAdd(page);
  await type(page, "900000");
  await categories(page).getByRole("button", { name: "Food" }).click();
  await saveNew(page).click();
  await expect(status(page)).toContainText("Saved ₹9,00,000");
  await expect(
    page.locator("[data-sonner-toast]").getByText(/^Saved ₹/),
  ).toBeVisible();

  const undo = page.getByRole("button", { name: /^Undo/ });
  const count = await undo.count();
  await undo.first().click();
  await expect(amount(page)).toHaveValue("900000");
  expect(count).toBe(1);
});

test("a known note picks its category, until one is picked by hand", async ({
  page,
}) => {
  const note = `Zq${Date.now()} petrol`;
  await openAdd(page);
  await type(page, "20");
  await sheet(page).getByLabel("Note", { exact: true }).fill(note);
  await categories(page).getByRole("button").nth(2).click();
  const name = (
    await categories(page).locator('[aria-pressed="true"]').innerText()
  ).trim();
  await page.getByRole("button", { name: `Save ₹20 to ${name}` }).click();
  await expect(sheet(page)).toBeHidden();

  await page.reload();
  await openAdd(page);
  await type(page, "30");
  const field = sheet(page).getByLabel("Note", { exact: true });
  await field.fill(note.slice(0, 8));
  await expect(
    page.getByRole("button", { name: `Save ₹30 to ${name}` }),
  ).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Earlier notes" }).getByText(note),
  ).toBeVisible();

  // The keyboard's Done puts the suggestions away.
  await field.press("Enter");
  await expect(page.getByRole("group", { name: "Earlier notes" })).toBeHidden();

  // Picked by hand, another note does not move it.
  await categories(page).getByRole("button").first().click();
  await field.fill(note);
  await field.press("Enter");
  await expect(categories(page).getByRole("button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await sheet(page).getByRole("button", { name: "Cancel" }).click();

  // Tidy up: the record this made.
  await page.goto("/records");
  await page.getByText(note).first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByText(note)).toHaveCount(0);
});

for (const [width, height] of [
  [360, 640],
  [411, 709],
  [316, 545],
  [740, 360],
] as const) {
  test(`fits ${width} by ${height}, with the largest amount typed`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openAdd(page);
    await expect(
      page.getByRole("button", { name: "Enter an amount" }),
    ).toBeInViewport({ ratio: 1 });
    await type(page, "99999999.99");
    await categories(page).getByRole("button").nth(1).click();
    await expect(page.getByRole("button", { name: /^Save ₹/ })).toBeInViewport({
      ratio: 1,
    });

    const cut = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]')!;
      const wide = (node: Element) => node.scrollWidth > node.clientWidth + 1;
      return {
        amount: [...dialog.querySelectorAll("label p")].some(wide),
        types: [...dialog.querySelectorAll('[role="radio"]')].some(wide),
        // The account's name may be cut; the other two are the app's words.
        row: [
          ...dialog.querySelectorAll(
            "#occurred-at span, button[aria-label^=Details] span",
          ),
        ].some(wide),
        page: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(cut).toEqual({
      amount: false,
      types: false,
      row: false,
      page: false,
    });
  });
}
