const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  await page.goto('http://localhost:5174', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000); // Let animations settle
  
  await page.screenshot({ path: '/Users/soorya/.gemini/antigravity/brain/5a362127-d4d5-4ee5-9345-58ad5492ff44/landing_screenshot.png', fullPage: true });

  await page.goto('http://localhost:5174/dashboard', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000); // Let map load
  
  await page.screenshot({ path: '/Users/soorya/.gemini/antigravity/brain/5a362127-d4d5-4ee5-9345-58ad5492ff44/dashboard_screenshot.png', fullPage: true });

  await browser.close();
})();
