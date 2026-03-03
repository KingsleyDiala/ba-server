/**
 * E2E Test: Instructor Creation — Verify availability matches company opening hours
 *
 * Run: cd ba-server && npx playwright test tests/e2e/instructor-creation-availability.e2e.test.ts
 */
import { test, expect, type Page } from "@playwright/test";

const BASE_URL = "http://localhost:3000";
const API_URL = "http://localhost:8000";
const TEST_EMAIL = "dialakingsley2@gmail.com";
const TEST_PASSWORD = "@nMeldung2022";

const now = Date.now();
const instructors = [
  {
    salutation: "Herr", // Hardcoded German regardless of locale
    first_name: "Maximilian",
    last_name: "Testfahrer",
    email: `testfahrer.max.${now}@test.de`,
    telephone: "01711234567",
    address: "Berliner Str. 10",
    postcode: "99086",
    city: "Erfurt",
    birthday: "06/15/1990",
  },
  {
    salutation: "Frau",
    first_name: "Sabine",
    last_name: "Prueferin",
    email: `prueferin.sabine.${now}@test.de`,
    telephone: "01769876543",
    address: "Hauptstr. 25",
    postcode: "99084",
    city: "Erfurt",
    birthday: "03/22/1985",
  },
];

// ---------- helpers ----------

async function login(page: Page) {
  await page.goto(`${BASE_URL}/auth/sign-in`);
  const emailInput = page.getByPlaceholder("Enter your email");
  await emailInput.waitFor({ state: "visible", timeout: 15000 });
  await emailInput.fill(TEST_EMAIL);
  await page.getByPlaceholder("Enter your password").fill(TEST_PASSWORD);
  await page.getByRole("button", { name: /Sign In/i }).click();
  await page.waitForURL((url) => !url.pathname.includes("sign-in"), { timeout: 20000 });
  await page.waitForTimeout(2000);
}

async function getAccessToken(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  return cookies.find((c) => c.name === "accessToken")?.value ?? "";
}

async function apiGet(request: any, path: string, token: string) {
  const resp = await request.get(`${API_URL}${path}`, {
    headers: { Cookie: `accessToken=${token}` },
  });
  return resp.json();
}

async function apiPost(request: any, path: string, token: string, body: any) {
  const resp = await request.post(`${API_URL}${path}`, {
    headers: { Cookie: `accessToken=${token}`, "Content-Type": "application/json" },
    data: body,
  });
  return resp.json();
}

async function ensureVehicleExists(request: any, token: string) {
  // Check if any vehicles exist
  const vehiclesResp = await apiGet(request, "/api/v1/fahrschule/vehicles", token);
  console.log(`  Vehicles API response keys: ${JSON.stringify(Object.keys(vehiclesResp || {}))}`);
  const vehicles = vehiclesResp?.data?.vehicles ?? vehiclesResp?.data ?? vehiclesResp;
  const vehicleList = Array.isArray(vehicles) ? vehicles : [];
  console.log(`  Vehicles count: ${vehicleList.length}`);
  if (vehicleList.length > 0) {
    console.log(`  Existing vehicle found: ${vehicleList[0].name} (${vehicleList[0].id})`);
    return;
  }
  // Create a test vehicle
  console.log("  Creating test vehicle...");
  const result = await apiPost(request, "/api/v1/fahrschule/vehicles", token, {
    name: `Test-Wagen-${Date.now()}`,
    license_plate: `EF-T${Math.floor(Math.random() * 9000) + 1000}`,
  });
  console.log(`  Vehicle creation response: ${JSON.stringify(result).substring(0, 200)}`);
}

