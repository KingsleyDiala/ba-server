import puppeteer, { Browser } from "puppeteer";

// Puppeteer singleton browser instance
let _puppeteerBrowser: Browser | null = null;
export async function getPuppeteerBrowser(): Promise<Browser> {
  if (
    _puppeteerBrowser &&
    _puppeteerBrowser.process() &&
    !_puppeteerBrowser.process()?.killed
  ) {
    return _puppeteerBrowser;
  }
  _puppeteerBrowser = await puppeteer.launch({ headless: true });
  return _puppeteerBrowser;
}
