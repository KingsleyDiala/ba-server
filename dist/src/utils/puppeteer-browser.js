import puppeteer from "puppeteer";
// Puppeteer singleton browser instance
let _puppeteerBrowser = null;
export async function getPuppeteerBrowser() {
    if (_puppeteerBrowser &&
        _puppeteerBrowser.process() &&
        !_puppeteerBrowser.process()?.killed) {
        return _puppeteerBrowser;
    }
    _puppeteerBrowser = await puppeteer.launch({ headless: true });
    return _puppeteerBrowser;
}
//# sourceMappingURL=puppeteer-browser.js.map