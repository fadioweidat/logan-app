const { chromium } = require("playwright");
const path = require("path");
const OUT = path.join(__dirname, "screenshots");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();

  const logs = [];
  page.on("console", msg => {
    const t = msg.text();
    if (t.includes("[admin-map]") || t.includes("[driver-selected]") || t.includes("[giro-match]")) {
      logs.push(t);
      console.log("BROWSER:", t);
    }
  });

  // Login as ufficio
  await page.goto("http://localhost:3000", { waitUntil: "networkidle", timeout: 15000 });
  await page.locator('text=Ufficio (Desktop)').first().click();
  await page.waitForTimeout(300);
  await page.locator('input[type="email"], input[placeholder*="email" i]').first().fill("fenice@logistica.it");
  await page.locator('input[type="password"]').first().fill("fenice123");
  await page.locator('button:has-text("Accedi")').first().click();
  await page.waitForTimeout(4000); // wait for dashboard + /api/ufficio/reports

  await page.screenshot({ path: path.join(OUT, "15_admin_before_click.png") });
  console.log("SCREENSHOT: 15_admin_before_click.png");

  // Click Fadi chip specifically inside the MAPPA ADMIN section (not table cells)
  // The chip is a button inside the right-hand map panel
  const fadiBtn = page.locator('button:has-text("Fadi")').first();
  const btnCount = await page.locator('button:has-text("Fadi")').count();
  console.log(`Found ${btnCount} button(s) with text "Fadi"`);
  for (let i = 0; i < btnCount; i++) {
    const txt = await page.locator('button:has-text("Fadi")').nth(i).innerText();
    console.log(`  btn[${i}]: "${txt.trim()}"`);
  }
  if (await fadiBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await fadiBtn.click();
    console.log("CLICKED: Fadi chip button");
    await page.waitForTimeout(3500);
  } else {
    console.log("ERROR: Fadi chip button not found");
  }

  await page.screenshot({ path: path.join(OUT, "16_admin_after_click.png") });
  console.log("SCREENSHOT: 16_admin_after_click.png");

  // Get map section text
  const mapSection = page.locator('.xl\\:col-span-4').first();
  const mapText = await mapSection.innerText().catch(() => "(err)");
  console.log("MAP SECTION TEXT:", mapText.replace(/\n/g, " | ").substring(0, 300));

  // Count Leaflet markers in admin map
  const markerCount = await page.evaluate(() => document.querySelectorAll('.leaflet-marker-icon').length);
  console.log(`ADMIN MAP MARKERS: ${markerCount}`);

  console.log("=== ALL LOGS CAPTURED ===");
  logs.forEach(l => console.log(" ", l));

  await browser.close();
})().catch(e => { console.error("FATAL:", e.message); process.exit(1); });
