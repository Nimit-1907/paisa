import type { Browser, Page } from "@playwright/test";

/**
 * A receipt drawn for a test, laid out like a payment app's dark screen.
 * Every name and number is made up: no real receipt belongs in the repo.
 */
export async function drawReceipt(
  browser: Browser,
  {
    status = "Transaction Successful",
    when = "07:42 pm on 28 Nov 2026",
    label = "Paid to",
    account = "Debited from",
    name = "Asha Test Stores",
    amount = "₹450",
    /** What the account is printed as: digits behind a mask, or a name. */
    digits = "1234",
    bank = "",
  } = {},
): Promise<Buffer> {
  const header = /fail/i.test(status) ? "#a00014" : "#0f7d32";
  return draw(
    browser,
    `<body style="margin:0;background:#0c0c0c;color:#f2f2f2;font-family:sans-serif">
      <div style="background:${header};padding:52px 0 8px 62px;position:relative">
        <span style="position:absolute;left:18px;top:54px;font-size:20px">←</span>
        <b style="font-size:14px">${status}</b>
        <div style="font-size:11px">${when}</div>
      </div>
      <div style="background:#1b1b1b;margin:8px;padding:12px;font-size:13px">
        <b>${label}</b>
        <div style="display:flex;gap:12px;margin:12px 0">
          <div style="width:34px;height:34px;border-radius:50%;background:#28a7e8"></div>
          <div style="flex:1;font-size:14px">${name}
            <div style="font-size:12px;color:#bbb">asha@example</div></div>
          <b style="font-size:14px">${amount}</b>
        </div>
        <div style="font-size:11px;margin-top:20px">Transaction ID</div>
        <div>T2600000000000000000000</div>
        <div style="font-size:11px;margin-top:12px">${account}</div>
        <div style="display:flex;margin-top:6px;padding-left:46px;font-size:14px">
          <span style="flex:1">${bank || `XXXXXX${digits}`}</span><span>${amount}</span></div>
      </div>
    </body>`,
  );
}

/**
 * The other common layout: light, the amount large and centred, and a
 * phone's status bar whose battery figure is not an amount.
 */
export function drawCentredReceipt(browser: Browser): Promise<Buffer> {
  return draw(
    browser,
    `<body style="margin:0;background:#fff;color:#222;font-family:sans-serif;text-align:center">
      <div style="display:flex;justify-content:space-between;padding:8px 14px;font-size:14px">
        <span>9:41</span><span>83</span></div>
      <div style="font-size:18px;margin-top:70px">To Asha Test Stores</div>
      <div style="font-size:46px;margin:20px">₹12,500</div>
      <div style="font-size:15px">Completed</div>
      <div style="font-size:14px;margin:16px">28 Nov 2026, 7:42 pm</div>
      <div style="text-align:left;margin:20px;font-size:14px;line-height:1.8">
        Test Bank 1234<br>UPI transaction ID<br>600000000000<br>
        To: ASHA TEST STORES<br>From: DEMO PERSON</div>
    </body>`,
  );
}

async function draw(browser: Browser, html: string): Promise<Buffer> {
  const context = await browser.newContext({
    viewport: { width: 360, height: 780 },
    deviceScaleFactor: 3,
  });
  const page = await context.newPage();
  // Without this a phone lays the page out 980px wide and shrinks the text.
  await page.setContent(
    `<meta name="viewport" content="width=device-width">${html}`,
  );
  const picture = await page.screenshot();
  await context.close();
  return picture;
}

/** What the phone's share sheet does: a form post carrying the picture. */
export async function sharePicture(
  page: Page,
  picture: Buffer,
  type = "image/png",
) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.evaluate(
    ({ base64, type }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const files = new DataTransfer();
      files.items.add(new File([bytes], "receipt.png", { type }));
      const form = document.createElement("form");
      form.method = "post";
      form.action = "/share/receive";
      form.enctype = "multipart/form-data";
      const input = document.createElement("input");
      input.type = "file";
      input.name = "receipt";
      input.files = files.files;
      form.append(input);
      document.body.append(form);
      form.submit();
    },
    { base64: picture.toString("base64"), type },
  );
}
