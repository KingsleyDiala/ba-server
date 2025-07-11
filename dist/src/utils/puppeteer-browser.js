import puppeteer from "puppeteer";
// Puppeteer singleton browser instance
let _puppeteerBrowser = null;
export async function getPuppeteerBrowser() {
    if (_puppeteerBrowser &&
        _puppeteerBrowser.process() &&
        !_puppeteerBrowser.process()?.killed) {
        return _puppeteerBrowser;
    }
    _puppeteerBrowser = await puppeteer.launch({
        headless: true,
        executablePath: process.env.PUPPETEER_EXECUTABLE_PATH ||
            "/opt/render/.cache/puppeteer/chrome/linux-138.0.7204.92/chrome",
        args: ["--no-sandbox", "--disable-setuid-sandbox"], // Required for Render
    });
    return _puppeteerBrowser;
}
//# sourceMappingURL=puppeteer-browser.js.map