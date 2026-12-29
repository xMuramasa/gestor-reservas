import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AddItemDialog } from "@/items/add-item-dialog.tsx";
import { fakeApi, item, renderWithQueries, reply } from "./helpers.tsx";

function open() {
  const onAdded = vi.fn();
  const sent = fakeApi(() => reply(201, {}));
  renderWithQueries(<AddItemDialog items={[item()]} onClose={vi.fn()} onAdded={onAdded} />);
  return { user: userEvent.setup(), onAdded, sent };
}

const label = (position: number) => screen.getByLabelText(`Característica ${position}`);
const value = (position: number) => screen.getByLabelText(`Valor ${position}`);
const addField = () => screen.getByRole("button", { name: "Agregar campo" });
const submit = () => screen.getByRole("button", { name: "Agregar ítem" });

describe("add item dialog", () => {
  it("sends the fields in the order shown and leaves out the empty ones", async () => {
    const { user, sent, onAdded } = open();
    await user.type(screen.getByLabelText("Nombre"), " Toyota Hilux ");
    await user.type(screen.getByLabelText("Categoría"), "Vehículos");
    await user.type(label(1), "Patente");
    await user.type(value(1), "RKLT-45");
    await user.click(addField());
    await user.click(addField());
    await user.type(label(3), "Color");
    await user.type(value(3), "Blanco");
    await user.click(submit());

    await waitFor(() => expect(onAdded).toHaveBeenCalledWith("Ítem agregado: Toyota Hilux (RKLT-45)"));
    expect(sent[0]?.body).toEqual({
      name: "Toyota Hilux",
      category: "Vehículos",
      metadata: [
        { label: "Patente", value: "RKLT-45" },
        { label: "Color", value: "Blanco" },
      ],
    });
  });

  it("moves the focus when a field is added or removed", async () => {
    const { user } = open();
    await user.type(label(1), "Patente");
    await user.click(addField());
    expect(label(2)).toHaveFocus();
    await user.type(label(2), "Color");

    await user.click(screen.getByRole("button", { name: "Quitar campo Patente" }));
    expect(label(1)).toHaveFocus();
    expect(label(1)).toHaveValue("Color");

    await user.click(screen.getByRole("button", { name: "Quitar campo Color" }));
    expect(addField()).toHaveFocus();
  });

  it("stops at 12 fields", async () => {
    const { user } = open();
    for (let count = 1; count < 12; count += 1) await user.click(addField());
    expect(label(12)).toBeInTheDocument();
    expect(addField()).toBeDisabled();
  });

  it("points at a half-filled field and at a repeated one", async () => {
    const { user, sent } = open();
    await user.type(screen.getByLabelText("Nombre"), "Toyota Hilux");
    await user.type(screen.getByLabelText("Categoría"), "Vehículos");
    await user.type(label(1), "Color");
    await user.click(submit());
    expect(screen.getByText("Escribe el valor.")).toBeInTheDocument();
    expect(value(1)).toHaveFocus();

    await user.type(value(1), "Rojo");
    await user.click(addField());
    await user.type(label(2), "color");
    await user.type(value(2), "Azul");
    await user.click(submit());
    expect(screen.getByText("Ya usaste esta característica.")).toBeInTheDocument();
    expect(label(2)).toHaveFocus();
    expect(sent).toHaveLength(0);
  });

  it("warns about a repeated name without blocking it", async () => {
    const { user, sent } = open();
    await user.type(screen.getByLabelText("Nombre"), "macbook pro 14");
    expect(screen.getByText(/Ya existe otro ítem con este nombre/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Categoría"), "Notebooks");
    await user.click(submit());
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ name: "macbook pro 14", metadata: [] }));
  });
});
