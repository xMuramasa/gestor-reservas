import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BookingDetails } from "@/details/booking-details.tsx";
import type { Booking, Me } from "@/lib/api.ts";
import { at, booking, fakeApi, item, NOW, refuse, renderWithQueries, reply } from "./helpers.tsx";

const owner: Me = { id: "camila-id", username: "camila", role: "USER" };
const other: Me = { id: "javiera-id", username: "javiera", role: "USER" };
const admin: Me = { id: "admin-id", username: "admin", role: "ADMIN" };

const upcoming = booking(at("12:00"), at("13:00"));
const running = booking(at("10:00"), at("13:00"));
const ended = booking(at("08:00"), at("09:00"));
const maintenance = booking(at("10:00"), at("13:00"), { kind: "MAINTENANCE" });
const overdue = booking(at("08:00"), at("09:30"), { kind: "MAINTENANCE" });

function open(target: Booking, me: Me) {
  const onDone = vi.fn();
  renderWithQueries(
    <BookingDetails
      booking={target}
      item={item({ bookings: [target] })}
      me={me}
      now={NOW}
      anchor={document.body}
      onClose={vi.fn()}
      onDone={onDone}
    />,
  );
  return { user: userEvent.setup(), onDone };
}

describe("booking details", () => {
  it.each([
    ["owner, upcoming", upcoming, owner, ["Cancelar"]],
    ["owner, running", running, owner, ["Finalizar uso ahora"]],
    ["owner, own overdue maintenance", { ...overdue }, owner, []],
    ["someone else, upcoming", upcoming, other, []],
    ["admin, upcoming", upcoming, admin, ["Cancelar"]],
    ["admin, running maintenance", maintenance, admin, ["Extender", "Finalizar mantención ahora"]],
    ["admin, overdue maintenance", overdue, admin, ["Extender", "Liberar"]],
    ["admin, ended", ended, admin, []],
  ])("offers what the rules allow: %s", (_, target, me, expected) => {
    open(target, me);
    const names = screen.getAllByRole("button").map((button) => button.textContent || "Cerrar");
    expect(names).toEqual([...expected, "Cerrar"]);
  });

  it("shows every field of the item", () => {
    open(running, other);
    expect(screen.getByText("Memoria")).toBeInTheDocument();
    expect(screen.getByText("Solo camila o un administrador pueden cambiarla.")).toBeInTheDocument();
  });

  it("asks an admin for a reason to cancel somebody else's booking", async () => {
    const sent = fakeApi(() => reply(200, upcoming));
    const { user, onDone } = open(upcoming, admin);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await user.click(screen.getByRole("button", { name: "Cancelar reserva" }));
    expect(screen.getByText("Escribe el motivo de la cancelación.")).toBeInTheDocument();
    expect(sent).toHaveLength(0);

    await user.type(screen.getByRole("textbox"), "Se necesita para un cliente");
    await user.click(screen.getByRole("button", { name: "Cancelar reserva" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(sent[0]).toMatchObject({
      path: `/api/reservations/${upcoming.id}/cancel`,
      body: { reason: "Se necesita para un cliente" },
    });
  });

  it("lets the owner cancel without one", async () => {
    const sent = fakeApi(() => reply(200, upcoming));
    const { user, onDone } = open(upcoming, owner);
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(sent[0]?.body).toEqual({});
  });

  it("confirms the bookings an extension displaces", async () => {
    const displaced = booking(at("13:00"), at("14:00"));
    const answers = [
      refuse(409, "DISPLACEMENT_REQUIRED", { conflicts: [displaced] }),
      reply(200, maintenance),
    ];
    const sent = fakeApi(() => answers.shift() ?? "network-failure");
    const { user, onDone } = open(maintenance, admin);
    await user.click(screen.getByRole("button", { name: "Extender" }));
    await user.type(await screen.findByRole("textbox"), "Falta un repuesto");
    await user.click(screen.getByRole("button", { name: "Cancelar 1 reserva y confirmar" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(sent[1]?.body).toEqual({
      endsAt: at("15:00").toISOString(),
      reason: "Falta un repuesto",
      displace: [displaced.id],
    });
  });
});
