import { expect, type Page, type Route, test } from "@playwright/test";

import { demoClient } from "./cleanup";
import { signIn } from "./sign-in";
import { expectTheme, showTheme } from "./theme";
import { violationsOn } from "./violations";

/*
 * Adding a bill to a group: the screen Add Record is on, with the people
 * where the categories were. Each test makes its own group; all are deleted
 * at the end.
 */
const GROUP = `E2E Bill ${Date.now().toString(36).slice(-5)}`;

test.use({ viewport: { width: 360, height: 640 } });

test.afterAll(async () => {
  const demo = await demoClient();
  const { data, error } = await demo
    .from("split_groups")
    .select("id")
    .like("name", `${GROUP}%`);
  if (error) throw new Error(`group cleanup: ${error.message}`);
  for (const { id } of data) {
    const gone = await demo.rpc("delete_split_group", { p_group: id });
    if (gone.error) throw new Error(`group cleanup: ${gone.error.message}`);
  }
});

async function makeGroup(name: string, names: string[]) {
  const demo = await demoClient();
  const { data, error } = await demo.rpc("create_split_group", {
    p_name: `${GROUP} ${name}`,
    p_my_name: "Demo",
    p_names: names,
  });
  if (error) throw new Error(error.message);
  return { demo, groupId: data };
}

const screen = (page: Page) => page.getByRole("dialog", { name: "Add a bill" });
/** Nothing is saved while this is on. */
const offline = (route: Route) =>
  route.request().method() === "POST" ? route.abort() : route.continue();
const who = (page: Page) =>
  screen(page).getByRole("group", { name: "Who it was for" });

async function openBill(page: Page) {
  await page.getByRole("button", { name: "Add bill" }).first().click();
  await expect(screen(page)).toBeVisible();
}

async function press(page: Page, digits: string) {
  const keys = page.getByRole("group", { name: "Keypad" });
  for (const digit of digits) {
    await keys
      .getByRole("button", {
        name: digit === "." ? "Decimal point" : digit,
        exact: true,
      })
      .click();
  }
}

/** Out of your own records, so a test needs no category. */
async function leaveOut(page: Page) {
  await screen(page)
    .getByRole("button", { name: /Your share, from/ })
    .click();
  const records = page.getByRole("dialog", { name: "In your records" });
  await records.getByLabel("Paid from").click();
  await page.getByRole("option", { name: "Leave out of my records" }).click();
  await expect(
    records.getByText("Only the group will see this bill"),
  ).toBeVisible();
  await records.getByRole("button", { name: "Done", exact: true }).click();
  await expect(records).toBeHidden();
}

async function sharesOf(
  demo: Awaited<ReturnType<typeof demoClient>>,
  groupId: string,
  note: string,
) {
  const { data, error } = await demo
    .from("split_bills")
    .select(
      "split, shares:split_shares(amount, parts, filled, member:split_members(name))",
    )
    .eq("group_id", groupId)
    .eq("note", note)
    .single();
  if (error) throw new Error(error.message);
  return {
    split: data.split,
    shares: Object.fromEntries(
      data.shares.map((share) => [
        [share.member].flat()[0]!.name,
        [share.amount, share.parts, share.filled],
      ]),
    ),
  };
}

