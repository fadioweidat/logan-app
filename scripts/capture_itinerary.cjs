const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const OUT = path.join(__dirname, "screenshots");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const page = await ctx.newPage();

  await page.goto("http://localhost:3000", { waitUntil: "networkidle", timeout: 15000 });
  await page.locator('text=Autista (Mobile)').first().click();
  await page.locator('input[placeholder*="username" i]').first().fill("fadi");
  await page.locator('input[placeholder*="cifre" i]').first().fill("12345");
  await page.locator('button:has-text("Accedi")').first().click();
  await page.waitForTimeout(3000);

  // Full-page scroll to see all itinerary rows
  await page.screenshot({ path: path.join(OUT, "10_itinerary_full.png"), fullPage: true });
  console.log("SCREENSHOT: 10_itinerary_full.png (fullPage)");

  // Go to Mappa — wait 22s for 3-stop sequential geocoding (4 attempts×1.1s×3 stops ≈ 16s)
  const mappaBtn = page.locator('button:has-text("Mappa")').first();
  if (await mappaBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await mappaBtn.click();
    await page.waitForTimeout(22000);
    await page.screenshot({ path: path.join(OUT, "11_mappa_after_geocoding.png") });
    console.log("SCREENSHOT: 11_mappa_after_geocoding.png");
  }

  await browser.close();
})().catch(e => { console.error("FATAL:", e.message); process.exit(1); });
