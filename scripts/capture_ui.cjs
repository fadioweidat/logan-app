const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const OUT = path.join(__dirname, "screenshots");
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

const BASE = "http://localhost:3000";

async function shot(page, name) {
  const p = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: p, fullPage: false });
  console.log(`SCREENSHOT: ${p}`);
  return p;
}

(async () => {
  const browser = await chromium.launch({ headless: true });

  // ── AUTISTA FLOW (mobile viewport) ──────────────────────────────
  const ctxA = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const pageA = await ctxA.newPage();

  console.log("→ Loading app (autista)...");
  await pageA.goto(BASE, { waitUntil: "networkidle", timeout: 15000 });
  await shot(pageA, "01_login");

  // Autista tab — click to be sure it's selected
  await pageA.locator('text=Autista (Mobile)').first().click();
  await pageA.waitForTimeout(300);

  // Fill username
  await pageA.locator('input[placeholder*="username" i]').first().fill("fadi");

  // Fill PIN — placeholder is "Cinque cifre (es: 12345)"
  await pageA.locator('input[placeholder*="cifre" i]').first().fill("12345");
  await shot(pageA, "02_login_filled");

  // Submit
  await pageA.locator('button:has-text("Accedi")').first().click();
  await pageA.waitForTimeout(4000);
  await shot(pageA, "03_operativo_main");

  // Enumerate nav tabs
  try {
    const tabs = await pageA.locator('nav button, [role="tab"], button[class*="tab" i]').all();
    for (const t of tabs) {
      const txt = (await t.innerText()).trim();
      console.log(`  tab: "${txt}"`);
    }
  } catch (e) { console.log("  tab enum error:", e.message); }

  // Find and click Mappa tab
  const mappaBtn = pageA.locator('button:has-text("Mappa")').first();
  if (await mappaBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await mappaBtn.click();
    await pageA.waitForTimeout(2500);
    await shot(pageA, "04_mappa");
    // Back to Operativo
    const opBtn = pageA.locator('button:has-text("Operativo")').first();
    if (await opBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await opBtn.click();
      await pageA.waitForTimeout(500);
    }
  } else {
    console.log("  Mappa button not visible after login");
  }

  // Scroll to see itinerary cards
  await pageA.evaluate(() => window.scrollBy(0, 400));
  await pageA.waitForTimeout(400);
  await shot(pageA, "05_operativo_scrolled");

  // Scroll more to see scanner card
  await pageA.evaluate(() => window.scrollBy(0, 400));
  await pageA.waitForTimeout(300);
  await shot(pageA, "06_operativo_scanner");

  // ── UFFICIO / ADMIN FLOW (desktop viewport) ──────────────────────
  const ctxU = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const pageU = await ctxU.newPage();

  await pageU.goto(BASE, { waitUntil: "networkidle", timeout: 15000 });

  console.log("→ Clicking Ufficio (Desktop) tab...");
  await pageU.locator('text=Ufficio (Desktop)').first().click();
  await pageU.waitForTimeout(500);
  await shot(pageU, "07_admin_login");

  // Fill ufficio credentials
  try {
    await pageU.locator('input[type="email"], input[placeholder*="email" i]').first().fill("fenice@logistica.it");
  } catch (e) { console.log("  email field:", e.message); }
  try {
    await pageU.locator('input[type="password"], input[placeholder*="password" i]').first().fill("fenice123");
  } catch (e) { console.log("  password field:", e.message); }

  await pageU.locator('button:has-text("Accedi")').first().click();
  await pageU.waitForTimeout(4000);
  await shot(pageU, "08_admin_dashboard");

  // Scroll in admin
  await pageU.evaluate(() => window.scrollBy(0, 500));
  await pageU.waitForTimeout(400);
  await shot(pageU, "09_admin_scrolled");

  await browser.close();
  console.log("DONE — screenshots in", OUT);
})().catch((err) => {
  console.error("FATAL:", err.message);
  console.error(err.stack);
  process.exit(1);
});