test("a bill is an amount and a name, and a tap leaves somebody out", async ({
  page,
}) => {
  const { demo, groupId } = await makeGroup("four", ["Asha", "Ben", "Chitra"]);
  await signIn(page, `/groups/${groupId}`);
  await openBill(page);

  // Nothing typed: Save says what is missing.
  await expect(
    screen(page).getByRole("button", { name: "Enter an amount" }),
  ).toBeInViewport({ ratio: 1 });
  await press(page, "900");
  await expect(screen(page).getByText("₹675 owed to you")).toBeVisible();
  await who(page)
    .getByRole("button", { name: /^Chitra/ })
    .click();
  await expect(
    who(page).getByRole("button", { name: "Chitra Out" }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    who(page).getByRole("button", { name: "Asha ₹300" }),
  ).toBeVisible();
  await expect(screen(page).getByText("₹600 owed to you")).toBeVisible();
  expect(await violationsOn(page), "the bill screen").toEqual([]);

  // Save & new keeps who it was for, says so, and Undo gives it back.
  await screen(page)
    .getByRole("button", { name: "Say what it was for" })
    .click();
  await expect(screen(page).getByLabel("What for")).toBeFocused();
  await screen(page).getByLabel("What for").fill("Cab");
  await leaveOut(page);
  await screen(page)
    .getByRole("button", { name: /Save & new/ })
    .click();
  await expect(screen(page).getByText("Saved Cab")).toBeVisible();
  await expect(
    who(page).getByRole("button", { name: "Chitra Out" }),
  ).toBeVisible();
  // An Undo that did not get through can be pressed again.
  await page.route("**/groups/**", offline);
  await screen(page).getByRole("button", { name: "Undo: Saved Cab" }).click();
  await expect(screen(page).getByText(/^Could not undo/)).toBeVisible();
  await page.unroute("**/groups/**", offline);
  await screen(page)
    .getByRole("button", { name: /^Undo: Could not/ })
    .click();
  await expect(screen(page).getByLabel("What for")).toHaveValue("Cab");
  await expect
    .poll(async () => {
      const { data } = await demo
        .from("split_bills")
        .select("id")
        .eq("group_id", groupId);
      return data?.length;
    })
    .toBe(0);

  // Somebody else paid it.
  await screen(page).getByRole("button", { name: "You paid" }).click();
  await page
    .getByRole("dialog", { name: "Who paid" })
    .getByRole("button", { name: "Asha" })
    .click();
  await expect(screen(page).getByText("You owe ₹300")).toBeVisible();
  await screen(page).getByRole("button", { name: "Add bill" }).click();
  await expect(page.getByText("Cab added")).toBeVisible();
  await expect(screen(page)).toBeHidden();
  const saved = await sharesOf(demo, groupId, "Cab");
  expect(saved.split).toBe("equal");
  expect(Object.keys(saved.shares).sort()).toEqual(["Asha", "Ben", "Demo"]);
});

test("an uneven split opens again the way it was made", async ({ page }) => {
  const { demo, groupId } = await makeGroup("uneven", ["Asha", "Ben"]);
  await signIn(page, `/groups/${groupId}`);
  await openBill(page);
  await press(page, "1000");
  await screen(page).getByLabel("What for").fill("Boat");
  await leaveOut(page);

  // Only who differs is typed.
  await screen(page).getByRole("button", { name: "Equally" }).click();
  const split = page.getByRole("dialog", { name: "How to split it" });
  await split.getByRole("radio", { name: "Amount" }).click();
  await split.getByLabel("Asha, amount").fill("1200");
  await expect(split.getByText("₹200 too much")).toBeVisible();
  await split.getByLabel("Asha, amount").fill("400");
  await expect(split.getByText("Adds up to ₹1,000")).toBeVisible();
  await expect(split.getByLabel("Ben, amount")).toHaveAttribute(
    "placeholder",
    "300.00",
  );
  expect(await violationsOn(page), "the split").toEqual([]);
  // The pad is up over the sheet's own Done: its Done puts it away.
  await page
    .getByRole("group", { name: "Keypad" })
    .getByRole("button", { name: "Done" })
    .click();
  await split.getByRole("button", { name: "Done", exact: true }).click();
  await screen(page).getByRole("button", { name: "Add bill" }).click();
  await expect(page.getByText("Boat added")).toBeVisible();
  await expect(screen(page)).toBeHidden();
  expect(await sharesOf(demo, groupId, "Boat")).toEqual({
    split: "exact",
    shares: {
      Asha: [40000, null, false],
      Ben: [30000, null, true],
      Demo: [30000, null, true],
    },
  });

  // Changed: Asha's is still the typed one, and it becomes two shares.
  await page.getByRole("listitem").filter({ hasText: "Boat" }).first().click();
  await page
    .getByRole("dialog", { name: "Boat" })
    .getByRole("button", { name: "Edit" })
    .click();
  const edit = page.getByRole("dialog", { name: "Change the bill" });
  await edit.getByRole("button", { name: "By amount" }).click();
  await expect(split.getByLabel("Asha, amount")).toHaveValue("400");
  await expect(split.getByLabel("Ben, amount")).toHaveValue("");
  await split.getByRole("radio", { name: "Shares" }).click();
  await split.getByRole("button", { name: "One more: Asha, shares" }).click();
  await expect(split.getByText("₹500")).toBeVisible();
  await split.getByRole("button", { name: "Done", exact: true }).click();
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Boat changed")).toBeVisible();
  expect((await sharesOf(demo, groupId, "Boat")).shares).toEqual({
    Asha: [50000, 2, false],
    Ben: [25000, 1, false],
    Demo: [25000, 1, false],
  });
});

test("closing keeps the bill, and Resume brings it back from anywhere", async ({
  page,
}) => {
  const { groupId } = await makeGroup("kept", ["Asha"]);
  await signIn(page, `/groups/${groupId}`);
  await openBill(page);
  // Untouched, there is nothing to keep.
  await page.goBack();
  await expect(screen(page)).toBeHidden();
  await expect(page.getByText("Your bill is kept")).toHaveCount(0);

  await openBill(page);
  await press(page, "250.50");
  await screen(page).getByRole("button", { name: "You paid" }).click();
  await expect(page.getByRole("dialog", { name: "Who paid" })).toBeVisible();
  // Back closes the panel, then the screen, and never leaves the group.
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "Who paid" })).toBeHidden();
  await expect(screen(page)).toBeVisible();
  await page.goBack();
  await expect(screen(page)).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));

  await page.getByRole("link", { name: "Home" }).first().click();
  await expect(page).toHaveURL(/\/home/);
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(screen(page).getByLabel("Amount")).toHaveValue("250.50");

  // Left and come back to, the group's new screen takes it too.
  await page.goBack();
  await expect(screen(page)).toBeHidden();
  await page.getByRole("link", { name: "Home" }).first().click();
  await expect(page).toHaveURL(/\/home/);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(screen(page).getByLabel("Amount")).toHaveValue("250.50");

  // No signal: it says so, and nothing typed is lost.
  await screen(page).getByLabel("What for").fill("Tea");
  await leaveOut(page);
  await page.route("**/groups/**", offline);
  await screen(page).getByRole("button", { name: "Add bill" }).click();
  await expect(
    screen(page).getByText("Not saved. Check your connection"),
  ).toBeVisible();
  await page.unroute("**/groups/**");
  await screen(page).getByRole("button", { name: "Add bill" }).click();
  await expect(page.getByText("Tea added")).toBeVisible();
});