async function createInstructor(page: Page, data: (typeof instructors)[0], idx: number) {
  console.log(`\n=== Instructor ${idx + 1}: ${data.first_name} ${data.last_name} ===`);

  await page.goto(`${BASE_URL}/fs-manager/instructors`, { timeout: 30000 });
  await page.waitForTimeout(3000);

  // Open creation modal — button text from screenshot: "+ Fahrlehrer anlegen"
  const createBtn = page.locator('button:has-text("Fahrlehrer anlegen")');
  await createBtn.waitFor({ state: "visible", timeout: 15000 });
  await createBtn.click();
  await page.waitForTimeout(2000);

  // ----- Step 1: Photo (skip) -----
  console.log("  [1/4] Photo — skip");
  // Button text in English UI: "Next"
  await page.getByRole("button", { name: /^Next/i }).click();
  await page.waitForTimeout(1500);

  // ----- Step 2: Personal -----
  console.log("  [2/4] Personal");

  // Salutation — HeroUI Select component (aria-label="salutation")
  const salutationTrigger = page.locator('[aria-label="salutation"]').first();
  if (await salutationTrigger.isVisible().catch(() => false)) {
    await salutationTrigger.click();
    await page.waitForTimeout(500);
    // Click option from listbox popover
    const salutationOpt = page.locator(`[role="option"]:has-text("${data.salutation}")`).first();
    if (await salutationOpt.isVisible().catch(() => false)) {
      await salutationOpt.click();
    }
    await page.waitForTimeout(300);
  }

  // Text fields using English placeholders
  await page.getByPlaceholder(/Enter first name/i).fill(data.first_name);
  await page.getByPlaceholder(/Enter last name/i).fill(data.last_name);
  await page.getByPlaceholder(/Enter email/i).fill(data.email);

  // Phone
  const tel = page.locator('input[type="tel"]').first();
  await tel.waitFor({ state: "visible", timeout: 5000 });
  await tel.fill(data.telephone);

  // Address (dismiss autocomplete popup)
  const addr = page.getByPlaceholder(/Enter address/i);
  if (await addr.isVisible().catch(() => false)) {
    await addr.fill(data.address);
    await page.waitForTimeout(800);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }

  // Postcode & City
  await page.getByPlaceholder(/Enter postal code/i).fill(data.postcode);
  await page.getByPlaceholder(/Enter city/i).fill(data.city);

  // Country — HeadlessUI Listbox (searchable MultiSelect)
  // Scroll down first so the Country field is visible
  await page.evaluate(() => {
    const modal = document.querySelector('[role="dialog"]');
    if (modal) modal.scrollTop = modal.scrollHeight;
  });
  await page.waitForTimeout(500);

  // Find the country trigger: the Listbox.Button near the "Country" label text
  // HeadlessUI Listbox.Button renders with aria-haspopup="listbox"
  const listboxButtons = page.locator('button[aria-haspopup="listbox"]');
  const listboxCount = await listboxButtons.count();
  console.log(`  Found ${listboxCount} listbox buttons`);

  // The country listbox button should be the one whose text includes "Select"
  for (let i = 0; i < listboxCount; i++) {
    const btn = listboxButtons.nth(i);
    const text = await btn.textContent().catch(() => "");
    console.log(`    listbox btn[${i}]: "${text?.trim().substring(0, 40)}"`);
  }

  // Click the Country listbox button (btn[5] = "Select")
  const countryBtn = listboxButtons.nth(listboxCount - 1);
  await countryBtn.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await countryBtn.click();
  await page.waitForTimeout(800);

  // Type "Deutschland" in the search input (placeholder "Search")
  const countrySearch = page.getByPlaceholder("Search").first();
  if (await countrySearch.isVisible().catch(() => false)) {
    await countrySearch.fill("Deutschland");
    await page.waitForTimeout(500);
  }

  // Use li[role="option"] to target HeadlessUI options (not Mapbox div[role="option"])
  const deOption = page.locator('li[role="option"]:has-text("Deutschland")').first();
  if (await deOption.isVisible().catch(() => false)) {
    await deOption.click();
    console.log("  Country: Deutschland selected!");
  } else {
    // Fallback: click first visible li[role="option"]
    const firstLiOpt = page.locator('li[role="option"]').first();
    if (await firstLiOpt.isVisible().catch(() => false)) {
      await firstLiOpt.click();
      console.log("  Country: first option selected!");
    }
  }
  await page.waitForTimeout(300);

  // Birthday — date input (already has a default date, clear & set new one)
  const dateInput = page.locator('input[placeholder*="elect date"], input[placeholder*="date"]').first();
  if (await dateInput.isVisible().catch(() => false)) {
    await dateInput.click();
    await dateInput.fill(data.birthday);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
  }

  await page.waitForTimeout(500);

  // Scroll down to make sure "Next" button is visible
  await page.evaluate(() => {
    const modal = document.querySelector('[role="dialog"]') || document.querySelector('.modal-content');
    if (modal) modal.scrollTop = modal.scrollHeight;
  });
  await page.waitForTimeout(300);

  await page.getByRole("button", { name: /^Next/i }).click();
  await page.waitForTimeout(2000);

  // ----- Step 3: Training -----
  console.log("  [3/4] Training");

  // License Classes — HeadlessUI Listbox (aria-haspopup="listbox")
  // Select class "B" (most common class with vehicles assigned)
  const classBtn = page.locator('button[aria-haspopup="listbox"]:has-text("License Classes")').first();
  if (await classBtn.isVisible().catch(() => false)) {
    await classBtn.click();
    await page.waitForTimeout(800);
    // Search for "B" in the search input
    const classSearch = page.getByPlaceholder("Search").first();
    if (await classSearch.isVisible().catch(() => false)) {
      await classSearch.fill("B");
      await page.waitForTimeout(500);
    }
    // Click "B" option (exact match — look for option with just "B" text)
    const classB = page.locator('li[role="option"]').filter({ hasText: /^B$/ }).first();
    if (await classB.isVisible().catch(() => false)) {
      await classB.click();
      console.log("  License class B selected!");
    } else {
      // Fallback: click first available option
      const firstOpt = page.locator('li[role="option"]').first();
      if (await firstOpt.isVisible().catch(() => false)) {
        const optText = await firstOpt.textContent();
        await firstOpt.click();
        console.log(`  License class selected (fallback): ${optText?.trim()}`);
      }
    }
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  } else {
    console.log("  WARNING: License Classes button not found");
  }

  // Vehicles — HeadlessUI Listbox (filtered by selected license classes)
  const vehicleBtn = page.locator('button[aria-haspopup="listbox"]:has-text("Vehicles")').first();
  if (await vehicleBtn.isVisible().catch(() => false)) {
    await vehicleBtn.click();
    await page.waitForTimeout(1000);
    // Select first available vehicle
    const vOpt = page.locator('li[role="option"]').first();
    if (await vOpt.isVisible().catch(() => false)) {
      const vName = await vOpt.textContent();
      await vOpt.click();
      console.log(`  Vehicle selected: ${vName?.trim()}`);
      await page.waitForTimeout(500);
      // Handle "Vehicle Already Assigned" confirmation modal
      const continueBtn = page.getByRole("button", { name: /Continue/i });
      if (await continueBtn.isVisible().catch(() => false)) {
        await continueBtn.click();
        console.log("  Confirmed vehicle assignment");
        await page.waitForTimeout(500);
      }
    } else {
      console.log("  No vehicle options found (may be filtered by class)");
    }
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  } else {
    console.log("  WARNING: Vehicles button not found");
  }

  await page.waitForTimeout(1000);

  // Wait for Next button to become enabled (form needs time to validate after selections)
  const nextBtn3 = page.getByRole("button", { name: /^Next/i });
  await nextBtn3.waitFor({ state: "visible", timeout: 10000 });
  // Wait until the button is enabled (poll)
  await page.waitForFunction(
    () => {
      const btn = document.querySelector('button:not([disabled])');
      return btn?.textContent?.includes('Next');
    },
    { timeout: 10000 }
  ).catch(() => console.log("  Warning: Next button may still be disabled"));
  await nextBtn3.click({ timeout: 15000 });
  console.log("  Training step completed!");
  await page.waitForTimeout(2000);

  // ----- Step 4: Review & Save -----
  console.log("  [4/4] Review & Save");

  // Intercept POST response
  const respPromise = page.waitForResponse(
    (r) =>
      r.url().includes("/instructors") &&
      r.request().method() === "POST" &&
      r.status() >= 200 &&
      r.status() < 300,
    { timeout: 20000 }
  );

  // Button text: "Save"
  const saveBtn = page.getByRole("button", { name: /^Save/i });
  await saveBtn.waitFor({ state: "visible", timeout: 10000 });
  await saveBtn.click();

  const resp = await respPromise;
  const body = await resp.json();
  const created = body?.data ?? body;
  console.log(`  => Created ID: ${created?.id}`);
  await page.waitForTimeout(3000);

  return created;
}

