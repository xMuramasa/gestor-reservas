import { bookByApi, expect, inHours, openBookingForm, storedBookings, test } from "./fixtures.ts";

test("finishing early frees the item for the next person", async ({ signIn, newItem }) => {
  const [owner, other] = [await signIn(), await signIn()];
  const item = await newItem(owner);
  const row = (page: typeof owner) => page.getByRole("row", { name: item.label });
  await (await openBookingForm(owner, item)).getByRole("button", { name: "Reservar" }).click();
  await expect(row(owner)).toContainText("Reservado");
  await expect(row(other)).toContainText("Reservado", { timeout: 10_000 });

  await owner.goto("/#/dia");
  await owner.getByRole("button", { name: new RegExp(`^Reserva de .*${item.tag}`) }).click();
  await owner.getByRole("button", { name: "Finalizar uso ahora" }).click();
  await expect(owner.getByText(`${item.label} quedó disponible`)).toBeVisible();

  // The other person's screen catches up by itself, without a reload.
  await expect(row(other)).toContainText("Disponible", { timeout: 10_000 });
  const dialog = await openBookingForm(other, item);
  await expect(dialog.getByRole("checkbox", { name: /Desde ahora/ })).toBeChecked();
  await dialog.getByRole("button", { name: "Reservar" }).click();
  await expect(dialog).toBeHidden();
  await expect(row(other)).toContainText("Reservado");
});

test("only the owner or an admin can touch a booking", async ({ signIn, newItem }) => {
  const [owner, other] = [await signIn(), await signIn()];
  const item = await newItem(owner);
  await bookByApi(owner.request, item, null, inHours(1));
  await other.goto("/#/dia");
  await other.getByRole("button", { name: new RegExp(`^Reserva de .*${item.tag}`) }).click();
  await expect(other.getByText(/^Solo .* o un administrador pueden cambiarla/)).toBeVisible();
  await expect(other.getByRole("button", { name: "Finalizar uso ahora" })).toHaveCount(0);
});

test("the admin sees the bookings a maintenance cancels, and confirms with a reason", async ({
  signIn,
  newItem,
}) => {
  const [owner, admin] = [await signIn(), await signIn("admin")];
  const item = await newItem(owner);
  await bookByApi(owner.request, item, inHours(1), inHours(2), { reason: "Demo con cliente" });

  const dialog = await openBookingForm(admin, item);
  await dialog.getByText("Mantención", { exact: true }).click();
  await dialog.getByRole("button", { name: "Programar mantención" }).click();
  await expect(dialog.getByText("Escribe el motivo de la mantención.")).toBeVisible();

  await dialog.getByLabel("Día de término").selectOption({ index: 1 });
  await dialog.getByLabel(/Motivo/).fill("Cambio de batería");
  await dialog.getByRole("button", { name: "Programar mantención" }).click();
  await expect(dialog.getByRole("heading", { name: "Esta mantención afecta 1 reserva" })).toBeVisible();
  await expect(dialog.getByRole("list", { name: "Reservas afectadas" })).toContainText("Demo con cliente");
  await dialog.getByRole("button", { name: "Cancelar 1 reserva y confirmar" }).click();
  await expect(dialog).toBeHidden();

  expect(await storedBookings(admin, item)).toMatchObject([
    { kind: "MAINTENANCE", reason: "Cambio de batería" },
  ]);
  await admin.getByRole("link", { name: "Registro" }).click();
  await expect(admin.getByRole("row").filter({ hasText: item.tag })).toContainText([
    "Programó mantención",
    "Desplazó reserva",
    "Creó reserva",
    "Agregó ítem",
  ]);
});

test("an overdue maintenance blocks the item until an admin releases it", async ({ signIn, newItem }) => {
  const [user, admin] = [await signIn(), await signIn("admin")];
  const item = await newItem(user);
  await bookByApi(user.request, item, null, new Date(Date.now() + 1_500), {
    kind: "MAINTENANCE",
    reason: "Pantalla rota",
  });

  await user.getByRole("searchbox", { name: "Buscar ítems" }).fill(item.tag);
  await expect(user.getByRole("row", { name: item.label })).toContainText("Pendiente de liberación", {
    timeout: 10_000,
  });
  await expect(user.getByRole("button", { name: `Reservar ${item.label}` })).toBeDisabled();

  await admin.goto("/#/dia");
  const alert = admin.locator("div").filter({ hasText: `${item.label}: pendiente de liberación` });
  await alert.getByRole("button", { name: "Resolver" }).last().click();
  await admin.getByRole("button", { name: "Liberar" }).click();
  await expect(admin.getByText(`${item.label} quedó disponible`)).toBeVisible();
  await expect(user.getByRole("button", { name: `Reservar ${item.label}` })).toBeEnabled({ timeout: 10_000 });
});
