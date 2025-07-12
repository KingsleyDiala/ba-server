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
            executablePath: process.env.PUPPETEER_EXECUTABLE_PATH ||
                "/opt/render/.cache/puppeteer/chrome/linux-138.0.7204.92/chrome",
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