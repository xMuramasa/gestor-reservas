import { randomUUID } from "node:crypto";
import { type APIRequestContext, test as base, expect, type Page } from "@playwright/test";

const HOUR = 3_600_000;
export const inHours = (hours: number) => new Date(Date.now() + hours * HOUR);

export interface TestItem {
  id: string;
  /** Unique, so tests can run at the same time on the same database. */
  tag: string;
  /** How the interface names it: "Notebook (T-1a2b3c4d)". */
  label: string;
}

interface Fixtures {
  /** Opens a separate browser session, like another person on another device. */
  signIn: (username?: string) => Promise<Page>;
  newItem: (page: Page) => Promise<TestItem>;
}

export const test = base.extend<Fixtures>({
  signIn: async ({ browser }, use, testInfo) => {
    const { baseURL, locale, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } =
      testInfo.project.use;
    const contexts: { close: () => Promise<void> }[] = [];
    await use(async (username = `u-${randomUUID().slice(0, 8)}`) => {
      const context = await browser.newContext({
        baseURL,
        locale,
        viewport,
        userAgent,
        deviceScaleFactor,
        isMobile,
        hasTouch,
      });
      contexts.push(context);
      const path = username === "admin" ? "/api/session" : "/api/users";
      expect((await context.request.post(path, { data: { username } })).ok()).toBe(true);
      const page = await context.newPage();
      await page.goto("/#/items");
      return page;
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the first argument's pattern
  newItem: async ({}, use) => {
    await use(async (page) => {
      const tag = `T-${randomUUID().slice(0, 8)}`;
      const metadata = [{ label: "Etiqueta", value: tag }];
      const response = await page.request.post("/api/resources", {
        data: { name: "Notebook", category: "Pruebas", metadata },
      });
      expect(response.status()).toBe(201);
      const { id } = await response.json();
      return { id, tag, label: `Notebook (${tag})` };
    });
  },
});

export { expect };

/** Prepares a state through the API, when the test is about what comes after it. */
export async function bookByApi(
  request: APIRequestContext,
  item: TestItem,
  startsAt: Date | null,
  endsAt: Date,
  extra: { kind?: "USAGE" | "MAINTENANCE"; reason?: string } = {},
): Promise<string> {
  const response = await request.post("/api/reservations", {
    data: { resourceId: item.id, kind: "USAGE", startsAt, endsAt, ...extra },
    headers: { "Idempotency-Key": randomUUID() },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).id;
}

/** What the database holds for an item, as the API tells it. */
export async function storedBookings(page: Page, item: TestItem) {
  const query = new URLSearchParams({ from: inHours(-24).toISOString(), to: inHours(72).toISOString() });
  const response = await page.request.get(`/api/board?${query}`);
  const { resources } = await response.json();
  return resources.find((resource: { id: string }) => resource.id === item.id).reservations;
}

/** Goes to the items view, finds the item by its tag and opens the booking form. */
export async function openBookingForm(page: Page, item: TestItem) {
  await page.goto("/#/items");
  await page.getByRole("searchbox", { name: "Buscar ítems" }).fill(item.tag);
  await page.getByRole("button", { name: `Reservar ${item.label}` }).click();
  return page.getByRole("dialog");
}
