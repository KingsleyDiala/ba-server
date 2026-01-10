import puppeteer, { Browser } from "puppeteer";

// Puppeteer singleton browser instance
let _puppeteerBrowser: Browser | null = null;

/**
 * Check if the browser instance is still connected and usable
 */
function isBrowserConnected(browser: Browser | null): boolean {
  if (!browser) {
    return false;
  }

  try {
    // Check if process is alive
    const proc = browser.process();
    if (!proc || proc.killed) {
      return false;
    }

    // Check if browser is connected
    if (!browser.connected) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Get or create a Puppeteer browser instance.
 * Uses singleton pattern but recreates if the connection is lost.
 */
export async function getPuppeteerBrowser(): Promise<Browser> {
  // Check if existing browser is still usable
  if (isBrowserConnected(_puppeteerBrowser)) {
    return _puppeteerBrowser!;
  }

  // Clean up old browser if it exists but is disconnected
  if (_puppeteerBrowser) {
    try {
      await _puppeteerBrowser.close();
    } catch {
      // Ignore errors when closing stale browser
    }
    _puppeteerBrowser = null;
  }

  const isProduction = process.env.NODE_ENV === "production";
  const launchOptions = isProduction
    ? {
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--single-process", "--no-zygote"], // Required for Render.com
      }
    : {
        headless: true,
      };

  _puppeteerBrowser = await puppeteer.launch(launchOptions);

  // Set up disconnect handler to clear the reference
  _puppeteerBrowser.on("disconnected", () => {
    _puppeteerBrowser = null;
  });

  return _puppeteerBrowser;
}