test("a bill undone and saved again as it was is added", async ({ page }) => {
  const { demo, groupId } = await makeGroup("again", ["Asha"]);
  await signIn(page, `/groups/${groupId}`);
  await openBill(page);
  await press(page, "300");
  await screen(page).getByLabel("What for").fill("Cab");
  await leaveOut(page);
  await screen(page)
    .getByRole("button", { name: /Save & new/ })
    .click();
  await screen(page).getByRole("button", { name: "Undo: Saved Cab" }).click();
  await expect(screen(page).getByLabel("What for")).toHaveValue("Cab");
  // The group has heard that the first one is gone.
  await screen(page).getByRole("button", { name: "Add bill" }).click();
  await expect(screen(page)).toBeHidden();
  expect((await sharesOf(demo, groupId, "Cab")).split).toBe("equal");
});

test("an Undo that answers late leaves the next bill alone", async ({
  page,
}) => {
  const { groupId } = await makeGroup("late", ["Asha"]);
  await signIn(page, `/groups/${groupId}`);
  await openBill(page);
  await press(page, "300");
  await screen(page).getByLabel("What for").fill("Cab");
  await leaveOut(page);
  await screen(page)
    .getByRole("button", { name: /Save & new/ })
    .click();
  await expect(screen(page).getByText("Saved Cab")).toBeVisible();

  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/groups/**", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  await screen(page).getByRole("button", { name: "Undo: Saved Cab" }).click();
  await screen(page).getByRole("button", { name: "Cancel" }).click();
  await expect(screen(page)).toBeHidden();
  await openBill(page);
  answer();
  // The bill is gone from the group, and the new screen is still empty.
  await expect(page.locator("main").getByText("No bills yet")).toBeAttached();
  await expect(screen(page).getByLabel("Amount")).toHaveValue("");
  await expect(screen(page).getByLabel("What for")).toHaveValue("");
});

test("fifteen people fit on a small phone", async ({ page }) => {
  const names = [
    "Asha",
    "Anil",
    "Arjun",
    "Bhavna",
    "Dev",
    "Farah",
    "Ishan",
    "Kabir",
    "Karan",
    "Meera",
    "Neha",
    "Ravi",
    "Sana",
    "Zoya",
  ];
  const { demo, groupId } = await makeGroup("big", names);
  await signIn(page, `/groups/${groupId}`);
  await openBill(page);
  await press(page, "9000");
  await expect(
    screen(page).getByRole("button", { name: /^All 15 people ₹600 each/ }),
  ).toBeInViewport({ ratio: 1 });
  await screen(page)
    .getByRole("button", { name: /^All 15 people/ })
    .click();
  const people = page.getByRole("dialog", { name: "Who was it for" });
  for (const name of ["Zoya", "Neha", "Ravi"]) {
    const person = people.getByRole("button", { name: new RegExp(`^${name}`) });
    // All of them without scrolling.
    await expect(person).toBeInViewport({ ratio: 1 });
    await person.click();
  }
  await expect(people.getByText("12 of 15 people")).toBeVisible();
  expect(await violationsOn(page), "who it was for").toEqual([]);
  await people.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    screen(page).getByRole("button", { name: /^12 of 15 people ₹750 each/ }),
  ).toBeVisible();
  await screen(page).getByLabel("What for").fill("Dinner");
  await leaveOut(page);

  for (const theme of ["light", "dark"] as const) {
    await showTheme(page, theme);
    await expectTheme(page, theme);
    expect(await violationsOn(page), `in ${theme} mode`).toEqual([]);
  }
  await screen(page).getByRole("button", { name: "Add bill" }).click();
  await expect(page.getByText("Dinner added")).toBeVisible();
  const saved = await sharesOf(demo, groupId, "Dinner");
  expect(Object.keys(saved.shares)).toHaveLength(12);
});

for (const [people, width, height] of [
  [3, 360, 640],
  [6, 360, 640],
  [15, 360, 640],
  [6, 316, 545],
  [6, 740, 360],
  [3, 411, 823],
  [6, 411, 709],
  [6, 411, 823],
  [3, 1366, 768],
  [6, 1366, 768],
] as const) {
  test(`${people} people fit ${width} by ${height}, with the largest amount`, async ({
    page,
  }) => {
    const names = Array.from(
      { length: people - 1 },
      (_, index) => `Venkatesh ${index + 1}`,
    );
    const { groupId } = await makeGroup(`${people} ${width}`, names);
    await page.setViewportSize({ width, height });
    await signIn(page, `/groups/${groupId}`);
    await openBill(page);
    await screen(page).getByLabel("Amount").fill("99999999.99");
    const save = screen(page).getByRole("button", {
      name: "Say what it was for",
    });
    await expect(save).toBeInViewport({ ratio: 1 });
    const spills = () =>
      page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]')!;
        const body = dialog.querySelector(".overscroll-contain")!;
        return {
          page: document.documentElement.scrollWidth > window.innerWidth,
          amount: [...dialog.querySelectorAll("label p")].some(
            (node) => node.scrollWidth > node.clientWidth + 1,
          ),
          // The middle never needs a scroll at the size phones start from.
          body: body.scrollHeight > body.clientHeight + 1,
        };
      });
    // Once the sizes that ease in have settled.
    await expect
      .poll(spills)
      .toEqual({ page: false, amount: false, body: false });
  });
}
