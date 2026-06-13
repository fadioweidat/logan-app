const { chromium } = require("playwright");
const path = require("path");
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
  await page.waitForTimeout(3500);

  // Find itinerary rows and log their text
  const rows = await page.locator('text=GRECO GOMME RACING SRL').all();
  console.log(`Found ${rows.length} GRECO GOMME rows`);
  for (let i = 0; i < rows.length; i++) {
    const parent = rows[i].locator("xpath=ancestor::div[contains(@class,'border')]").first();
    const text = await parent.innerText().catch(() => "(err)");
    console.log(`Row ${i+1}:`, text.replace(/\n/g, " | ").substring(0, 200));
  }

  // Get all itinerary row text content
  const allDdtTexts = await page.locator('text=#5.352').allInnerTexts();
  console.log("All #5.352 texts:", allDdtTexts);

  // Screenshot with clipped region showing only itinerary
  await page.screenshot({ path: path.join(OUT, "12_itinerary_clip.png"), clip: { x: 0, y: 650, width: 430, height: 280 } });
  console.log("SCREENSHOT: 12_itinerary_clip.png");

  // Scroll down within the page to reveal stops 3 and 4
  await page.evaluate(() => {
    const el = document.querySelector('[class*="space-y-2"]') || document.scrollingElement;
    if (el) el.scrollTop = 500;
    window.scrollY && window.scrollTo(0, 800);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, "13_itinerary_scrolled.png"), clip: { x: 0, y: 620, width: 430, height: 310 } });
  console.log("SCREENSHOT: 13_itinerary_scrolled.png");

  await browser.close();
})().catch(e => { console.error("FATAL:", e.message); process.exit(1); });
