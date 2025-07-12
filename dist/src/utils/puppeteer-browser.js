import puppeteer from "puppeteer";
// Puppeteer singleton browser instance
let _puppeteerBrowser = null;
export async function getPuppeteerBrowser() {
    if (_puppeteerBrowser &&
        _puppeteerBrowser.process() &&
        !_puppeteerBrowser.process()?.killed) {
        return _puppeteerBrowser;
    }
    const isProduction = process.env.NODE_ENV === "production";
    const launchOptions = isProduction
        ? {
            headless: true,
            args: [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--single-process",
                "--no-zygote",
            ], // Required for Render.com
        }
        : {
            headless: true,
        };
    _puppeteerBrowser = await puppeteer.launch(launchOptions);
    return _puppeteerBrowser;
}
//# sourceMappingURL=puppeteer-browser.js.map