// ---------- test ----------

test.describe("Instructor Creation E2E", () => {
  test.setTimeout(180000);

  test("create 2 instructors — availability derived from company opening hours", async ({
    page,
    request,
  }) => {
    // 1. Login
    console.log("Logging in...");
    await login(page);
    console.log("Logged in.");

    const token = await getAccessToken(page);
    expect(token).toBeTruthy();

    // 2. Ensure a vehicle exists (required for instructor creation form)
    console.log("\nEnsuring vehicle exists...");
    await ensureVehicleExists(request, token);

    // 3. Fetch company settings
    console.log("\nFetching company settings...");
    const settingsBody = await apiGet(request, "/api/v1/fahrschule/company-settings", token);
    const settings = settingsBody?.data ?? settingsBody;
    const days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
    for (const d of days) {
      console.log(
        `  ${d}: ${settings?.[`${d}_is_open`] ? "OPEN" : "CLOSED"} ` +
          `${settings?.[`${d}_open_time`] || "-"} – ${settings?.[`${d}_close_time`] || "-"}`
      );
    }

    // 3. Create both instructors
    const created: any[] = [];
    for (let i = 0; i < instructors.length; i++) {
      const result = await createInstructor(page, instructors[i], i);
      expect(result).toBeTruthy();
      expect(result.id).toBeTruthy();
      created.push(result);
    }
    expect(created).toHaveLength(2);

    // 4. Verify availability
    console.log("\n=== Verifying availability ===");
    const dayEnum: Record<string, string> = {
      monday: "MONDAY", tuesday: "TUESDAY", wednesday: "WEDNESDAY",
      thursday: "THURSDAY", friday: "FRIDAY", saturday: "SATURDAY", sunday: "SUNDAY",
    };
    const fbStart = settings?.scheduling_default_start_time || "08:00";
    const fbEnd = settings?.scheduling_default_end_time || "16:30";

    for (const inst of created) {
      console.log(`\nInstructor: ${inst.first_name} ${inst.last_name} (${inst.id})`);

      const detail = await apiGet(request, `/api/v1/fahrschule/instructors/${inst.id}`, token);
      const avail = (detail?.data ?? detail)?.availability || inst.availability || [];
      expect(avail.length).toBe(7);

      for (const d of days) {
        const rec = avail.find((a: any) => a.day === dayEnum[d]);
        expect(rec).toBeDefined();

        const expOpen = settings?.[`${d}_is_open`] ?? false;
        const expFrom = settings?.[`${d}_open_time`] ?? fbStart;
        const expTill = settings?.[`${d}_close_time`] ?? fbEnd;

        const match =
          rec.is_available === expOpen && rec.from_time === expFrom && rec.till_time === expTill;

        console.log(
          `  ${dayEnum[d].padEnd(9)} ${rec.is_available ? "OPEN  " : "CLOSED"} ` +
            `${rec.from_time}–${rec.till_time}  ` +
            `(expected ${expOpen ? "OPEN  " : "CLOSED"} ${expFrom}–${expTill}) ${match ? "✓" : "✗"}`
        );

        expect(rec.is_available).toBe(expOpen);
        expect(rec.from_time).toBe(expFrom);
        expect(rec.till_time).toBe(expTill);
      }
    }

    console.log("\nAll availability records match company opening hours!");
  });
});
