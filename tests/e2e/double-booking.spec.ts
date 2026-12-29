import type { Page } from "@playwright/test";
import { expect, openBookingForm, storedBookings, test } from "./fixtures.ts";

/** Holds each page's booking request at the door until all of them have been sent, then lets them go together. */
async function sendTogether(pages: Page[]) {
  let waiting = 0;
  let open = () => {};
  const allSent = new Promise<void>((resolve) => {
    open = resolve;
  });
  for (const page of pages) {
    await page.route("**/api/reservations", async (route) => {
      waiting += 1;
      if (waiting === pages.length) open();
      await allSent;
      await route.continue();
    });
  }
}

test("two people book the same item at the same moment and only one gets it", async ({ signIn, newItem }) => {
  const people = [await signIn(), await signIn()];
  const [first] = people;
  if (!first) throw new Error("unreachable");
  const item = await newItem(first);
  await sendTogether(people);

  const dialogs = [];
  for (const page of people) dialogs.push(await openBookingForm(page, item));
  const answers = people.map((page) => page.waitForResponse("**/api/reservations"));
  await Promise.all(dialogs.map((dialog) => dialog.getByRole("button", { name: "Reservar" }).click()));

  const statuses = (await Promise.all(answers)).map((response) => response.status());
  expect([...statuses].sort()).toEqual([201, 409]);
  expect(await storedBookings(first, item)).toHaveLength(1);

  const loser = statuses.indexOf(409);
  const [winnerDialog, loserDialog] = loser === 0 ? [dialogs[1], dialogs[0]] : [dialogs[0], dialogs[1]];
  if (!winnerDialog || !loserDialog) throw new Error("unreachable");
  await expect(winnerDialog).toBeHidden();
  await expect(loserDialog.getByRole("alert")).toContainText("Ese horario ya no está libre");

  // The one who lost can take the next free slot without starting over.
  await people[loser]?.unroute("**/api/reservations");
  await loserDialog.getByRole("button", { name: /^Usar/ }).click();
  await loserDialog.getByRole("button", { name: "Reservar" }).click();
  await expect(loserDialog).toBeHidden();
  expect(await storedBookings(first, item)).toHaveLength(2);
});

test("retrying after losing the answer does not book twice", async ({ signIn, newItem }) => {
  const page = await signIn();
  const item = await newItem(page);
  const keys: (string | undefined)[] = [];
  await page.route("**/api/reservations", async (route) => {
    keys.push(route.request().headers()["idempotency-key"]);
    if (keys.length > 1) return route.continue();
    // The server books, but the connection drops before the answer arrives.
    await route.fetch();
    await route.abort("connectionreset");
  });

  const dialog = await openBookingForm(page, item);
  await dialog.getByRole("button", { name: "Reservar" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  expect(await storedBookings(page, item)).toHaveLength(1);

  await dialog.getByRole("button", { name: "Reservar" }).click();
  await expect(dialog).toBeHidden();
  expect(keys[1]).toBe(keys[0]);
  expect(await storedBookings(page, item)).toHaveLength(1);
});
