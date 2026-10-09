const puppeteer = require("puppeteer-core");

const APP = process.env.APP_URL || "http://web:3000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "ztzwashere@ztz0.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ztzwashere";

const LAUNCH_ARGS = [
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-dev-shm-usage",
  "--ignore-certificate-errors",
  "--disable-background-timer-throttling",
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
];

let browser = null;
let page = null;

async function initBrowser() {
  console.log("Initializing browser...");

  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH,
    headless: true,
    args: LAUNCH_ARGS,
  });

  page = await browser.newPage();
}

async function login() {
  console.log("Logging in...");

  await page.goto(`${APP}/dashboard/login`, {
    waitUntil: "domcontentloaded",
    timeout: 16000,
  });

  await page.waitForSelector("#email", { timeout: 10000 });
  await page.$eval("#email", (el) => (el.value = ""));
  await page.$eval("#password", (el) => (el.value = ""));

  await page.type("#email", ADMIN_EMAIL);
  await page.type("#password", ADMIN_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForFunction(
    () => location.pathname.includes("/dashboard/admin"),
    { timeout: 16000 },
  );

  console.log("Logged in successfully");
}

async function restartBrowser() {
  console.log("Restarting browser...");

  try {
    if (browser) await browser.close();
  } catch {}

  browser = null;
  page = null;

  await initBrowser();
  await login();
}

async function reviewTickets() {
  console.log("Checking for new tickets...");

  await page.goto(`${APP}/dashboard/admin`, {
    waitUntil: "domcontentloaded",
    timeout: 16000,
  });

  const authed = await page.evaluate(async () => {
    const r = await fetch("/api/admin/tickets", { credentials: "same-origin" });
    return r.ok;
  });
  if (!authed) {
    throw new Error("Admin session expired");
  }

  await page.waitForSelector(".ticket", { timeout: 5000 }).catch(() => {});

  const pending = await page.$$eval(
    '.ticket[data-status="PENDING"]',
    (cards) => cards.length,
  );
  console.log(`Found ${pending} pending ticket(s)`);

  if (pending > 0) {
    await new Promise((resolve) => setTimeout(resolve, 3000));

    const reviewed = await page.evaluate(() => {
      let count = 0;
      for (const card of document.querySelectorAll(
        '.ticket[data-status="PENDING"]',
      )) {
        const button = card.querySelector(".btn-in-review");
        if (button) {
          button.click();
          count++;
        }
      }

      return count;
    });

    console.log(`Reviewed ${reviewed} pending ticket(s)`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

async function main() {
  await initBrowser();
  await login();

  while (true) {
    try {
      await reviewTickets();
    } catch (error) {
      console.error("Error in review cycle:", error.message);

      try {
        await restartBrowser();
      } catch (restartError) {
        console.error("Browser restart failed:", restartError.message);
        process.exit(1);
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 10000));
  }
}

process.on("SIGINT", async () => {
  console.log("Shutting down...");

  try {
    if (browser) {
      await browser.close();
    }
  } catch {}

  process.exit(0);
});

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
