const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage();

    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', error => console.log('PAGE ERROR:', error.message));
    page.on('requestfailed', request => console.log('REQUEST FAILED:', request.url(), request.failure().errorText));

    // Catch unhandled rejections
    await page.exposeFunction('logUnhandledRejection', (reason) => {
        console.log('UNHANDLED REJECTION:', reason);
    });
    await page.addInitScript(() => {
        window.addEventListener('unhandledrejection', event => {
            window.logUnhandledRejection(event.reason ? event.reason.toString() : 'Unknown rejection');
        });
    });

    console.log('Navigating to http://localhost:5174...');
    await page.goto('http://localhost:5174', { waitUntil: 'networkidle' });

    await new Promise(r => setTimeout(r, 2000));

    const bodyHTML = await page.evaluate(() => document.body.innerHTML);
    console.log('--- BODY HTML ---');
    console.log(bodyHTML);
    console.log('-----------------');

    await browser.close();
})();
