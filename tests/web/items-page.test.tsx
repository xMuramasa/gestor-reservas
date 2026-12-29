import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { ItemsPage } from "@/items/items-page.tsx";
import { fakeApi, item, renderWithQueries, reply } from "./helpers.tsx";

const { bookings: _, ...laptop } = item();
const car = {
  id: "00000000-0000-7000-8000-000000000002",
  name: "Auto Javier",
  category: "Vehículos",
  metadata: [
    { label: "Patente", value: "SKTR-52" },
    { label: "Color", value: "Rojo" },
  ],
};

beforeEach(() => {
  const resources = [laptop, car].map((resource) => ({ ...resource, reservations: [], next: null }));
  fakeApi(() => reply(200, { now: new Date(), resources }));
});

const names = () =>
  within(screen.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.getAttribute("aria-label"));

it("lists every item with all its fields, and narrows the list by text and category", async () => {
  const user = userEvent.setup();
  renderWithQueries(<ItemsPage />);
  const search = await screen.findByRole("searchbox", { name: "Buscar ítems" });
  expect(names()).toEqual(["MacBook Pro 14 (MBP-0141)", "Auto Javier (SKTR-52)"]);
  expect(screen.getByRole("row", { name: /MacBook/ })).toHaveTextContent("Memoria: 32 GB");

  await user.type(search, "rojo");
  expect(names()).toEqual(["Auto Javier (SKTR-52)"]);
  expect(screen.getByText("1 de 2 ítems")).toBeInTheDocument();

  await user.selectOptions(screen.getByRole("combobox", { name: "Categoría" }), "Notebooks");
  expect(screen.getByText("Ningún ítem coincide")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));
  expect(names()).toHaveLength(2);
});

it("books an item straight from its row", async () => {
  const user = userEvent.setup();
  renderWithQueries(<ItemsPage />);
  await user.click(await screen.findByRole("button", { name: "Reservar Auto Javier (SKTR-52)" }));
  expect(within(screen.getByRole("dialog")).getByRole("combobox", { name: "Ítem" })).toHaveValue(car.id);
});
