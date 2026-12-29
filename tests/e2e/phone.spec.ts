import { expect, openBookingForm, test } from "./fixtures.ts";

test("books from a card, and no page scrolls sideways", async ({ signIn, newItem }) => {
  const page = await signIn();
  const item = await newItem(page);
  const dialog = await openBookingForm(page, item);
  await dialog.getByRole("button", { name: "Reservar" }).click();
  await expect(dialog).toBeHidden();

  for (const view of ["/#/dia", "/#/semana", "/#/items"]) {
    await page.goto(view);
    await expect(page.getByText(item.tag).first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, view).toBeLessThanOrEqual(0);
  }

  await page.goto("/#/dia");
  const card = page.getByRole("article", { name: item.label });
  await card.getByRole("button", { name: /^Ahora/ }).click();
  await page.getByRole("button", { name: "Finalizar uso ahora" }).click();
  await expect(card).toContainText("Disponible");
});
