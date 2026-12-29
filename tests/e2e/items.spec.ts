import { randomUUID } from "node:crypto";
import { expect, test } from "./fixtures.ts";

test("a new user signs in, adds an item with its fields and finds it", async ({ page }) => {
  const username = `u-${randomUUID().slice(0, 8)}`;
  const plate = `P-${randomUUID().slice(0, 8)}`;
  await page.goto("/");
  await page.getByLabel("Usuario").fill(username);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.getByRole("button", { name: `Crear “${username}” e ingresar` }).click();
  await expect(page.getByRole("link", { name: "Registro" })).toHaveCount(0);

  await page.getByRole("link", { name: "Ítems" }).click();
  await page.getByRole("button", { name: "Agregar ítem" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nombre").fill("Auto Javier");
  await dialog.getByLabel("Categoría").fill("Vehículos");
  await dialog.getByLabel("Característica 1").fill("Patente");
  await dialog.getByLabel("Valor 1").fill(plate);
  await dialog.getByRole("button", { name: "Agregar campo" }).click();
  await dialog.getByLabel("Característica 2").fill("Colr");
  await dialog.getByRole("button", { name: "Quitar campo Colr" }).click();
  await expect(dialog.getByLabel("Característica 2")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Agregar campo" }).click();
  await dialog.getByLabel("Característica 2").fill("Marca y modelo");
  await dialog.getByLabel("Valor 2").fill("Mazda 3");
  await dialog.getByRole("button", { name: "Agregar ítem" }).click();
  await expect(dialog).toBeHidden();

  // A typo in the name is forgiven; the plate has to match.
  const search = page.getByRole("searchbox", { name: "Buscar ítems" });
  await search.fill(`javeir ${plate.toLowerCase()}`);
  await expect(page.getByRole("row", { name: `Auto Javier (${plate})` })).toContainText(
    "Marca y modelo: Mazda 3",
  );
  await page.getByLabel("Categoría").selectOption("Vehículos");
  await expect(page.getByRole("table", { name: "Ítems" }).getByRole("row")).toHaveCount(2);
  await search.fill(`${plate}x`);
  await expect(page.getByText("Ningún ítem coincide")).toBeVisible();
});
