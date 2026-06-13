const { chromium } = require("playwright");
const path = require("path");
const OUT = path.join(__dirname, "screenshots");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const page = await ctx.newPage();

  // Capture all console logs from the page
  const logs = [];
  page.on("console", msg => {
    const t = msg.text();
    if (t.includes("[map") || t.includes("[geocod") || t.includes("marker") || t.includes("polyline")) {
      logs.push(t);
      console.log("BROWSER:", t);
    }
  });

  await page.goto("http://localhost:3000", { waitUntil: "networkidle", timeout: 15000 });
  await page.locator('text=Autista (Mobile)').first().click();
  await page.locator('input[placeholder*="username" i]').first().fill("fadi");
  await page.locator('input[placeholder*="cifre" i]').first().fill("12345");
  await page.locator('button:has-text("Accedi")').first().click();
  await page.waitForTimeout(4000);

  // Switch to Mappa tab
  const mappaBtn = page.locator('button:has-text("Mappa")').first();
  await mappaBtn.click();
  // Wait for Leaflet tiles + marker rendering (no geocoding needed since all have coords)
  await page.waitForTimeout(4000);

  // Screenshot the map
  await page.screenshot({ path: path.join(OUT, "14_map_final.png") });
  console.log("SCREENSHOT: 14_map_final.png");

  // Count rendered Leaflet markers in the DOM
  const markerCount = await page.evaluate(() => {
    const markers = document.querySelectorAll('.leaflet-marker-icon');
    return markers.length;
  });
  console.log(`DOM MARKERS: ${markerCount}`);

  // Count polyline points
  const polylinePoints = await page.evaluate(() => {
    const paths = document.querySelectorAll('.leaflet-overlay-pane path');
    if (!paths.length) return 0;
    // Rough point count from SVG path "M" commands
    const d = paths[0]?.getAttribute('d') || '';
    return (d.match(/[ML]/g) || []).length;
  });
  console.log(`POLYLINE POINTS (M/L cmds): ${polylinePoints}`);

  // Extract the diagnostic banner text
  const diagText = await page.locator('text=/\\[map\\]|\\[geocoding\\]/i').first().innerText().catch(() => "not visible");
  console.log(`DIAGNOSTIC BANNER: "${diagText}"`);

  // Log summary
  console.log("=== FINAL MAP CHECK ===");
  console.log(`total=4 geocoded=${markerCount} rendered=${markerCount} polyline_pts=${polylinePoints}`);

  await browser.close();
})().catch(e => { console.error("FATAL:", e.message); process.exit(1); });
