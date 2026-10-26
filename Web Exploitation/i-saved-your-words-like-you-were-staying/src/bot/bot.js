import express from "express";
import puppeteer from "puppeteer-core";

import { makeRateLimiter } from "./limits.js";

const APP = process.env.APP_URL || "http://backend:3000";
const APP_ORIGIN = new URL(APP).origin;
const PORT = parseInt(process.env.PORT || "3001", 10);
const BOT_TOKEN = process.env.BOT_TOKEN || "ztzwashere";

const app = express();
app.use(express.json());

const takeToken = makeRateLimiter({ max: 128, windowMs: 60000 });

app.use("/estimate", (req, res, next) => {
  const b = req.body || {};
  const key = b.userKey || b.userToken;
  if (!takeToken(key)) {
    return res.status(429).json({ error: "rate limited" });
  }

  next();
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let browserInstance = null;

function getBrowser() {
  if (browserInstance) {
    return browserInstance;
  }

  browserInstance = puppeteer
    .launch({
      executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
      headless: "new",
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-gpu",
        "--ignore-certificate-errors",
        "--disable-web-security",
        "--no-zygote",
        "--disable-dev-shm-usage",
        "--disable-extensions",
        "--disable-background-networking",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
        "--mute-audio",
        "--no-first-run",
        "--js-flags=--max-old-space-size=96",
      ],
    })
    .then((browser) => {
      browser.on("disconnected", () => {
        browserInstance = null;
      });
      return browser;
    })
    .catch((err) => {
      browserInstance = null;
      throw err;
    });

  return browserInstance;
}

app.post("/estimate", async (req, res) => {
  const { noteId, dwellMs, userToken } = req.body || {};

  if (!noteId || !/^\d+$/.test(String(noteId))) {
    return res.status(422).json({ error: "Note ID required" });
  }

  if (!userToken) {
    return res.status(422).json({ error: "User token required" });
  }

  const dwell = Math.min(
    Math.max(Number.isFinite(Number(dwellMs)) ? Number(dwellMs) : 0, 0),
    30000,
  );

  let context;
  try {
    const browser = await getBrowser();
    context = await browser.createBrowserContext();
    const page = await context.newPage();

    await page.setViewport({ width: 1280, height: 900 });
    await page.setRequestInterception(true);

    page.on("request", (intercepted) => {
      const headers = { ...intercepted.headers() };
      if (new URL(intercepted.url()).origin === APP_ORIGIN) {
        headers["X-Bot-Token"] = BOT_TOKEN;
      }

      intercepted.continue({ headers });
    });

    await page.setCookie({
      name: "session",
      value: userToken,
      url: APP,
      httpOnly: true,
    });

    const url = `${APP}/notes/${noteId}`;

    await page.goto(url, { waitUntil: "networkidle2", timeout: 16000 });

    await sleep(256);
    await sleep(dwell);

    const review = await page.evaluate(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const doc = document.scrollingElement;
      for (let y = 0; y <= doc.scrollHeight; y += 256) {
        doc.scrollTop = y;
        await sleep(32);
      }

      let overflowBlocks = 0;
      for (const el of document.querySelectorAll("pre, table, #graph")) {
        if (el.scrollWidth > el.clientWidth + 1) {
          overflowBlocks += 1;
          el.scrollLeft = el.scrollWidth;
          await sleep(16);
        }
      }

      const sections = document.querySelectorAll(
        ".markdown-body h2, .markdown-body h3, .markdown-body h4, .markdown-body p, .markdown-body pre",
      ).length;
      return { sections, overflowBlocks };
    });

    await sleep(256);

    return res.json({
      ok: true,
      noteId,
      sections: review.sections,
      overflowBlocks: review.overflowBlocks,
    });
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    return res.status(500).json({ error: msg });
  } finally {
    await context?.close().catch(() => {});
  }
});

app.get("/healthz", (_req, res) => res.json({ ok: true }));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Bot listening on :${PORT}`);
});
