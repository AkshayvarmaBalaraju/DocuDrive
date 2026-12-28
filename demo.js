const { chromium } = require("playwright-core");
const fs = require("node:fs/promises");
const connect = require("./db");
const createApp = require("./server");
const PDF = require("pdfkit");
async function demo() {
  const folder = await fs.mkdtemp("demo-pdf-");
  const { db, close } = await connect(true);
  const server = createApp(db, folder).listen(0, "127.0.0.1");
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.BROWSER_CHANNEL || "chrome",
    });
    const page = await browser.newPage({
      viewport: { width: 1400, height: 920 },
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => console.error(e));
    await page.goto("http://127.0.0.1:" + server.address().port);
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).last().click();
    await click("Create an account");
    for (const [key, value] of Object.entries({
      name: "Ananya Rao",
      email: "demo@example.test",
      roll: "CS042",
      branch: "Computer Science",
      password: "demo-example",
      repeat: "demo-example",
    }))
      await page.fill("[name=" + key + "]", value);
    await click("Create Account");
    await page.getByText("Overview", { exact: true }).first().waitFor();
    const pdf = new PDF(),
      chunks = [];
    pdf.on("data", (buf) => chunks.push(buf));
    pdf
      .text("Data Structures Exam 12/01/2027 at 10:00 AM")
      .moveDown()
      .text("Lab assignment due 18 January 2027")
      .moveDown()
      .text("Project submission 23 January 2027");
    pdf.end();
    await require("node:events").once(pdf, "end");
    await click("Upload PDF");
    await page
      .locator("input[type=file]")
      .setInputFiles({
        name: "January circular.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.concat(chunks),
      });
    await click("Upload PDF");
    await page
      .getByText("Event Verification", { exact: true })
      .first()
      .waitFor();
    await fs.mkdir("screenshots", { recursive: true });
    await page.screenshot({ path: "screenshots/review.png" });
    await click("Confirm & Add");
    await page.getByText("Changes saved", { exact: true }).waitFor();
    await page
      .getByText("Changes saved", { exact: true })
      .waitFor({ state: "hidden" });
    const { events } = await (
      await page.request.get(
        "http://127.0.0.1:" + server.address().port + "/api/state",
      )
    ).json();
    require("node:assert/strict").equal(events.length, 3);
    await page.screenshot({ path: "screenshots/overview.png" });
    console.log("Browser signup, PDF upload and three confirmed events passed");
  } finally {
    await browser?.close();
    server.close();
    await close();
    await fs.rm(folder, { recursive: true, force: true });
  }
}
demo().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
